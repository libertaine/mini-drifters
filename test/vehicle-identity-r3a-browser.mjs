// End-to-end R3A vehicle identity regression suite for Mini Drifters v0.11.0.
// Runs in Chromium and Firefox on the exact published Pages build:
//   node test/vehicle-identity-r3a-browser.mjs [/path/to/playwright/index.mjs]
//
// Exercises REAL player navigation (mouse, keyboard, and mocked Gamepad — never injecting
// vehicle configuration via dev helpers) and verifies actual vehicle behavior across every
// subsystem (simulation identity, physics configuration & live driving telemetry, rendered
// canvas pixels, engine audio profile, HUD/debug, record namespace, ghost namespace, quick
// restart, return to menu, and full browser reload):
//   1. Exact owner-reported Sport Power navigation sequence across Original, Switchback & Dockyard
//   2. Full 8-combination matrix (4 vehicles x 2 handling modes) end-to-end with reload,
//      live driving, pixel rendering, audio, quick restart, 3-lap record/ghost namespace isolation,
//      and byte-for-byte Muscle preservation during non-Muscle runs
//   3. Garage keyboard horizontal arrow regression check (ArrowRight on #garage-drive moves focus
//      to #garage-back without wrapping Sport -> Muscle)
//   4. Restricted modes (Circuit Tour & Tutorial): pre-session Muscle communication, Garage Sport
//      preference preservation, leaveSession() audio vehicle sync, and immediate post-Tour/post-
//      Tutorial ordinary Sport Power circuit race
//   5. Keyboard-only and mocked Gamepad end-to-end Sport Power navigation & gameplay
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { startPagesServer } from './support/local-server.mjs';

const { chromium, firefox } = await import(process.argv[2] ? pathToFileURL(process.argv[2]) : 'playwright');
const root = new URL('../', import.meta.url);
const GOLDEN_V010 = JSON.parse(readFileSync(new URL('./fixtures/v0.10.0-legacy-storage.json', import.meta.url), 'utf8'));

const pagesSrv = await startPagesServer({ root, extraFiles: ['test/support/drivers.mjs'] });
const ORIGIN = new URL(pagesSrv.url).origin;

const VEHICLE_SPECS = Object.freeze({
  muscle: Object.freeze({
    shortName: 'Muscle',
    topSpeed: 42,
    collisionModel: 'circle',
    hasTurbo: false,
    hasWeightTransfer: false,
    engines: ['coyote', 'fallback'],
    ghostKey: 'mini-drifters-ghosts-v1',
  }),
  roadster: Object.freeze({
    shortName: 'Roadster',
    topSpeed: 36.2,
    collisionModel: 'capsule',
    hasTurbo: false,
    hasWeightTransfer: true,
    engines: ['i4-roadster'],
    ghostKey: 'mini-drifters-ghosts-roadster-v1',
  }),
  street: Object.freeze({
    shortName: 'Street',
    topSpeed: 38.4,
    collisionModel: 'capsule',
    hasTurbo: false,
    hasWeightTransfer: true,
    engines: ['i4-street'],
    ghostKey: 'mini-drifters-ghosts-street-v1',
  }),
  sport: Object.freeze({
    shortName: 'Sport',
    topSpeed: 40.5,
    collisionModel: 'capsule',
    hasTurbo: true,
    hasWeightTransfer: true,
    engines: ['i4-sport'],
    ghostKey: 'mini-drifters-ghosts-sport-v1',
  }),
});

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

async function installDriveHelper(page) {
  await page.evaluate(async () => {
    const at = (path) => new URL(path, document.baseURI).href;
    const { tick } = await import(at('src/game.js'));
    const { gripDriver } = await import(at('test/support/drivers.mjs'));
    window.__r3a = {
      driveThreeLaps() {
        const { game } = window.__miniDrifters;
        const drv = gripDriver();
        let budget = 200000;
        while (game.state !== 'finished' && budget-- > 0) tick(game, drv(game));
        if (game.state !== 'finished') throw new Error(`run did not finish (laps=${game.laps.completed})`);
        return {
          vehicleId: game.vehicle.identity.id,
          handlingId: game.handling.id,
          trackId: game.track.id,
          score: game.results.score,
          bestLap: game.results.bestLap,
          bestCombo: game.results.bestCombo,
        };
      },
    };
  });
}

async function sampleViewCanvas(page, region = null) {
  return page.evaluate((reg) => {
    const canvas = document.getElementById('view');
    const ctx = canvas.getContext('2d');
    const sx = reg ? Math.floor(canvas.width * reg[0]) : Math.max(0, Math.floor(canvas.width / 2 - 64));
    const sy = reg ? Math.floor(canvas.height * reg[1]) : Math.max(0, Math.floor(canvas.height / 2 - 64));
    const sw = reg ? Math.floor(canvas.width * reg[2]) : Math.min(128, canvas.width);
    const sh = reg ? Math.floor(canvas.height * reg[3]) : Math.min(128, canvas.height);
    const data = ctx.getImageData(sx, sy, sw, sh).data;
    let hash = 2166136261;
    let bluePx = 0;
    let orangePx = 0;
    let greenPx = 0;
    let offWhitePx = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (i % 16 === 0) {
        const v = r ^ (g << 8) ^ (b << 16);
        hash = Math.imul(hash ^ v, 16777619) >>> 0;
      }
      if (b > 170 && r < 90 && g > 70 && g < 170) bluePx += 1;
      if (r > 200 && g > 45 && g < 110 && b < 60) orangePx += 1;
      if (g > 100 && g < 155 && r < 60 && b > 60 && b < 115) greenPx += 1;
      if (r > 220 && g > 225 && b > 215 && r < 245 && g < 245 && b < 240) offWhitePx += 1;
    }
    return { hash: hash.toString(16), bluePx, orangePx, greenPx, offWhitePx };
  }, region);
}

function assertVehiclePixels(px, vehicleId, label) {
  if (vehicleId === 'muscle') {
    assert.ok(px.orangePx > 300, `${label}: Muscle orange body pixels expected (got ${JSON.stringify(px)})`);
    assert.ok(px.bluePx < 30, `${label}: Muscle must not show Sport blue body (${JSON.stringify(px)})`);
    assert.ok(px.greenPx < 30, `${label}: Muscle must not show Roadster green body (${JSON.stringify(px)})`);
  } else if (vehicleId === 'sport') {
    assert.ok(px.bluePx > 300, `${label}: Sport blue body pixels expected (got ${JSON.stringify(px)})`);
    assert.ok(px.orangePx < 30, `${label}: Sport must not show Muscle orange body (${JSON.stringify(px)})`);
    assert.ok(px.greenPx < 30, `${label}: Sport must not show Roadster green body (${JSON.stringify(px)})`);
  } else if (vehicleId === 'roadster') {
    assert.ok(px.greenPx > 300, `${label}: Roadster green body pixels expected (got ${JSON.stringify(px)})`);
    assert.ok(px.orangePx < 30, `${label}: Roadster must not show Muscle orange body (${JSON.stringify(px)})`);
    assert.ok(px.bluePx < 30, `${label}: Roadster must not show Sport blue body (${JSON.stringify(px)})`);
  } else if (vehicleId === 'street') {
    assert.ok(px.offWhitePx > 300, `${label}: Street off-white body pixels expected (got ${JSON.stringify(px)})`);
    assert.ok(px.orangePx < 30, `${label}: Street must not show Muscle orange body (${JSON.stringify(px)})`);
    assert.ok(px.bluePx < 30, `${label}: Street must not show Sport blue body (${JSON.stringify(px)})`);
    assert.ok(px.greenPx < 30, `${label}: Street must not show Roadster green body (${JSON.stringify(px)})`);
  }
}

async function readSessionDiagnostics(page) {
  return page.evaluate(() => {
    const md = window.__miniDrifters;
    const g = md.game;
    const audio = md.audio();
    return {
      state: g.state,
      paused: g.paused,
      mode: g.mode,
      trackId: g.track.id,
      selectedVehicle: md.selectedVehicle(),
      activeVehicle: md.activeVehicle(),
      gameVehicleId: g.vehicleId,
      handlingId: g.handling.id,
      topSpeed: g.vehicleTuning ? g.vehicleTuning.topSpeed : g.tuning.topSpeed,
      collisionModel: g.vehicle.dimensions.collisionModel,
      hasTurbo: Boolean(g.vehicleTuning?.torqueCurve?.turbo),
      hasWeightTransfer: Boolean(g.vehicleTuning?.weightTransfer),
      carHasBoost: Object.hasOwn(g.car, 'boost'),
      carHasWeightTransfer: Object.hasOwn(g.car, 'weightTransfer'),
      carSpeed: g.car.speed,
      carBoost: g.car.boost ?? null,
      carWheelspin: g.car.wheelspin ?? null,
      spinoutPolicy: md.spinoutPolicy(),
      ghostVehicleId: g.ghost ? (g.ghost.vehicleId ?? 'muscle') : null,
      hudHandlingStatus: document.getElementById('handling-status')?.textContent ?? '',
      audioVehicleId: audio.vehicleId,
      audioEngine: audio.engine,
      audioContextState: audio.contextState,
    };
  });
}

function assertSessionMatches(diag, { vehicleId, handlingId, trackId, mode = 'normal', label }) {
  const spec = VEHICLE_SPECS[vehicleId];
  const expectedS2 = vehicleId === 'sport' && handlingId === 'revised' ? 's2-context' : null;
  const handlingName = handlingId === 'revised' ? 'Power' : 'Classic';
  const expectedHud = vehicleId === 'muscle' ? handlingName : `${spec.shortName} · ${handlingName}`;

  assert.equal(diag.activeVehicle, vehicleId, `${label}: activeVehicle`);
  assert.equal(diag.gameVehicleId, vehicleId, `${label}: game.vehicleId`);
  assert.equal(diag.handlingId, handlingId, `${label}: handlingId`);
  assert.equal(diag.trackId, trackId, `${label}: trackId`);
  assert.equal(diag.mode, mode, `${label}: mode`);
  assert.equal(diag.topSpeed, spec.topSpeed, `${label}: physics topSpeed`);
  assert.equal(diag.collisionModel, spec.collisionModel, `${label}: collisionModel`);
  assert.equal(diag.hasTurbo, spec.hasTurbo, `${label}: hasTurbo`);
  assert.equal(diag.hasWeightTransfer, spec.hasWeightTransfer, `${label}: hasWeightTransfer`);
  assert.equal(diag.carHasBoost, spec.hasTurbo, `${label}: car.boost property`);
  assert.equal(diag.carHasWeightTransfer, spec.hasWeightTransfer, `${label}: car.weightTransfer property`);
  assert.equal(diag.spinoutPolicy, expectedS2, `${label}: spinoutPolicy`);
  if (mode === 'normal') {
    assert.equal(diag.ghostVehicleId, vehicleId, `${label}: ghost.vehicleId`);
  }
  assert.equal(diag.hudHandlingStatus, expectedHud, `${label}: HUD status`);
  assert.equal(diag.audioVehicleId, vehicleId, `${label}: audio.vehicleId`);
  if (diag.audioContextState === 'running' && diag.audioEngine !== 'none') {
    assert.ok(spec.engines.includes(diag.audioEngine), `${label}: audio engine ${diag.audioEngine} in ${spec.engines.join(',')}`);
  }
}

async function selectInGarageAndReturnToTitle(page, vehicleId, handlingId) {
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

async function pauseAndReturnToTitle(page) {
  const st = await page.evaluate(() => ({
    state: window.__miniDrifters.game.state,
    paused: window.__miniDrifters.game.paused,
  }));
  if (st.state === 'menu') return;
  if (st.state === 'finished') {
    await page.click('#results .return-title');
    await page.waitForSelector('#menu:not([hidden])');
    return;
  }
  if (!st.paused) {
    await page.keyboard.press('KeyP');
    await page.waitForFunction(() => window.__miniDrifters.game.paused === true);
  }
  await page.click('#paused .return-title');
  await page.waitForSelector('#menu:not([hidden])');
}

async function checkBrowser(name, engine) {
  console.log(`\nChecking ${name}...`);
  const browser = await engine.launch({ headless: true });
  try {
    // =========================================================================
    // 1. Exact owner-reported Sport Power flow across Original, Switchback &
    //    Dockyard + live physics telemetry + rendered pixels + quick restart +
    //    return to menu + Garage keyboard button-row regression check
    // =========================================================================
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const { errors, external } = attachCollectors(page);
      await page.goto(pagesSrv.url);
      await page.waitForFunction(() => window.__miniDrifters);

      // Capture default Muscle title poster hash before switching to Sport
      await page.waitForTimeout(80);
      const musclePoster = await sampleViewCanvas(page, [0.5, 0.1, 0.5, 0.85]);

      // Exact steps 1-5: Open Garage -> Select Sport -> Select Power -> Return to title -> Confirm Sport
      await selectInGarageAndReturnToTitle(page, 'sport', 'revised');
      assert.equal(await page.locator('#garage-active-chip').textContent(), 'Sport · V');
      assert.equal(await page.evaluate(() => localStorage.getItem('mini-drifters-vehicle')), 'sport');
      await page.waitForTimeout(80);
      const sportPoster = await sampleViewCanvas(page, [0.5, 0.1, 0.5, 0.85]);
      assert.notEqual(sportPoster.hash, musclePoster.hash, `${name}: Title poster visually updates from Muscle to Sport`);
      assert.ok(sportPoster.bluePx > 100, `${name}: Title poster renders Sport blue body pixels (got ${sportPoster.bluePx})`);

      // Exact steps 6-9 across Original, Switchback, and Dockyard
      for (const trackId of ['original', 'switchback', 'dockyard']) {
        await page.click('#tracks-open');
        await page.waitForSelector('#tracks-menu:not([hidden])');
        assert.equal(await page.locator('#tracks-vehicle').textContent(), 'Sport · V');
        await page.click(`#tracks label[data-track="${trackId}"]`);
        await page.click('#start');
        await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
        await page.waitForTimeout(90);

        const readyDiag = await readSessionDiagnostics(page);
        assertSessionMatches(readyDiag, { vehicleId: 'sport', handlingId: 'revised', trackId, label: `${name} owner-flow ${trackId} ready` });
        assertVehiclePixels(await sampleViewCanvas(page), 'sport', `${name} owner-flow ${trackId} render`);

        // Drive with real keyboard throttle to verify live Sport turbo boost & Power wheelspin behavior
        await page.keyboard.down('ArrowUp');
        await page.waitForFunction(() => window.__miniDrifters.game.car.speed > 10 && window.__miniDrifters.game.car.boost > 0.05, null, { timeout: 6000 });
        await page.keyboard.up('ArrowUp');
        const drivingDiag = await readSessionDiagnostics(page);
        assertSessionMatches(drivingDiag, { vehicleId: 'sport', handlingId: 'revised', trackId, label: `${name} owner-flow ${trackId} driving` });
        assert.ok(drivingDiag.carBoost > 0, `${name} ${trackId}: Sport turbo boost active while driving`);

        // Quick restart (KeyR) must preserve Sport Power identically
        await page.keyboard.press('KeyR');
        await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
        await page.waitForTimeout(80);
        const restartDiag = await readSessionDiagnostics(page);
        assertSessionMatches(restartDiag, { vehicleId: 'sport', handlingId: 'revised', trackId, label: `${name} owner-flow ${trackId} KeyR` });
        assertVehiclePixels(await sampleViewCanvas(page), 'sport', `${name} owner-flow ${trackId} KeyR render`);

        // Debug panel (KeyD) agrees on Sport (S2)
        await page.keyboard.press('KeyD');
        await page.waitForSelector('#debug:not([hidden])');
        await page.waitForTimeout(60);
        const debugText = await page.locator('#debug').textContent();
        assert.match(debugText, /vehicle\s+sport \(S2\)/, `${name} ${trackId}: debug panel shows sport (S2)`);
        assert.match(debugText, /boost\s+\d+%/, `${name} ${trackId}: debug panel shows Sport boost`);
        await page.keyboard.press('KeyD');

        await pauseAndReturnToTitle(page);
        assert.equal(await page.locator('#garage-active-chip').textContent(), 'Sport · V');
      }

      assert.deepEqual(errors, [], `${name} S1 errors`);
      assert.deepEqual(external, [], `${name} S1 external`);
      await ctx.close();
      console.log(`  ok: exact owner Sport Power flow verified across Original, Switchback & Dockyard (physics, turbo boost, pixels, audio, HUD, debug, KeyR)`);
    }

    // =========================================================================
    // 2. All 8 vehicle/handling combinations (4 vehicles x 2 handling modes):
    //    Garage -> Title -> Reload -> Tracks -> Actual Session (physics, live
    //    driving, distinct rendered vehicle pixels, audio, quick restart) ->
    //    3-lap Record & Ghost namespace isolation -> Return to menu
    // =========================================================================
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const { errors, external } = attachCollectors(page);
      await page.goto(pagesSrv.url);
      await page.waitForFunction(() => window.__miniDrifters);

      // Enable Saved Reference ghost via real Options UI so every combination writes a reference ghost
      await page.keyboard.press('KeyO');
      await page.waitForSelector('#options:not([hidden])');
      await page.click('#ghost-sources label:has(input[value="reference"])');
      await page.click('#options-close');
      await page.waitForSelector('#menu:not([hidden])');

      const COMBOS = [
        ['muscle', 'classic', 'original'],
        ['muscle', 'revised', 'switchback'],
        ['roadster', 'classic', 'dockyard'],
        ['roadster', 'revised', 'runway-27'],
        ['street', 'classic', 'redline-mesa'],
        ['street', 'revised', 'headland-run'],
        ['sport', 'classic', 'nightshift-viaduct'],
        ['sport', 'revised', 'dockyard'],
      ];

      const titlePosterHashes = new Map();
      const gameplayRenderHashes = new Map();
      let muscleRecordsSnapshot = null;
      let muscleGhostsSnapshot = null;

      for (const [vehicleId, handlingId, trackId] of COMBOS) {
        const spec = VEHICLE_SPECS[vehicleId];
        const label = `${name} ${vehicleId}/${handlingId}/${trackId}`;

        // Garage selection -> Title screen
        const prefBefore = await page.evaluate(() => localStorage.getItem('mini-drifters-vehicle'));
        await selectInGarageAndReturnToTitle(page, vehicleId, handlingId);
        assert.equal(await page.locator('#garage-active-chip').textContent(), `${spec.shortName} · V`, `${label}: title chip`);
        const expectedPref = vehicleId === 'muscle' && prefBefore === null ? null : vehicleId;
        assert.equal(await page.evaluate(() => localStorage.getItem('mini-drifters-vehicle')), expectedPref, `${label}: vehicle preference`);

        // Full browser reload before starting race -> verify persisted selection survives cleanly
        await page.reload();
        await page.waitForFunction(() => window.__miniDrifters);
        await installDriveHelper(page);
        assert.equal(await page.evaluate(() => window.__miniDrifters.selectedVehicle()), vehicleId, `${label}: reload vehicle`);
        assert.equal(await page.evaluate(() => window.__miniDrifters.selectedHandling()), handlingId, `${label}: reload handling`);
        assert.equal(await page.locator('#garage-active-chip').textContent(), `${spec.shortName} · V`, `${label}: reload title chip`);
        await page.waitForTimeout(70);
        if (!titlePosterHashes.has(vehicleId)) {
          const poster = await sampleViewCanvas(page, [0.5, 0.1, 0.5, 0.85]);
          if (vehicleId === 'sport') assert.ok(poster.bluePx > 100, `${label}: reload title poster shows Sport blue pixels`);
          titlePosterHashes.set(vehicleId, poster.hash);
        }

        // Tracks menu -> select circuit -> Start
        await page.click('#tracks-open');
        await page.waitForSelector('#tracks-menu:not([hidden])');
        assert.equal(await page.locator('#tracks-vehicle').textContent(), `${spec.shortName} · V`, `${label}: tracks pill`);
        await page.click(`#tracks label[data-track="${trackId}"]`);
        await page.click('#start');
        await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
        await page.waitForTimeout(80);

        const readyDiag = await readSessionDiagnostics(page);
        assertSessionMatches(readyDiag, { vehicleId, handlingId, trackId, label: `${label} ready` });
        const crop = await sampleViewCanvas(page);
        assertVehiclePixels(crop, vehicleId, `${label} render`);
        if (!gameplayRenderHashes.has(vehicleId)) gameplayRenderHashes.set(vehicleId, crop.hash);

        // Live throttle driving check (proves real physics & handling mode)
        await page.keyboard.down('ArrowUp');
        await page.waitForFunction(() => window.__miniDrifters.game.car.speed > 6, null, { timeout: 6000 });
        await page.keyboard.up('ArrowUp');
        const liveDiag = await readSessionDiagnostics(page);
        assertSessionMatches(liveDiag, { vehicleId, handlingId, trackId, label: `${label} live` });
        if (vehicleId === 'sport') assert.ok(liveDiag.carBoost > 0, `${label}: Sport turbo boost rises under throttle`);

        // Quick restart (KeyR) retains exact vehicle + handling
        await page.keyboard.press('KeyR');
        await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
        const restartDiag = await readSessionDiagnostics(page);
        assertSessionMatches(restartDiag, { vehicleId, handlingId, trackId, label: `${label} KeyR` });

        // Complete 3-lap run and verify exact Record + Ghost namespace isolation
        const run = await page.evaluate(() => window.__r3a.driveThreeLaps());
        await page.waitForSelector('#results:not([hidden])');
        assert.equal(run.vehicleId, vehicleId, `${label}: finished run vehicleId`);
        assert.equal(run.handlingId, handlingId, `${label}: finished run handlingId`);

        const storage = await page.evaluate(([vid, hid, tid, ghostKey]) => ({
          muscleRecords: localStorage.getItem('mini-drifters-records-v3'),
          muscleGhosts: localStorage.getItem('mini-drifters-ghosts-v1'),
          vehicleRecords: JSON.parse(localStorage.getItem('mini-drifters-vehicle-records-v1') || 'null'),
          ghostStore: JSON.parse(localStorage.getItem(ghostKey) || 'null'),
          slotStatus: window.__miniDrifters.referenceGhost().slot?.status ?? null,
        }), [vehicleId, handlingId, trackId, spec.ghostKey]);

        assert.equal(storage.slotStatus, 'ok', `${label}: saved reference ghost slot ok`);
        const savedGhost = storage.ghostStore?.ghosts?.[trackId]?.[handlingId];
        assert.ok(savedGhost, `${label}: ghost stored in ${spec.ghostKey}[${trackId}][${handlingId}]`);

        if (vehicleId === 'muscle') {
          const parsedMuscleRec = JSON.parse(storage.muscleRecords);
          assert.equal(parsedMuscleRec.tracks[trackId][handlingId].fastestLap, run.bestLap, `${label}: Muscle fastestLap in v3`);
          assert.equal(savedGhost.format, 1, `${label}: Muscle ghost format 1`);
          assert.equal(savedGhost.vehicleId, undefined, `${label}: Muscle v1 ghost omits vehicleId`);
          if (handlingId === 'revised') {
            muscleRecordsSnapshot = storage.muscleRecords;
            muscleGhostsSnapshot = storage.muscleGhosts;
          }
        } else {
          const savedRec = storage.vehicleRecords?.vehicles?.[vehicleId]?.tracks?.[trackId]?.[handlingId];
          assert.ok(savedRec, `${label}: vehicle record saved under vehicles.${vehicleId}`);
          assert.equal(savedRec.fastestLap, run.bestLap, `${label}: vehicle fastestLap matches`);
          assert.equal(savedGhost.format, 2, `${label}: non-Muscle ghost format 2`);
          assert.equal(savedGhost.vehicleId, vehicleId, `${label}: ghost entry carries exact vehicleId`);
          assert.equal(
            savedGhost.spinoutPolicy,
            vehicleId === 'sport' && handlingId === 'revised' ? 's2-context' : 'standard',
            `${label}: ghost entry spinoutPolicy`,
          );
          assert.equal(storage.muscleRecords, muscleRecordsSnapshot, `${label}: Muscle records byte-for-byte untouched`);
          assert.equal(storage.muscleGhosts, muscleGhostsSnapshot, `${label}: Muscle ghosts byte-for-byte untouched`);
        }

        // Return to menu
        await pauseAndReturnToTitle(page);
        assert.equal(await page.evaluate(() => window.__miniDrifters.selectedVehicle()), vehicleId, `${label}: menu keeps selected vehicle`);
        assert.equal(await page.evaluate(() => window.__miniDrifters.audio().vehicleId), vehicleId, `${label}: menu keeps audio vehicle`);
      }

      // Explicitly switching back from Sport to Muscle writes 'muscle' and survives reload
      await selectInGarageAndReturnToTitle(page, 'muscle', 'classic');
      assert.equal(await page.evaluate(() => localStorage.getItem('mini-drifters-vehicle')), 'muscle', `${name}: switching back to Muscle persists 'muscle'`);
      await page.reload();
      await page.waitForFunction(() => window.__miniDrifters);
      assert.equal(await page.evaluate(() => window.__miniDrifters.selectedVehicle()), 'muscle');

      assert.equal(new Set(titlePosterHashes.values()).size, 4, `${name}: 4 distinct title poster vehicles`);
      assert.equal(new Set(gameplayRenderHashes.values()).size, 4, `${name}: 4 distinct gameplay vehicle renders`);
      assert.deepEqual(errors, [], `${name} S2 errors`);
      assert.deepEqual(external, [], `${name} S2 external`);
      await ctx.close();
      console.log(`  ok: all 8 vehicle/handling combinations verified end-to-end (reload, physics, pixels, audio, KeyR, records, ghosts, menu)`);
    }

    // =========================================================================
    // 3. Restricted modes (Circuit Tour & Tutorial) with golden v0.10.0 storage:
    //    - Pre-session Muscle communication on Tour menu, Tour round intro & Help
    //    - Restricted Muscle run NEVER overwrites preferred Sport selection
    //    - Leaving Tour/Tutorial restores audio.vehicleId back to Sport
    //    - Returning from Tour/Tutorial immediately drives Sport Power in Tracks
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

      // Select Sport + Power in Garage -> Title
      await selectInGarageAndReturnToTitle(page, 'sport', 'revised');
      assert.equal(await page.evaluate(() => localStorage.getItem('mini-drifters-vehicle')), 'sport');

      // Open Circuit Tour -> R4 shows Sport · V + notes Muscle's active saved v0.10.0 Tour separately
      await page.click('#tour-open');
      await page.waitForSelector('#tour-menu:not([hidden])');
      assert.equal(await page.locator('#tour-vehicle').isVisible(), true, `${name}: Tour menu vehicle pill visible`);
      assert.equal(await page.locator('#tour-vehicle').textContent(), 'Sport · V');
      assert.match(await page.locator('#tour-other-active').textContent(), /Other active Tours: Muscle/);

      // Start a Sport Power Circuit Tour -> check Round Intro shows Sport + Power and does NOT touch Muscle Tour key
      const muscleTourRawBefore = await page.evaluate(() => localStorage.getItem('mini-drifters-tour-v1'));
      await page.click('#tour-start');
      await page.waitForSelector('#tour-round:not([hidden])');
      assert.match(await page.locator('#tour-round-eyebrow').textContent(), /Sport · Power · Round 1 of 4/);

      // Drive Tour round -> verify actual Sport physics, blue coupe pixels & Turbo I4 audio!
      await page.click('#tour-drive');
      await page.waitForFunction(() => window.__miniDrifters.game.paused === false);
      await page.waitForTimeout(90);
      const tourTrack = await page.evaluate(() => window.__miniDrifters.game.track.id);
      const tourDiag = await readSessionDiagnostics(page);
      assertSessionMatches(tourDiag, { vehicleId: 'sport', handlingId: 'revised', trackId: tourTrack, label: `${name} Sport Tour round` });
      assertVehiclePixels(await sampleViewCanvas(page), 'sport', `${name} Sport Tour round render`);
      assert.equal(tourDiag.selectedVehicle, 'sport', `${name}: Tour keeps selectedVehicle Sport`);
      assert.equal(await page.evaluate(() => localStorage.getItem('mini-drifters-tour-v1')), muscleTourRawBefore, `${name}: Muscle Tour key untouched by Sport Tour`);
      assert.ok(await page.evaluate(() => !!localStorage.getItem('mini-drifters-tour-sport-v1')), `${name}: Sport Tour saved in dedicated key`);

      // Leave Circuit Tour back to Title -> verify audio.vehicleId stays Sport and Garage pref intact
      await page.keyboard.press('KeyP');
      await page.waitForFunction(() => window.__miniDrifters.game.paused === true);
      await page.click('#paused .return-title');
      await page.waitForSelector('#tour-menu:not([hidden])');
      await page.click('#tour-back');
      await page.waitForSelector('#menu:not([hidden])');

      const afterTour = await page.evaluate(() => ({
        selected: window.__miniDrifters.selectedVehicle(),
        audioVehicle: window.__miniDrifters.audio().vehicleId,
        audioEngine: window.__miniDrifters.audio().engine,
        chip: document.getElementById('garage-active-chip').textContent,
        pref: localStorage.getItem('mini-drifters-vehicle'),
      }));
      assert.equal(afterTour.selected, 'sport');
      assert.equal(afterTour.audioVehicle, 'sport', `${name}: leaveSession restores audio.vehicleId to Sport after Tour`);
      assert.equal(afterTour.chip, 'Sport · V');
      assert.equal(afterTour.pref, 'sport');

      // Immediately enter Tracks -> Dockyard -> Start -> MUST drive Sport Power!
      await page.click('#tracks-open');
      await page.waitForSelector('#tracks-menu:not([hidden])');
      await page.click('#tracks label[data-track="dockyard"]');
      await page.click('#start');
      await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
      await page.waitForTimeout(90);
      const postTourDiag = await readSessionDiagnostics(page);
      assertSessionMatches(postTourDiag, { vehicleId: 'sport', handlingId: 'revised', trackId: 'dockyard', label: `${name} post-Tour Tracks` });
      assertVehiclePixels(await sampleViewCanvas(page), 'sport', `${name} post-Tour Tracks render`);
      await pauseAndReturnToTitle(page);

      // Tutorial restriction check: How to Play communicates Muscle + Classic while Sport stays selected
      await page.click('#how-to-play');
      await page.waitForSelector('#help:not([hidden])');
      assert.match(await page.locator('#lesson-handling').textContent(), /Muscle with Classic handling \(Sport stays selected\)/);
      await page.click('#help-try');
      await page.waitForFunction(() => window.__miniDrifters.game.mode === 'tutorial');
      await page.waitForTimeout(90);
      const tutDiag = await readSessionDiagnostics(page);
      assertSessionMatches(tutDiag, { vehicleId: 'muscle', handlingId: 'classic', trackId: 'original', mode: 'tutorial', label: `${name} Tutorial` });
      assertVehiclePixels(await sampleViewCanvas(page), 'muscle', `${name} Tutorial render`);
      assert.equal(await page.evaluate(() => localStorage.getItem('mini-drifters-vehicle')), 'sport');

      // Leave Tutorial -> verify audio.vehicleId restored to Sport and Tracks drives Sport Power
      await page.keyboard.press('Escape');
      await page.waitForSelector('#menu:not([hidden])');
      assert.equal(await page.evaluate(() => window.__miniDrifters.audio().vehicleId), 'sport', `${name}: leaveSession restores audio.vehicleId to Sport after Tutorial`);
      await page.click('#tracks-open');
      await page.click('#start');
      await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
      await page.waitForTimeout(80);
      const postTutDiag = await readSessionDiagnostics(page);
      assertSessionMatches(postTutDiag, { vehicleId: 'sport', handlingId: 'revised', trackId: 'dockyard', label: `${name} post-Tutorial Tracks` });

      assert.deepEqual(errors, [], `${name} S3 errors`);
      assert.deepEqual(external, [], `${name} S3 external`);
      await ctx.close();
      console.log(`  ok: Circuit Tour & Tutorial pre-session notices, Sport preservation, audio restore & post-Tour Sport race passed`);
    }

    // =========================================================================
    // 4. Keyboard-only (including Garage button-row ArrowRight regression) AND
    //    Mocked Gamepad controller end-to-end Sport Power flows
    // =========================================================================
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
      await ctx.addInitScript(() => {
        window.__mockPad = null;
        Object.defineProperty(navigator, 'getGamepads', {
          configurable: true,
          value: () => (window.__mockPad ? [window.__mockPad] : []),
        });
      });
      const page = await ctx.newPage();
      const { errors, external } = attachCollectors(page);
      await page.goto(pagesSrv.url);
      await page.waitForFunction(() => window.__miniDrifters);

      // Keyboard-only flow: V -> ArrowRight x3 (Sport) -> ArrowDown -> ArrowRight (Power) ->
      // ArrowDown (#garage-drive) -> ArrowRight (#garage-back, MUST NOT wrap Sport -> Muscle!) -> Enter (Title)
      await page.keyboard.press('KeyV');
      await page.waitForSelector('#garage-menu:not([hidden])');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowRight');
      assert.equal(await page.evaluate(() => window.__miniDrifters.selectedVehicle()), 'sport');
      await page.keyboard.press('ArrowDown'); // focus handling radio
      await page.keyboard.press('ArrowRight'); // Classic -> Power
      assert.equal(await page.evaluate(() => window.__miniDrifters.selectedHandling()), 'revised');
      await page.keyboard.press('ArrowDown'); // focus #garage-drive
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'garage-drive');
      await page.keyboard.press('ArrowRight'); // moves focus to #garage-back WITHOUT changing Sport!
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'garage-back', `${name}: ArrowRight on #garage-drive moves focus to #garage-back`);
      assert.equal(await page.evaluate(() => window.__miniDrifters.selectedVehicle()), 'sport', `${name}: ArrowRight on #garage-drive never wraps Sport to Muscle`);
      await page.keyboard.press('ArrowLeft');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'garage-drive');
      assert.equal(await page.evaluate(() => window.__miniDrifters.selectedVehicle()), 'sport');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Enter'); // activates #garage-back -> Title screen
      await page.waitForSelector('#menu:not([hidden])');
      assert.equal(await page.locator('#garage-active-chip').textContent(), 'Sport · V');

      // Navigate up to Tracks -> Enter -> Switchback -> Enter
      for (let i = 0; i < 4; i += 1) await page.keyboard.press('ArrowUp');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'tracks-open');
      await page.keyboard.press('Enter');
      await page.waitForSelector('#tracks-menu:not([hidden])');
      await page.keyboard.press('ArrowRight'); // Original -> Switchback
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
      await page.waitForTimeout(80);
      const kbDiag = await readSessionDiagnostics(page);
      assertSessionMatches(kbDiag, { vehicleId: 'sport', handlingId: 'revised', trackId: 'switchback', label: `${name} keyboard-only` });
      assertVehiclePixels(await sampleViewCanvas(page), 'sport', `${name} keyboard-only render`);

      // Reset to fresh storage for Controller-only flow from Muscle Classic -> Sport Power on Dockyard
      await pauseAndReturnToTitle(page);
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await page.waitForFunction(() => window.__miniDrifters);
      await page.evaluate(() => {
        const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
        window.__mockPad = { index: 0, id: 'Mock R3A Pad', mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons };
      });
      const tap = async (idx) => {
        await page.evaluate((i) => { window.__mockPad.buttons[i] = { pressed: true, value: 1 }; }, idx);
        await page.waitForTimeout(85);
        await page.evaluate((i) => { window.__mockPad.buttons[i] = { pressed: false, value: 0 }; }, idx);
        await page.waitForTimeout(85);
      };
      await page.waitForTimeout(85);

      for (let i = 0; i < 4; i += 1) await tap(13); // D-pad Down -> garage-open
      await tap(0); // A -> Garage
      await page.waitForSelector('#garage-menu:not([hidden])');
      await tap(15); await tap(15); await tap(15); // Muscle -> Roadster -> Street -> Sport
      await tap(13); // handling
      await tap(15); // Power
      await tap(1);  // B -> Title
      await page.waitForSelector('#menu:not([hidden])');
      // v0.13.0 CTRL-R2: with a controller in use the keyboard-only "· V" hint is left off the
      // vehicle chip (accepted CTRL-R0 treatments A/B/C).
      assert.equal(await page.locator('#garage-active-chip').textContent(), 'Sport');
      while (await page.evaluate(() => document.activeElement?.id) !== 'tracks-open') await tap(12); // D-pad Up -> tracks-open
      await tap(0); // A -> Tracks
      await page.waitForSelector('#tracks-menu:not([hidden])');
      await tap(15); await tap(15); // Original -> Switchback -> Dockyard
      await tap(0); // A -> Start
      await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
      await page.waitForTimeout(80);
      const padDiag = await readSessionDiagnostics(page);
      assertSessionMatches(padDiag, { vehicleId: 'sport', handlingId: 'revised', trackId: 'dockyard', label: `${name} controller-only` });
      assertVehiclePixels(await sampleViewCanvas(page), 'sport', `${name} controller-only render`);

      assert.deepEqual(errors, [], `${name} S4 errors`);
      assert.deepEqual(external, [], `${name} S4 external`);
      await ctx.close();
      console.log(`  ok: keyboard-only (with Garage ArrowRight button fix) and mocked Gamepad Sport Power flows passed`);
    }
  } finally {
    await browser.close();
  }
}

try {
  await checkBrowser('Chromium', chromium);
  await checkBrowser('Firefox', firefox);
  console.log('\nR3A end-to-end vehicle identity regression suite PASSED in Chromium and Firefox.');
} finally {
  await pagesSrv.stop();
}
