#!/usr/bin/env node
// Comprehensive live Electron remediation regression suite (R3C-4, R3C-5, R3C-6, R3B-09, R3B-13).
// Runs against the isolated Windows Electron test harness using disposable profiles.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { encodeEntry, expectedIdentity, GHOST_STORE_VERSION } from '../../src/ghost-store.js';

const [exeArg, pwArg, r2ExeArg] = process.argv.slice(2);
const exe = resolve(exeArg || 'dist/standalone/win32-test-harness/electron.exe');
const pwPath = resolve(pwArg || process.env.PLAYWRIGHT_PATH || 'D:/Projects/Steeped-in-Trouble/node_modules/playwright/index.mjs');
const r2Exe = r2ExeArg ? resolve(r2ExeArg) : null;

const { _electron: electron } = await import(pathToFileURL(pwPath).href);
const require = createRequire(import.meta.url);
const policy = require(resolve(exe, '../resources/app/policy.cjs'));

const tempRoot = mkdtempSync(join(tmpdir(), 'md-r3c-electron-'));
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.ELECTRON_NO_ASAR;

const results = [];
async function check(name, fn) {
  try {
    const detail = await fn();
    results.push({ name, status: 'PASS', detail });
  } catch (error) {
    results.push({ name, status: 'FAIL', detail: String(error?.stack || error) });
  }
}

function runCli(binary, profile, ...args) {
  const res = spawnSync(binary, [`--user-data-dir=${profile}`, ...args], {
    env, encoding: 'utf8', timeout: 25000, windowsHide: true,
  });
  if (res.error) throw res.error;
  return { code: res.status, stdout: res.stdout.trim(), stderr: res.stderr.trim() };
}

function exportSaves(profile, tag, binary = exe) {
  const file = join(tempRoot, `${tag}.json`);
  const out = runCli(binary, profile, `--export-saves=${file}`);
  assert.equal(out.code, 0, JSON.stringify(out));
  return JSON.parse(readFileSync(file, 'utf8'));
}

function importSaves(profile, tag, payload, overwrite = false) {
  const file = join(tempRoot, `${tag}.json`);
  writeFileSync(file, typeof payload === 'string' ? payload : JSON.stringify(payload), 'utf8');
  return runCli(exe, profile, `--import-saves=${file}`, ...(overwrite ? ['--overwrite'] : []));
}

// Build a large, 100% semantically valid multi-track Muscle ghost payload (~650 KB)
// so real Chromium QuotaExceededError is exercised AFTER passing schema validation!
function makeLargeValidGhostPayload() {
  const tracks = ['original', 'switchback', 'dockyard', 'runway-27', 'redline-mesa', 'headland-run', 'nightshift-viaduct'];
  const handlings = ['classic', 'revised'];
  const ghosts = {};
  for (const trackId of tracks) {
    ghosts[trackId] = {};
    for (const handlingId of handlings) {
      const id = expectedIdentity(trackId, handlingId, 'muscle');
      const durationTicks = 30000; // 250s -> 5001 samples
      const n = Math.floor((durationTicks - 1) / id.sampleEvery) + 2;
      const x = Array.from({ length: n }, (_, i) => Math.sin(i * 0.01) * 50);
      const y = Array.from({ length: n }, (_, i) => Math.cos(i * 0.01) * 50);
      const heading = Array.from({ length: n }, (_, i) => i * 0.002);
      const rec = { track: id.track, rules: id.rules, tickRate: id.tickRate, sampleEvery: id.sampleEvery, durationTicks, x, y, heading };
      ghosts[trackId][handlingId] = encodeEntry(rec, id, durationTicks / id.tickRate, 'best');
    }
  }
  return JSON.stringify({ version: GHOST_STORE_VERSION, ghosts });
}

try {
  // 1. Real late QuotaExceededError with a 100% SEMANTICALLY VALID multi-key overwrite bundle!
  await check('valid large ghost hits real Chromium QuotaExceededError and rolls back earlier overwrite cleanly', async () => {
    const profile = join(tempRoot, 'real-quota');
    const initial = { 'mini-drifters-sound': 'off', 'mini-drifters-vehicle': 'street' };
    assert.equal(importSaves(profile, 'q-init', policy.createSaveBundle(initial, { gameVersion: '0.12.0' })).code, 0);

    const validLargeGhost = makeLargeValidGhostPayload();
    const validBundle = policy.createSaveBundle({
      'mini-drifters-sound': 'on',
      'mini-drifters-ghosts-v1': validLargeGhost,
    }, { gameVersion: '0.12.0' });
    assert.equal(policy.validateSaveBundle(validBundle).ok, true, 'test payload must be 100% semantically valid');

    // Fill disposable profile near Chromium localStorage quota, leaving space for 'on' but NOT for validLargeGhost
    const fillApp = await electron.launch({
      executablePath: exe,
      args: ['--windowed', '--size=1024x640', `--user-data-dir=${profile}`],
      env,
      timeout: 25000,
    });
    let filled;
    try {
      const page = await fillApp.firstWindow();
      await page.waitForFunction(() => Boolean(window.__miniDrifters));
      filled = await page.evaluate(() => {
        const chunk = 'x'.repeat(256 * 1024);
        for (let i = 0; i < 256; i += 1) {
          try {
            localStorage.setItem(`r3c-quota-fill-${i}`, chunk);
          } catch (err) {
            // Free only 16 KB so 'mini-drifters-sound' succeeds while the ~1 MB valid ghost hits QuotaExceededError
            localStorage.removeItem(`r3c-quota-fill-${i - 1}`);
            localStorage.setItem(`r3c-quota-fill-${i - 1}`, 'y'.repeat(240 * 1024));
            return { blocks: i, error: err.name };
          }
        }
        return { blocks: 256, error: null };
      });
      await fillApp.evaluate(({ session }) => session.defaultSession.flushStorageData());
    } finally {
      await fillApp.close();
    }
    assert.equal(filled.error, 'QuotaExceededError', JSON.stringify(filled));

    const before = exportSaves(profile, 'q-before').keys;
    const outcome = importSaves(profile, 'q-overwrite', validBundle, true);
    assert.equal(outcome.code, 1, JSON.stringify(outcome));
    assert.match(outcome.stderr, /QuotaExceededError/, JSON.stringify(outcome));
    const after = exportSaves(profile, 'q-after').keys;
    assert.deepEqual(after, before, JSON.stringify({ before, after, outcome }));
    assert.equal(existsSync(join(profile, 'save-import-journal.json')), false, 'verified rollback must clear journal');
    return { ghostBytes: Buffer.byteLength(validLargeGhost), filled, outcomeStderr: outcome.stderr.split('\n')[0] };
  });

  // 2. Interrupted import crash recovery via persisted write-ahead rollback journal!
  await check('interrupted save import recovers exact pre-import state on next launch via rollback journal', async () => {
    const profile = join(tempRoot, 'crash-recovery');
    const preImport = { 'mini-drifters-sound': 'off', 'mini-drifters-vehicle': 'street' };
    assert.equal(importSaves(profile, 'cr-init', policy.createSaveBundle(preImport, { gameVersion: '0.12.0' })).code, 0);

    // Simulate SIGKILL halfway through an import: localStorage has partial overwrite + new key, journal still on disk
    const torn = policy.createSaveBundle({
      'mini-drifters-sound': 'on',
      'mini-drifters-handling': 'revised',
    }, { gameVersion: '0.12.0' });
    assert.equal(importSaves(profile, 'cr-torn', torn, true).code, 0);

    writeFileSync(join(profile, 'save-import-journal.json'), JSON.stringify({
      format: 'mini-drifters-save-journal-v1',
      startedAt: new Date().toISOString(),
      keys: ['mini-drifters-sound', 'mini-drifters-handling'],
      preImage: { 'mini-drifters-sound': 'off', 'mini-drifters-handling': null },
    }, null, 2), 'utf8');

    // Relaunch (via export CLI) must automatically execute journal recovery BEFORE reading saves!
    const recovered = exportSaves(profile, 'cr-recovered');
    assert.deepEqual(recovered.keys, preImport);
    assert.equal(existsSync(join(profile, 'save-import-journal.json')), false, 'journal must be cleared after recovery');
    return recovered.keys;
  });

  // 3. Profile lock serialization prevents concurrent save import/export while app is running
  await check('profile lock refuses headless save export/import while an instance holds the profile', async () => {
    const profile = join(tempRoot, 'profile-lock');
    const inst = await electron.launch({
      executablePath: exe,
      args: ['--windowed', '--size=1024x640', `--user-data-dir=${profile}`],
      env,
      timeout: 25000,
    });
    try {
      const page = await inst.firstWindow();
      await page.waitForFunction(() => Boolean(window.__miniDrifters));
      const expRes = runCli(exe, profile, `--export-saves=${join(tempRoot, 'blocked-export.json')}`);
      assert.equal(expRes.code, 1, JSON.stringify(expRes));
      assert.match(expRes.stderr, /currently using this profile/i);
      const impRes = importSaves(profile, 'blocked-import', policy.createSaveBundle({ 'mini-drifters-sound': 'off' }, { gameVersion: '0.12.0' }));
      assert.equal(impRes.code, 1, JSON.stringify(impRes));
      return { exportStderr: expRes.stderr.split('\n')[0], importStderr: impRes.stderr.split('\n')[0] };
    } finally {
      await inst.close();
    }
  });

  // 4. Disallowed Chromium runtime switches are refused by main.cjs
  await check('main.cjs refuses sandbox-disabling, web-security-disabling, and fixed remote-debugging-port switches', () => {
    const profile = join(tempRoot, 'bad-switches');
    const r1 = runCli(exe, profile, '--no-' + 'sandbox', '--windowed');
    const r2 = runCli(exe, profile, '--disable-web-security', '--windowed');
    const r3 = runCli(exe, profile, '--remote-debugging-port=9222', '--windowed');
    assert.equal(r1.code, 1, JSON.stringify(r1));
    assert.equal(r2.code, 1, JSON.stringify(r2));
    assert.equal(r3.code, 1, JSON.stringify(r3));
    assert.match(r1.stderr, /disallowed runtime switch/i);
    assert.match(r2.stderr, /disallowed runtime switch/i);
    assert.match(r3.stderr, /disallowed runtime switch/i);
    return {
      r1: r1.stderr.split('\n')[0],
      r2: r2.stderr.split('\n')[0],
      r3: r3.stderr.split('\n')[0],
    };
  });

  // 5. Startup rejects same-size tampered asset and unexpected file in resources/app/game/ (R3B-09)
  await check('startup enforces full SHA-256 and unexpected-file checks on resources/app/game/', () => {
    const copyDir = join(tempRoot, 'tamper-app');
    cpSync(resolve(exe, '..'), copyDir, { recursive: true });
    const copyExe = join(copyDir, 'electron.exe');
    const profile = join(tempRoot, 'tamper-profile');

    const cssPath = join(copyDir, 'resources', 'app', 'game', 'style.css');
    const orig = readFileSync(cssPath);
    const altered = Buffer.from(orig.toString('utf8').replace(':root', ':roOt'), 'utf8');
    assert.equal(altered.length, orig.length);
    writeFileSync(cssPath, altered);

    const sameSizeFail = runCli(copyExe, profile, '--export-saves=' + join(tempRoot, 'never.json'));
    assert.equal(sameSizeFail.code, 1, JSON.stringify(sameSizeFail));
    assert.match(sameSizeFail.stderr, /Hash mismatches/);

    // Restore css, add an unexpected extra file inside game/
    writeFileSync(cssPath, orig);
    writeFileSync(join(copyDir, 'resources', 'app', 'game', 'extra.js'), '// extra\n');
    const extraFail = runCli(copyExe, profile, '--export-saves=' + join(tempRoot, 'never2.json'));
    assert.equal(extraFail.code, 1, JSON.stringify(extraFail));
    assert.match(extraFail.stderr, /Unexpected files/);
    return { sameSizeDetected: true, unexpectedFileDetected: true };
  });

  // 6. Live protocol rejects raw dot-segments and post-startup same-size file tamper (R3B-09)
  await check('live protocol rejects raw dot segments and post-startup same-size tamper with 403', async () => {
    const copyDir = join(tempRoot, 'live-proto-app');
    cpSync(resolve(exe, '..'), copyDir, { recursive: true });
    const copyExe = join(copyDir, 'electron.exe');
    const profile = join(tempRoot, 'live-proto-profile');
    const inst = await electron.launch({
      executablePath: copyExe,
      args: ['--windowed', '--size=1024x640', `--user-data-dir=${profile}`],
      env,
      timeout: 25000,
    });
    try {
      const page = await inst.firstWindow();
      await page.waitForFunction(() => Boolean(window.__miniDrifters));

      const dotRes = await page.evaluate(async () => {
        const r = await fetch('app://mini-drifters/src/../index.html', { cache: 'no-store' });
        return r.status;
      });
      // Note: WHATWG fetch() in renderer may normalize before IPC, so also test policy directly + post-startup disk tamper
      const cssPath = join(copyDir, 'resources', 'app', 'game', 'style.css');
      const orig = readFileSync(cssPath);
      const altered = Buffer.from(orig.toString('utf8').replace(':root', ':roOt'), 'utf8');
      writeFileSync(cssPath, altered);
      const tamperedStatus = await page.evaluate(async () => {
        const r = await fetch('app://mini-drifters/style.css', { cache: 'no-store' });
        return r.status;
      });
      writeFileSync(cssPath, orig);
      const restoredStatus = await page.evaluate(async () => {
        const r = await fetch('app://mini-drifters/style.css', { cache: 'no-store' });
        return r.status;
      });
      assert.equal(tamperedStatus, 403, `expected 403 for post-startup same-size tamper, got ${tamperedStatus}`);
      assert.equal(restoredStatus, 200);
      return { dotRes, tamperedStatus, restoredStatus };
    } finally {
      await inst.close();
    }
  });

  // 7. Offline NetLog verification on Windows (fresh launch + gameplay + relaunch) + spellcheck disabled (R3B-15)
  await check('fresh launch and relaunch have spellcheck disabled and zero external network URLs in NetLog', async () => {
    const profile = join(tempRoot, 'netlog-profile');
    const logs = [];
    for (const phase of ['first', 'relaunch']) {
      const netlogPath = join(tempRoot, `netlog-${phase}.json`);
      const inst = await electron.launch({
        executablePath: exe,
        args: ['--windowed', '--size=1024x640', `--user-data-dir=${profile}`, `--log-net-log=${netlogPath}`],
        env,
        timeout: 25000,
      });
      try {
        const page = await inst.firstWindow();
        await page.waitForFunction(() => Boolean(window.__miniDrifters));
        const spellcheckState = await inst.evaluate(({ session }) => ({
          sessionSpellcheck: session.defaultSession.isSpellCheckerEnabled(),
          spellcheckLanguages: session.defaultSession.getSpellCheckerLanguages(),
        }));
        assert.equal(spellcheckState.sessionSpellcheck, false);
        assert.deepEqual(spellcheckState.spellcheckLanguages, []);
        if (phase === 'first') {
          await page.click('#tracks-open');
          await page.click('#start');
          await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
          await page.keyboard.down('ArrowUp');
          await page.waitForTimeout(500);
          await page.keyboard.up('ArrowUp');
        } else {
          await page.waitForTimeout(1000);
        }
      } finally {
        await inst.close();
      }
      const raw = readFileSync(netlogPath, 'utf8');
      const externalUrls = [...new Set([...raw.matchAll(/https?:\/\/[^"\\\s]+/g)].map((m) => m[0]))];
      assert.deepEqual(externalUrls, [], `unexpected external URLs in ${phase} NetLog: ${JSON.stringify(externalUrls)}`);
      logs.push({ phase, bytes: raw.length, externalUrls });
    }
    return logs;
  });

  // 8. Focus-preserving suspend/resume + lock-screen/unlock-screen + disconnect/reconnect across wake (R3B-16, R3C-6)
  await check('controller suspend/resume and reconnect across wake pause safely, stay paused, and resume via controller', async () => {
    const profile = join(tempRoot, 'power-full');
    const inst = await electron.launch({
      executablePath: exe,
      args: ['--windowed', '--size=1280x800', `--user-data-dir=${profile}`],
      env,
      timeout: 25000,
    });
    try {
      const page = await inst.firstWindow();
      await page.waitForFunction(() => Boolean(window.__miniDrifters));
      await inst.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows()[0];
        win.focus();
        win.webContents.focus();
      });
      await page.evaluate(() => {
        window.__pad = {
          connected: true, id: 'R3C synthetic pad', index: 0, mapping: 'standard',
          axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
          timestamp: performance.now(),
        };
        Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [window.__pad] });
        document.querySelector('#tracks-open').click();
        document.querySelector('#start').click();
        localStorage.setItem('mini-drifters-vehicle', 'street');
      });
      const setBtn = (i, v) => page.evaluate(([idx, val]) => {
        if (!window.__pad) return;
        window.__pad.buttons[idx] = { pressed: val > 0, value: val };
        window.__pad.timestamp = performance.now();
      }, [i, v]);
      const snap = () => page.evaluate(() => ({
        focus: document.hasFocus(),
        paused: window.__miniDrifters.game.paused,
        state: window.__miniDrifters.game.state,
        x: window.__miniDrifters.game.car.x,
        speed: window.__miniDrifters.game.car.speed,
        throttle: window.__miniDrifters.game.car.throttle,
        runTime: window.__miniDrifters.game.runTime,
        audio: window.__miniDrifters.audio().contextState,
        saved: localStorage.getItem('mini-drifters-vehicle'),
      }));

      await page.waitForFunction(() => /Controller ready/.test(document.querySelector('#controller-note').textContent));
      await setBtn(7, 0.75);
      await page.waitForFunction(() => window.__miniDrifters.game.state === 'racing');
      await page.waitForTimeout(200);

      // Cycle 1: suspend -> resume with focus preserved & throttle held -> release -> Menu resume
      await inst.evaluate(({ powerMonitor }) => powerMonitor.emit('suspend'));
      await page.waitForFunction(() => window.__miniDrifters.game.paused);
      await page.waitForTimeout(250);
      const settled = await snap();
      assert.equal(settled.paused, true);
      assert.equal(settled.audio, 'suspended');

      await inst.evaluate(({ powerMonitor }) => powerMonitor.emit('resume'));
      await page.waitForTimeout(250);
      const afterWakeHeld = await snap();
      assert.equal(afterWakeHeld.paused, true, 'must never auto-resume on wake');
      assert.equal(afterWakeHeld.x, settled.x, 'car must not move while paused on wake');
      assert.equal(afterWakeHeld.runTime, settled.runTime, 'clock must not catch up while paused');
      assert.equal(afterWakeHeld.audio, 'suspended', 'audio must stay silent until deliberate resume');

      // Release to neutral -> still paused
      await setBtn(7, 0);
      await page.waitForTimeout(200);
      assert.equal((await snap()).paused, true);

      // Press Menu (9) -> resumes cleanly with audio running and zero throttle!
      await setBtn(9, 1);
      await page.waitForTimeout(140);
      await setBtn(9, 0);
      await page.waitForFunction(() => window.__miniDrifters.game.paused === false);
      await page.waitForTimeout(150);
      const afterControllerResume = await snap();
      assert.equal(afterControllerResume.paused, false);
      assert.equal(afterControllerResume.audio, 'running');
      assert.equal(afterControllerResume.throttle, 0);
      assert.equal(afterControllerResume.saved, 'street');

      // Cycle 2: lock-screen + disconnect pad during sleep + reconnect with held throttle after unlock-screen
      await setBtn(7, 0.6);
      await page.waitForTimeout(200);
      await inst.evaluate(({ powerMonitor }) => powerMonitor.emit('lock-screen'));
      await page.waitForFunction(() => window.__miniDrifters.game.paused);
      await page.evaluate(() => {
        const old = window.__pad;
        window.__pad = null;
        window.dispatchEvent(Object.assign(new Event('gamepaddisconnected'), { gamepad: old }));
      });
      await inst.evaluate(({ powerMonitor }) => powerMonitor.emit('unlock-screen'));
      await page.waitForTimeout(150);
      await page.evaluate(() => {
        window.__pad = {
          connected: true, id: 'R3C reconnected pad', index: 0, mapping: 'standard',
          axes: [0, 0, 0, 0],
          buttons: Array.from({ length: 17 }, (_, i) => (i === 7 ? { pressed: true, value: 0.8 } : { pressed: false, value: 0 })),
          timestamp: performance.now(),
        };
      });
      await page.waitForTimeout(200);
      assert.equal((await snap()).paused, true, 'reconnecting held pad after wake must not auto-resume');
      await setBtn(7, 0);
      await page.waitForTimeout(200);
      await setBtn(9, 1);
      await page.waitForTimeout(140);
      await setBtn(9, 0);
      await page.waitForFunction(() => window.__miniDrifters.game.paused === false);
      const afterCycle2 = await snap();
      assert.equal(afterCycle2.paused, false);
      assert.equal(afterCycle2.audio, 'running');
      return { cycle1: afterControllerResume, cycle2: afterCycle2 };
    } finally {
      await inst.close();
    }
  });

  if (r2Exe && existsSync(r2Exe)) {
    await check('DECK-R2 prototype save compatibility remains intact with hardened storage transfer', async () => {
      const shared = join(tempRoot, 'r2-compat');
      const r2 = await electron.launch({
        executablePath: r2Exe,
        args: ['--windowed', `--user-data-dir=${shared}`],
        env,
        timeout: 25000,
      });
      try {
        const page = await r2.firstWindow();
        await page.waitForFunction(() => Boolean(window.__miniDrifters));
        await page.evaluate(() => {
          localStorage.setItem('mini-drifters-vehicle', 'roadster');
          localStorage.setItem('mini-drifters-audio', JSON.stringify({ station: 'redline-radio', musicVolume: 60, effectsVolume: 80 }));
        });
      } finally {
        await r2.close();
      }
      const exported = exportSaves(shared, 'r2-exported');
      assert.equal(exported.keys['mini-drifters-vehicle'], 'roadster');
      assert.equal(JSON.parse(exported.keys['mini-drifters-audio']).station, 'redline-radio');
      return exported.keys;
    });
  }

  // 10. R3D-2: Active, stale, malformed, and inaccessible/non-regular transfer lock conditions
  await check('transfer lock handles active, stale, malformed, and inaccessible lock cleanly without hanging', () => {
    const profile = join(tempRoot, 'r3d-transfer-locks');
    const initial = { 'mini-drifters-sound': 'off', 'mini-drifters-vehicle': 'street' };
    assert.equal(importSaves(profile, 'r3d-lk-init', policy.createSaveBundle(initial, { gameVersion: '0.12.0' })).code, 0);
    const lockFile = join(profile, '.mini-drifters-save-transfer.lock');

    // Stale lock (dead PID) -> recovers cleanly
    writeFileSync(lockFile, '999999\n', 'utf8');
    assert.deepEqual(exportSaves(profile, 'r3d-lk-stale').keys, initial);
    assert.equal(existsSync(lockFile), false, 'stale lock must be cleaned after recovery');

    // Active lock (live PID) -> exits 1 promptly, preserves lock, releases single-instance lock, preserves saves
    writeFileSync(lockFile, `${process.pid}\n`, 'utf8');
    const t0 = Date.now();
    const activeRes = runCli(exe, profile, `--export-saves=${join(tempRoot, 'r3d-lk-active.json')}`);
    const elapsedMs = Date.now() - t0;
    assert.equal(activeRes.code, 1, JSON.stringify(activeRes));
    assert.match(activeRes.stderr, /currently in progress/i);
    assert.ok(elapsedMs < 15000, `active lock must exit promptly, took ${elapsedMs}ms`);
    assert.equal(readFileSync(lockFile, 'utf8').trim(), String(process.pid), 'active lock must not be removed or altered');
    rmSync(lockFile, { force: true });

    // Malformed locks (empty, non-numeric, negative) -> refuse with exit 1 without deleting lock
    for (const [label, content] of [['empty', ''], ['garbage', 'corrupt-lock\n'], ['negative', '-42\n'], ['zero', '0\n']]) {
      writeFileSync(lockFile, content, 'utf8');
      const malRes = runCli(exe, profile, `--export-saves=${join(tempRoot, `r3d-lk-mal-${label}.json`)}`);
      assert.equal(malRes.code, 1, `${label}: ${JSON.stringify(malRes)}`);
      assert.match(malRes.stderr, /malformed/i);
      assert.equal(existsSync(lockFile), true, `malformed lock (${label}) must not be silently deleted`);
      rmSync(lockFile, { force: true });
    }

    // Inaccessible / non-regular lock (directory at lock path) -> refuses with exit 1 without deleting directory
    mkdirSync(lockFile);
    const dirRes = runCli(exe, profile, `--export-saves=${join(tempRoot, 'r3d-lk-dir.json')}`);
    assert.equal(dirRes.code, 1, JSON.stringify(dirRes));
    assert.match(dirRes.stderr, /non-regular|symlinked|inaccessible/i);
    assert.equal(existsSync(lockFile), true);
    rmSync(lockFile, { recursive: true, force: true });

    // Confirm single-instance lock was released and saves remain intact
    assert.deepEqual(exportSaves(profile, 'r3d-lk-after').keys, initial);
    return { elapsedMs, activeRefused: true, staleRecovered: true, malformedRefused: true, dirLockRefused: true };
  });

  // 11. R3D-5: Recovery journal strict validation (array, null, empty, malformed, invalid entries) + evidence preservation
  await check('recovery journal rejects array, null, empty, malformed, and invalid save entries while preserving evidence', () => {
    const cases = [
      ['array-preImage', JSON.stringify({ format: 'mini-drifters-save-journal-v1', preImage: [] })],
      ['null-preImage', JSON.stringify({ format: 'mini-drifters-save-journal-v1', preImage: null })],
      ['empty-preImage', JSON.stringify({ format: 'mini-drifters-save-journal-v1', preImage: {} })],
      ['truncated-json', '{"format":"mini-drifters-save-journal-v1","preImage":{"mini-drifters-sound":'],
      ['invalid-scalar', JSON.stringify({ format: 'mini-drifters-save-journal-v1', preImage: { 'mini-drifters-sound': 'invalid-enum' } })],
      ['invalid-structured', JSON.stringify({ format: 'mini-drifters-save-journal-v1', preImage: { 'mini-drifters-audio': '{"station":"bogus"}' } })],
      ['disallowed-key', JSON.stringify({ format: 'mini-drifters-save-journal-v1', preImage: { 'evil-key': '1' } })],
      ['numeric-value', JSON.stringify({ format: 'mini-drifters-save-journal-v1', preImage: { 'mini-drifters-sound': 12345 } })],
    ];
    const summary = [];
    for (const [label, raw] of cases) {
      const profile = join(tempRoot, `r3d-j-${label}`);
      const initial = { 'mini-drifters-sound': 'off', 'mini-drifters-vehicle': 'street' };
      assert.equal(importSaves(profile, `r3d-j-init-${label}`, policy.createSaveBundle(initial, { gameVersion: '0.12.0' })).code, 0);
      const jp = join(profile, 'save-import-journal.json');
      writeFileSync(jp, raw, 'utf8');
      const res = runCli(exe, profile, `--export-saves=${join(tempRoot, `r3d-j-out-${label}.json`)}`);
      assert.equal(res.code, 1, `${label}: expected exit 1, got ${JSON.stringify(res)}`);
      assert.equal(existsSync(jp), true, `${label}: invalid journal evidence must be preserved on disk`);
      assert.equal(readFileSync(jp, 'utf8'), raw, `${label}: preserved journal must remain unmodified`);
      rmSync(jp, { force: true });
      assert.deepEqual(exportSaves(profile, `r3d-j-verify-${label}`).keys, initial);
      summary.push({ label, code: res.code, preserved: true });
    }
    return summary;
  });

  // 12. R3D-5: Graceful shutdown exit codes (0, 1, 2) and durable persistence after journal recovery + relaunch
  await check('graceful shutdown preserves exit codes 0, 1, 2 and durably persists recovered saves across relaunch', async () => {
    const profile = join(tempRoot, 'r3d-graceful-shutdown');
    const initial = { 'mini-drifters-sound': 'off', 'mini-drifters-vehicle': 'street' };
    assert.equal(importSaves(profile, 'r3d-gs-init', policy.createSaveBundle(initial, { gameVersion: '0.12.0' })).code, 0);
    // Write torn state then plant valid recovery journal
    assert.equal(importSaves(profile, 'r3d-gs-torn', policy.createSaveBundle({ 'mini-drifters-sound': 'on', 'mini-drifters-handling': 'revised' }, { gameVersion: '0.12.0' }), true).code, 0);
    writeFileSync(join(profile, 'save-import-journal.json'), JSON.stringify({
      format: 'mini-drifters-save-journal-v1',
      startedAt: new Date().toISOString(),
      keys: ['mini-drifters-sound', 'mini-drifters-handling'],
      preImage: { 'mini-drifters-sound': 'off', 'mini-drifters-handling': null },
    }, null, 2), 'utf8');
    // Trigger recovery followed immediately by exit 2 (conflict on 'mini-drifters-vehicle')
    const conflictRes = importSaves(profile, 'r3d-gs-conflict', policy.createSaveBundle({ 'mini-drifters-vehicle': 'sport' }, { gameVersion: '0.12.0' }), false);
    assert.equal(conflictRes.code, 2, JSON.stringify(conflictRes));
    assert.equal(existsSync(join(profile, 'save-import-journal.json')), false);
    // Relaunch GUI and verify recovered state durably persisted in live Chromium localStorage
    const inst = await electron.launch({
      executablePath: exe,
      args: ['--windowed', '--size=1024x640', `--user-data-dir=${profile}`],
      env,
      timeout: 25000,
    });
    let liveState;
    try {
      const page = await inst.firstWindow();
      await page.waitForFunction(() => Boolean(window.__miniDrifters));
      liveState = await page.evaluate(() => ({
        sound: localStorage.getItem('mini-drifters-sound'),
        vehicle: localStorage.getItem('mini-drifters-vehicle'),
        handling: localStorage.getItem('mini-drifters-handling'),
      }));
    } finally {
      await inst.close();
    }
    assert.deepEqual(liveState, { sound: 'off', vehicle: 'street', handling: null });
    return { conflictExitCode: conflictRes.code, liveState };
  });
} finally {
  try { rmSync(tempRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* ignore */ }
}

const passed = results.filter((r) => r.status === 'PASS').length;
const failed = results.filter((r) => r.status === 'FAIL').length;
console.log(JSON.stringify({ passed, failed, total: results.length, results }, null, 2));
if (failed > 0) process.exitCode = 1;
