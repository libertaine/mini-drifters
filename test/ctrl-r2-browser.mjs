// v0.13.0 CTRL-R2: presentation settings in the real page. Gameplay camera, presentation
// profile and controller presentation: defaults, Options rows by mouse, keyboard and controller,
// persistence, Restore presentation defaults, storage failures, the standalone hint's origin gate,
// input-modality drift rejection, camera changes that never touch the simulation, and fit at the
// four qualification viewports. Only Gamepad API snapshots and frame time are mocked, as in
// controller-browser.mjs; no hardware is needed.
import { startTrackWithEnter } from './support/track-menu.mjs';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium, firefox } = await import(process.argv[2] ? pathToFileURL(process.argv[2]) : 'playwright');
const root = new URL('../', import.meta.url);
const server = http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const file = path === '/mini-drifters/' ? 'index.html' : path.replace('/mini-drifters/', '');
  if (!/^(index\.html|style\.css|src\/[\w-]+\.js|(?:audio-lab\/assets|radio)\/[\w/.-]+)$/.test(file) || file.includes('..')) {
    res.writeHead(404); res.end(); return;
  }
  try {
    const data = await readFile(new URL(file, root));
    res.writeHead(200, { 'Content-Type': ({ '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' })[extname(file)] ?? 'text/plain' });
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const base = `${origin}/mini-drifters/`;

const KEY = 'mini-drifters-presentation-v1';
const GUIDANCE_KEY = 'mini-drifters-guidance-v1';
const CAMERAS = ['classic', 'moderate', 'close', 'dynamic', 'look-ahead'];
const VIEWPORTS = [[1024, 600], [1280, 720], [1280, 800], [1920, 1080]];
const RESEARCH_WORDS = /\b(?:Z[0-4]|Baseline|Legacy|Treatment|research|CTRL-R0|F2)\b/i;

function harness() {
  window.__pads = [];
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => window.__pads });
  window.requestAnimationFrame = (callback) => { window.__nextFrame = callback; return 1; };
  let now;
  window.__frames = (count = 2, dt = 1000 / 60) => {
    now ??= performance.now();
    for (let i = 0; i < count; i++) { now += dt; window.__nextFrame(now); }
  };
  window.__newPad = (index = 0) => ({ index, id: `Mock ${index}`, mapping: 'standard', connected: true,
    axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) });
}

async function openPage(browser, { storage = null, denyStorage = false, before, viewport = { width: 1366, height: 768 }, reducedMotion = 'no-preference' } = {}) {
  const context = await browser.newContext({ viewport, reducedMotion });
  const page = await context.newPage();
  const errors = [];
  const external = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (request) => { if (!request.url().startsWith(origin)) external.push(request.url()); });
  await page.addInitScript(harness);
  if (before) await page.addInitScript(before);
  if (denyStorage) {
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { configurable: true,
      get() { throw new DOMException('Denied', 'SecurityError'); } }));
  }
  if (storage) {
    await page.addInitScript((entries) => {
      if (sessionStorage.getItem('__seeded')) return;
      sessionStorage.setItem('__seeded', '1');
      for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
    }, storage);
  }
  await page.goto(base);
  await page.waitForFunction(() => window.__miniDrifters, null, { polling: 100 });
  await page.evaluate(() => window.__frames(2));
  const api = {
    context, page, errors, external,
    frames: (n = 2) => page.evaluate((count) => window.__frames(count), n),
    value: (fn, arg) => page.evaluate(fn, arg),
    presentation: () => page.evaluate(() => window.__miniDrifters.presentation()),
    stored: () => page.evaluate(() => {
      const out = {};
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); out[k] = localStorage.getItem(k); }
      return out;
    }),
    focus: () => page.evaluate(() => {
      const el = document.activeElement;
      return el?.type === 'radio' ? `${el.name}:${el.value}` : el?.id || el?.className || '';
    }),
    press: async (index) => {
      await page.evaluate((i) => { window.__pads[0].buttons[i] = { value: 1, pressed: true }; window.__frames(); }, index);
      await page.evaluate((i) => { window.__pads[0].buttons[i] = { value: 0, pressed: false }; window.__frames(); }, index);
    },
    close: async () => { await context.close(); },
  };
  return api;
}

const checked = (page, name) => page.evaluate((n) => document.querySelector(`input[name="${n}"]:checked`)?.value ?? null, name);
const labels = (page, id) => page.evaluate((i) => [...document.querySelectorAll(`#${i} label`)].map((l) => l.textContent.trim()), id);
const pickLabel = (page, id, text) => page.locator(`#${id} label`, { hasText: new RegExp(`^${text}$`) }).click();

async function openOptionsFromTitle(p) {
  await p.page.locator('#menu .options-open').click();
  await p.frames();
  assert.ok(await p.page.locator('#options').isVisible(), 'Options opens');
}

// Simulation fingerprint: everything the run's outcome depends on.
const fingerprint = (p) => p.value(() => {
  const { game } = window.__miniDrifters;
  const c = game.car;
  return JSON.stringify({ state: game.state, ticks: game.ticks, runTime: game.runTime, paused: game.paused,
    car: [c.x, c.y, c.heading, c.vx, c.vy, c.yawRate, c.steer, c.throttle, c.brake, c.speed, c.surface],
    laps: game.laps, scoring: game.scoring });
});

// One scripted drive: phases of held keys, released between phases. `between` runs after a
// phase with no key held (a pause and a camera change in the mid-run variant).
async function scriptedDrive(p, between = null) {
  const phases = [[['ArrowUp'], 90], [['ArrowUp', 'ArrowLeft'], 40], [['ArrowUp', 'Space'], 20], [['ArrowUp', 'ArrowRight'], 50], [['ArrowDown'], 30]];
  for (let i = 0; i < phases.length; i++) {
    const [keys, n] = phases[i];
    for (const k of keys) await p.page.keyboard.down(k);
    await p.frames(n);
    for (const k of keys) await p.page.keyboard.up(k);
    if (i === 1 && between) await between();
  }
  await p.frames(10);
  return fingerprint(p);
}

async function fitCheck(p, sheetSelector, label) {
  for (const [width, height] of VIEWPORTS) {
    await p.page.setViewportSize({ width, height });
    await p.frames();
    const issues = await p.page.evaluate((sel) => {
      const sheet = document.querySelector(sel);
      const out = [];
      if (!sheet || !sheet.getClientRects().length) return ['sheet not visible'];
      if (sheet.scrollHeight > sheet.clientHeight + 1) out.push(`sheet scrolls ${sheet.scrollHeight - sheet.clientHeight}px`);
      const overlay = sheet.parentElement;
      if (overlay.scrollHeight > overlay.clientHeight + 1) out.push(`overlay scrolls ${overlay.scrollHeight - overlay.clientHeight}px`);
      const parts = [...sheet.querySelectorAll('button, label, input[type="range"], h2, .radio-note, .ctrl-ref-row')];
      for (const el of parts) {
        if (!el.getClientRects().length) continue;
        const r = el.getBoundingClientRect();
        if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`off-screen: ${el.id || el.textContent.trim().slice(0, 40)}`);
      }
      const footer = document.getElementById('ctrl-footer');
      if (footer && !footer.hidden && footer.getClientRects().length) {
        const f = footer.getBoundingClientRect();
        const s = sheet.getBoundingClientRect();
        if (s.bottom > f.top + 1) out.push(`sheet bottom ${Math.round(s.bottom)} under footer top ${Math.round(f.top)}`);
      }
      return out;
    }, sheetSelector);
    assert.deepEqual(issues, [], `${label} fits ${width}x${height}`);
  }
  await p.page.setViewportSize({ width: 1366, height: 768 });
  await p.frames();
}

async function run(name, engine) {
  const steps = [];
  const ok = (message) => { steps.push(message); console.log(`${name}: ${message}`); };
  const pages = [];
  const track = (p) => { pages.push(p); return p; };
  const browser = await engine.launch({ headless: true });
  try {
    // 1. Fresh browser profile: fallback desktop defaults, nothing written at startup.
    const p = track(await openPage(browser));
    await p.frames(60);
    let s = await p.presentation();
    assert.equal(s.profile, 'auto');
    assert.equal(s.formFactor, 'desktop');
    assert.equal(s.detectionSource, 'fallback');
    assert.equal(s.camera, 'dynamic');
    assert.equal(s.cameraSource, 'fallback', 'not chosen: follows the fallback profile');
    assert.equal(s.controllerStyle, 'native-console');
    assert.equal(s.controllerStyleSource, 'fallback');
    assert.equal(s.loadStatus, 'empty');
    assert.equal(s.hint, null);
    assert.equal(s.cameraState.mode, 'dynamic', 'renderer uses the resolved camera');
    assert.equal(await p.value(() => document.body.dataset.controllerStyle), 'native-console');
    assert.equal(await p.value(() => document.body.dataset.inputDevice), 'keyboard');
    let stored = await p.stored();
    assert.equal(stored[KEY], undefined, 'defaults are never written as choices at startup');
    assert.equal(stored[GUIDANCE_KEY], undefined, 'guidance writes nothing until something changes');
    ok('fresh profile: Automatic -> fallback Desktop, Dynamic + Native Console, no startup writes');

    assert.deepEqual(await p.value(() => ({
      bridge: typeof window.miniDriftersStandalone,
      exitButtons: document.querySelectorAll('#title-exit-game, #pause-exit-game').length,
    })), { bridge: 'undefined', exitButtons: 0 });
    const browserOnly = track(await openPage(browser, {
      before: () => {
        window.miniDriftersStandalone = { requestExit() { throw new Error('HTTP stub invoked'); } };
      },
    }));
    assert.equal(await browserOnly.page.locator('#title-exit-game, #pause-exit-game').count(), 0);
    ok('browser title and Pause omit Exit Game, including with a same-named HTTP global');

    // 2. A page served over http cannot claim to be the standalone app.
    await p.value(() => {
      window.__miniDriftersPlatform = Object.freeze({ v: 1, basis: 'dmi', formFactor: 'handheld', device: 'steam-deck' });
      window.dispatchEvent(new Event('mini-drifters:platform'));
    });
    await p.frames();
    s = await p.presentation();
    assert.equal(s.formFactor, 'desktop', 'platform hint ignored outside app://mini-drifters');
    assert.equal(s.hint, null);
    assert.equal(s.camera, 'dynamic');
    ok('platform hint is origin-gated: an http page cannot switch itself to Handheld');

    // 3. Options rows: production names only, current choices checked, notes truthful.
    await openOptionsFromTitle(p);
    assert.deepEqual(await labels(p.page, 'presentation-profiles'), ['Automatic', 'Desktop', 'Handheld']);
    assert.deepEqual(await labels(p.page, 'camera-modes'), ['Classic', 'Moderate', 'Close', 'Dynamic', 'Look-Ahead']);
    assert.deepEqual(await labels(p.page, 'controller-styles'), ['Minimalist', 'Native Console', 'Adaptive Arcade']);
    assert.equal(await checked(p.page, 'presentation-profile'), 'auto');
    assert.equal(await checked(p.page, 'camera-mode'), 'dynamic');
    assert.equal(await checked(p.page, 'controller-style'), 'native-console');
    assert.equal(await p.page.locator('#profile-note').textContent(), 'Automatic: no handheld detected, so Desktop defaults.');
    assert.match(await p.page.locator('#camera-note').textContent(), /Desktop default\.$/);
    assert.match(await p.page.locator('#controller-style-note').textContent(), /Desktop default\.$/);
    const optionsText = await p.page.locator('#options').textContent();
    assert.doesNotMatch(optionsText, RESEARCH_WORDS, 'no research ids, Baseline/Legacy or research wording in Options');
    assert.match(optionsText, /Camera & Display/);
    assert.match(optionsText, /Controls & Interface/);
    ok('Options: Camera & Display and Controls & Interface rows with production names only');

    // 4. Mouse: a camera choice applies at once and is saved as a choice; nothing else is written.
    await pickLabel(p.page, 'camera-modes', 'Look-Ahead');
    await p.frames();
    s = await p.presentation();
    assert.equal(s.camera, 'look-ahead');
    assert.equal(s.cameraSource, 'saved');
    assert.equal(s.cameraState.mode, 'look-ahead');
    assert.equal(s.controllerStyleSource, 'fallback', 'choosing a camera does not pin the controller presentation');
    assert.deepEqual(JSON.parse((await p.stored())[KEY]), { version: 1, profile: 'auto', camera: 'look-ahead', controllerStyle: null });
    assert.match(await p.page.locator('#camera-note').textContent(), /Your choice\.$/);
    // Keyboard: arrow keys move within a radio group, as on any web page.
    await p.page.locator('#controller-styles input:checked').focus();
    await p.page.keyboard.press('ArrowRight');
    await p.frames();
    s = await p.presentation();
    assert.equal(s.controllerStyle, 'adaptive-arcade');
    assert.equal(s.controllerStyleSource, 'saved');
    assert.equal(await p.value(() => document.body.dataset.controllerStyle), 'adaptive-arcade');
    await p.page.keyboard.press('ArrowLeft');
    await p.page.keyboard.press('ArrowLeft');
    await p.frames();
    assert.equal((await p.presentation()).controllerStyle, 'minimalist');
    await p.page.keyboard.press('ArrowRight');
    await p.page.keyboard.press('ArrowRight');
    await p.frames();
    assert.equal((await p.presentation()).controllerStyle, 'adaptive-arcade');
    ok('mouse and keyboard choices apply immediately and are saved as explicit choices');

    // 5. Profile changes never destroy explicit choices; they only change the defaults.
    await pickLabel(p.page, 'camera-modes', 'Close');
    await pickLabel(p.page, 'presentation-profiles', 'Handheld');
    await p.frames();
    s = await p.presentation();
    assert.equal(s.profile, 'handheld');
    assert.equal(s.formFactor, 'handheld');
    assert.equal(s.camera, 'close', 'explicit camera survives the profile change');
    assert.equal(s.controllerStyle, 'adaptive-arcade', 'explicit controller presentation survives the profile change');
    assert.equal(await p.page.locator('#profile-note').textContent(), 'Handheld defaults, as chosen here.');
    const savedBefore = (await p.stored())[KEY];
    assert.deepEqual(JSON.parse(savedBefore), { version: 1, profile: 'handheld', camera: 'close', controllerStyle: 'adaptive-arcade' });
    ok('profile change keeps explicit camera and controller choices');

    // 6. Reload: everything comes back, and reading it writes nothing.
    await p.page.keyboard.press('Escape');
    await p.page.reload();
    await p.page.waitForFunction(() => window.__miniDrifters, null, { polling: 100 });
    await p.frames(30);
    s = await p.presentation();
    assert.equal(s.loadStatus, 'ok');
    assert.equal(s.lastWrite, null, 'nothing written on load');
    assert.deepEqual([s.profile, s.camera, s.controllerStyle], ['handheld', 'close', 'adaptive-arcade']);
    assert.equal(s.cameraState.mode, 'close');
    assert.equal((await p.stored())[KEY], savedBefore, 'stored record byte-identical after reload');
    ok('choices survive a reload byte-for-byte, with no write on load');

    // 7. Restore presentation defaults touches only the presentation record.
    await openOptionsFromTitle(p);
    await p.page.locator('#stations label').nth(2).click();
    await p.page.locator('#music-volume').fill('45');
    await p.page.locator('#music-volume').dispatchEvent('input');
    await p.page.locator('#music-volume').dispatchEvent('change');
    await p.frames();
    const others = Object.fromEntries(Object.entries(await p.stored()).filter(([k]) => k !== KEY));
    const audioBefore = await p.value(() => window.__miniDrifters.audio());
    await p.page.locator('#presentation-restore').click();
    await p.frames();
    s = await p.presentation();
    assert.deepEqual([s.profile, s.formFactor, s.camera, s.cameraSource, s.controllerStyle, s.controllerStyleSource],
      ['auto', 'desktop', 'dynamic', 'fallback', 'native-console', 'fallback']);
    assert.equal(s.cameraState.mode, 'dynamic');
    stored = await p.stored();
    assert.equal(stored[KEY], undefined, 'restoring defaults removes the record instead of saving defaults as choices');
    assert.deepEqual(Object.fromEntries(Object.entries(stored).filter(([k]) => k !== KEY)), others, 'no other saved data changes');
    const audioAfter = await p.value(() => window.__miniDrifters.audio());
    assert.equal(audioAfter.station, audioBefore.station);
    assert.equal(audioAfter.musicVolume, audioBefore.musicVolume);
    assert.match(await p.page.locator('#controller-style-note').textContent(), /Presentation defaults restored\.$/);
    assert.equal(await checked(p.page, 'camera-mode'), 'dynamic');
    ok('Restore presentation defaults: record removed, radio/volume and every other key untouched');

    // 8. Profile defaults with no explicit choices; Automatic again clears the record.
    await pickLabel(p.page, 'presentation-profiles', 'Handheld');
    await p.frames();
    s = await p.presentation();
    assert.deepEqual([s.camera, s.cameraSource, s.controllerStyle], ['look-ahead', 'manual', 'native-console']);
    assert.equal(s.cameraState.mode, 'look-ahead');
    assert.match(await p.page.locator('#camera-note').textContent(), /Handheld default\.$/);
    await pickLabel(p.page, 'presentation-profiles', 'Desktop');
    await p.frames();
    assert.equal((await p.presentation()).camera, 'dynamic');
    await pickLabel(p.page, 'presentation-profiles', 'Automatic');
    await p.frames();
    assert.equal((await p.stored())[KEY], undefined, 'Automatic with no other choices leaves nothing saved');
    ok('Handheld -> Look-Ahead + Native Console, Desktop -> Dynamic; Automatic leaves nothing saved');

    // 9. Controller: Options stops once per radio group; Left/Right change the camera.
    const deviceBefore = (await p.presentation()).device.device;
    assert.notEqual(deviceBefore, 'controller');
    await p.value(() => { window.__pads = [window.__newPad()]; window.__frames(30); });
    assert.equal((await p.presentation()).device.device, deviceBefore, 'connecting a controller alone does not switch modality');
    await p.press(13);
    assert.equal((await p.presentation()).device.device, 'controller', 'a deliberate press does');
    assert.equal(await p.value(() => document.body.dataset.inputDevice), 'controller');
    const seen = [];
    for (let i = 0; i < 16 && await p.focus() !== 'camera-mode:dynamic'; i++) { seen.push(await p.focus()); await p.press(13); }
    assert.equal(await p.focus(), 'camera-mode:dynamic', `controller reaches the camera row (${seen.join(' > ')})`);
    assert.equal(seen.filter((f) => f.startsWith('camera-mode:')).length, 0, 'one stop per radio group');
    await p.press(15);
    s = await p.presentation();
    assert.equal(s.camera, 'look-ahead', 'Right picks the next camera');
    assert.equal(s.cameraState.mode, 'look-ahead');
    await p.press(14);
    assert.equal((await p.presentation()).camera, 'dynamic');
    assert.ok(await p.page.locator('#camera-modes input:checked').evaluate((el) => {
      const label = el.closest('label');
      const style = getComputedStyle(label);
      return style.outlineStyle !== 'none' || style.boxShadow !== 'none' || getComputedStyle(el).outlineStyle !== 'none';
    }), 'focused camera choice is visibly marked');
    await p.press(1);
    assert.equal(await p.page.locator('#options').isVisible(), false, 'B backs out of Options');
    assert.equal(await p.page.locator('#menu').isVisible(), true);
    ok('controller: drift-free connect, one stop per group, Left/Right change the camera, B goes back');

    // 10. Controller layout reference from Options and Pause; Back returns focus.
    await openOptionsFromTitle(p);
    await p.page.locator('#options-controls').focus();
    await p.page.keyboard.press('Enter');
    await p.frames();
    assert.ok(await p.page.locator('#ctrl-controls-ref').isVisible(), 'Controller layout opens from Options');
    assert.doesNotMatch(await p.page.locator('#ctrl-controls-ref').textContent(), RESEARCH_WORDS);
    await p.page.keyboard.press('Escape');
    await p.frames();
    assert.equal(await p.page.locator('#ctrl-controls-ref').isVisible(), false);
    assert.equal(await p.focus(), 'options-controls', 'focus returns to the opener');
    assert.ok(await p.page.locator('#options').isVisible(), 'Options stays open behind the reference');
    await p.page.keyboard.press('Escape');
    await p.frames();
    ok('Controller layout reference opens and closes with focus restored');

    // 11. Pause, change the camera, resume: the paused simulation never advances.
    const runPage = track(await openPage(browser));
    await startTrackWithEnter(runPage.page);
    await runPage.frames(2);
    await runPage.page.keyboard.down('ArrowUp');
    await runPage.frames(90);
    await runPage.page.keyboard.up('ArrowUp');
    await runPage.page.keyboard.press('KeyP');
    await runPage.frames();
    assert.equal(await runPage.value(() => window.__miniDrifters.game.paused), true);
    const pausedAt = await fingerprint(runPage);
    await runPage.page.locator('#paused .options-open').click();
    await runPage.frames();
    for (const cam of ['Classic', 'Close', 'Look-Ahead', 'Moderate']) {
      await pickLabel(runPage.page, 'camera-modes', cam);
      await runPage.frames(20);
    }
    assert.equal(await fingerprint(runPage), pausedAt, 'camera changes while paused advance nothing');
    assert.equal((await runPage.presentation()).cameraState.mode, 'moderate');
    await runPage.page.keyboard.press('Escape');
    await runPage.frames(20);
    assert.equal(await fingerprint(runPage), pausedAt, 'closing Options leaves the run paused and unchanged');
    await runPage.page.locator('#pause-controls').focus();
    await runPage.page.keyboard.press('Enter');
    await runPage.frames();
    assert.ok(await runPage.page.locator('#ctrl-controls-ref').isVisible(), 'Controls opens from Pause');
    await runPage.page.keyboard.press('Escape');
    await runPage.frames(10);
    assert.equal(await runPage.focus(), 'pause-controls');
    assert.equal(await fingerprint(runPage), pausedAt, 'the controls reference advances nothing');
    await runPage.page.locator('#resume').click();
    await runPage.frames(10);
    assert.ok(await runPage.value(() => window.__miniDrifters.game.ticks) > JSON.parse(pausedAt).ticks, 'resume continues the run');
    assert.equal(await runPage.value(() => window.__miniDrifters.game.state), 'racing');
    ok('camera switched four times while paused: ticks, run time, car, laps and scoring unchanged');

    // 12. Simulation parity: the same scripted drive under every camera, and with a mid-run change.
    const prints = {};
    for (const camera of CAMERAS) {
      const cp = track(await openPage(browser, { storage: { [KEY]: JSON.stringify({ version: 1, profile: 'auto', camera, controllerStyle: null }) } }));
      assert.equal((await cp.presentation()).cameraState.mode, camera);
      await startTrackWithEnter(cp.page);
      prints[camera] = await scriptedDrive(cp);
      await cp.close();
    }
    const reference = prints.classic;
    assert.equal(JSON.parse(reference).state, 'racing');
    assert.ok(JSON.parse(reference).ticks > 400, 'the drive ran');
    for (const camera of CAMERAS) assert.equal(prints[camera], reference, `${camera}: identical simulation to Classic`);
    const mid = track(await openPage(browser));
    await startTrackWithEnter(mid.page);
    const midPrint = await scriptedDrive(mid, async () => {
      await mid.page.keyboard.press('KeyP');
      await mid.frames(3);
      await mid.page.locator('#paused .options-open').click();
      await pickLabel(mid.page, 'camera-modes', 'Look-Ahead');
      await mid.frames(5);
      await mid.page.keyboard.press('Escape');
      await mid.page.locator('#resume').click();
    });
    assert.equal(midPrint, reference, 'a mid-run camera change (while paused) leaves the run identical');
    ok(`simulation parity: ${CAMERAS.length} cameras + mid-run change give one identical fingerprint (${JSON.parse(reference).ticks} ticks)`);

    // 13. Input modality: drift, neutral triggers and connection alone never switch; hysteresis holds.
    const mp = track(await openPage(browser));
    await mp.value(() => { window.__pads = [window.__newPad()]; window.__pads[0].axes = [0.2, -0.18, 0.12, 0.3]; window.__frames(90); });
    assert.equal((await mp.presentation()).device.device, 'keyboard', 'stick drift below the engage threshold is ignored');
    await mp.value(() => { window.__pads[0].buttons[6] = { value: 0.1, pressed: false }; window.__pads[0].buttons[7] = { value: 0.12, pressed: false }; window.__frames(30); });
    assert.equal((await mp.presentation()).device.device, 'keyboard', 'resting triggers are ignored');
    // A moderate push (between the 0.38 engage and 0.58 strong thresholds) must be held 50 ms.
    await mp.value(() => { window.__pads[0].axes[0] = 0.45; window.__frames(1); window.__pads[0].axes[0] = 0.2; window.__frames(1); });
    assert.equal((await mp.presentation()).device.device, 'keyboard', 'a one-frame moderate push is not sustained input');
    await mp.value(() => { window.__pads[0].axes[0] = 0.45; window.__frames(2); });
    assert.equal((await mp.presentation()).device.device, 'keyboard', 'still under the 50 ms sustain');
    await mp.value(() => { window.__frames(3); }); // 4 x 16.7 ms after the push began: past 50 ms
    assert.equal((await mp.presentation()).device.device, 'controller', 'a sustained moderate push switches to the controller');
    await mp.value(() => { window.__pads[0].axes = [0, 0, 0, 0]; window.__pads[0].buttons[6] = { value: 0, pressed: false }; window.__pads[0].buttons[7] = { value: 0, pressed: false }; window.__frames(1); });
    await mp.page.keyboard.press('ShiftLeft');
    await mp.frames(1);
    assert.equal((await mp.presentation()).device.device, 'controller', 'a key within the hysteresis window does not flip back');
    await mp.frames(30);
    await mp.page.keyboard.press('KeyA');
    await mp.frames(1);
    assert.equal((await mp.presentation()).device.device, 'keyboard', 'a deliberate key after the window switches back');
    await mp.page.mouse.move(400, 300);
    await mp.page.mouse.move(402, 301);
    await mp.frames(1);
    assert.equal((await mp.presentation()).device.device, 'keyboard', 'a tiny mouse jitter does not switch to mouse');
    ok('modality: drift, resting triggers, connect and flicks rejected; hysteresis and explicit switch hold');

    // 14. Each controller presentation keeps the same mapping: RT throttles, left stick steers.
    for (const style of ['minimalist', 'native-console', 'adaptive-arcade']) {
      const sp = track(await openPage(browser, { storage: { [KEY]: JSON.stringify({ version: 1, profile: 'auto', camera: null, controllerStyle: style }) } }));
      await sp.value(() => { window.__pads = [window.__newPad()]; window.__frames(); });
      await sp.press(0);
      await sp.press(0);
      await sp.press(0);
      await sp.frames(2);
      assert.equal(await sp.value(() => window.__miniDrifters.game.state), 'ready', `${style}: A starts the selected track`);
      await sp.value(() => { window.__pads[0].axes[0] = 0.575; window.__pads[0].buttons[7].value = 0.5; window.__frames(60); });
      assert.equal(await sp.value(() => window.__miniDrifters.game.state), 'racing', `${style}: RT starts the run`);
      assert.equal(await sp.value(() => window.__miniDrifters.game.car.throttle), 0.5, `${style}: RT is analog throttle`);
      assert.ok(await sp.value(() => window.__miniDrifters.game.car.steer) > 0.2, `${style}: left stick steers`);
      assert.equal(await sp.value(() => document.body.dataset.controllerStyle), style);
      await sp.close();
    }
    ok('Minimalist, Native Console and Adaptive Arcade share one mapping (A, RT throttle, stick steer)');

    // 15. Storage refused: the game runs, choices apply for the session and say so.
    const dp = track(await openPage(browser, { denyStorage: true }));
    s = await dp.presentation();
    assert.equal(s.loadStatus, 'unavailable');
    assert.equal(s.camera, 'dynamic');
    await openOptionsFromTitle(dp);
    await pickLabel(dp.page, 'camera-modes', 'Close');
    await dp.frames();
    s = await dp.presentation();
    assert.equal(s.camera, 'close');
    assert.equal(s.cameraState.mode, 'close');
    assert.equal(s.remembering, false);
    assert.match(await dp.page.locator('#controller-style-note').textContent(), /Not saved: storage is unavailable/);
    // Invalid record: defaults, and the record is left alone until the player chooses.
    const ip = track(await openPage(browser, { storage: { [KEY]: '{"version":1,"camera":"z4","profile":"sideways"' } }));
    s = await ip.presentation();
    assert.equal(s.loadStatus, 'invalid');
    assert.deepEqual([s.camera, s.controllerStyle], ['dynamic', 'native-console']);
    assert.equal((await ip.stored())[KEY], '{"version":1,"camera":"z4","profile":"sideways"', 'an unreadable record is not overwritten at startup');
    // Research state is ignored; v0.12.0 saves are untouched.
    const rp = track(await openPage(browser, { storage: { 'mini-drifters-ctrl-r0-state-v1': JSON.stringify({ treatment: 'treatment-c', camera: 'z1' }) } }));
    s = await rp.presentation();
    assert.deepEqual([s.camera, s.controllerStyle, s.loadStatus], ['dynamic', 'native-console', 'empty'], 'the research state key is not read');
    ok('storage refused, invalid record and research state key: defaults, no startup write, session choices flagged');

    // Restore rejects denied removals without changing the effective settings or claiming success.
    const deniedPreference = JSON.stringify({ version: 1, profile: 'handheld', camera: 'close', controllerStyle: 'minimalist' });
    const reset = track(await openPage(browser, { storage: { [KEY]: deniedPreference, 'mini-drifters-ghost-mode': 'reference' } }));
    await reset.page.addInitScript((key) => {
      const removeItem = Storage.prototype.removeItem;
      Storage.prototype.removeItem = function (name) {
        if (name === key && sessionStorage.getItem('__denyPresentationRemoval')) throw new DOMException('Denied', 'SecurityError');
        return removeItem.call(this, name);
      };
    }, KEY);
    await reset.value(() => sessionStorage.setItem('__denyPresentationRemoval', '1'));
    await reset.page.reload();
    await openOptionsFromTitle(reset);
    const resetButton = reset.page.locator('#presentation-restore');
    const resetNote = reset.page.locator('#controller-style-note');
    await resetButton.click();
    assert.match(await resetNote.textContent(), /Defaults could not be saved. Current settings kept. Try again\./);
    assert.equal(await checked(reset.page, 'camera-mode'), 'close');
    assert.equal((await reset.presentation()).camera, 'close');
    assert.equal((await reset.stored())[KEY], deniedPreference);
    await reset.page.reload();
    await openOptionsFromTitle(reset);
    assert.equal((await reset.presentation()).camera, 'close', 'the original persistent choice survives restart');
    await reset.value(() => sessionStorage.removeItem('__denyPresentationRemoval'));
    await resetButton.click();
    assert.match(await resetNote.textContent(), /Presentation defaults restored\./);
    assert.equal((await reset.stored())[KEY], undefined);
    assert.equal((await reset.stored())['mini-drifters-ghost-mode'], 'reference');
    await reset.page.reload();
    await openOptionsFromTitle(reset);
    assert.equal((await reset.presentation()).camera, 'dynamic', 'restored defaults survive restart');
    await resetButton.click();
    assert.match(await resetNote.textContent(), /Presentation defaults restored\./, 'missing preference is an idempotent restore');
    await dp.page.locator('#presentation-restore').click();
    assert.match(await dp.page.locator('#controller-style-note').textContent(), /Defaults could not be saved/);
    assert.equal((await dp.presentation()).camera, 'close', 'unavailable storage retains the session choice');
    await openOptionsFromTitle(ip);
    await ip.page.locator('#presentation-restore').click();
    assert.match(await ip.page.locator('#controller-style-note').textContent(), /Presentation defaults restored\./);
    assert.equal((await ip.stored())[KEY], undefined);
    ok('Restore handles denied, unavailable, missing and malformed storage with accurate feedback, retry and reload');

    await pickLabel(reset.page, 'camera-modes', 'Dynamic');
    await reset.page.locator('#controller-styles input:checked').focus();
    await reset.page.keyboard.press('Space');
    await pickLabel(reset.page, 'presentation-profiles', 'Handheld');
    assert.deepEqual(JSON.parse((await reset.stored())[KEY]), { version: 1, profile: 'handheld', camera: 'dynamic', controllerStyle: 'native-console' });
    assert.equal((await reset.presentation()).camera, 'dynamic');
    await reset.page.reload();
    assert.equal((await reset.presentation()).camera, 'dynamic');
    ok('activating inherited choices by mouse and keyboard pins them across profile changes and reload');

    // 16. Fit: Options, Pause and the controller reference at 1024x600 .. 1920x1080, every style.
    for (const style of ['minimalist', 'native-console', 'adaptive-arcade']) {
      const fp = track(await openPage(browser, { storage: { [KEY]: JSON.stringify({ version: 1, profile: 'auto', camera: null, controllerStyle: style }) } }));
      await fp.value(() => { window.__pads = [window.__newPad()]; window.__frames(); });
      await fp.press(13);
      await fp.press(12);
      await openOptionsFromTitle(fp);
      await fitCheck(fp, '#options .sheet', `${style} Options`);
      await fp.page.locator('#sound').click();
      assert.ok(await fp.page.locator('#options-muted').isVisible());
      await fitCheck(fp, '#options .sheet', `${style} muted Options`);
      await fp.page.locator('#options-controls').click();
      await fp.frames();
      await fitCheck(fp, '#ctrl-controls-ref .ctrl-ref-sheet', `${style} controller reference`);
      await fp.page.keyboard.press('Escape');
      await fp.page.keyboard.press('Escape');
      await startTrackWithEnter(fp.page);
      await fp.frames(2);
      await fp.page.keyboard.press('KeyP');
      await fp.frames();
      await fitCheck(fp, '#paused .sheet', `${style} Pause`);
      await fp.close();
    }
    ok('Options, controller reference and Pause fit 1024x600, 1280x720, 1280x800 and 1920x1080 in every style');

    // Keep the controller footer visible while measuring every Help layout.
    for (const style of ['minimalist', 'native-console', 'adaptive-arcade']) {
      const hp = track(await openPage(browser, { storage: { [KEY]: JSON.stringify({ version: 1, controllerStyle: style }) } }));
      const help = hp.page.locator('#help');
      const opener = hp.page.locator('#how-to-play');
      const footer = hp.page.locator('#ctrl-footer');
      await hp.value(() => { window.__pads = [window.__newPad()]; window.__frames(8); });
      for (const [index, [width, height]] of VIEWPORTS.entries()) {
        await hp.page.setViewportSize({ width, height });
        if (index === 1) {
          await opener.focus();
          await hp.page.keyboard.press('Enter');
        } else if (index === 2) {
          await opener.focus();
          await hp.press(0);
        } else {
          await opener.click();
        }
        await hp.frames();
        assert.ok(await help.isVisible(), 'How to Play opens');
        await hp.frames(30);
        await hp.press(14);
        assert.ok(await footer.isVisible(), 'controller footer is visible');
        assert.equal(await hp.value(() => document.body.dataset.inputDevice), 'controller');

        const measure = () => help.locator('.sheet').evaluate((sheet) => {
          const bounds = sheet.getBoundingClientRect();
          const overlay = sheet.parentElement;
          const footer = document.getElementById('ctrl-footer').getBoundingClientRect();
          const sound = document.getElementById('sound').getBoundingClientRect();
          const focus = document.activeElement;
          const focusStyle = getComputedStyle(focus);
          const parts = [...sheet.querySelectorAll('h2, h3, p, td, button')];
          const clipped = parts.filter((element) => {
            const rect = element.getBoundingClientRect();
            return !rect.width || !rect.height || rect.left < bounds.left || rect.right > bounds.right
              || rect.top < bounds.top || rect.bottom > bounds.bottom || rect.bottom > footer.top;
          }).map((element) => element.id || element.textContent.trim());
          return {
            clearance: footer.top - bounds.bottom,
            soundClearance: sound.left - bounds.right,
            sheetScroll: sheet.scrollHeight - sheet.clientHeight,
            overlayScroll: overlay.scrollHeight - overlay.clientHeight,
            clipped,
            focusVisible: sheet.contains(focus) && (focusStyle.outlineStyle !== 'none' || focusStyle.boxShadow !== 'none'),
          };
        });
        const check = async (font) => {
          const label = styleLabel + ' ' + width + 'x' + height + ' ' + font;
          const geometry = await measure();
          console.log(name + ': ' + label + ' ' + JSON.stringify(geometry));
          assert.ok(geometry.clearance >= (height === 600 ? 8 : 0), label + ' clears the visible footer');
          assert.ok(geometry.soundClearance >= 0, label + ' clears Sound');
          assert.equal(geometry.sheetScroll, 0, label + ' sheet does not scroll');
          assert.equal(geometry.overlayScroll, 0, label + ' overlay does not scroll');
          assert.deepEqual(geometry.clipped, [], label + ' content is visible');
          assert.ok(geometry.focusVisible, label + ' shows focus');
        };
        const styleLabel = style + ' How to Play';
        await check('default fonts');
        if (height === 600) {
          const fallback = await hp.page.addStyleTag({ content: ':root { --poster: Arial, sans-serif; --body: Verdana, sans-serif; }' });
          await hp.page.evaluate(() => document.fonts.ready);
          await check('fallback fonts');
          await fallback.evaluate((element) => element.remove());
        }
        if (index === 0) await hp.page.locator('#help-back').click();
        else if (index === 1) {
          await hp.page.locator('#help-back').focus();
          await hp.page.keyboard.press('Enter');
        } else await hp.press(1);
        await hp.frames();
        assert.ok(!(await help.isVisible()), 'Back closes How to Play');
      }
      await opener.focus();
      await hp.press(0);
      assert.equal(await hp.focus(), 'help-try');
      await hp.press(0);
      assert.ok(!(await help.isVisible()), 'Try a lesson closes How to Play');
      assert.ok(await hp.value(() => window.__miniDrifters.tutorial()), 'the lesson starts');
      await hp.close();
    }
    ok('How to Play clears the visible footer with all three presentations at all four sizes');

    // 17. Reduced motion is honoured by the camera (gentler look-ahead framing, no extra effects).
    const rm = track(await openPage(browser, { reducedMotion: 'reduce', storage: { [KEY]: JSON.stringify({ version: 1, profile: 'auto', camera: 'look-ahead', controllerStyle: null }) } }));
    await startTrackWithEnter(rm.page);
    await rm.page.keyboard.down('ArrowUp');
    await rm.frames(120);
    const rmState = (await rm.presentation()).cameraState;
    const full = track(await openPage(browser, { storage: { [KEY]: JSON.stringify({ version: 1, profile: 'auto', camera: 'look-ahead', controllerStyle: null }) } }));
    await startTrackWithEnter(full.page);
    await full.page.keyboard.down('ArrowUp');
    await full.frames(120);
    const fullState = (await full.presentation()).cameraState;
    const lead = (c) => Math.hypot(c.lookAheadX, c.lookAheadY);
    assert.ok(lead(rmState) > 0, 'reduced motion still frames ahead');
    assert.ok(lead(rmState) < lead(fullState), `reduced motion leads less (${lead(rmState).toFixed(2)} < ${lead(fullState).toFixed(2)})`);
    assert.equal(await fingerprint(rm), await fingerprint(full), 'reduced motion changes presentation only');
    ok('reduced motion: shorter look-ahead lead, identical simulation');

    // 18. A change of input device rewords the open menu without reading storage (a Tour removed
    // in another tab stays until the player acts), and a sheet that appears by itself lands a
    // controller on its first action while keyboard Tab still starts at the top (v0.12.0).
    const dv = track(await openPage(browser));
    const countReads = () => dv.value(() => {
      if (!window.__readsWrapped) {
        const get = Storage.prototype.getItem;
        Storage.prototype.getItem = function getItem(k) { window.__reads += 1; return get.call(this, k); };
        window.__readsWrapped = true;
      }
      window.__reads = 0;
    });
    const switchToPad = async () => {
      // Past the 350 ms hold that follows the click, so the push is a deliberate change of device.
      await dv.value(() => { window.__frames(30); window.__pads = [window.__newPad()]; window.__frames(3); });
      await dv.value(() => { window.__pads[0].axes[1] = 0.9; window.__frames(2); window.__pads[0].axes[1] = 0; window.__frames(2); });
    };
    const switchToKeys = async () => {
      await dv.value(() => { window.__pads = []; window.__frames(30); });
      await dv.page.keyboard.press('KeyZ'); // unbound, but a deliberate key (a lone Shift is not)
      await dv.frames(2);
    };
    for (const [opener, sheet, line, keyboardHint] of [
      ['#tour-open', '#tour-menu', '#tour-handling', / Press H to change it\.$/],
      ['#gymkhana', '#gymkhana-menu', '#gymkhana-handling', /Press H/],
    ]) {
      await dv.page.locator(opener).click();
      await dv.frames();
      assert.ok(await dv.page.locator(sheet).isVisible(), `${sheet} opens`);
      assert.match(await dv.page.locator(line).textContent(), keyboardHint, `${sheet} names H for keyboard`);
      await countReads();
      await switchToPad();
      assert.equal((await dv.presentation()).instructionDevice, 'controller');
      assert.doesNotMatch(await dv.page.locator(line).textContent(), keyboardHint, `${sheet} rewords for a controller`);
      await switchToKeys();
      assert.equal((await dv.presentation()).instructionDevice, 'keyboard');
      assert.match(await dv.page.locator(line).textContent(), keyboardHint, `${sheet} rewords back for keyboard`);
      assert.equal(await dv.value(() => window.__reads), 0, `no storage read on a change of device (${sheet})`);
      await dv.page.keyboard.press('Escape');
      await dv.frames();
    }
    await startTrackWithEnter(dv.page);
    await dv.frames(3);
    await dv.page.keyboard.press('KeyP');
    await dv.frames();
    assert.ok(await dv.page.locator('#paused').isVisible());
    assert.equal(await dv.value(() => document.activeElement === document.body), true, 'keyboard: nothing focused on the pause sheet');
    await dv.page.keyboard.press('Tab');
    assert.match(await dv.focus(), /options-open/, 'keyboard: Tab starts at the top of the pause sheet');
    await dv.page.keyboard.press('KeyP');
    await dv.frames();
    await dv.value(() => { window.__pads = [window.__newPad()]; window.__frames(3); });
    await dv.press(9);
    assert.equal((await dv.value(() => window.__miniDrifters.game.paused)), true, 'Menu pauses');
    assert.equal(await dv.focus(), 'resume', 'controller: the pause sheet lands on Resume');
    ok('a change of device rewords the Tour and challenge sheets with no storage read; pause lands a controller on Resume, keyboard Tab starts at the top');

    for (const style of ['minimalist', 'native-console', 'adaptive-arcade']) {
      const m = track(await openPage(browser, { storage: { [KEY]: JSON.stringify({ version: 1, controllerStyle: style }) } }));
      await startTrackWithEnter(m.page);
      await m.page.keyboard.down('ArrowUp');
      await m.frames(15);
      await m.page.keyboard.up('ArrowUp');
      await m.page.keyboard.press('KeyP');
      await m.page.keyboard.press('Tab');
      const options = m.page.locator('#paused .options-open');
      const pausedAt = await fingerprint(m);
      assert.match(await m.focus(), /options-open/);
      await m.value(() => { window.__pads = [window.__newPad()]; window.__frames(12); });
      // Hold A across the sheet transition; only the rising edge may act.
      await m.value(() => { window.__pads[0].buttons[0] = { value: 1, pressed: true }; window.__frames(16); });
      assert.ok(await m.page.locator('#options').isVisible(), `${style}: the first A honours keyboard focus`);
      assert.equal(await fingerprint(m), pausedAt);
      await m.value(() => { window.__pads[0].buttons[0] = { value: 0, pressed: false }; window.__frames(10); });
      await m.press(1); // B returns focus to the action that opened Options.
      assert.ok(await m.page.locator('#paused').isVisible());
      assert.match(await m.focus(), /options-open/);
      await m.press(0); // Rapid same-menu action after B.
      assert.ok(await m.page.locator('#options').isVisible());
      await m.press(1);
      await m.frames(10);
      await m.page.keyboard.press('Space');
      assert.ok(await m.page.locator('#options').isVisible(), `${style}: Space honours controller focus`);
      await m.page.keyboard.press('Escape');
      assert.equal(await fingerprint(m), pausedAt);

      // Pointer selection followed by A while the pad reconnects held. The first A must be
      // ignored until neutral, and the next must activate the visible selection.
      const box = await options.boundingBox();
      await m.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await m.page.mouse.down();
      await m.page.mouse.move(box.x - 12, box.y + box.height / 2);
      await m.page.mouse.up();
      assert.match(await m.focus(), /options-open/);
      await m.value(() => { window.__pads = []; window.__frames(10); });
      await m.value(() => {
        const pad = window.__newPad();
        pad.buttons[0] = { value: 1, pressed: true };
        window.__pads = [pad];
        window.__frames(10);
      });
      assert.ok(await m.page.locator('#paused').isVisible());
      await m.value(() => { window.__pads[0].buttons[0] = { value: 0, pressed: false }; window.__frames(2); });
      await m.press(0);
      assert.ok(await m.page.locator('#options').isVisible());
      assert.equal(await fingerprint(m), pausedAt);
      await m.press(1);
      await m.page.locator('#resume').focus();
      await m.press(0);
      assert.equal(await m.value(() => window.__miniDrifters.game.paused), false);
      await m.press(9);
      await m.page.locator('#restart').focus();
      await m.press(0);
      assert.equal(await m.value(() => window.__miniDrifters.game.state), 'ready');
      await m.press(9);
      await m.page.locator('#paused .return-title').focus();
      await m.press(0);
      assert.ok(await m.page.locator('#menu').isVisible());
      await m.close();
    }
    ok('mixed-device Pause actions, held and repeated A, reconnect gating, restart and title in all three styles');

    for (const q of pages) {
      assert.deepEqual(q.errors, [], 'no page errors');
      assert.deepEqual(q.external, [], 'no external requests');
    }
    ok('no page errors and zero external requests across every page');
    return { name, ok: true, steps };
  } catch (error) {
    for (const q of pages) if (q.errors.length) console.error(`${name} page errors:`, q.errors);
    return { name, ok: false, steps, error: error.stack };
  } finally {
    for (const q of pages) await q.close().catch(() => {});
    await browser.close();
  }
}

const results = [];
const only = process.env.CTRL_R2_ENGINE;
for (const [name, engine] of [['chromium', chromium], ['firefox', firefox]]) {
  if (only && only !== name) continue;
  results.push(await run(name, engine));
}
server.close();
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.name}: ${r.steps.length} checks${r.ok ? '' : `\n${r.error}`}`);
if (results.some((r) => !r.ok)) process.exit(1);
console.log('CTRL-R2 browser checks passed.');
