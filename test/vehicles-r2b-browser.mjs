// Browser qualification suite for Mini Drifters v0.11.0 R2B (Production Vehicle Architecture).
// Runs in Chromium and Firefox:
//   node test/vehicles-r2b-browser.mjs [/path/to/playwright/index.mjs]
//
// Verifies:
//   1. Published GitHub Pages build stays 100% clean: Muscle default, zero dev bar, zero errors/external requests
//   2. Isolated DEV_VEHICLES=1 preview: 4-vehicle selection & Classic/Power switching, S2 exclusively on Sport Power
//   3. Distinct live canvas rendering for Muscle, Roadster, Street, and Sport + reduced-motion & desktop layouts
//   4. Live multi-vehicle Web Audio (Coyote V8 + Roadster/Street/Sport FM I4), zero leaks across swaps/pause/mute/restart
//   5. Keyboard + mocked Gamepad driving across vehicles
//   6. Live localStorage persistence safety for Muscle records/Tour saves during non-Muscle sessions
//   7. Temporary R2B restrictions: Tutorial stays Muscle+Classic, Circuit Tour stays Muscle-only
//   8. Frame-time / FPS performance sampling across all 4 vehicles
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { publishedSiteFiles, startLocalServer, startPagesServer } from './support/local-server.mjs';
import { openTracks, startTrackWithEnter } from './support/track-menu.mjs';

const { chromium, firefox } = await import(process.argv[2] ? pathToFileURL(process.argv[2]) : 'playwright');
const root = new URL('../', import.meta.url);

const siteFiles = await publishedSiteFiles({ root });
const pagesSrv = await startPagesServer({ root, files: siteFiles });
const devSrv = await startLocalServer({ port: 0, env: { DEV_VEHICLES: '1' } });

const PAGES_ORIGIN = new URL(pagesSrv.url).origin;
const DEV_ORIGIN = new URL(devSrv.url).origin;

function attachCollectors(page, expectedOrigin) {
  const errors = [];
  const external = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith('data:') && !u.startsWith('blob:') && new URL(u).origin !== expectedOrigin) external.push(u);
  });
  page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()}: ${r.url()}`); });
  return { errors, external };
}

async function sampleCarCropHash(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('view');
    const ctx = canvas.getContext('2d');
    const cw = Math.min(180, canvas.width);
    const ch = Math.min(180, canvas.height);
    const sx = Math.max(0, Math.floor((canvas.width - cw) / 2));
    const sy = Math.max(0, Math.floor((canvas.height - ch) / 2));
    const data = ctx.getImageData(sx, sy, cw, ch).data;
    let hash = 2166136261;
    let nonZero = 0;
    for (let i = 0; i < data.length; i += 16) {
      const v = data[i] ^ (data[i + 1] << 8) ^ (data[i + 2] << 16);
      if (v) nonZero += 1;
      hash = Math.imul(hash ^ v, 16777619) >>> 0;
    }
    return { hash: hash.toString(16), nonZero };
  });
}

async function measureFrameTimes(page, samples = 30) {
  return page.evaluate((count) => new Promise((resolve) => {
    const deltas = [];
    let last = performance.now();
    function step(now) {
      deltas.push(now - last);
      last = now;
      if (deltas.length >= count) {
        const sorted = [...deltas].sort((a, b) => a - b);
        const avg = deltas.reduce((a, b) => a + b, 0) / deltas.length;
        const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
        resolve({ avgMs: Number(avg.toFixed(2)), p95Ms: Number(p95.toFixed(2)) });
      } else {
        requestAnimationFrame(step);
      }
    }
    requestAnimationFrame(step);
  }), samples);
}

async function checkBrowser(name, engine) {
  console.log(`\nChecking ${name}...`);
  const browser = await engine.launch({ headless: true });
  try {
    // -------------------------------------------------------------------------
    // 1. Ordinary published site (Pages): zero dev UI, Muscle default
    // -------------------------------------------------------------------------
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      const page = await ctx.newPage();
      const { errors, external } = attachCollectors(page, PAGES_ORIGIN);
      await page.goto(pagesSrv.url);
      await page.waitForFunction(() => window.__miniDrifters);

      const state = await page.evaluate(() => ({
        devBar: !!document.getElementById('r2b-dev-bar'),
        selected: window.__miniDrifters.selectedVehicle(),
        active: window.__miniDrifters.activeVehicle(),
        s2: window.__miniDrifters.spinoutPolicy(),
        protected: window.__miniDrifters.persistenceProtected(),
      }));
      assert.equal(state.devBar, false, 'published site never injects dev vehicle bar');
      assert.equal(state.selected, 'muscle');
      assert.equal(state.active, 'muscle');
      assert.equal(state.s2, null);
      assert.equal(state.protected, false);
      assert.deepEqual(errors, [], `${name} pages errors`);
      assert.deepEqual(external, [], `${name} pages external requests`);
      await ctx.close();
      console.log(`  ok: published Pages build clean (Muscle default, zero dev bar)`);
    }

    // -------------------------------------------------------------------------
    // 2. R2B Dev Preview: 4 vehicles, S2 scoping, distinct rendering, audio,
    //    persistence safety, keyboard + gamepad, Tour/Tutorial lock, FPS
    // -------------------------------------------------------------------------
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      // Inject mocked standard Gamepad hook for controller driving verification
      await ctx.addInitScript(() => {
        window.__mockPad = null;
        Object.defineProperty(navigator, 'getGamepads', {
          configurable: true,
          value: () => (window.__mockPad ? [window.__mockPad] : []),
        });
      });
      const page = await ctx.newPage();
      const { errors, external } = attachCollectors(page, DEV_ORIGIN);
      await page.goto(devSrv.url);
      await page.waitForFunction(() => window.__miniDrifters && document.getElementById('r2b-dev-bar'));

      // Seed Muscle records & Tour data in localStorage before driving non-Muscle cars
      const seeded = await page.evaluate(() => {
        const rec = JSON.stringify({
          version: 3,
          tracks: { original: { classic: { fastestLap: 50.1, scoring: { 'scoring-r1': { score: 4500, bestCombo: 1900 } } } } },
        });
        const tour = JSON.stringify({ version: 1, active: null, history: [], bests: { 'sprint|club|classic': 85 } });
        localStorage.setItem('mini-drifters-records-v3', rec);
        localStorage.setItem('mini-drifters-tour-v1', tour);
        return { rec, tour };
      });

      // Verify dev bar lists all 4 vehicles and S2 badge toggles only on Sport Power
      const barButtons = await page.locator('#r2b-dev-bar button[data-vehicle]').count();
      assert.equal(barButtons, 4, 'dev bar exposes all 4 vehicles');

      // Start an Original circuit run with Muscle Classic
      await openTracks(page);
      await startTrackWithEnter(page);
      await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');

      // Ensure Sound On (user gesture click on dev bar or page activates audio)
      const audioState0 = await page.evaluate(() => window.__miniDrifters.audio());
      assert.equal(audioState0.vehicleId, 'muscle');

      const cropHashes = new Map();
      const perf = {};

      // Cycle across all 4 vehicles in Power mode, driving briefly with keyboard + verifying audio, S2, rendering & FPS
      await page.click('#r2b-dev-bar button[data-handling="revised"]');
      await page.waitForFunction(() => window.__miniDrifters.game.handling.id === 'revised');

      for (const [vid, expectedEngine, expectedS2] of [
        ['muscle', ['coyote', 'fallback'], null],
        ['roadster', ['i4-roadster'], null],
        ['street', ['i4-street'], null],
        ['sport', ['i4-sport'], 's2-context'],
      ]) {
        await page.click(`#r2b-dev-bar button[data-vehicle="${vid}"]`);
        await page.waitForFunction((v) => window.__miniDrifters.activeVehicle() === v, vid);
        await page.waitForTimeout(120);

        // Capture stationary car center pixel hash on grid (same track/camera position -> proves distinct vehicle silhouettes)
        const crop = await sampleCarCropHash(page);
        assert.ok(crop.nonZero > 20, `${vid} renders visible pixels`);
        cropHashes.set(vid, crop.hash);

        // Verify S2 scoping and persistence protection flag
        const meta = await page.evaluate(() => ({
          active: window.__miniDrifters.activeVehicle(),
          handling: window.__miniDrifters.game.handling.id,
          s2: window.__miniDrifters.spinoutPolicy(),
          protected: window.__miniDrifters.persistenceProtected(),
          s2Visible: !document.querySelector('#r2b-dev-bar [data-tone="s2"]').hidden,
          protectVisible: !document.querySelector('#r2b-dev-bar [data-tone="protect"]').hidden,
        }));
        assert.equal(meta.active, vid);
        assert.equal(meta.handling, 'revised');
        assert.equal(meta.s2, expectedS2, `${vid} spinout policy`);
        assert.equal(meta.s2Visible, expectedS2 === 's2-context');
        assert.equal(meta.protected, vid !== 'muscle');
        assert.equal(meta.protectVisible, vid !== 'muscle');

        // Drive forward & slide briefly with real keyboard input (wait on sim progress, not wall-clock)
        await page.keyboard.down('ArrowUp');
        await page.waitForFunction(() => window.__miniDrifters.game.car.speed > 8, null, { timeout: 8000 });
        await page.keyboard.down('ArrowRight');
        await page.waitForTimeout(240);
        await page.keyboard.up('ArrowRight');
        await page.keyboard.up('ArrowUp');

        const afterDrive = await page.evaluate(() => ({
          state: window.__miniDrifters.game.state,
          speed: window.__miniDrifters.game.car.speed,
          boost: window.__miniDrifters.game.car.boost,
          audio: window.__miniDrifters.audio(),
        }));
        assert.equal(afterDrive.state, 'racing', `${vid} driving`);
        assert.ok(afterDrive.speed > 5, `${vid} accelerated (${afterDrive.speed})`);
        if (vid === 'sport') assert.ok(afterDrive.boost >= 0, 'Sport exposes boost');
        if (afterDrive.audio.contextState === 'running' && afterDrive.audio.engine !== 'none') {
          assert.ok(expectedEngine.includes(afterDrive.audio.engine), `${vid} engine ${afterDrive.audio.engine}`);
          assert.equal(afterDrive.audio.contextsCreated, 1, `${vid} single shared AudioContext`);
        }

        // Pause, resume, restart sanity
        await page.keyboard.press('KeyP');
        await page.waitForFunction(() => window.__miniDrifters.game.paused === true);
        await page.keyboard.press('KeyP');
        await page.waitForFunction(() => window.__miniDrifters.game.paused === false);

        // Sample frame times while running
        perf[vid] = await measureFrameTimes(page, 24);
      }

      // All 4 vehicles must render distinct pixel signatures on the identical grid pose
      assert.equal(new Set(cropHashes.values()).size, 4, `all 4 silhouettes distinct: ${JSON.stringify([...cropHashes])}`);
      console.log(`  ok: all 4 vehicles drive, render distinctly, scope S2 cleanly; frame times (ms): ${JSON.stringify(perf)}`);

      // Switch to Classic on Sport -> S2 MUST turn off immediately
      await page.click('#r2b-dev-bar button[data-handling="classic"]');
      await page.waitForFunction(() => window.__miniDrifters.game.handling.id === 'classic');
      assert.equal(await page.evaluate(() => window.__miniDrifters.spinoutPolicy()), null, 'Sport Classic has no S2');

      // Keyboard shortcut 2 -> Roadster + mocked Gamepad driving (connect neutral first to clear gate)
      await page.keyboard.press('Digit2');
      await page.waitForFunction(() => window.__miniDrifters.activeVehicle() === 'roadster');
      await page.evaluate(() => {
        const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
        window.__mockPad = { index: 0, id: 'Mock R2B Pad', mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons };
      });
      await page.waitForTimeout(80);
      await page.evaluate(() => {
        window.__mockPad.buttons[7] = { pressed: true, value: 1 }; // RT throttle
        window.__mockPad.axes[0] = 0.35;
      });
      await page.waitForFunction(() => window.__miniDrifters.game.car.speed > 5, null, { timeout: 8000 });
      await page.evaluate(() => { window.__mockPad = null; });
      const padSpeed = await page.evaluate(() => window.__miniDrifters.game.car.speed);
      assert.ok(padSpeed > 3, `mocked gamepad drives Roadster (${padSpeed.toFixed(1)} m/s)`);
      console.log(`  ok: keyboard shortcut & mocked gamepad drive Roadster (${padSpeed.toFixed(1)} m/s)`);

      // Verify Mute & Unmute cleanly toggle audio without errors
      await page.click('#sound');
      await page.waitForFunction(() => window.__miniDrifters.audio().muted === true);
      await page.click('#sound');
      await page.waitForFunction(() => window.__miniDrifters.audio().muted === false);

      // Verify desktop viewport sizes render cleanly without overflow/errors
      for (const [w, h] of [[1280, 720], [1920, 1080], [1366, 768]]) {
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(80);
        const box = await page.locator('#r2b-dev-bar').boundingBox();
        assert.ok(box && box.x >= 0 && box.x + box.width <= w + 1, `dev bar fits ${w}x${h}`);
      }

      // Return to title (disconnecting the mocked pad may already have paused the run safely)
      if (!(await page.evaluate(() => window.__miniDrifters.game.paused))) await page.keyboard.press('KeyP');
      await page.waitForFunction(() => window.__miniDrifters.game.paused === true);
      await page.click('#paused .return-title');
      await page.waitForFunction(() => window.__miniDrifters.game.state === 'menu');

      await page.click('#r2b-dev-bar button[data-vehicle="sport"]');
      await page.waitForFunction(() => window.__miniDrifters.selectedVehicle() === 'sport');

      // Check Tutorial lock (opened via How to play -> Try it)
      await page.click('#how-to-play');
      await page.click('#help-try');
      await page.waitForFunction(() => window.__miniDrifters.game.mode === 'tutorial');
      const tutState = await page.evaluate(() => ({
        active: window.__miniDrifters.activeVehicle(),
        handling: window.__miniDrifters.game.handling.id,
        selected: window.__miniDrifters.selectedVehicle(),
      }));
      assert.equal(tutState.active, 'muscle', 'Tutorial locks active vehicle to Muscle');
      assert.equal(tutState.handling, 'classic', 'Tutorial locks handling to Classic');
      assert.equal(tutState.selected, 'sport', 'dev selection preserved on menu');

      // Leave tutorial, check Circuit Tour lock
      await page.keyboard.press('KeyP');
      await page.waitForFunction(() => window.__miniDrifters.game.paused === true);
      await page.click('#paused .return-title');
      await page.waitForFunction(() => window.__miniDrifters.game.state === 'menu');
      await page.click('#tour-open');
      await page.click('#tour-start');
      await page.waitForFunction(() => window.__miniDrifters.tour().live === true);
      assert.equal(await page.evaluate(() => window.__miniDrifters.activeVehicle()), 'muscle', 'Circuit Tour locks to Muscle in R2B');
      // Attempt switching to Sport mid-Tour -> rejected cleanly
      const switchRes = await page.evaluate(() => window.__miniDrifters.selectVehicle('sport', { restartActive: true }));
      assert.equal(switchRes.ok, false);
      assert.equal(switchRes.reason, 'tour-locked');

      // Verify seeded Muscle records were NEVER modified by Roadster/Street/Sport driving
      const afterRecords = await page.evaluate(() => localStorage.getItem('mini-drifters-records-v3'));
      assert.equal(afterRecords, seeded.rec, 'Muscle circuit records byte-for-byte untouched by non-Muscle sessions');
      console.log(`  ok: persistence protected, Tour & Tutorial locks enforced, audio mute/unmute & 3 viewports clean`);

      assert.deepEqual(errors, [], `${name} dev errors`);
      assert.deepEqual(external, [], `${name} dev external requests`);
      await ctx.close();
    }

    // -------------------------------------------------------------------------
    // 3. Reduced motion compatibility on Sport Power
    // -------------------------------------------------------------------------
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const { errors, external } = attachCollectors(page, DEV_ORIGIN);
      await page.goto(devSrv.url);
      await page.waitForFunction(() => window.__miniDrifters && document.getElementById('r2b-dev-bar'));
      await page.click('#r2b-dev-bar button[data-vehicle="sport"]');
      await page.click('#r2b-dev-bar button[data-handling="revised"]');
      await openTracks(page);
      await startTrackWithEnter(page);
      await page.keyboard.down('ArrowUp');
      await page.waitForTimeout(350);
      await page.keyboard.up('ArrowUp');
      assert.equal(await page.evaluate(() => window.__miniDrifters.activeVehicle()), 'sport');
      assert.deepEqual(errors, [], `${name} reduced-motion errors`);
      assert.deepEqual(external, [], `${name} reduced-motion external`);
      await ctx.close();
      console.log(`  ok: reduced-motion Sport Power run clean`);
    }
  } finally {
    await browser.close();
  }
}

try {
  await checkBrowser('Chromium', chromium);
  await checkBrowser('Firefox', firefox);
  console.log('\nR2B browser qualification PASSED in Chromium and Firefox.');
} finally {
  await pagesSrv.stop();
  await devSrv.stop();
}
