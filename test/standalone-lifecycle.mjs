import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function controlClockAndPad() {
  window.requestAnimationFrame = (callback) => { window.__nextFrame = callback; return 1; };
  let now;
  window.__frames = (count = 2, dt = 1000 / 60) => {
    now ??= performance.now();
    for (let i = 0; i < count; i++) window.__nextFrame(now += dt);
  };
  window.__newPad = () => ({
    index: 0, id: 'Lifecycle gamepad', connected: true, mapping: 'standard',
    axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
  });
  window.__pads = [window.__newPad()];
  Object.defineProperty(navigator, 'getGamepads', { value: () => window.__pads });
  window.__hold = (index, value = 1) => {
    window.__pads[0].buttons[index] = { value, pressed: Boolean(value) };
    window.__frames();
  };
}

async function expectExit(app, action, signal = null) {
  const child = app.process();
  const exited = once(child, 'exit', { signal: AbortSignal.timeout(15000) });
  const [[code, exitSignal]] = await Promise.all([exited, action()]);
  if (signal) {
    assert.ok(code !== 0 || exitSignal, 'forced termination should be observable as abnormal');
  } else {
    assert.deepEqual([code, exitSignal], [0, null]);
    assert.ok(app.windows().every((window) => window.isClosed()), 'renderer windows closed');
  }
  assert.throws(() => process.kill(child.pid, 0), { code: 'ESRCH' });
}

const readStored = (page, key) => page.evaluate((name) => localStorage.getItem(name), key);
const focus = (page) => page.evaluate(() => document.activeElement.id);
const frames = (page) => page.evaluate(() => window.__frames());
const hold = (page, index, value = 1) => page.evaluate(({ index, value }) => window.__hold(index, value), { index, value });
async function pad(page, index) {
  await hold(page, index);
  await hold(page, index, 0);
}

async function verifyFit(page, scope, ids) {
  const result = await page.evaluate(({ scope, ids }) => {
    const shell = document.querySelector(scope);
    const prompt = document.querySelector('#ctrl-footer');
    const boundary = prompt && !prompt.hidden ? prompt.getBoundingClientRect().top : innerHeight;
    return [...ids.map((id) => document.getElementById(id)), shell].map((el) => {
      const bounds = el.getBoundingClientRect();
      const x = bounds.x + bounds.width / 2;
      const y = bounds.y + bounds.height / 2;
      return { id: el.id, bounds: bounds.toJSON(), boundary, hit: document.elementFromPoint(x, y)?.id, fits: bounds.width > 0 && bounds.height > 0 && bounds.top >= 0
        && bounds.left >= -1 && bounds.right <= innerWidth + 1 && bounds.bottom <= boundary + 1
        && (el === shell || el.contains(document.elementFromPoint(x, y))) };
    });
  }, { scope, ids });
  assert.ok(result.every(({ fits }) => fits), JSON.stringify(result));
}

export async function checkLifecycle({ launchTracked, closeTracked, exe, tempRoot, evidence, env, record }) {
  const profile = join(tempRoot, 'profile-ctrl-r3');
  const presentKey = 'mini-drifters-presentation-v1';
  const tourKey = 'mini-drifters-tour-v1';
  const recordsKey = 'mini-drifters-records-v3';
  const open = async () => {
    const app = await launchTracked({
      executablePath: exe,
      args: ['--windowed', '--size=1280x800', '--user-data-dir=' + profile],
    });
    const page = await app.firstWindow();
    await page.waitForFunction(() => window.__miniDrifters, null, { polling: 50 });
    await page.addInitScript(controlClockAndPad);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__miniDrifters && document.hasFocus(), null, { polling: 50 });
    await frames(page);
    return { app, page };
  };

  const first = await open();
  let { app, page } = first;
  const ipcKeys = await page.evaluate(() => Object.keys(window.miniDriftersStandalone ?? {}));
  assert.deepEqual(ipcKeys, ['requestExit']);
  await app.evaluate(async ({ BrowserWindow }) => {
    const window = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true } });
    try {
      await window.loadURL('about:blank');
      if (await window.webContents.executeJavaScript('typeof window.miniDriftersStandalone') !== 'undefined') {
        throw new Error('Exit capability escaped the gameplay window');
      }
    } finally {
      window.destroy();
    }
  });
  record('exit_bridge_gameplay_window_only', { exposed: ipcKeys });

  await page.locator('#sound').click();
  const sizes = [[1024, 600], [1280, 720], [1280, 800], [1920, 1080]];
  const styles = ['minimalist', 'native-console', 'adaptive-arcade'];
  for (const style of styles) {
    await page.locator('#menu .options-open').click();
    await page.locator('label:has(input[name="controller-style"][value="' + style + '"])').click();
    await page.locator('#options-close').click();
    await page.locator('#title-exit-game').focus();
    await page.keyboard.press('Shift+Tab');
    assert.ok(await page.evaluate(() => document.activeElement.matches('#menu .options-open')));
    await page.keyboard.press('Tab');
    assert.equal(await focus(page), 'title-exit-game');
    for (const [width, height] of sizes) {
      await page.evaluate(({ width, height }) => {
        window.__sizeSettled = innerWidth === width && innerHeight === height;
        if (!window.__sizeSettled) {
          window.addEventListener('resize', function checkSize() {
            if (innerWidth !== width || innerHeight !== height) return;
            window.removeEventListener('resize', checkSize);
            window.__sizeSettled = true;
          });
        }
      }, { width, height });
      await app.evaluate(({ BrowserWindow }, { width, height }) => {
        BrowserWindow.getAllWindows()[0].setContentSize(width, height);
      }, { width, height });
      // innerWidth can update before the resize listener has refit the title.
      await page.waitForFunction(() => window.__sizeSettled, null, { polling: 50 });
      await verifyFit(page, '.title-menu', ['title-exit-game']);
      await page.locator('#menu .options-open').click();
      assert.equal(await page.evaluate(() => window.__miniDrifters.audio().muted), true);
      await verifyFit(page, '#options .sheet', ['options-close']);
      await page.locator('#options-close').click();
      await page.locator('#title-exit-game').click();
      assert.equal(await focus(page), 'ctrl-confirm-cancel');
      await verifyFit(page, '.ctrl-confirm-sheet', ['ctrl-confirm-cancel', 'ctrl-confirm-accept']);
      if (height === 600) await page.screenshot({ path: join(evidence, 'exit-title-' + style + '.png') });
      await page.locator('#ctrl-confirm-cancel').click();
      assert.equal(await focus(page), 'title-exit-game');
      await page.locator('#tracks-open').click();
      await page.locator('#start').click();
      await page.keyboard.press('p');
      await verifyFit(page, '#paused .sheet', ['pause-exit-game']);
      await page.locator('#pause-exit-game').focus();
      await page.keyboard.press('Shift+Tab');
      assert.equal(await focus(page), 'restart');
      await page.keyboard.press('Tab');
      assert.equal(await focus(page), 'pause-exit-game');
      await page.keyboard.press('Space');
      assert.equal(await focus(page), 'ctrl-confirm-cancel');
      await page.keyboard.press('Tab');
      assert.equal(await focus(page), 'ctrl-confirm-accept');
      await page.keyboard.press('Tab');
      assert.equal(await focus(page), 'ctrl-confirm-cancel');
      await page.keyboard.press('Escape');
      assert.equal(await focus(page), 'pause-exit-game');
      assert.equal(await page.evaluate(() => window.__miniDrifters.game.paused), true);
      if (height === 600) await page.screenshot({ path: join(evidence, 'exit-pause-' + style + '.png') });
      await page.locator('#paused .return-title').click();
    }
  }
  record('exit_layout_and_keyboard_mouse_cancel', { sizes, styles, combinations: styles.length * sizes.length });

  await page.locator('#menu .options-open').focus();
  await frames(page);
  await pad(page, 13);
  assert.equal(await focus(page), 'title-exit-game', 'Exit Game follows Options in the title action order');
  await hold(page, 0);
  assert.equal(await focus(page), 'ctrl-confirm-cancel');
  await page.evaluate(() => window.__frames(120));
  assert.equal(await page.locator('#ctrl-confirm-modal').isVisible(), true, 'held A remains in dialog');
  await hold(page, 0, 0);
  await pad(page, 15);
  assert.equal(await focus(page), 'ctrl-confirm-accept');
  await page.evaluate(() => {
    window.__pads = [];
    window.__frames();
    const pad = window.__newPad();
    pad.buttons[0] = { value: 1, pressed: true };
    window.__pads = [pad];
    window.__frames(60);
  });
  assert.equal(await page.locator('#ctrl-confirm-modal').isVisible(), true, 'reconnected held A cannot accept');
  await hold(page, 0, 0);
  await pad(page, 1);
  assert.equal(await focus(page), 'title-exit-game', 'B restores opener');
  await page.locator('#title-exit-game').focus();
  await page.keyboard.down('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.down('Enter');
  assert.equal(await page.locator('#ctrl-confirm-modal').isVisible(), true, 'repeated Enter cannot accept');
  await page.keyboard.up('Enter');
  await page.keyboard.press('Escape');
  record('exit_held_buttons_and_reconnect', { heldA: true, heldEnter: true, back: true });

  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1024, 600));
  // Use real gameplay events for a finished record and ghost before quitting from Title.
  const driver = readFileSync(new URL('./support/drivers.mjs', import.meta.url), 'utf8')
    .replace(/^import .*;\r?$/gm, '').replaceAll('export function', 'function');
  await page.locator('#tracks-open').click();
  await page.locator('#start').click();
  const settled = await page.evaluate('(async () => {\n'
    + "const { TUNING } = await import('/src/tuning.js');\n"
    + "const { projectOnTrack } = await import('/src/track.js');\n" + driver
    + '\nconst { game, input } = window.__miniDrifters;\n'
    + 'const steer = driftDriver();\n'
    + "for (let i = 0; i < 6000 && game.state !== 'finished'; i++) {\n"
    + '  Object.assign(input, steer(game)); window.__frames(1, 1000 / 15);\n'
    + '}\nreturn { state: game.state, score: game.results?.score, laps: game.laps.completed };\n})()');
  assert.ok(settled.state === 'finished' && settled.laps === 3 && settled.score > 0, JSON.stringify(settled));
  const storedRun = await readStored(page, recordsKey);
  assert.ok(storedRun.includes(String(settled.score)));
  const ghost = await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.includes('ghost')));
  assert.ok(ghost.some(([, value]) => value.length > 100), 'completed ghost recorded');
  await page.locator('#results .return-title').click();
  const lockProbe = spawnSync(exe, ['--user-data-dir=' + profile, '--export-saves=' + join(tempRoot, 'locked.json')],
    { env, encoding: 'utf8', timeout: 15000 });
  assert.equal(lockProbe.status, 1);
  assert.match(lockProbe.stderr, /currently using this profile/i);
  await page.locator('#menu .options-open').click();
  await page.locator('label:has(input[name="camera-mode"][value="close"])').click();
  await page.locator('#options-close').click();
  const explicit = await readStored(page, presentKey);
  assert.ok(explicit.includes('close') && explicit.includes('adaptive-arcade'));
  await page.locator('#title-exit-game').click();
  await page.keyboard.press('Tab');
  await frames(page);
  await expectExit(app, () => hold(page, 0).catch((error) => {
    if (!page.isClosed()) throw error;
  }));

  ({ app, page } = await open());
  assert.equal(await readStored(page, recordsKey), storedRun);
  assert.equal(await readStored(page, presentKey), explicit);
  assert.deepEqual(await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.includes('ghost'))), ghost);
  record('exit_title_process_lock_scored_run_and_relaunch', { settled, ghostEntries: ghost.length });

  // A Tour marker is already durable once driving starts. The next Continue applies the
  // normal abandoned-round rule, while quit itself leaves the stored checkpoint alone.
  await page.locator('#tour-open').click();
  await page.locator('#tour-start').click();
  await page.locator('#tour-drive').click();
  await page.keyboard.down('ArrowUp');
  await page.evaluate(() => window.__frames(40));
  const full = await page.evaluate(() => window.__miniDrifters.game.ticks);
  await page.evaluate(() => window.__frames(1, 3000));
  assert.deepEqual(await page.evaluate(() => [window.__miniDrifters.game.paused, window.__miniDrifters.game.ticks,
    window.__miniDrifters.input.up]), [true, full, false]);
  await page.keyboard.up('ArrowUp');
  await page.locator('#resume').click();
  await app.evaluate(({ powerMonitor }) => powerMonitor.emit('suspend'));
  await page.waitForFunction(() => window.__miniDrifters.game.paused, null, { polling: 50 });
  const suspendedTick = await page.evaluate(() => window.__miniDrifters.game.ticks);
  await hold(page, 9);
  await page.evaluate(() => {
    window.__woke = false;
    window.addEventListener('focus', () => { window.__woke = true; }, { once: true });
  });
  await app.evaluate(({ powerMonitor }) => powerMonitor.emit('resume'));
  await page.waitForFunction(() => window.__woke, null, { polling: 50 });
  await hold(page, 9);
  assert.deepEqual(await page.evaluate(() => [window.__miniDrifters.game.paused, window.__miniDrifters.game.ticks]),
    [true, suspendedTick]);
  await hold(page, 9, 0);
  await pad(page, 9);
  assert.equal(await page.evaluate(() => window.__miniDrifters.game.paused), false, 'intentional resume after neutral');
  await page.keyboard.press('p');
  await page.locator('#pause-exit-game').click();
  assert.match(await page.locator('#ctrl-confirm-body').textContent(), /restart.*DNF/);
  const checkpoint = await readStored(page, tourKey);
  const before = await page.evaluate(() => window.__miniDrifters.tour().state);
  assert.ok(checkpoint && before.restartsLeft > 0);
  await expectExit(app, () => page.locator('#ctrl-confirm-accept').click());

  ({ app, page } = await open());
  assert.equal(await readStored(page, tourKey), checkpoint, 'quit issued no Tour mutation');
  await page.locator('#tour-open').click();
  await page.locator('#tour-resume').click();
  const resumed = await page.evaluate(() => window.__miniDrifters.tour().state);
  assert.equal(resumed.restartsLeft, before.restartsLeft - 1);
  assert.deepEqual(resumed.results, before.results);
  const afterResume = await readStored(page, tourKey);
  await page.locator('#tour-round-leave').click();
  await page.locator('#tour-back').click();
  await page.locator('#title-exit-game').click();
  await expectExit(app, () => app.evaluate(({ BrowserWindow }) => {
    setImmediate(() => BrowserWindow.getAllWindows()[0].close());
  }));
  record('exit_pause_tour_checkpoint_discontinuity_suspend_and_external_close', { before: before.restartsLeft,
    after: resumed.restartsLeft, suspendedTick });

  ({ app, page } = await open());
  assert.equal(await readStored(page, tourKey), afterResume);
  await page.locator('#menu .options-open').click();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Qualification denied write', 'QuotaExceededError'); };
  });
  await page.locator('label:has(input[name="camera-mode"][value="classic"])').click();
  assert.equal(await readStored(page, presentKey), explicit, 'denied attempt preserves the last committed preference');
  await page.locator('#options-close').click();
  await page.locator('#title-exit-game').click();
  await expectExit(app, () => page.locator('#ctrl-confirm-accept').click());
  ({ app, page } = await open());
  assert.equal(await readStored(page, presentKey), explicit);
  assert.equal(await readStored(page, recordsKey), storedRun);
  const pid = app.process().pid;
  await expectExit(app, () => {
    const terminated = spawnSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { encoding: 'utf8', timeout: 15000 });
    assert.equal(terminated.status, 0, terminated.stderr || terminated.stdout);
  }, 'forced');
  ({ app, page } = await open());
  assert.equal(await readStored(page, presentKey), explicit);
  assert.equal(await readStored(page, recordsKey), storedRun);
  assert.equal(await readStored(page, tourKey), afterResume);
  await closeTracked(app);
  record('exit_storage_failure_and_forced_termination_preserve_prior_commit', { failedWrite: true, pid });
}
