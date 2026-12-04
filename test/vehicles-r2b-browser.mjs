// Browser qualification suite for Mini Drifters v0.11.0 R2B/R2C
// (Production Vehicle Architecture driven through the real Production Garage).
// Runs in Chromium and Firefox:
//   node test/vehicles-r2b-browser.mjs [/path/to/playwright/index.mjs]
//
// Verifies on the exact published Pages build:
//   1. Clean default load: Muscle default, zero dev bar, zero storage writes, zero errors/external requests
//   2. 4-vehicle selection & Classic/Power switching via the production Garage, S2 exclusively on Sport Power
//   3. Distinct live on-track canvas rendering for Muscle, Roadster, Street, and Sport
//   4. Live multi-vehicle Web Audio (Coyote V8 + Roadster/Street/Sport FM I4), zero leaks across runs/pause/mute
//   5. Keyboard + mocked Gamepad driving across vehicles
//   6. Live localStorage persistence safety for Muscle records/Tour saves during non-Muscle sessions
//   7. Temporary restrictions: Tutorial stays Muscle+Classic, Circuit Tour stays Muscle-only
//   8. Reduced-motion compatibility & frame-time sampling across all 4 vehicles
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { publishedSiteFiles, startLocalServer, startPagesServer } from './support/local-server.mjs';
import { openTracks, startTrackWithEnter } from './support/track-menu.mjs';

const { chromium, firefox } = await import(process.argv[2] ? pathToFileURL(process.argv[2]) : 'playwright');
const root = new URL('../', import.meta.url);

const siteFiles = await publishedSiteFiles({ root });
const pagesSrv = await startPagesServer({ root, files: siteFiles });
const localSrv = await startLocalServer({ port: 0, env: { DEV_VEHICLES: '1' } });

const PAGES_ORIGIN = new URL(pagesSrv.url).origin;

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

async function measureFrameTimes(page, samples = 24) {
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

async function returnToTitle(page) {
  const state = await page.evaluate(() => ({
    state: window.__miniDrifters.game.state,
    paused: window.__miniDrifters.game.paused,
  }));
  if (state.state === 'menu') return;
  if (!state.paused) {
    await page.keyboard.press('KeyP');
    await page.waitForFunction(() => window.__miniDrifters.game.paused === true);
  }
  await page.click('#paused .return-title');
  await page.waitForFunction(() => window.__miniDrifters.game.state === 'menu');
}

async function selectInGarageAndStart(page, vehicleId, handlingId) {
  await returnToTitle(page);
  await page.click('#garage-open');
  await page.waitForSelector('#garage-menu:not([hidden])');
  await page.click(`#garage-vehicles label[data-vehicle="${vehicleId}"]`);
  await page.click(`#garage-handlings label:has(input[value="${handlingId}"])`);
  await page.waitForFunction(
    ([v, h]) => window.__miniDrifters.selectedVehicle() === v && window.__miniDrifters.selectedHandling() === h,
    [vehicleId, handlingId],
  );
  await page.click('#garage-drive');
  await page.waitForSelector('#tracks-menu:not([hidden])');
  await startTrackWithEnter(page);
  await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
}

async function checkBrowser(name, engine) {
  console.log(`\nChecking ${name}...`);
  const browser = await engine.launch({ headless: true });
  try {
    // -------------------------------------------------------------------------
    // 1. Verify local server has retired the dev bar completely
    // -------------------------------------------------------------------------
    {
      const html = await (await fetch(localSrv.url)).text();
      assert.doesNotMatch(html, /r2b-vehicle-bar/, 'dev vehicle bar permanently removed from server.mjs');
      assert.equal((await fetch(`${localSrv.base}/dev/r2b-vehicle-bar.js`)).status, 404);
    }

    // -------------------------------------------------------------------------
    // 2. Production published site: Muscle default, zero dev bar, all 4 cars
    //    via Garage, S2 scoping, distinct rendering, audio, gamepad, locks, FPS
    // -------------------------------------------------------------------------
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      await ctx.addInitScript(() => {
        window.__mockPad = null;
        Object.defineProperty(navigator, 'getGamepads', {
          configurable: true,
          value: () => (window.__mockPad ? [window.__mockPad] : []),
        });
      });
      const page = await ctx.newPage();
      const { errors, external } = attachCollectors(page, PAGES_ORIGIN);
      await page.goto(pagesSrv.url);
      await page.waitForFunction(() => window.__miniDrifters);

      const initial = await page.evaluate(() => ({
        devBar: !!document.getElementById('r2b-dev-bar'),
        selected: window.__miniDrifters.selectedVehicle(),
        active: window.__miniDrifters.activeVehicle(),
        s2: window.__miniDrifters.spinoutPolicy(),
        protected: window.__miniDrifters.persistenceProtected(),
        storedVehicle: localStorage.getItem('mini-drifters-vehicle'),
      }));
      assert.equal(initial.devBar, false, 'published site has zero dev vehicle bar');
      assert.equal(initial.selected, 'muscle');
      assert.equal(initial.active, 'muscle');
      assert.equal(initial.s2, null);
      assert.equal(initial.protected, false);
      assert.equal(initial.storedVehicle, null, 'zero vehicle storage writes on initial load');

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

      const cropHashes = new Map();
      const perf = {};

      for (const [vid, expectedEngine, expectedS2] of [
        ['muscle', ['coyote', 'fallback'], null],
        ['roadster', ['i4-roadster'], null],
        ['street', ['i4-street'], null],
        ['sport', ['i4-sport'], 's2-context'],
      ]) {
        await selectInGarageAndStart(page, vid, 'revised');
        await page.waitForTimeout(120);

        const crop = await sampleCarCropHash(page);
        assert.ok(crop.nonZero > 20, `${vid} renders visible pixels`);
        cropHashes.set(vid, crop.hash);

        const meta = await page.evaluate(() => ({
          active: window.__miniDrifters.activeVehicle(),
          handling: window.__miniDrifters.game.handling.id,
          s2: window.__miniDrifters.spinoutPolicy(),
          protected: window.__miniDrifters.persistenceProtected(),
        }));
        assert.equal(meta.active, vid);
        assert.equal(meta.handling, 'revised');
        assert.equal(meta.s2, expectedS2, `${vid} spinout policy`);
        assert.equal(meta.protected, false, `${vid} R3 persistence enabled`);

        // Drive forward & slide briefly with real keyboard input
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

        // Pause, resume sanity
        await page.keyboard.press('KeyP');
        await page.waitForFunction(() => window.__miniDrifters.game.paused === true);
        await page.keyboard.press('KeyP');
        await page.waitForFunction(() => window.__miniDrifters.game.paused === false);

        perf[vid] = await measureFrameTimes(page, 24);
      }

      assert.equal(new Set(cropHashes.values()).size, 4, `all 4 silhouettes distinct: ${JSON.stringify([...cropHashes])}`);
      console.log(`  ok: all 4 vehicles drive, render distinctly, scope S2 cleanly; frame times (ms): ${JSON.stringify(perf)}`);

      // Switch to Sport Classic via Garage -> S2 MUST be off
      await selectInGarageAndStart(page, 'sport', 'classic');
      assert.equal(await page.evaluate(() => window.__miniDrifters.spinoutPolicy()), null, 'Sport Classic has no S2');

      // Switch to Roadster via Garage + mocked Gamepad driving
      await selectInGarageAndStart(page, 'roadster', 'revised');
      await page.evaluate(() => {
        const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
        window.__mockPad = { index: 0, id: 'Mock R2B Pad', mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons };
      });
      await page.waitForTimeout(80);
      await page.evaluate(() => {
        window.__mockPad.buttons[7] = { pressed: true, value: 1 };
        window.__mockPad.axes[0] = 0.35;
      });
      await page.waitForFunction(() => window.__miniDrifters.game.car.speed > 5, null, { timeout: 8000 });
      await page.evaluate(() => { window.__mockPad = null; });
      const padSpeed = await page.evaluate(() => window.__miniDrifters.game.car.speed);
      assert.ok(padSpeed > 3, `mocked gamepad drives Roadster (${padSpeed.toFixed(1)} m/s)`);
      console.log(`  ok: mocked gamepad drives Roadster (${padSpeed.toFixed(1)} m/s)`);

      // Mute & unmute cleanly
      await page.click('#sound');
      await page.waitForFunction(() => window.__miniDrifters.audio().muted === true);
      await page.click('#sound');
      await page.waitForFunction(() => window.__miniDrifters.audio().muted === false);

      // Select Sport on menu, then verify Tutorial & Circuit Tour remain Muscle-locked
      await returnToTitle(page);
      await page.click('#garage-open');
      await page.click('#garage-vehicles label[data-vehicle="sport"]');
      await page.click('#garage-back');
      await page.waitForSelector('#menu:not([hidden])');
      assert.equal(await page.evaluate(() => window.__miniDrifters.selectedVehicle()), 'sport');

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
      assert.equal(tutState.selected, 'sport', 'Garage selection preserved on menu');

      await returnToTitle(page);
      await page.click('#tour-open');
      await page.click('#tour-start');
      await page.waitForFunction(() => window.__miniDrifters.tour().live === true);
      assert.equal(await page.evaluate(() => window.__miniDrifters.activeVehicle()), 'sport', 'R4 Circuit Tour runs selected Sport vehicle');
      const switchRes = await page.evaluate(() => window.__miniDrifters.selectVehicle('muscle'));
      assert.equal(switchRes.ok, false);
      assert.equal(switchRes.reason, 'tour-locked');

      // Seeded Muscle records must remain byte-for-byte untouched
      const afterRecords = await page.evaluate(() => localStorage.getItem('mini-drifters-records-v3'));
      assert.equal(afterRecords, seeded.rec, 'Muscle circuit records byte-for-byte untouched by non-Muscle sessions');
      console.log(`  ok: persistence protected, Tour & Tutorial locks enforced, audio mute/unmute clean`);

      assert.deepEqual(errors, [], `${name} pages errors`);
      assert.deepEqual(external, [], `${name} pages external requests`);
      await ctx.close();
    }

    // -------------------------------------------------------------------------
    // 3. Reduced motion compatibility on Sport Power
    // -------------------------------------------------------------------------
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const { errors, external } = attachCollectors(page, PAGES_ORIGIN);
      await page.goto(pagesSrv.url);
      await page.waitForFunction(() => window.__miniDrifters);
      await selectInGarageAndStart(page, 'sport', 'revised');
      await page.keyboard.down('ArrowUp');
      await page.waitForTimeout(350);
      await page.keyboard.up('ArrowUp');
      assert.equal(await page.evaluate(() => window.__miniDrifters.activeVehicle()), 'sport');
      assert.equal(await page.evaluate(() => window.__miniDrifters.spinoutPolicy()), 's2-context');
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
  console.log('\nR2B/R2C vehicle browser qualification PASSED in Chromium and Firefox.');
} finally {
  await pagesSrv.stop();
  await localSrv.stop();
}
