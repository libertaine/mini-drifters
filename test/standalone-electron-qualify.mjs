#!/usr/bin/env node
// Automated end-to-end standalone qualification for Mini Drifters v0.13.0.
//
// Exercises the Windows Electron v45.6.1 qualification harness built from the
// exact same desktop/main.cjs, desktop/policy.cjs, manifest.json, icons and
// 90 canonical gameplay files packaged into the Linux x64 release candidate (81 in v0.12.0).
//
// Also tests direct save compatibility from the accepted DECK-R2 prototype
// (when available) and records Windows host performance measurements alongside
// the browser edition (explicitly labeled as Windows host measurements, NOT
// physical Steam Deck hardware measurements).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkLifecycle } from './standalone-lifecycle.mjs';
import { publishedSiteFiles, startLocalServer } from './support/local-server.mjs';

const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url));
const PKG = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8'));
const RUNTIME = JSON.parse(readFileSync(join(REPO_ROOT, 'desktop', 'electron-runtime.json'), 'utf8'));
const DIST_ROOT = process.env.STANDALONE_BUILD_DIR || join(REPO_ROOT, 'dist', 'standalone');
const HARNESS_DIR = join(DIST_ROOT, 'win32-test-harness');
const ELECTRON_EXE = join(HARNESS_DIR, 'electron.exe');
const EVIDENCE_DIR = process.env.STANDALONE_EVIDENCE_DIR || join(REPO_ROOT, 'tmp', 'deck-r3a-evidence');
const R2_PROTOTYPE_EXE = process.env.DECK_R2_HARNESS_EXE
  || 'D:/Projects/Steeped-in-Trouble/tmp/mini-drifters-v0.12.0-deck-r2/dist/deck-r2/win32-test-harness/electron.exe';

const pwPath = process.env.PLAYWRIGHT_PATH
  || process.argv[2]
  || 'D:/Projects/Steeped-in-Trouble/node_modules/playwright/index.mjs';

if (!existsSync(ELECTRON_EXE)) {
  throw new Error(`Windows Electron test harness not found at ${ELECTRON_EXE}. Run desktop/scripts/build-linux-x64.mjs --target=all first.`);
}
if (!existsSync(pwPath)) {
  throw new Error(`Playwright module not found at ${pwPath}. Pass path or set PLAYWRIGHT_PATH.`);
}

const playwright = await import(pathToFileURL(resolve(pwPath)).href);
const { _electron: electron, chromium } = playwright;

mkdirSync(EVIDENCE_DIR, { recursive: true });
const TEMP_ROOT = mkdtempSync(join(tmpdir(), 'md-deck-r3a-qual-'));

const report = {
  measuredAt: new Date().toISOString(),
  gameVersion: PKG.version,
  electronVersion: RUNTIME.electronVersion,
  chromiumVersion: RUNTIME.chromiumVersion,
  platform: `${process.platform}-${process.arch}`,
  hostDisclaimer: 'Automated measurements executed on local Windows host with Electron v45.6.1 (Chromium 156) and Playwright Chromium 156; NOT physical Steam Deck SteamOS hardware measurements.',
  checks: {},
  performance: {},
};

function record(name, details) {
  report.checks[name] = { status: 'PASS', ...details };
  console.log(`PASS  ${name}`, typeof details === 'object' ? JSON.stringify(details) : details);
}

function measureWinProcessTreeMemoryMB(rootPid) {
  try {
    const ps = `
      $pids = @(${rootPid})
      $all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, WorkingSetSize
      $changed = $true
      while ($changed) {
        $changed = $false
        foreach ($p in $all) {
          if ($pids -contains $p.ParentProcessId -and -not ($pids -contains $p.ProcessId)) {
            $pids += $p.ProcessId
            $changed = $true
          }
        }
      }
      $sum = ($all | Where-Object { $pids -contains $_.ProcessId } | Measure-Object WorkingSetSize -Sum).Sum
      "$($pids.Count)|$sum"
    `;
    const out = execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { encoding: 'utf8' }).trim();
    const [countStr, bytesStr] = out.split('|');
    return {
      processCount: Number(countStr),
      workingSetMB: Number((Number(bytesStr) / (1024 * 1024)).toFixed(1)),
    };
  } catch {
    return { processCount: null, workingSetMB: null };
  }
}

async function measureFramePacing(page, frames = 150) {
  return page.evaluate((count) => new Promise((resolvePromise) => {
    const deltas = [];
    let last = performance.now();
    let seen = 0;
    function step(now) {
      if (seen > 0) deltas.push(now - last);
      last = now;
      seen += 1;
      if (seen <= count) requestAnimationFrame(step);
      else {
        const sorted = [...deltas].sort((a, b) => a - b);
        const avg = deltas.reduce((s, x) => s + x, 0) / deltas.length;
        const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
        resolvePromise({
          frames: deltas.length,
          avgMs: Number(avg.toFixed(2)),
          approxFps: Number((1000 / avg).toFixed(1)),
          p50Ms: Number(pct(0.50).toFixed(2)),
          p95Ms: Number(pct(0.95).toFixed(2)),
          p99Ms: Number(pct(0.99).toFixed(2)),
          maxMs: Number(sorted[sorted.length - 1].toFixed(2)),
        });
      }
    }
    requestAnimationFrame(step);
  }), frames);
}

const appData = join(TEMP_ROOT, 'fallback-appdata');
const localAppData = join(TEMP_ROOT, 'fallback-localappdata');
mkdirSync(appData);
mkdirSync(localAppData);
const CLEAN_ENV = { ...process.env, APPDATA: appData, LOCALAPPDATA: localAppData };
delete CLEAN_ENV.ELECTRON_RUN_AS_NODE;
delete CLEAN_ENV.ELECTRON_NO_ASAR;

const openApps = new Set();
const launchTracked = async (opts) => {
  const profile = opts.args.find((arg) => arg.startsWith('--user-data-dir='))?.slice('--user-data-dir='.length);
  const within = profile && relative(TEMP_ROOT, profile);
  assert.ok(within && !isAbsolute(within) && !/^\.\.(?:[\\/]|$)/.test(within), 'GUI requires a disposable child profile');
  const inst = await electron.launch({ ...opts, env: CLEAN_ENV });
  openApps.add(inst);
  return inst;
};
const closeTracked = async (inst) => {
  openApps.delete(inst);
  try { await inst.close(); } catch { /* ignore */ }
};

try {
  const manifest = JSON.parse(readFileSync(join(HARNESS_DIR, 'resources', 'app', 'manifest.json'), 'utf8'));
  const profile = manifest.evaluation;
  const origin = profile?.origin ?? 'app://mini-drifters';
  const label = profile?.version ?? `v${PKG.version}`;
  const appName = profile?.name ?? 'Mini Drifters';
  // 1. CLI --app-version, --app-help, --verify-assets & canonical Pages payload SHA-256 parity
  const cliProfile = '--user-data-dir=' + join(TEMP_ROOT, 'profile-cli-diagnostics');
  const versionOut = execFileSync(ELECTRON_EXE, [cliProfile, '--app-version'], { encoding: 'utf8', env: CLEAN_ENV }).trim();
  assert.ok(versionOut.startsWith(`${appName} ${label} (standalone-linux-x64, Electron ${RUNTIME.electronVersion}, Chromium `));
  if (profile) assert.ok(versionOut.endsWith(`Candidate commit ${manifest.sourceCommit}`));
  const helpOut = execFileSync(ELECTRON_EXE, [cliProfile, '--app-help'], { encoding: 'utf8', env: CLEAN_ENV });
  assert.match(helpOut, /--verify-assets/);
  assert.match(helpOut, /--export-saves=PATH/);

  const verifyOut = JSON.parse(execFileSync(ELECTRON_EXE, [cliProfile, '--verify-assets'], { encoding: 'utf8', env: CLEAN_ENV }));
  assert.equal(verifyOut.ok, true);
  assert.equal(verifyOut.versionMatch, true);

  const siteFiles = [...await publishedSiteFiles()].sort();
  assert.equal(verifyOut.checked, siteFiles.length);
  const packagedManifest = JSON.parse(readFileSync(join(HARNESS_DIR, 'resources', 'app', 'manifest.json'), 'utf8'));
  assert.deepEqual(packagedManifest.files.map((f) => f.path).sort(), siteFiles);
  for (const rel of siteFiles) {
    const raw = readFileSync(join(REPO_ROOT, rel));
    const isBin = /\.(wav|mp3|png|jpg|gif)$/i.test(rel);
    const canonical = isBin ? raw : Buffer.from(raw.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
    const expectedHash = createHash('sha256').update(canonical).digest('hex');
    const pkgBytes = readFileSync(join(HARNESS_DIR, 'resources', 'app', 'game', rel));
    const pkgHash = createHash('sha256').update(pkgBytes).digest('hex');
    assert.equal(pkgHash, expectedHash, `Packaged ${rel} differs from canonical Pages payload`);
  }
  record('cli_version_and_90_asset_pages_parity', { versionOut, checked: verifyOut.checked, parityMatches: siteFiles.length });

  // 2. Missing and tampered asset detection (negative tests)
  const tamperDir = join(TEMP_ROOT, 'tamper-harness');
  cpSync(HARNESS_DIR, tamperDir, { recursive: true });
  const tamperExe = join(tamperDir, 'electron.exe');
  const physPath = join(tamperDir, 'resources', 'app', 'game', 'src', 'physics.js');
  const origPhys = readFileSync(physPath);
  const mutated = Buffer.from(origPhys);
  mutated[mutated.length - 1] = mutated[mutated.length - 1] === 0x0a ? 0x20 : 0x0a;
  writeFileSync(physPath, mutated);
  let hashFailed = false;
  try {
    execFileSync(tamperExe, [cliProfile, '--verify-assets'], { encoding: 'utf8', stdio: 'pipe', env: CLEAN_ENV });
  } catch (err) {
    hashFailed = err.status === 1 && String(err.stdout || '').includes('src/physics.js');
  }
  assert.equal(hashFailed, true, 'expected --verify-assets to reject tampered asset');

  rmSync(join(tamperDir, 'resources', 'app', 'game', 'src', 'controller.js'));
  let missingFailed = false;
  try {
    execFileSync(tamperExe, [cliProfile, '--verify-assets'], { encoding: 'utf8', stdio: 'pipe', env: CLEAN_ENV });
  } catch (err) {
    missingFailed = err.status === 1 && String(err.stdout || '').includes('src/controller.js');
  }
  assert.equal(missingFailed, true, 'expected --verify-assets to detect missing asset');
  rmSync(tamperDir, { recursive: true, force: true });
  record('missing_and_tampered_asset_detection', { hashFailed, missingFailed });

  // 3. Hardened boot, sandbox isolation, offline firewall, navigation/popup denial
  const profileDir = join(TEMP_ROOT, 'profile-main');
  const launchStart = performance.now();
  const app1 = await launchTracked({
    executablePath: ELECTRON_EXE,
    args: ['--windowed', '--size=1280x800', `--user-data-dir=${profileDir}`],
  });
  const page = await app1.firstWindow();
  await page.waitForFunction(() => Boolean(window.__miniDrifters && document.getElementById('tracks-open')));
  const coldStartupMs = Number((performance.now() - launchStart).toFixed(0));

  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.waitForFunction((expected) => document.querySelector('.release-version')?.textContent === expected, label);
  const bootState = await page.evaluate(() => ({
    href: window.location.href,
    origin: window.location.origin,
    isSecureContext: window.isSecureContext,
    title: document.title,
    versionBadge: document.querySelector('.release-version')?.textContent?.trim(),
    hasRequire: typeof window.require !== 'undefined',
    hasProcess: typeof window.process !== 'undefined',
    hasBuffer: typeof window.Buffer !== 'undefined',
    hasUmamiScript: Boolean(document.querySelector('script[src*="umami"]')),
    vehicles: window.__miniDrifters.vehicles().map((v) => v.id),
  }));
  assert.equal(bootState.origin, origin);
  assert.equal(bootState.isSecureContext, true);
  assert.equal(bootState.title, `${appName} ${label}`);
  assert.equal(bootState.versionBadge, label);
  const defaults = await page.evaluate(() => window.__miniDrifters.presentation());
  assert.deepEqual([defaults.formFactor, defaults.camera, defaults.controllerStyle], ['desktop', 'dynamic', 'native-console']);
  if (profile) {
    assert.equal(await page.locator('.release-version').getAttribute('title'), `Candidate commit ${manifest.sourceCommit}`);
    assert.equal(defaults.hint?.formFactor, 'unknown');
    const identity = await app1.evaluate(({ app }) => ({
      name: app.getName(), userData: app.getPath('userData'), sessionData: app.getPath('sessionData'),
    }));
    assert.deepEqual(identity, { name: appName, userData: profileDir, sessionData: join(profileDir, 'session') });
  }
  assert.equal(bootState.hasRequire, false);
  assert.equal(bootState.hasProcess, false);
  assert.equal(bootState.hasBuffer, false);
  assert.equal(bootState.hasUmamiScript, false);
  assert.deepEqual(bootState.vehicles, ['muscle', 'roadster', 'street', 'sport']);
  record('hardened_boot_and_sandbox_isolation', { coldStartupMs, ...bootState });

  const electronPid = app1.process().pid;
  await page.waitForTimeout(400);
  const titleMem = measureWinProcessTreeMemoryMB(electronPid);
  await page.screenshot({ path: join(EVIDENCE_DIR, 'standalone-v0.13.0-1280x800-title.png') });

  // 4. Default-deny network firewall, traversal defense, external navigation & popup denial
  const netBlocked = await page.evaluate(async (appOrigin) => {
    const targets = [
      'https://cloud.umami.is/script.js',
      'https://example.com/',
      'http://127.0.0.1:4190/',
      'file:///etc/passwd',
      `${appOrigin}/package.json`,
      `${appOrigin}/../main.cjs`,
      `${appOrigin}/%2e%2e/main.cjs`,
    ];
    const results = {};
    for (const url of targets) {
      try {
        const res = await fetch(url);
        results[url] = { fetched: true, status: res.status };
      } catch (err) {
        results[url] = { fetched: false, error: err.name || 'Error' };
      }
    }
    const popup = window.open('https://example.com/', '_blank');
    return { results, popupBlocked: popup === null };
  }, origin);
  for (const [url, outcome] of Object.entries(netBlocked.results)) {
    if (url.startsWith('app://')) {
      assert.ok(!outcome.fetched || outcome.status >= 400, `${url} should be denied`);
    } else {
      assert.equal(outcome.fetched, false, `${url} should be blocked by firewall`);
    }
  }
  assert.equal(netBlocked.popupBlocked, true);
  consoleErrors.length = 0;
  record('offline_firewall_and_traversal_defense', netBlocked);

  // 5. Browser interference suppression
  await page.keyboard.press('Alt+ArrowLeft');
  await page.keyboard.press('F5');
  await page.keyboard.press('Control+r');
  await page.keyboard.press('Control+w');
  await page.keyboard.press('Control+Equal');
  await page.keyboard.press('F12');
  await page.waitForTimeout(150);
  const afterInterference = await page.evaluate(() => ({
    href: window.location.href,
    menuVisible: !document.getElementById('menu').hidden,
  }));
  assert.equal(afterInterference.href, `${origin}/index.html`);
  assert.equal(afterInterference.menuVisible, true);
  record('browser_interference_blocked', afterInterference);

  // 6. Controller-only gameplay, simultaneous inputs, audio unlock, multi-controller & disconnect/reconnect safety
  await page.evaluate(() => {
    const makePad = (index, id) => ({
      connected: true,
      id,
      index,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
      timestamp: performance.now(),
    });
    window.__mockPads = [
      makePad(0, 'Steam Virtual Gamepad (STANDARD GAMEPAD Vendor: 28de Product: 11ff)'),
      makePad(1, 'External USB Controller (STANDARD GAMEPAD Vendor: 045e Product: 02ea)'),
    ];
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => {
        if (window.__padTrace) window.__padTrace.push({
          ms: performance.now(), focus: document.activeElement?.id, focused: document.hasFocus(),
          pressed: window.__mockPads[0]?.buttons[0]?.pressed, state: window.__miniDrifters.game.state,
        });
        return window.__mockPads;
      },
    });
  });

  const padPress = async (btnIdx, holdMs = 70, padIdx = 0) => {
    await page.evaluate(({ idx, pIdx }) => {
      if (!window.__mockPads[pIdx]) return;
      window.__mockPads[pIdx].buttons[idx] = { pressed: true, value: 1 };
      window.__mockPads[pIdx].timestamp = performance.now();
    }, { idx: btnIdx, pIdx: padIdx });
    await page.waitForTimeout(holdMs);
    await page.evaluate(({ idx, pIdx }) => {
      if (!window.__mockPads[pIdx]) return;
      window.__mockPads[pIdx].buttons[idx] = { pressed: false, value: 0 };
      window.__mockPads[pIdx].timestamp = performance.now();
    }, { idx: btnIdx, pIdx: padIdx });
    await page.waitForTimeout(70);
  };

  await page.waitForTimeout(140);
  const padStatus = await page.evaluate(() => document.getElementById('controller-note')?.textContent?.trim());
  assert.match(padStatus, /Controller ready/i);

  // Second controller input must be ignored while primary controller is active
  await padPress(0, 70, 1);
  assert.equal(await page.evaluate(() => document.getElementById('tracks-menu').hidden), true, 'secondary pad must not drive menus');

  async function consecutiveActivations(trial) {
    await page.evaluate(() => { window.__padTrace = []; });
    let samples;
    try {
      // Return to Title resets controller input. Observe neutral before starting a new trial.
      await page.waitForFunction(() => window.__padTrace.some((sample) => sample.focused && sample.pressed === false), null, { timeout: 5000 });
      await padPress(0, 70, 0);
      await page.waitForFunction(() => !document.getElementById('tracks-menu').hidden, null, { timeout: 5000 });
      await padPress(0, 70, 0);
      await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready', null, { timeout: 5000 });
    } finally {
      samples = await page.evaluate(() => {
        const trace = window.__padTrace;
        window.__padTrace = null;
        return trace;
      });
      writeFileSync(join(EVIDENCE_DIR, `controller-samples-${trial}.json`), JSON.stringify(samples, null, 2));
    }
    const edges = samples.filter((sample, i) => i === 0 || sample.pressed !== samples[i - 1].pressed);
    assert.deepEqual(edges.map((sample) => sample.pressed).slice(-4), [true, false, true, false], 'both presses and both releases were sampled');
    assert.ok(edges.every((sample) => sample.focused), 'the app stayed focused while sampling A');
  }

  // Primary controller A opens Tracks -> A starts run (zero keyboard/mouse interaction).
  await consecutiveActivations(1);

  // Simultaneous driving inputs: Left stick + analog R2 + A handbrake tap + Y radio
  await page.evaluate(() => {
    const p = window.__mockPads[0];
    p.buttons[7] = { pressed: true, value: 0.75 };
    p.axes[0] = 0.5;
    p.timestamp = performance.now();
  });
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const p = window.__mockPads[0];
    p.buttons[0] = { pressed: true, value: 1 }; // A handbrake while steering + accelerating
    p.timestamp = performance.now();
  });
  await page.waitForTimeout(180);
  const simultaneousSnap = await page.evaluate(() => ({
    throttle: window.__miniDrifters.game.car.throttle,
    handbrake: window.__miniDrifters.game.car.handbrake,
    steer: window.__miniDrifters.game.car.steer,
  }));
  assert.ok(simultaneousSnap.throttle > 0.5, 'R2 throttle active during handbrake');
  assert.equal(simultaneousSnap.handbrake, true, 'A handbrake active simultaneously with stick + R2');
  assert.ok(Math.abs(simultaneousSnap.steer) > 0.1, 'Left stick steering active simultaneously');

  await page.evaluate(() => {
    window.__mockPads[0].buttons[0] = { pressed: false, value: 0 };
    window.__mockPads[0].timestamp = performance.now();
  });
  await padPress(3, 70, 0); // Y -> Garage Rock radio
  await page.waitForTimeout(500);

  const driveSnap = await page.evaluate(() => ({
    state: window.__miniDrifters.game.state,
    speed: window.__miniDrifters.game.car.speed,
    audio: window.__miniDrifters.audio(),
  }));
  assert.equal(driveSnap.state, 'racing');
  assert.ok(driveSnap.speed > 5);
  assert.equal(driveSnap.audio.contextState, 'running', 'controller-only launch must unlock Web Audio');
  assert.equal(driveSnap.audio.engine, 'coyote');
  assert.equal(driveSnap.audio.tire, 'ready');
  assert.equal(driveSnap.audio.radio.status, 'playing');

  const drivingMem = measureWinProcessTreeMemoryMB(electronPid);
  const electronPacing = await measureFramePacing(page, 150);
  await page.screenshot({ path: join(EVIDENCE_DIR, 'standalone-v0.13.0-1280x800-driving.png') });

  // Disconnecting unused secondary controller while driving with primary pad must NOT interrupt driving
  await page.evaluate(() => {
    const unused = window.__mockPads[1];
    window.__mockPads[1] = null;
    window.dispatchEvent(Object.assign(new Event('gamepaddisconnected'), { gamepad: unused }));
  });
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => window.__miniDrifters.game.paused), false, 'losing unused pad must not pause');

  // Disconnect active primary controller while driving -> must auto-pause cleanly
  await page.evaluate(() => {
    const lost = window.__mockPads[0];
    window.__mockPads[0] = null;
    window.dispatchEvent(Object.assign(new Event('gamepaddisconnected'), { gamepad: lost }));
  });
  await page.waitForFunction(() => window.__miniDrifters.game.paused === true);

  // Reconnect primary controller with R2 held -> must NOT auto-resume!
  await page.evaluate(() => {
    window.__mockPads[0] = {
      connected: true,
      id: 'Steam Virtual Gamepad (STANDARD GAMEPAD Vendor: 28de Product: 11ff)',
      index: 0,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, (_, i) => (i === 7 ? { pressed: true, value: 1 } : { pressed: false, value: 0 })),
      timestamp: performance.now(),
    };
  });
  await page.waitForTimeout(160);
  assert.equal(await page.evaluate(() => window.__miniDrifters.game.paused), true, 'reconnect must never auto-resume');

  // Release to neutral, resume via Menu, then verify blur focus-loss pauses
  await page.evaluate(() => {
    window.__mockPads[0].buttons[7] = { pressed: false, value: 0 };
    window.__mockPads[0].timestamp = performance.now();
  });
  await page.waitForTimeout(120);
  await padPress(9, 70, 0);
  await page.waitForFunction(() => window.__miniDrifters.game.paused === false);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForFunction(() => window.__miniDrifters.game.paused === true);

  record('controller_only_gameplay_simultaneous_multi_pad_reconnect_and_audio', {
    padStatus,
    simultaneousSnap,
    speed: Number(driveSnap.speed.toFixed(1)),
    audioContext: driveSnap.audio.contextState,
    engine: driveSnap.audio.engine,
    tire: driveSnap.audio.tire,
    radio: `${driveSnap.audio.station}:${driveSnap.audio.radio.status}`,
    secondaryPadIgnored: true,
    disconnectPaused: true,
    reconnectStayedPaused: true,
    blurPaused: true,
  });

  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.keyboard.press('p');
  await page.keyboard.press('p');
  await page.keyboard.press('Tab');
  const pauseOptions = page.locator('#paused .options-open');
  assert.ok(await pauseOptions.evaluate((el) => el === document.activeElement));
  const ticks = await page.evaluate(() => window.__miniDrifters.game.ticks);
  await padPress(0);
  assert.ok(await page.locator('#options').isVisible());
  assert.equal(await page.evaluate(() => window.__miniDrifters.game.ticks), ticks);
  await page.locator('#camera-modes input[value="close"]').click();
  await page.locator('#presentation-profiles input[value="handheld"]').click();
  await page.evaluate(() => {
    const removeItem = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (name) {
      if (name === 'mini-drifters-presentation-v1') throw new DOMException('Denied', 'SecurityError');
      return removeItem.call(this, name);
    };
  });
  await page.locator('#presentation-restore').click();
  assert.match(await page.locator('#controller-style-note').textContent(), /Defaults could not be saved/);
  assert.equal(await page.evaluate(() => window.__miniDrifters.presentation().camera), 'close');
  await page.keyboard.press('Escape');
  assert.ok(await pauseOptions.evaluate((el) => el === document.activeElement));
  await page.keyboard.press('Space');
  assert.ok(await page.locator('#options').isVisible());
  assert.equal(await page.evaluate(() => window.__miniDrifters.game.ticks), ticks);
  await page.keyboard.press('Escape');
  record('mixed_pause_and_restore_failure', { ticks, opensOptionsWithPad: true, opensOptionsWithKeyboard: true, effectiveCamera: 'close' });

  for (let trial = 2; trial <= 9; trial += 1) {
    await page.locator('#paused .return-title').click();
    await consecutiveActivations(trial);
    await padPress(9);
    assert.ok(await page.locator('#paused').isVisible(), `trial ${trial}: Menu opens Pause`);
  }
  record('consecutive_pad_activation_trials', { trials: 9, pulseMs: 70 });

  // 7. All 4 vehicles, Classic/Power, Sport Power Extended Recovery, Garage, Tour, Gymkhana, Getaway
  await page.click('#paused .return-title');
  await page.waitForFunction(() => window.__miniDrifters.game.state === 'menu');

  const vehicleMatrix = [];
  for (const vid of ['muscle', 'roadster', 'street', 'sport']) {
    await page.evaluate((id) => window.__miniDrifters.selectVehicle(id), vid);
    await page.locator('#handlings label', { hasText: 'Power' }).click();
    await page.click('#tracks-open');
    await page.click('#start');
    await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
    const info = await page.evaluate(() => ({
      activeVehicle: window.__miniDrifters.activeVehicle(),
      handling: window.__miniDrifters.selectedHandling(),
      spinoutPolicy: window.__miniDrifters.spinoutPolicy(),
      audioEngine: window.__miniDrifters.audio().engine,
    }));
    vehicleMatrix.push(info);
    await page.keyboard.press('p');
    await page.click('#paused .return-title');
    await page.waitForFunction(() => window.__miniDrifters.game.state === 'menu');
  }
  assert.ok(vehicleMatrix.find((r) => r.activeVehicle === 'sport').spinoutPolicy === 's2-context');
  assert.equal(vehicleMatrix.find((r) => r.activeVehicle === 'muscle').spinoutPolicy, null);

  await page.click('#garage-open');
  await page.waitForFunction(() => !document.getElementById('garage-menu').hidden);
  await page.click('#garage-back');

  await page.click('#tour-open');
  await page.waitForFunction(() => !document.getElementById('tour-menu').hidden);
  await page.click('#tour-start');
  await page.waitForFunction(() => !document.getElementById('tour-round').hidden);
  await page.click('#tour-round-leave');
  await page.waitForFunction(() => !document.getElementById('tour-menu').hidden);
  await page.click('#tour-back');

  await page.click('#gymkhana');
  await page.waitForFunction(() => !document.getElementById('gymkhana-menu').hidden);
  await page.click('#gymkhana-start');
  await page.waitForFunction(() => window.__miniDrifters.sessionKind() === 'gymkhana');
  await page.keyboard.press('p');
  await page.click('#paused .return-title');

  await page.click('#getaway');
  await page.waitForFunction(() => !document.getElementById('getaway-menu').hidden);
  await page.click('#getaway-missions button');
  await page.waitForFunction(() => !document.getElementById('gymkhana-menu').hidden);
  await page.click('#gymkhana-start');
  await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
  await page.waitForTimeout(400);
  const getawayAudio = await page.evaluate(() => window.__miniDrifters.fxAudio().bustedState);
  assert.equal(getawayAudio, 'ready');
  await page.keyboard.press('p');
  await page.click('#paused .return-title');
  record('all_4_vehicles_modes_and_sport_recovery', { vehicleMatrix, getawayBustedVoice: getawayAudio });

  // 8. Presentation across 1280x800, 1280x720, 1920x1080 + fullscreen toggle
  const viewports = {};
  for (const [w, h] of [[1280, 800], [1280, 720], [1920, 1080]]) {
    await app1.evaluate(({ BrowserWindow }, { width, height }) => {
      const win = BrowserWindow.getAllWindows()[0];
      win.setFullScreen(false);
      win.setContentSize(width, height);
    }, { width: w, height: h });
    await page.waitForTimeout(150);
    const dims = await page.evaluate(() => {
      const btn = document.getElementById('tracks-open').getBoundingClientRect();
      const opts = document.querySelector('.options-open').getBoundingClientRect();
      return {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        canvasW: document.getElementById('view').width,
        canvasH: document.getElementById('view').height,
        buttonsInViewport: btn.top >= 0 && btn.bottom <= window.innerHeight && opts.bottom <= window.innerHeight,
      };
    });
    assert.equal(dims.buttonsInViewport, true, `Title controls clipped at ${w}x${h}`);
    viewports[`${w}x${h}`] = dims;
  }
  const fsState = await app1.evaluate(async ({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    const before = win.isFullScreen();
    win.setFullScreen(true);
    await new Promise((r) => setTimeout(r, 150));
    const during = win.isFullScreen();
    win.setFullScreen(false);
    await new Promise((r) => setTimeout(r, 150));
    const after = win.isFullScreen();
    return { before, during, after };
  });
  assert.equal(fsState.during, true);
  assert.equal(fsState.after, false);
  record('presentation_resolutions_and_fullscreen', { viewports, fullscreenToggle: fsState });

  assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join('; ')}`);
  assert.equal(consoleErrors.length, 0, `Unexpected console errors: ${consoleErrors.join('; ')}`);

  // Verify external navigation via anchor click is actively cancelled by Electron's will-navigate handler
  // (placed after Playwright locator clicks because Electron's cancelled will-navigate leaves CDP's
  // frameStartedNavigating signal open for Playwright's automatic navigation waiter).
  await app1.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.once('will-navigate', (ev, url) => {
      globalThis.__lastWillNav = { url, prevented: ev.defaultPrevented };
    });
  });
  await page.evaluate(() => {
    const a = document.createElement('a');
    a.href = 'https://example.com/';
    document.body.appendChild(a);
    a.click();
    a.remove();
  });
  await page.waitForTimeout(150);
  const navBlock = await app1.evaluate(() => globalThis.__lastWillNav);
  assert.equal(navBlock?.url, 'https://example.com/');
  assert.equal(navBlock?.prevented, true);
  assert.equal(await page.evaluate(() => window.location.href), `${origin}/index.html`);
  record('external_navigation_blocked', navBlock);

  await page.evaluate(() => {
    window.localStorage.setItem('mini-drifters-records-v3', JSON.stringify({
      version: 3,
      tracks: { original: { classic: { score: 12345, fastestLap: 18.42, bestCombo: 4200 } } },
    }));
  });
  await closeTracked(app1);

  // 9. Relaunch persistence check
  const app2 = await launchTracked({
    executablePath: ELECTRON_EXE,
    args: ['--windowed', '--size=1280x800', `--user-data-dir=${profileDir}`],
  });
  const page2 = await app2.firstWindow();
  await page2.waitForFunction(() => Boolean(window.__miniDrifters));
  const persisted = await page2.evaluate(() => ({
    vehicle: window.__miniDrifters.selectedVehicle(),
    handling: window.__miniDrifters.selectedHandling(),
    station: window.__miniDrifters.audio().station,
    hasActiveTour: Boolean(window.localStorage.getItem('mini-drifters-tour-sport-v1')),
    recordsRaw: window.localStorage.getItem('mini-drifters-records-v3'),
  }));
  assert.equal(persisted.vehicle, 'sport');
  assert.equal(persisted.handling, 'revised');
  assert.equal(persisted.station, 'garage-rock');
  assert.equal(persisted.hasActiveTour, true);
  assert.ok(persisted.recordsRaw.includes('12345'));
  const restored = await page2.evaluate(() => window.__miniDrifters.presentation());
  assert.deepEqual([restored.profile, restored.camera], ['handheld', 'close']);
  await page2.locator('#menu .options-open').click();
  await page2.locator('#presentation-restore').click();
  assert.match(await page2.locator('#controller-style-note').textContent(), /Presentation defaults restored/);
  assert.equal(await page2.evaluate(() => localStorage.getItem('mini-drifters-presentation-v1')), null);
  await closeTracked(app2);
  record('save_persistence_across_exit_and_relaunch', persisted);

  // 10. Save export, import, conflict guard, explicit --overwrite & invalid bundle rejection
  const exportFile = join(TEMP_ROOT, 'exported-saves.json');
  execFileSync(ELECTRON_EXE, [`--user-data-dir=${profileDir}`, `--export-saves=${exportFile}`], { encoding: 'utf8', env: CLEAN_ENV });
  const exported = JSON.parse(readFileSync(exportFile, 'utf8'));
  assert.equal(exported.format, 'mini-drifters-saves-v1');
  assert.equal(exported.gameVersion, PKG.version);
  assert.equal(exported.keys['mini-drifters-vehicle'], 'sport');

  const migratedProfile = join(TEMP_ROOT, 'profile-migrated');
  execFileSync(ELECTRON_EXE, [`--user-data-dir=${migratedProfile}`, `--import-saves=${exportFile}`], { encoding: 'utf8', env: CLEAN_ENV });

  const app3 = await launchTracked({
    executablePath: ELECTRON_EXE,
    args: ['--windowed', '--size=1280x800', `--user-data-dir=${migratedProfile}`],
  });
  const page3 = await app3.firstWindow();
  await page3.waitForFunction(() => Boolean(window.__miniDrifters));
  assert.equal(await page3.evaluate(() => window.__miniDrifters.selectedVehicle()), 'sport');
  await page3.evaluate(() => window.__miniDrifters.selectVehicle('roadster'));
  await closeTracked(app3);

  let conflictRefused = false;
  try {
    execFileSync(ELECTRON_EXE, [`--user-data-dir=${migratedProfile}`, `--import-saves=${exportFile}`], { stdio: 'pipe', env: CLEAN_ENV });
  } catch (err) {
    conflictRefused = err.status === 2;
  }
  assert.equal(conflictRefused, true);

  // Explicit --overwrite succeeds
  execFileSync(ELECTRON_EXE, [`--user-data-dir=${migratedProfile}`, `--import-saves=${exportFile}`, '--overwrite'], { stdio: 'pipe', env: CLEAN_ENV });

  // Malformed save bundle rejected cleanly with exit 1
  const badBundlePath = join(TEMP_ROOT, 'bad-bundle.json');
  writeFileSync(badBundlePath, JSON.stringify({ format: 'mini-drifters-saves-v1', keys: { 'evil-key': 'nope' } }), 'utf8');
  let badRejected = false;
  try {
    execFileSync(ELECTRON_EXE, [`--user-data-dir=${migratedProfile}`, `--import-saves=${badBundlePath}`], { stdio: 'pipe', env: CLEAN_ENV });
  } catch (err) {
    badRejected = err.status === 1;
  }
  assert.equal(badRejected, true);
  record('save_export_import_conflict_overwrite_and_validation', {
    exportedKeyCount: exported.keyCount,
    conflictRefused,
    overwriteSucceeded: true,
    badBundleRejected: badRejected,
  });

  // 11. Direct DECK-R2 prototype save compatibility (upgrade without migration!)
  if (existsSync(R2_PROTOTYPE_EXE)) {
    const protoProfile = join(TEMP_ROOT, 'profile-deck-r2-upgrade');
    const r2App = await launchTracked({
      executablePath: R2_PROTOTYPE_EXE,
      args: ['--windowed', '--size=1280x800', `--user-data-dir=${protoProfile}`],
    });
    const r2Page = await r2App.firstWindow();
    await r2Page.waitForFunction(() => Boolean(window.__miniDrifters));
    const r2Origin = await r2Page.evaluate(() => {
      window.__miniDrifters.selectVehicle('street');
      window.localStorage.setItem('mini-drifters-handling', 'revised');
      window.localStorage.setItem('mini-drifters-audio', JSON.stringify({
        station: 'synth-fm',
        musicVolume: 55,
        effectsVolume: 85,
      }));
      window.localStorage.setItem('mini-drifters-records-v3', JSON.stringify({
        version: 3,
        tracks: { dockyard: { revised: { score: 24680, fastestLap: 21.15, bestCombo: 8100 } } },
      }));
      return { origin: window.location.origin, title: document.title };
    });
    assert.equal(r2Origin.origin, 'app://mini-drifters');
    assert.equal(r2Origin.title, 'Mini Drifters v0.11.0');
    await closeTracked(r2App);

    // Boot v0.13.0 production standalone candidate directly on the DECK-R2 profile!
    const prodApp = await launchTracked({
      executablePath: ELECTRON_EXE,
      args: ['--windowed', '--size=1280x800', `--user-data-dir=${protoProfile}`],
    });
    const prodPage = await prodApp.firstWindow();
    await prodPage.waitForFunction(() => Boolean(window.__miniDrifters));
    const upgraded = await prodPage.evaluate(() => ({
      title: document.title,
      origin: window.location.origin,
      vehicle: window.__miniDrifters.selectedVehicle(),
      handling: window.__miniDrifters.selectedHandling(),
      audio: {
        station: window.__miniDrifters.audio().station,
        musicVolume: window.__miniDrifters.audio().musicVolume,
        effectsVolume: window.__miniDrifters.audio().effectsVolume,
      },
      recordsRaw: window.localStorage.getItem('mini-drifters-records-v3'),
    }));
    assert.equal(upgraded.title, `Mini Drifters v${PKG.version}`);
    assert.equal(upgraded.vehicle, 'street');
    assert.equal(upgraded.handling, 'revised');
    assert.equal(upgraded.audio.station, 'synth-fm');
    assert.equal(upgraded.audio.musicVolume, 55);
    assert.equal(upgraded.audio.effectsVolume, 85);
    assert.ok(upgraded.recordsRaw.includes('24680'));
    await closeTracked(prodApp);
    record('deck_r2_prototype_save_compatibility', { fromTitle: r2Origin.title, toTitle: upgraded.title, preserved: upgraded });
  } else {
    report.checks.deck_r2_prototype_save_compatibility = {
      status: 'SKIPPED',
      reason: `DECK-R2 harness not present at ${R2_PROTOTYPE_EXE}`,
    };
    console.log('SKIP  deck_r2_prototype_save_compatibility (DECK-R2 harness absent)');
  }

  // 12. Equivalent Browser Edition performance comparison (Windows host)
  const srv = await startLocalServer({ port: 0 });
  const browserProfileDir = join(TEMP_ROOT, 'browser-bench-profile');
  let browserStartupMs = null;
  let browserPacing = null;
  let browserTitleMem = null;
  let browserDrivingMem = null;
  const measureMemoryByCmdToken = (token) => {
    try {
      const ps = `
        $procs = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*${token}*' }
        $sum = ($procs | Measure-Object WorkingSetSize -Sum).Sum
        "$($procs.Count)|$sum"
      `;
      const out = execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { encoding: 'utf8' }).trim();
      const [c, b] = out.split('|');
      return { processCount: Number(c), workingSetMB: Number((Number(b) / (1024 * 1024)).toFixed(1)) };
    } catch {
      return { processCount: null, workingSetMB: null };
    }
  };
  try {
    const bStart = performance.now();
    const ctx = await chromium.launchPersistentContext(browserProfileDir, {
      headless: false,
      viewport: { width: 1280, height: 800 },
      args: ['--window-size=1280,800', '--autoplay-policy=no-user-gesture-required'],
    });
    const bPage = ctx.pages()[0] || await ctx.newPage();
    await bPage.goto(srv.url, { waitUntil: 'domcontentloaded' });
    await bPage.waitForFunction(() => Boolean(window.__miniDrifters && document.getElementById('tracks-open')));
    browserStartupMs = Number((performance.now() - bStart).toFixed(0));
    await bPage.waitForTimeout(400);
    browserTitleMem = measureMemoryByCmdToken('browser-bench-profile');
    await bPage.click('#tracks-open');
    await bPage.click('#start');
    await bPage.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
    await bPage.keyboard.down('ArrowUp');
    await bPage.waitForTimeout(500);
    browserDrivingMem = measureMemoryByCmdToken('browser-bench-profile');
    browserPacing = await measureFramePacing(bPage, 150);
    await bPage.keyboard.up('ArrowUp');
    await ctx.close();
  } finally {
    await srv.stop();
  }

  const buildSummary = JSON.parse(readFileSync(join(DIST_ROOT, 'build-summary.json'), 'utf8'));
  const linuxBuild = buildSummary.results.find((r) => r.target === 'linux-x64');
  report.performance = {
    linuxX64Package: linuxBuild ? {
      compressedBytes: linuxBuild.tarBytes,
      compressedMiB: Number((linuxBuild.tarBytes / (1024 * 1024)).toFixed(2)),
      unpackedBytes: linuxBuild.unpackedBytes,
      unpackedMiB: Number((linuxBuild.unpackedBytes / (1024 * 1024)).toFixed(2)),
      gamePayloadBytes: buildSummary.totalBytes,
      gamePayloadMiB: Number((buildSummary.totalBytes / (1024 * 1024)).toFixed(2)),
    } : null,
    electronWindowsHost: {
      coldStartupMs,
      titleMemory: titleMem,
      drivingMemory: drivingMem,
      framePacing: electronPacing,
    },
    browserChromiumWindowsHost: {
      coldStartupMs: browserStartupMs,
      titleMemory: browserTitleMem,
      drivingMemory: browserDrivingMem,
      framePacing: browserPacing,
    },
  };
  record('performance_comparison_captured', report.performance);

  await checkLifecycle({ launchTracked, closeTracked, exe: ELECTRON_EXE, tempRoot: TEMP_ROOT,
    evidence: EVIDENCE_DIR, env: CLEAN_ENV, record });

  writeFileSync(join(EVIDENCE_DIR, 'standalone-electron-qualify.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log('\nALL STANDALONE ELECTRON QUALIFICATION CHECKS PASSED');
} catch (error) {
  report.failure = error.stack;
  writeFileSync(join(EVIDENCE_DIR, 'standalone-electron-qualify.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  throw error;
} finally {
  for (const inst of [...openApps]) {
    await closeTracked(inst);
  }
  try {
    rmSync(TEMP_ROOT, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {
    // Ignore transient Windows file lock on temp profile cleanup
  }
}
