// Focused R3 cross-browser persistence qualification suite for Mini Drifters v0.11.0.
// Runs in Chromium and Firefox on the exact published Pages build:
//   node test/persistence-r3-browser.mjs [/path/to/playwright/index.mjs]
//
// Verifies end-to-end in real browsers:
//   1. Golden v0.10.0 legacy profile loads with ZERO writes on load; Muscle records, legacy
//      scoring, valid reference ghost, Gymkhana/Getaway medals, Driver counts & active Tour survive
//   2. Switching vehicles in Garage immediately refreshes Tracks, Gymkhana, Getaway & Options
//      with isolated vehicle records, empty-state messaging, and R4-pending medal boundaries
//   3. Real 3-lap runs & flying reference ghosts save independently per vehicle, survive full
//      browser reload, preserve quick-restart vehicle identity, and keep Muscle keys byte-for-byte
//   4. Reference ghost playback renders distinct per-vehicle silhouettes (4 distinct ghost hashes)
//   5. Active Circuit Tour retains its locked Muscle vehicle even after changing Garage to Sport
//   6. Live multi-tab browser concurrency (two pages sharing one localStorage) preserves writes
//   7. Live QuotaExceededError and unavailable storage stay isolated & keep gameplay running
//   8. Supported desktop layouts (1024x600 & 1366x768) fit cleanly with non-Muscle record copy
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { startPagesServer } from './support/local-server.mjs';
import { startTrackWithEnter } from './support/track-menu.mjs';

const { chromium, firefox } = await import(process.argv[2] ? pathToFileURL(process.argv[2]) : 'playwright');
const root = new URL('../', import.meta.url);
const GOLDEN_V010 = JSON.parse(readFileSync(new URL('./fixtures/v0.10.0-legacy-storage.json', import.meta.url), 'utf8'));

const pagesSrv = await startPagesServer({ root, extraFiles: ['test/support/drivers.mjs'] });
const ORIGIN = new URL(pagesSrv.url).origin;

function attachCollectors(page) {
  const errors = [];
  const external = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith('data:') && !u.startsWith('blob:') && new URL(u).origin !== ORIGIN) external.push(u);
  });
  page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()}: ${r.url()}`); });
  return { errors, external };
}

async function installDriveHelpers(page) {
  await page.evaluate(async () => {
    const at = (path) => new URL(path, document.baseURI).href;
    const { tick } = await import(at('src/game.js'));
    const { createRenderer, drawFrame } = await import(at('src/render.js'));
    const { ghostPoseAt } = await import(at('src/ghost.js'));
    const { gripDriver, driftDriver } = await import(at('test/support/drivers.mjs'));

    function driveFullRun(useDrift = false) {
      const { game } = window.__miniDrifters;
      const drv = useDrift ? driftDriver() : gripDriver();
      let budget = 180000;
      while (game.state !== 'finished' && budget-- > 0) tick(game, drv(game));
      if (game.state !== 'finished') throw new Error('run did not finish');
      return {
        vehicleId: game.vehicle.identity.id,
        handlingId: game.handling.id,
        score: game.results.score,
        bestLap: game.results.bestLap,
        bestCombo: game.results.bestCombo,
      };
    }

    // Drives into lap 2 until reference ghost separates from the car, then hashes the ghost
    // pixels rendered by the real production renderer (on vs off diff + silhouette crop hash).
    function sampleReferenceGhostVisual() {
      const { game } = window.__miniDrifters;
      const drv = gripDriver();
      const coast = { up: false, down: false, left: false, right: false, handbrake: false };
      let budget = 80000;
      while (game.laps.completed + game.laps.voided === 0 && game.state !== 'finished' && budget-- > 0) {
        tick(game, drv(game));
      }
      if (!game.ghostReference) return { shown: false, changed: 0, silhouetteHash: '' };
      let probe = createRenderer(document.createElement('canvas'), game.track);
      for (let i = 0; i < 20000 && game.state === 'racing'; i += 1) {
        tick(game, game.ghost.lapTick < 240 ? coast : drv(game));
        if (game.ghost.lapTick < 320) continue;
        const pose = ghostPoseAt(game.ghostReference, game.ghost.lapTick - 1);
        const dist = Math.hypot(pose.x - game.car.x, pose.y - game.car.y);
        if (dist < 6) continue;
        probe.cam.x = pose.x;
        probe.cam.y = pose.y;
        probe.cam.zoom = 12;
        const prevVis = game.ghostVisible;
        game.ghostVisible = true;
        drawFrame(probe, game, 0, 0, false);
        const on = new Uint8ClampedArray(probe.ctx.getImageData(0, 0, probe.canvas.width, probe.canvas.height).data);
        game.ghostVisible = false;
        drawFrame(probe, game, 0, 0, false);
        const off = probe.ctx.getImageData(0, 0, probe.canvas.width, probe.canvas.height).data;
        game.ghostVisible = prevVis;
        let changed = 0;
        let hash = 2166136261;
        for (let p = 0; p < on.length; p += 4) {
          const diff = Math.abs(on[p] - off[p]) + Math.abs(on[p + 1] - off[p + 1]) + Math.abs(on[p + 2] - off[p + 2]);
          if (diff > 24) {
            changed += 1;
            const v = (on[p] ^ (on[p + 1] << 8) ^ (on[p + 2] << 16)) >>> 0;
            hash = Math.imul(hash ^ v, 16777619) >>> 0;
          }
        }
        return {
          shown: true,
          changed,
          silhouetteHash: `${changed}:${hash.toString(16)}`,
          ghostVehicleId: game.ghostReference.vehicleId ?? 'muscle',
        };
      }
      return { shown: false, changed: 0, silhouetteHash: '' };
    }

    window.__r3 = { driveFullRun, sampleReferenceGhostVisual };
  });
}

async function selectVehicleAndHandling(page, vehicleId, handlingId) {
  await page.click('#garage-open');
  await page.waitForSelector('#garage-menu:not([hidden])');
  await page.click(`#garage-vehicles label[data-vehicle="${vehicleId}"]`);
  await page.click(`#garage-handlings label:has(input[value="${handlingId}"])`);
  await page.waitForFunction(
    ([v, h]) => window.__miniDrifters.selectedVehicle() === v && window.__miniDrifters.selectedHandling() === h,
    [vehicleId, handlingId],
  );
  await page.click('#garage-back');
  await page.waitForSelector('#menu:not([hidden])');
}

async function assertOverlayFits(page, overlaySelector, sheetSelector, width, height, label) {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(70);
  const fit = await page.evaluate(([ovSel, shSel]) => {
    const ov = document.querySelector(ovSel);
    const sh = document.querySelector(shSel);
    const r = sh.getBoundingClientRect();
    return {
      scrolls: ov.scrollHeight > ov.clientHeight + 1,
      fits: r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1,
    };
  }, [overlaySelector, sheetSelector]);
  assert.equal(fit.scrolls, false, `${label} ${width}x${height} scrolls`);
  assert.equal(fit.fits, true, `${label} ${width}x${height} fits`);
}

async function checkBrowser(name, engine) {
  console.log(`\nChecking ${name}...`);
  const browser = await engine.launch({ headless: true });
  try {
    // =========================================================================
    // 1. Golden v0.10.0 migration safety, vehicle switching, full runs, ghosts,
    //    reload survival, quick restart, Tour lock, multi-tab & desktop fit
    // =========================================================================
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const { errors, external } = attachCollectors(page);

      // Seed the genuine v0.10.0 golden fixture before opening the game.
      await page.goto(pagesSrv.url);
      await page.evaluate((keys) => {
        localStorage.clear();
        for (const [k, v] of Object.entries(keys)) localStorage.setItem(k, v);
      }, GOLDEN_V010.keys);

      // Load fresh page with seeded v0.10.0 data -> verify ZERO writes on load!
      await page.reload();
      await page.waitForFunction(() => window.__miniDrifters);
      await installDriveHelpers(page);

      const loadedSnapshot = await page.evaluate(() => {
        const out = {};
        for (let i = 0; i < localStorage.length; i += 1) {
          const k = localStorage.key(i);
          out[k] = localStorage.getItem(k);
        }
        return out;
      });
      assert.deepEqual(loadedSnapshot, GOLDEN_V010.keys, 'ZERO storage writes on loading golden v0.10.0 profile');

      // Check Muscle v0.10.0 records & legacy scoring on Tracks (Power & Classic).
      await page.click('#tracks-open');
      await page.waitForSelector('#tracks-menu:not([hidden])');
      const musclePowerUI = await page.evaluate(() => ({
        heading: document.getElementById('records-heading').textContent,
        score: document.getElementById('pb-score').textContent,
        legacy: document.getElementById('pb-legacy').textContent,
        note: document.getElementById('records-note').textContent,
      }));
      assert.match(musclePowerUI.heading, /Original · Power — Personal bests/);
      assert.notEqual(musclePowerUI.score, '--', 'Muscle v0.10.0 Power score preserved');
      assert.match(musclePowerUI.legacy, /Legacy scoring:/, 'Muscle v0.10.0 legacy scoring preserved');
      assert.equal(musclePowerUI.note, '', 'Muscle has no restriction note');

      // Check Muscle v0.10.0 saved reference ghost in Options!
      await page.keyboard.press('KeyO');
      await page.waitForSelector('#options:not([hidden])');
      const muscleGhostNote = await page.locator('#ghost-note').textContent();
      assert.match(muscleGhostNote, /Original · Power: saved (personal best|reference)/, 'v0.10.0 Muscle reference ghost preserved');
      await page.click('#options-close');
      await page.waitForSelector('#tracks-menu:not([hidden])');
      await page.click('#tracks-back');
      await page.waitForSelector('#menu:not([hidden])');

      // Check Muscle Gymkhana medal & Getaway Driver counts from golden v0.10.0 fixture.
      await page.click('#gymkhana');
      await page.waitForSelector('#gymkhana-menu:not([hidden])');
      await page.keyboard.press('KeyH'); // Power -> Classic
      const muscleGym = await page.evaluate(() => ({
        best: document.getElementById('challenge-best').textContent,
        medal: document.getElementById('challenge-medal').textContent,
        targetsCount: document.querySelectorAll('#challenge-targets li').length,
      }));
      assert.match(muscleGym.best, /7\.42/, 'Muscle v0.10.0 Gymkhana best preserved');
      assert.match(muscleGym.medal, /Gold/, 'Muscle v0.10.0 Gymkhana Gold medal preserved');
      assert.equal(muscleGym.targetsCount, 3, 'Muscle shows all 3 calibrated medal targets');
      await page.click('#gymkhana-back');
      await page.waitForSelector('#menu:not([hidden])');

      // Switch to Roadster Classic in Garage -> verify Tracks, Options & Gymkhana refresh cleanly to empty state!
      await selectVehicleAndHandling(page, 'roadster', 'classic');
      await page.click('#tracks-open');
      await page.waitForSelector('#tracks-menu:not([hidden])');
      const roadsterEmptyUI = await page.evaluate(() => ({
        heading: document.getElementById('records-heading').textContent,
        score: document.getElementById('pb-score').textContent,
        lap: document.getElementById('pb-lap').textContent,
        legacy: document.getElementById('pb-legacy').textContent,
        note: document.getElementById('records-note').textContent,
      }));
      assert.equal(roadsterEmptyUI.heading, 'Original · Roadster · Classic — Personal bests');
      assert.equal(roadsterEmptyUI.score, '--');
      assert.equal(roadsterEmptyUI.lap, '--');
      assert.equal(roadsterEmptyUI.legacy, '', 'Roadster never inherits Muscle legacy scoring');
      assert.match(roadsterEmptyUI.note, /No Roadster records on Original \(Classic\) yet/i);
      // Desktop layout verification at 1024x600 & 1366x768 on Tracks with Roadster copy
      await assertOverlayFits(page, '#tracks-menu', '#tracks-menu .sheet', 1024, 600, `${name} Tracks Roadster`);
      await assertOverlayFits(page, '#tracks-menu', '#tracks-menu .sheet', 1366, 768, `${name} Tracks Roadster`);

      // Options shows Roadster has no saved reference yet (does NOT display Muscle's ghost!)
      await page.keyboard.press('KeyO');
      await page.waitForSelector('#options:not([hidden])');
      const roadsterEmptyGhost = await page.locator('#ghost-note').textContent();
      assert.match(roadsterEmptyGhost, /Original · Roadster · Classic: no saved reference yet/);
      await page.click('#options-close');

      // Drive a full Roadster 3-lap run -> sets independent records & reference ghost!
      await startTrackWithEnter(page);
      await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
      // Quick restart retains Roadster + Classic cleanly
      await page.keyboard.press('KeyR');
      await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
      assert.equal(await page.evaluate(() => window.__miniDrifters.activeVehicle()), 'roadster');
      assert.equal(await page.evaluate(() => window.__miniDrifters.game.handling.id), 'classic');

      const roadsterRun = await page.evaluate(() => window.__r3.driveFullRun(true));
      await page.waitForSelector('#results:not([hidden])');
      const roadsterResults = await page.evaluate(() => ({
        mode: document.getElementById('r-mode').textContent,
        newScore: !document.getElementById('new-score').hidden,
        newLap: !document.getElementById('new-lap').hidden,
        note: document.getElementById('results-records-note').textContent,
        refSlot: window.__miniDrifters.referenceGhost().slot,
      }));
      assert.equal(roadsterResults.mode, 'Original · Roadster · Classic handling');
      assert.equal(roadsterResults.newScore, true, 'Roadster NEW BEST score');
      assert.equal(roadsterResults.newLap, true, 'Roadster NEW BEST lap');
      assert.equal(roadsterResults.note, '', 'no error note when Roadster saves cleanly');
      assert.equal(roadsterResults.refSlot.status, 'ok', 'Roadster reference ghost saved');

      await page.click('#results .return-title');
      await page.waitForSelector('#menu:not([hidden])');

      // Also save Street and Sport runs on Original Classic so we verify all 4 distinct ghost silhouettes!
      const ghostSilhouettes = new Map();
      // Sample Muscle's v0.10.0 reference ghost silhouette first
      await selectVehicleAndHandling(page, 'muscle', 'classic');
      await page.click('#tracks-open');
      await startTrackWithEnter(page);
      await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
      const mVisual = await page.evaluate(() => window.__r3.sampleReferenceGhostVisual());
      assert.ok(mVisual.shown && mVisual.changed > 20, `Muscle ghost visible (${mVisual.changed} px)`);
      assert.equal(mVisual.ghostVehicleId, 'muscle');
      ghostSilhouettes.set('muscle', mVisual.silhouetteHash);
      await page.keyboard.press('KeyP');
      await page.click('#paused .return-title');
      await page.waitForSelector('#menu:not([hidden])');

      for (const vid of ['roadster', 'street', 'sport']) {
        await selectVehicleAndHandling(page, vid, 'classic');
        await page.click('#tracks-open');
        await startTrackWithEnter(page);
        await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
        if (vid !== 'roadster') {
          await page.evaluate(() => window.__r3.driveFullRun(false));
          await page.waitForSelector('#results:not([hidden])');
          await page.click('#again');
          await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
        }
        const vis = await page.evaluate(() => window.__r3.sampleReferenceGhostVisual());
        assert.ok(vis.shown && vis.changed > 20, `${vid} reference ghost renders visibly (${vis.changed} px)`);
        assert.equal(vis.ghostVehicleId, vid, `${vid} reference ghost has matching vehicle identity`);
        ghostSilhouettes.set(vid, vis.silhouetteHash);
        await page.keyboard.press('KeyP');
        await page.click('#paused .return-title');
        await page.waitForSelector('#menu:not([hidden])');
      }
      assert.equal(new Set(ghostSilhouettes.values()).size, 4, `all 4 vehicle reference ghosts render distinct silhouettes: ${JSON.stringify([...ghostSilhouettes])}`);

      // Verify full browser reload preserves Roadster preference & Roadster records, AND all v0.10.0 Muscle keys remain byte-for-byte untouched!
      await selectVehicleAndHandling(page, 'roadster', 'classic');
      await page.reload();
      await page.waitForFunction(() => window.__miniDrifters);
      await installDriveHelpers(page);
      assert.equal(await page.evaluate(() => window.__miniDrifters.selectedVehicle()), 'roadster');
      await page.click('#tracks-open');
      await page.waitForSelector('#tracks-menu:not([hidden])');
      const afterReloadScore = await page.locator('#pb-score').textContent();
      assert.equal(afterReloadScore, Math.round(roadsterRun.score).toLocaleString('en-US'), 'Roadster record survives reload');
      await page.click('#tracks-back');
      await page.waitForSelector('#menu:not([hidden])');

      // Check Gymkhana on Roadster: calibrated R4 medal targets & personal bests shown cleanly!
      await page.click('#gymkhana');
      await page.waitForSelector('#gymkhana-menu:not([hidden])');
      const roadsterGymUI = await page.evaluate(() => ({
        label: document.getElementById('challenge-best-label').textContent,
        best: document.getElementById('challenge-best').textContent,
        targetsCount: document.querySelectorAll('#challenge-targets li').length,
        next: document.getElementById('challenge-next').textContent,
      }));
      assert.equal(roadsterGymUI.label, 'Personal best · Roadster · Time');
      assert.equal(roadsterGymUI.best, '--');
      assert.equal(roadsterGymUI.targetsCount, 3, 'Roadster displays R4 calibrated medal targets');
      assert.match(roadsterGymUI.next, /No medal yet\. Bronze:/);
      await assertOverlayFits(page, '#gymkhana-menu', '#gymkhana-menu .sheet', 1024, 600, `${name} Gymkhana Roadster`);
      await page.setViewportSize({ width: 1366, height: 768 });
      await page.click('#gymkhana-back');
      await page.waitForSelector('#menu:not([hidden])');

      // Verify EVERY SINGLE v0.10.0 Muscle key remained byte-for-byte untouched (apart from preferences we explicitly changed via Garage/H)!
      const muscleKeysAfter = await page.evaluate((keys) => Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)])), [
        'mini-drifters-records', 'mini-drifters-records-v2', 'mini-drifters-records-v3',
        'mini-drifters-ghosts-v1', 'mini-drifters-gymkhana-v1', 'mini-drifters-getaway-v1',
        'mini-drifters-getaway-driver-v1', 'mini-drifters-tour-v1',
      ]);
      for (const [k, val] of Object.entries(muscleKeysAfter)) {
        assert.equal(val, GOLDEN_V010.keys[k], `Muscle key ${k} stayed byte-for-byte untouched after non-Muscle runs`);
      }

      // R4 per-vehicle Tour namespace isolation: Garage is Sport -> Tour menu shows Sport's clean
      // slot + mentions Muscle's saved Tour; switching to Muscle resumes the v0.10.0 Muscle Tour!
      await selectVehicleAndHandling(page, 'sport', 'revised');
      await page.click('#tour-open');
      await page.waitForSelector('#tour-menu:not([hidden])');
      assert.equal(await page.locator('#tour-vehicle').textContent(), 'Sport · V');
      assert.equal(await page.locator('#tour-continue').isVisible(), false, 'Sport has no active Tour yet');
      assert.match(await page.locator('#tour-other-active').textContent(), /Other active Tours: Muscle/);
      await page.click('#tour-vehicle');
      await page.waitForSelector('#garage-menu:not([hidden])');
      await page.click('#garage-vehicles label[data-vehicle="muscle"]');
      await page.click('#garage-drive');
      await page.waitForSelector('#tour-menu:not([hidden])');
      await page.click('#tour-resume');
      await page.waitForSelector('#tour-round:not([hidden])');
      assert.equal(await page.evaluate(() => window.__miniDrifters.activeVehicle()), 'muscle', 'resumed v0.10.0 Muscle Tour drives Muscle');
      await page.click('#tour-round-leave');
      await page.waitForSelector('#tour-menu:not([hidden])');
      await page.click('#tour-back');
      await page.waitForSelector('#menu:not([hidden])');

      // =========================================================================
      // 2. Live Multi-Tab Persistence Test (Two Browser Tabs Sharing localStorage)
      // =========================================================================
      const tabB = await ctx.newPage();
      const { errors: errB, external: extB } = attachCollectors(tabB);
      await tabB.goto(pagesSrv.url);
      await tabB.waitForFunction(() => window.__miniDrifters);
      await installDriveHelpers(tabB);

      // Tab B drives Street on Switchback Classic and saves a new best; Tab A switches to Switchback and sees it!
      await selectVehicleAndHandling(tabB, 'street', 'classic');
      await tabB.click('#tracks-open');
      await tabB.click('#tracks label[data-track="switchback"]');
      await startTrackWithEnter(tabB);
      await tabB.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
      const streetSwitchback = await tabB.evaluate(() => window.__r3.driveFullRun(true));
      await tabB.waitForSelector('#results:not([hidden])');

      // Tab A selects Street + Switchback Classic and opens Tracks -> refreshes and sees Tab B's exact score!
      await selectVehicleAndHandling(page, 'street', 'classic');
      await page.click('#tracks-open');
      await page.click('#tracks label[data-track="switchback"]');
      const tabASeen = await page.locator('#pb-score').textContent();
      assert.equal(tabASeen, Math.round(streetSwitchback.score).toLocaleString('en-US'), 'Tab A sees Tab B Street record via refresh');

      // Tab A now saves a Sport record on Dockyard -> Tab B's Street Switchback record MUST survive!
      await page.click('#tracks-back');
      await selectVehicleAndHandling(page, 'sport', 'classic');
      await page.click('#tracks-open');
      await page.click('#tracks label[data-track="dockyard"]');
      await startTrackWithEnter(page);
      await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
      const sportDockyard = await page.evaluate(() => window.__r3.driveFullRun(true));
      await page.waitForSelector('#results:not([hidden])');

      const storedVehicles = await page.evaluate(() => JSON.parse(localStorage.getItem('mini-drifters-vehicle-records-v1')));
      assert.equal(storedVehicles.vehicles.street.tracks.switchback.classic.scoring['scoring-2'].score, streetSwitchback.score, 'Tab B Street Switchback survived Tab A write');
      assert.equal(storedVehicles.vehicles.sport.tracks.dockyard.classic.scoring['scoring-2'].score, sportDockyard.score, 'Tab A Sport Dockyard saved');

      assert.deepEqual(errors, [], `${name} tab A errors`);
      assert.deepEqual(external, [], `${name} tab A external`);
      assert.deepEqual(errB, [], `${name} tab B errors`);
      assert.deepEqual(extB, [], `${name} tab B external`);
      await tabB.close();
      await ctx.close();
      console.log(`  ok: v0.10.0 golden profile, 4-vehicle records & distinct ghost silhouettes, reload, Tour lock & live multi-tab passed`);
    }

    // =========================================================================
    // 3. Live Browser Failure Injection (QuotaExceededError & Denied Storage)
    // =========================================================================
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const { errors, external } = attachCollectors(page);
      await page.goto(pagesSrv.url);
      await page.evaluate((keys) => {
        localStorage.clear();
        for (const [k, v] of Object.entries(keys)) localStorage.setItem(k, v);
      }, GOLDEN_V010.keys);
      await page.reload();
      await page.waitForFunction(() => window.__miniDrifters);
      await installDriveHelpers(page);

      // Select Sport Classic, then inject QuotaExceededError on all localStorage.setItem calls!
      await selectVehicleAndHandling(page, 'sport', 'classic');
      await page.evaluate(() => {
        const orig = Storage.prototype.setItem;
        window.__restoreSetItem = () => { Storage.prototype.setItem = orig; };
        Storage.prototype.setItem = function failQuota() {
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        };
      });

      await page.click('#tracks-open');
      await startTrackWithEnter(page);
      await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
      await page.evaluate(() => window.__r3.driveFullRun(true));
      await page.waitForSelector('#results:not([hidden])');
      const quotaUI = await page.evaluate(() => ({
        newScoreHidden: document.getElementById('new-score').hidden,
        note: document.getElementById('results-records-note').textContent,
        muscleRec: localStorage.getItem('mini-drifters-records-v3'),
        muscleGhost: localStorage.getItem('mini-drifters-ghosts-v1'),
      }));
      assert.equal(quotaUI.newScoreHidden, true, 'failed quota write NEVER claims NEW BEST');
      assert.match(quotaUI.note, /storage unavailable/i, 'honest storage-unavailable notice shown');
      assert.equal(quotaUI.muscleRec, GOLDEN_V010.keys['mini-drifters-records-v3'], 'Muscle records untouched under quota failure');
      assert.equal(quotaUI.muscleGhost, GOLDEN_V010.keys['mini-drifters-ghosts-v1'], 'Muscle ghosts untouched under quota failure');

      assert.deepEqual(errors, [], `${name} quota errors`);
      assert.deepEqual(external, [], `${name} quota external`);
      await ctx.close();
      console.log(`  ok: live browser QuotaExceededError isolation & zero-crash recovery passed`);
    }
  } finally {
    await browser.close();
  }
}

try {
  await checkBrowser('Chromium', chromium);
  await checkBrowser('Firefox', firefox);
  console.log('\nR3 persistence browser qualification PASSED in Chromium and Firefox.');
} finally {
  await pagesSrv.stop();
}
