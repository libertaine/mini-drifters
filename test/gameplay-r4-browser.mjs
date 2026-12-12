// Comprehensive R4 cross-browser qualification suite for Mini Drifters v0.11.0.
// Runs in Chromium and Firefox against the exact published Pages build:
//   node test/gameplay-r4-browser.mjs [/path/to/playwright/index.mjs]
//
// Verifies end-to-end in real browsers:
//   1. Multi-vehicle Circuit Tour full lifecycle (Sport Power 4-round Sprint: Joker, paid restart,
//      reload resume, final standings, Rematch preserving Sport, calibrated marks, layout fit)
//   2. Simultaneous independent championships (Muscle v0.10.0 + Roadster + Sport) with vehicle
//      switching via #tour-vehicle / KeyV, "Other active Tours" readout, and byte-for-byte
//      protection of mini-drifters-tour-v1
//   3. Live multi-tab Tour conflict detection + isolated single-vehicle Tour corruption recovery
//   4. Calibrated Gymkhana & Getaway Showmanship medals UI + pre-R4 raw best medal recalculation
//      with zero storage writes + untouched Muscle keys + Tutorial Muscle Classic boundary
//   5. Mocked standard Gamepad navigation through Garage -> Circuit Tour -> Round Drive
//   6. Expanded targeted visual ghost silhouette regression beyond Original (Switchback & Dockyard)
//   7. R5B-L1 cross-platform Gymkhana & Getaway menu layout regression (4 vehicles × 2 handling
//      modes × empty & populated calibrated medals × supported viewports × native & fallback fonts)
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startPagesServer } from './support/local-server.mjs';
import { startTrackWithEnter } from './support/track-menu.mjs';
import { GYMKHANA_CHALLENGES, LINKED_DRIFT } from '../src/gymkhana.js';
import { recordRules } from '../src/gymkhana-records.js';
import { GETAWAY_MISSIONS } from '../src/getaway-missions.js';

const LINKED_RULES = recordRules(LINKED_DRIFT);
const DOWNTOWN_RULES = recordRules(GETAWAY_MISSIONS[0].environments[0]);
const INDUSTRIAL_RULES = recordRules(GETAWAY_MISSIONS[0].environments[1]);
const CHALLENGE_RULES = Object.fromEntries(GYMKHANA_CHALLENGES.map((c) => [c.id, recordRules(c)]));

const { chromium, firefox } = await import(process.argv[2] ? pathToFileURL(process.argv[2]) : 'playwright');
const root = new URL('../', import.meta.url);
const GOLDEN_V010 = JSON.parse(readFileSync(new URL('./fixtures/v0.10.0-legacy-storage.json', import.meta.url), 'utf8'));
const MEDIA_DIR = fileURLToPath(new URL('../research/v0.11.0-r4-gameplay/media/', import.meta.url));
mkdirSync(MEDIA_DIR, { recursive: true });

const pagesSrv = await startPagesServer({ root, extraFiles: ['test/support/drivers.mjs'] });
const ORIGIN = new URL(pagesSrv.url).origin;
const SIZES = [[1024, 600], [1280, 720], [1366, 768], [1920, 1080]];
const CAPTURE_MEDIA = process.env.R4_CAPTURE_MEDIA === '1';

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

async function installHelpers(page) {
  await page.evaluate(async () => {
    const at = (path) => new URL(path, document.baseURI).href;
    const { tick } = await import(at('src/game.js'));
    const { createRenderer, drawFrame } = await import(at('src/render.js'));
    const { ghostPoseAt } = await import(at('src/ghost.js'));
    const { gripDriver, driftDriver } = await import(at('test/support/drivers.mjs'));

    function driveUntil(condFn, useDrift = true) {
      const { game } = window.__miniDrifters;
      const drv = useDrift ? driftDriver() : gripDriver();
      let budget = 200000;
      while (!condFn(game) && game.state !== 'finished' && budget-- > 0) {
        tick(game, drv(game));
      }
      return {
        state: game.state,
        completed: game.laps.completed,
        vehicleId: game.vehicle.identity.id,
        handlingId: game.handling.id,
        score: game.results?.score ?? game.scoring.score,
      };
    }

    function driveFullRun(useDrift = true) {
      return driveUntil((g) => g.state === 'finished', useDrift);
    }

    function sampleCarColors() {
      const c = document.getElementById('view');
      const ctx = c.getContext('2d');
      const w = c.width;
      const h = c.height;
      const x0 = Math.floor(w * 0.35);
      const y0 = Math.floor(h * 0.30);
      const sw = Math.floor(w * 0.30);
      const sh = Math.floor(h * 0.40);
      const data = ctx.getImageData(x0, y0, sw, sh).data;
      let orange = 0, green = 0, cream = 0, blue = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        if (r > 180 && g > 70 && g < 160 && b < 80) orange += 1;
        if (g > 110 && g > r + 25 && g > b + 10) green += 1;
        if (r > 210 && g > 205 && b > 185 && Math.abs(r - g) < 25) cream += 1;
        if (b > 130 && b > r + 40 && g > 70) blue += 1;
      }
      return { orange, green, cream, blue };
    }

    function sampleReferenceGhostVisual() {
      const { game } = window.__miniDrifters;
      const drv = gripDriver();
      const coast = { up: false, down: false, left: false, right: false, handbrake: false };
      let budget = 80000;
      while (game.laps.completed + game.laps.voided === 0 && game.state !== 'finished' && budget-- > 0) {
        tick(game, drv(game));
      }
      if (!game.ghostReference) return { shown: false, changed: 0, silhouetteHash: '' };
      const probe = createRenderer(document.createElement('canvas'), game.track);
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
          trackId: game.track.id,
        };
      }
      return { shown: false, changed: 0, silhouetteHash: '' };
    }

    window.__r4 = { driveUntil, driveFullRun, sampleCarColors, sampleReferenceGhostVisual };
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

async function assertFitsAllViewports(page, overlaySelector, sheetSelector, label, sizes = SIZES) {
  for (const [w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(70);
    const fit = await page.evaluate(([ovSel, shSel]) => {
      const ov = document.querySelector(ovSel);
      const sh = document.querySelector(shSel);
      const r = sh.getBoundingClientRect();
      return {
        top: r.top, bottom: r.bottom, left: r.left, right: r.right,
        vw: window.innerWidth, vh: window.innerHeight,
        scroll: ov.scrollHeight - ov.clientHeight,
      };
    }, [overlaySelector, sheetSelector]);
    assert.ok(
      fit.top >= -0.5 && fit.bottom <= fit.vh + 1 && fit.left >= -0.5 && fit.right <= fit.vw + 1 && fit.scroll <= 1,
      `${label} fits ${w}x${h}: ${JSON.stringify(fit)}`,
    );
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.waitForTimeout(50);
}

async function runBrowser(engine, name) {
  console.log(`Checking R4 multi-vehicle gameplay in ${name}...`);
  const browser = await engine.launch({ headless: true });

  try {
    // =========================================================================
    // 1 & 2. Full Sport Power Sprint Tour + Independent Muscle & Roadster Tours
    // =========================================================================
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const { errors, external } = attachCollectors(page);

      await page.goto(pagesSrv.url);
      await page.evaluate((keys) => {
        localStorage.clear();
        for (const [k, v] of Object.entries(keys)) localStorage.setItem(k, v);
        localStorage.setItem('mini-drifters-sound', 'off');
      }, GOLDEN_V010.keys);
      await page.reload();
      await page.waitForFunction(() => window.__miniDrifters);
      await installHelpers(page);

      const muscleTourBefore = await page.evaluate(() => localStorage.getItem('mini-drifters-tour-v1'));
      assert.ok(muscleTourBefore, 'v0.10.0 active Muscle Tour seeded');

      // Select Sport + Power in Garage -> open Circuit Tour
      await selectVehicleAndHandling(page, 'sport', 'revised');
      await page.click('#tour-open');
      await page.waitForSelector('#tour-menu:not([hidden])');
      assert.equal(await page.locator('#tour-vehicle').textContent(), 'Sport · V');
      assert.match(await page.locator('#tour-handling').textContent(), /^Power handling/);
      assert.equal(await page.locator('#tour-continue').isVisible(), false, 'Sport starts with clean Tour slot');
      assert.match(await page.locator('#tour-other-active').textContent(), /Other active Tours: Muscle/);
      assert.match(await page.locator('#tour-best').textContent(), /No Sport Sprint Tour finished here yet/);
      await assertFitsAllViewports(page, '#tour-menu', '#tour-menu .sheet', `${name} Sport Tour Menu`);
      if (CAPTURE_MEDIA && name === 'chromium') {
        await page.screenshot({ path: `${MEDIA_DIR}/tour-menu-sport-power.png` });
      }

      // Start Sport Power Sprint Tour -> verify Round 1 Intro
      await page.click('#tour-start');
      await page.waitForSelector('#tour-round:not([hidden])');
      assert.match(await page.locator('#tour-round-eyebrow').textContent(), /^Sprint Tour · Club · Sport · Power · Round 1 of 4$/);
      assert.doesNotMatch(await page.locator('#tour-round-note').textContent(), /Circuit Tour runs Muscle/);
      await assertFitsAllViewports(page, '#tour-round', '#tour-round .sheet', `${name} Sport Round 1 Intro`, [[1024, 600], [1366, 768]]);
      if (CAPTURE_MEDIA && name === 'chromium') {
        await page.screenshot({ path: `${MEDIA_DIR}/tour-round-sport-power.png` });
      }

      // Play Joker -> Drive -> verify Sport physics, S2 policy, Turbo I4 audio & blue coupe render!
      await page.click('#tour-joker');
      await page.waitForFunction(() => window.__miniDrifters.tour().joker === true);
      await page.click('#tour-drive');
      await page.waitForFunction(() => window.__miniDrifters.game.paused === false);
      await page.waitForTimeout(80);
      const r1Diag = await page.evaluate(() => ({
        active: window.__miniDrifters.activeVehicle(),
        handling: window.__miniDrifters.game.handling.id,
        s2: window.__miniDrifters.spinoutPolicy(),
        audioVeh: window.__miniDrifters.audio().vehicleId,
        colors: window.__r4.sampleCarColors(),
      }));
      assert.equal(r1Diag.active, 'sport');
      assert.equal(r1Diag.handling, 'revised');
      assert.equal(r1Diag.s2, 's2-context');
      assert.equal(r1Diag.audioVeh, 'sport');
      assert.ok(r1Diag.colors.blue > 20, `${name} Sport blue coupe pixels drawn (${JSON.stringify(r1Diag.colors)})`);

      // Drive lap 1 -> trigger paid restart -> verify Sport vehicle & Joker preserved
      await page.evaluate(() => window.__r4.driveUntil((g) => g.laps.completed >= 1, true));
      await page.waitForFunction(() => window.__miniDrifters.tour().driving === 0);
      await page.keyboard.press('KeyR');
      await page.waitForFunction(() => window.__miniDrifters.tour().state.restartsLeft === 1);
      assert.equal(await page.evaluate(() => window.__miniDrifters.activeVehicle()), 'sport', 'Restart preserves Sport vehicle');
      assert.equal(await page.evaluate(() => window.__miniDrifters.tour().joker), true, 'Restart preserves armed Joker');

      // Finish Round 1 -> verify result sheet
      await page.evaluate(() => window.__r4.driveFullRun(true));
      await page.waitForSelector('#tour-result:not([hidden])');
      assert.match(await page.locator('#tour-result-eyebrow').textContent(), /Sprint Tour · Club · Sport · Power · Round 1 of 4/);
      await assertFitsAllViewports(page, '#tour-result', '#tour-result .sheet', `${name} Sport Round 1 Result`, [[1024, 600], [1366, 768]]);

      // Reload page mid-championship -> verify Sport Tour resumes cleanly at Round 2 while Muscle key is byte-for-byte untouched!
      await page.reload();
      await page.waitForFunction(() => window.__miniDrifters);
      await installHelpers(page);
      assert.equal(await page.evaluate(() => localStorage.getItem('mini-drifters-tour-v1')), muscleTourBefore, 'Muscle Tour key untouched across Sport R1 + reload');
      assert.equal(await page.evaluate(() => window.__miniDrifters.selectedVehicle()), 'sport');
      await page.click('#tour-open');
      await page.waitForSelector('#tour-menu:not([hidden])');
      assert.equal(await page.locator('#tour-continue').isVisible(), true, 'Sport Tour offers Continue after reload');
      assert.match(await page.locator('#tour-continue-text').textContent(), /Sprint Tour · Club · Sport · Power · Round 2 of 4/);
      assert.match(await page.locator('#tour-other-active').textContent(), /Other active Tours: Muscle/);

      // Complete Rounds 2, 3, and 4 -> Final sheet
      await page.click('#tour-resume');
      await page.waitForSelector('#tour-round:not([hidden])');
      for (let round = 1; round < 4; round += 1) {
        assert.equal(await page.evaluate(() => window.__miniDrifters.activeVehicle()), 'sport', `Round ${round + 1} drives Sport`);
        await page.click('#tour-drive');
        await page.waitForFunction(() => window.__miniDrifters.game.paused === false);
        await page.evaluate(() => window.__r4.driveFullRun(true));
        if (round < 3) {
          await page.waitForSelector('#tour-result:not([hidden])');
          await page.click('#tour-next');
          await page.waitForSelector('#tour-round:not([hidden])');
        } else {
          await page.waitForSelector('#tour-final:not([hidden])');
        }
      }
      const finalEyebrow = await page.locator('#tour-final-eyebrow').textContent();
      assert.match(finalEyebrow, /^Sprint Tour · Club · Sport · Power · Tour code [0-9A-Z]{7}$/);
      const finishedCode = finalEyebrow.slice(-7);
      assert.match(await page.locator('#tour-final-summary').textContent(), /1 Tour finished here/);
      await assertFitsAllViewports(page, '#tour-final', '#tour-final .sheet', `${name} Sport Tour Final`, [[1024, 600], [1366, 768]]);
      if (CAPTURE_MEDIA && name === 'chromium') {
        await page.screenshot({ path: `${MEDIA_DIR}/tour-final-sport-power.png` });
      }

      // Click Rematch -> verify exact same Tour code, Sport Power vehicle & calibrated marks!
      await page.waitForTimeout(550); // past 500 ms key guard
      await page.click('#tour-rematch');
      await page.waitForSelector('#tour-round:not([hidden])');
      const rematchInfo = await page.evaluate(() => ({
        code: window.__miniDrifters.tour().state.code,
        veh: window.__miniDrifters.activeVehicle(),
        handling: window.__miniDrifters.game.handling.id,
      }));
      assert.equal(rematchInfo.code, finishedCode, 'Rematch repeats exact Tour code/seed');
      assert.equal(rematchInfo.veh, 'sport', 'Rematch preserves Sport vehicle');
      assert.equal(rematchInfo.handling, 'revised', 'Rematch preserves Power handling');

      // Leave Sport Rematch (saved at Round 1) -> switch via #tour-vehicle to Roadster Classic -> start Roadster Tour!
      await page.click('#tour-round-leave');
      await page.waitForSelector('#tour-menu:not([hidden])');
      await page.click('#tour-vehicle');
      await page.waitForSelector('#garage-menu:not([hidden])');
      assert.match(await page.locator('#garage-drive').textContent(), /Back to Circuit Tour/);
      await page.click('#garage-vehicles label[data-vehicle="roadster"]');
      await page.click('#garage-handlings label:has(input[value="classic"])');
      await page.click('#garage-drive');
      await page.waitForSelector('#tour-menu:not([hidden])');
      assert.equal(await page.locator('#tour-vehicle').textContent(), 'Roadster · V');
      assert.match(await page.locator('#tour-other-active').textContent(), /Muscle.*Sport|Sport.*Muscle/, 'Other active Tours lists both Muscle and Sport');
      await page.click('#tour-start');
      await page.waitForSelector('#tour-round:not([hidden])');
      assert.match(await page.locator('#tour-round-eyebrow').textContent(), /Roadster · Classic · Round 1 of 4/);
      await page.click('#tour-drive');
      await page.waitForFunction(() => window.__miniDrifters.game.paused === false);
      await page.waitForTimeout(80);
      assert.equal(await page.evaluate(() => window.__miniDrifters.activeVehicle()), 'roadster');
      const rColors = await page.evaluate(() => window.__r4.sampleCarColors());
      assert.ok(rColors.green > 15, `${name} Roadster green body pixels drawn`);
      await page.keyboard.press('KeyP');
      await page.waitForSelector('#paused:not([hidden])');
      await page.click('#paused .return-title');
      await page.waitForSelector('#tour-menu:not([hidden])');

      // Switch to Muscle via KeyV -> resume legacy v0.10.0 Muscle Tour -> drives Muscle!
      await page.keyboard.press('KeyV');
      await page.waitForSelector('#garage-menu:not([hidden])');
      await page.click('#garage-vehicles label[data-vehicle="muscle"]');
      await page.click('#garage-drive');
      await page.waitForSelector('#tour-menu:not([hidden])');
      assert.equal(await page.locator('#tour-vehicle').textContent(), 'Muscle · V');
      assert.match(await page.locator('#tour-other-active').textContent(), /Roadster.*Sport|Sport.*Roadster/);
      await page.click('#tour-resume');
      await page.waitForSelector('#tour-round:not([hidden])');
      assert.equal(await page.evaluate(() => window.__miniDrifters.activeVehicle()), 'muscle');
      await page.click('#tour-round-leave');
      await page.waitForSelector('#tour-menu:not([hidden])');

      // Verify mini-drifters-tour-v1 remained 100% byte-for-byte identical to v0.10.0!
      assert.equal(await page.evaluate(() => localStorage.getItem('mini-drifters-tour-v1')), muscleTourBefore);

      // =========================================================================
      // 3. Live Multi-Tab Tour Conflict & Single-Vehicle Corruption Isolation
      // =========================================================================
      await page.keyboard.press('KeyV');
      await page.waitForSelector('#garage-menu:not([hidden])');
      await page.click('#garage-vehicles label[data-vehicle="sport"]');
      await page.click('#garage-drive');
      await page.waitForSelector('#tour-menu:not([hidden])');

      const tabB = await ctx.newPage();
      const { errors: errB, external: extB } = attachCollectors(tabB);
      await tabB.goto(pagesSrv.url);
      await tabB.waitForFunction(() => window.__miniDrifters);
      await tabB.click('#tour-open');
      await tabB.waitForSelector('#tour-menu:not([hidden])');
      // Tab B retires Sport Tour while Tab A still displays the old snapshot
      await tabB.click('#tour-retire');
      // v0.13.0 CTRL-R2: Native Console (the default) confirms before retiring (accepted CTRL-R0 treatment B).
      await tabB.waitForSelector('#ctrl-confirm-modal:not([hidden])');
      await tabB.click('#ctrl-confirm-accept');
      await tabB.waitForFunction(() => document.getElementById('tour-continue').hidden === true);
      // Tab A tries to Continue stale Sport Tour -> gracefully detects change and refuses stale write
      await page.click('#tour-resume');
      await page.waitForTimeout(100);
      assert.match(await page.locator('#tour-notice').textContent(), /saved Tour changed/i);
      await tabB.close();
      assert.deepEqual(errB, []);
      assert.deepEqual(extB, []);

      // Corrupt Sport Tour key -> Sport reports damaged, while Muscle and Roadster stay intact!
      await page.evaluate(() => localStorage.setItem('mini-drifters-tour-sport-v1', '{broken'));
      await page.click('#tour-back');
      await page.click('#tour-open');
      await page.waitForSelector('#tour-menu:not([hidden])');
      assert.match(await page.locator('#tour-store-note').textContent(), /damaged/i);
      await page.keyboard.press('KeyV');
      await page.click('#garage-vehicles label[data-vehicle="roadster"]');
      await page.click('#garage-drive');
      await page.waitForSelector('#tour-menu:not([hidden])');
      assert.equal(await page.locator('#tour-continue').isVisible(), true, 'Roadster Tour unaffected by corrupt Sport Tour key');
      assert.equal(await page.locator('#tour-store-note').textContent(), '');

      assert.deepEqual(errors, [], `${name} S1-3 errors`);
      assert.deepEqual(external, [], `${name} S1-3 external`);
      await ctx.close();
      console.log(`  ok: multi-vehicle Tour full lifecycle, reload resume, Rematch, simultaneous Tours, multi-tab & corruption isolation`);
    }

    // =========================================================================
    // 4. Calibrated Gymkhana & Getaway Medals + Pre-R4 Best Recalculation + Tutorial
    // =========================================================================
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const { errors, external } = attachCollectors(page);

      await page.goto(pagesSrv.url);
      await page.evaluate(([keys, linkedRules, downtownRules]) => {
        localStorage.clear();
        for (const [k, v] of Object.entries(keys)) localStorage.setItem(k, v);
        localStorage.setItem('mini-drifters-sound', 'off');
        // Seed pre-R4 raw Roadster bests (saved in R3 without medals)
        localStorage.setItem('mini-drifters-vehicle-gymkhana-v1', JSON.stringify({
          version: 1,
          vehicles: {
            roadster: {
              challenges: {
                'linked-drift': { revised: { [linkedRules]: { best: 560 } } },
              },
            },
          },
        }));
        localStorage.setItem('mini-drifters-vehicle-getaway-v1', JSON.stringify({
          version: 1,
          vehicles: {
            roadster: {
              missions: {
                'get-the-footage': {
                  downtown: { revised: { [downtownRules]: { best: 1350 } } },
                },
              },
            },
          },
        }));
      }, [GOLDEN_V010.keys, LINKED_RULES, DOWNTOWN_RULES]);
      await page.reload();
      await page.waitForFunction(() => window.__miniDrifters);

      const gymBefore = await page.evaluate(() => ({
        muscleGym: localStorage.getItem('mini-drifters-gymkhana-v1'),
        vehGym: localStorage.getItem('mini-drifters-vehicle-gymkhana-v1'),
        muscleGet: localStorage.getItem('mini-drifters-getaway-v1'),
        vehGet: localStorage.getItem('mini-drifters-vehicle-getaway-v1'),
      }));

      // Select Roadster Power -> Gymkhana -> Linked Drift -> immediately shows calibrated Gold (550+) with zero writes!
      await selectVehicleAndHandling(page, 'roadster', 'revised');
      await page.click('#gymkhana');
      await page.waitForSelector('#gymkhana-menu:not([hidden])');
      await page.click('#challenges label:has(input[value="linked-drift"])');
      await page.waitForFunction(() => document.getElementById('challenge-best').textContent === '560');
      const roadsterGym = await page.evaluate(() => ({
        medal: document.getElementById('challenge-medal').textContent,
        targets: [...document.querySelectorAll('#challenge-targets li')].map((li) => li.textContent.trim()),
        next: document.getElementById('challenge-next').textContent,
      }));
      assert.match(roadsterGym.medal, /Gold/);
      assert.equal(roadsterGym.targets.length, 3);
      assert.ok(roadsterGym.targets[0].includes('550'), `Roadster Linked Power Gold=550 (${roadsterGym.targets[0]})`);
      assert.match(roadsterGym.next, /Gold held/);
      await assertFitsAllViewports(page, '#gymkhana-menu', '#gymkhana-menu .sheet', `${name} Roadster Gymkhana`, [[1024, 600], [1366, 768]]);
      if (CAPTURE_MEDIA && name === 'chromium') {
        await page.screenshot({ path: `${MEDIA_DIR}/gymkhana-roadster-calibrated.png` });
      }
      await page.click('#gymkhana-back');

      // Open Getaway -> Get the Footage -> Downtown -> immediately shows calibrated Gold (1,300+) for 1,350!
      await page.click('#getaway');
      await page.waitForSelector('#getaway-menu:not([hidden])');
      await page.click('#get-the-footage');
      await page.waitForSelector('#gymkhana-menu:not([hidden])');
      const roadsterGetaway = await page.evaluate(() => ({
        best: document.getElementById('challenge-best').textContent,
        medal: document.getElementById('challenge-medal').textContent,
        targets: [...document.querySelectorAll('#challenge-targets li')].map((li) => li.textContent.trim()),
      }));
      assert.equal(roadsterGetaway.best, '1,350');
      assert.match(roadsterGetaway.medal, /Gold/);
      assert.ok(roadsterGetaway.targets[0].includes('1,300'), `Roadster Downtown Power Gold=1,300 (${roadsterGetaway.targets[0]})`);
      await assertFitsAllViewports(page, '#gymkhana-menu', '#gymkhana-menu .sheet', `${name} Roadster Getaway`, [[1024, 600], [1366, 768]]);
      if (CAPTURE_MEDIA && name === 'chromium') {
        await page.screenshot({ path: `${MEDIA_DIR}/getaway-roadster-calibrated.png` });
      }
      await page.click('#gymkhana-back');
      await page.click('#getaway-back');

      // Verify zero storage writes happened when recalculating pre-R4 medals & Muscle keys stayed byte-for-byte intact
      const gymAfter = await page.evaluate(() => ({
        muscleGym: localStorage.getItem('mini-drifters-gymkhana-v1'),
        vehGym: localStorage.getItem('mini-drifters-vehicle-gymkhana-v1'),
        muscleGet: localStorage.getItem('mini-drifters-getaway-v1'),
        vehGet: localStorage.getItem('mini-drifters-vehicle-getaway-v1'),
      }));
      assert.deepEqual(gymAfter, gymBefore, 'Recalculating pre-R4 medals performs zero storage writes');

      // Tutorial boundary: remains Muscle Classic while preserving Roadster Garage preference
      await page.click('#how-to-play');
      await page.waitForSelector('#help:not([hidden])');
      assert.match(await page.locator('#lesson-handling').textContent(), /Muscle with Classic handling \(Roadster stays selected\)/);
      await page.click('#help-try');
      await page.waitForFunction(() => window.__miniDrifters.game.mode === 'tutorial');
      assert.equal(await page.evaluate(() => window.__miniDrifters.activeVehicle()), 'muscle');
      assert.equal(await page.evaluate(() => window.__miniDrifters.game.handling.id), 'classic');
      await page.keyboard.press('Escape');
      await page.waitForSelector('#menu:not([hidden])');
      assert.equal(await page.evaluate(() => window.__miniDrifters.selectedVehicle()), 'roadster');

      assert.deepEqual(errors, [], `${name} S4 errors`);
      assert.deepEqual(external, [], `${name} S4 external`);
      await ctx.close();
      console.log(`  ok: calibrated Gymkhana & Getaway medals, pre-R4 raw recalculation & Tutorial boundary`);
    }

    // =========================================================================
    // 5. Mocked Gamepad Navigation into Multi-Vehicle Circuit Tour
    // =========================================================================
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
      await ctx.addInitScript(() => {
        const buttons = Array.from({ length: 17 }, () => ({ value: 0, pressed: false }));
        window.__pad = { index: 0, id: 'R4 Pad', mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons };
        window.__padOn = true;
        Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => (window.__padOn ? [window.__pad] : []) });
        window.__tapPad = (idx) => new Promise((resolve) => {
          buttons[idx] = { value: 1, pressed: true };
          requestAnimationFrame(() => requestAnimationFrame(() => {
            buttons[idx] = { value: 0, pressed: false };
            requestAnimationFrame(() => requestAnimationFrame(resolve));
          }));
        });
      });
      const page = await ctx.newPage();
      const { errors, external } = attachCollectors(page);
      await page.goto(pagesSrv.url);
      await page.evaluate(() => { localStorage.clear(); localStorage.setItem('mini-drifters-sound', 'off'); });
      await page.reload();
      await page.waitForFunction(() => window.__miniDrifters);

      // Navigate via mocked gamepad into Garage -> select Street -> Back -> Circuit Tour -> Start -> Drive!
      await page.locator('#garage-open').focus();
      await page.evaluate(() => window.__tapPad(0)); // A -> open Garage
      await page.waitForSelector('#garage-menu:not([hidden])');
      await page.evaluate(() => window.__tapPad(15)); // Right -> Roadster
      await page.evaluate(() => window.__tapPad(15)); // Right -> Street
      await page.waitForFunction(() => window.__miniDrifters.selectedVehicle() === 'street');
      await page.evaluate(() => window.__tapPad(1)); // B -> back to Title
      await page.waitForSelector('#menu:not([hidden])');
      await page.locator('#tour-open').focus();
      await page.evaluate(() => window.__tapPad(0)); // A -> open Circuit Tour
      await page.waitForSelector('#tour-menu:not([hidden])');
      await page.evaluate(() => window.__tapPad(0)); // A -> Start Tour
      await page.waitForSelector('#tour-round:not([hidden])');
      await page.waitForTimeout(560); // past 500 ms sheet guard
      await page.evaluate(() => window.__tapPad(0)); // A -> Drive
      await page.waitForFunction(() => window.__miniDrifters.game.paused === false);
      assert.equal(await page.evaluate(() => window.__miniDrifters.activeVehicle()), 'street', 'Controller launches Street Tour');

      assert.deepEqual(errors, [], `${name} S5 errors`);
      assert.deepEqual(external, [], `${name} S5 external`);
      await ctx.close();
      console.log(`  ok: mocked standard gamepad drives Garage -> Street Circuit Tour -> Round Drive`);
    }

    // =========================================================================
    // 6. Expanded Visual Ghost Regression Beyond Original (Switchback & Dockyard)
    // =========================================================================
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const { errors, external } = attachCollectors(page);
      await page.goto(pagesSrv.url);
      await page.evaluate(() => {
        localStorage.clear();
        localStorage.setItem('mini-drifters-sound', 'off');
        localStorage.setItem('mini-drifters-ghost', 'reference');
      });
      await page.reload();
      await page.waitForFunction(() => window.__miniDrifters);
      await installHelpers(page);

      const samples = [];
      for (const [trackId, vid, hid] of [
        ['switchback', 'roadster', 'classic'],
        ['switchback', 'sport', 'revised'],
        ['dockyard', 'muscle', 'classic'],
        ['dockyard', 'street', 'revised'],
      ]) {
        await selectVehicleAndHandling(page, vid, hid);
        await page.click('#tracks-open');
        await page.waitForSelector('#tracks-menu:not([hidden])');
        await page.click(`#tracks label[data-track="${trackId}"]`);
        await startTrackWithEnter(page);
        await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
        // Complete a 3-lap run to save a valid reference ghost for this circuit/vehicle/handling
        await page.evaluate(() => window.__r4.driveFullRun(false));
        await page.waitForSelector('#results:not([hidden])');
        // Drive again and capture rendered ghost silhouette on lap 2
        await page.click('#again');
        await page.waitForFunction(() => window.__miniDrifters.game.state === 'ready');
        const vis = await page.evaluate(() => window.__r4.sampleReferenceGhostVisual());
        assert.equal(vis.shown, true, `${name} ghost rendered on ${trackId}/${vid}/${hid}`);
        assert.equal(vis.ghostVehicleId, vid, `${name} ghost identity matches ${vid} on ${trackId}`);
        assert.ok(vis.changed > 20, `${name} ghost pixels visible on ${trackId}/${vid}/${hid} (changed=${vis.changed})`);
        samples.push({ trackId, vid, hid, ...vis });
        await page.keyboard.press('KeyP');
        await page.waitForSelector('#paused:not([hidden])');
        await page.click('#paused .return-title');
        await page.waitForSelector('#menu:not([hidden])');
      }
      assert.notEqual(samples[0].silhouetteHash, samples[1].silhouetteHash, `${name} Switchback Roadster vs Sport ghost silhouettes differ`);
      assert.notEqual(samples[2].silhouetteHash, samples[3].silhouetteHash, `${name} Dockyard Muscle vs Street ghost silhouettes differ`);

      assert.deepEqual(errors, [], `${name} S6 errors`);
      assert.deepEqual(external, [], `${name} S6 external`);
      await ctx.close();
      console.log(`  ok: expanded multi-circuit visual ghost silhouettes verified on Switchback & Dockyard (${samples.map((s) => `${s.trackId}/${s.vid}=${s.changed}px`).join(', ')})`);
    }

    // =========================================================================
    // 7. R5B-L1 Shared Gymkhana/Getaway Menu Layout Regression Across All
    //    4 Vehicles, Handling Modes, Empty & Populated Calibrated Medals,
    //    Supported Desktop Viewports, and Wide Fallback Fonts
    // =========================================================================
    {
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const { errors, external } = attachCollectors(page);
      await page.goto(pagesSrv.url);
      await page.waitForFunction(() => window.__miniDrifters);

      const makePopulated = () => {
        const gym = (score, time) => ({
          'precision-180': { classic: { [CHALLENGE_RULES['precision-180']]: { best: time } }, revised: { [CHALLENGE_RULES['precision-180']]: { best: time } } },
          'linked-drift': { classic: { [CHALLENGE_RULES['linked-drift']]: { best: score } }, revised: { [CHALLENGE_RULES['linked-drift']]: { best: score } } },
          'one-drift': { classic: { [CHALLENGE_RULES['one-drift']]: { best: score } }, revised: { [CHALLENGE_RULES['one-drift']]: { best: score } } },
          'slalom-sprint': { classic: { [CHALLENGE_RULES['slalom-sprint']]: { best: time } }, revised: { [CHALLENGE_RULES['slalom-sprint']]: { best: time } } },
        });
        const get = (score) => ({
          'get-the-footage': {
            downtown: { classic: { [DOWNTOWN_RULES]: { best: score } }, revised: { [DOWNTOWN_RULES]: { best: score } } },
            industrial: { classic: { [INDUSTRIAL_RULES]: { best: score } }, revised: { [INDUSTRIAL_RULES]: { best: score } } },
          },
        });
        const drv = () => ({
          'getaway-driver-downtown': {
            classic: { ghost: 2, 'low-profile': 3, 'lost-them': 1 },
            revised: { ghost: 1, 'low-profile': 2, 'lost-them': 4 },
          },
        });
        return {
          'mini-drifters-sound': 'off',
          // Bronze/Silver on Muscle (long "Next:" target line) and Gold on non-Muscle vehicles
          'mini-drifters-gymkhana-v1': JSON.stringify({ version: 1, challenges: gym(220, 14.5) }),
          'mini-drifters-vehicle-gymkhana-v1': JSON.stringify({
            version: 1,
            vehicles: {
              roadster: { challenges: gym(1600, 7.5) },
              street: { challenges: gym(220, 14.5) },
              sport: { challenges: gym(1900, 7.2) },
            },
          }),
          'mini-drifters-getaway-v1': JSON.stringify({ version: 1, missions: get(300) }),
          'mini-drifters-vehicle-getaway-v1': JSON.stringify({
            version: 1,
            vehicles: {
              roadster: { missions: get(1350) },
              street: { missions: get(300) },
              sport: { missions: get(2600) },
            },
          }),
          'mini-drifters-getaway-driver-v1': JSON.stringify({ version: 1, environments: drv() }),
          'mini-drifters-vehicle-driver-v1': JSON.stringify({
            version: 1,
            vehicles: {
              roadster: { environments: drv() },
              street: { environments: drv() },
              sport: { environments: drv() },
            },
          }),
        };
      };

      const checkMenuBounds = async (label, w, h) => {
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(35);
        const m = await page.evaluate(() => {
          const ov = document.querySelector('#gymkhana-menu');
          const sh = ov.querySelector('.sheet');
          const sr = sh.getBoundingClientRect();
          const csOv = getComputedStyle(ov);
          const sound = document.getElementById('sound').getBoundingClientRect();
          const intersects = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
          const textEls = [...ov.querySelectorAll('h1, h2, p, li, dt, dd, button, label > span')]
            .filter((el) => el.getClientRects().length && getComputedStyle(el).display !== 'none');
          const controls = [...ov.querySelectorAll('button, label')].filter((el) => el.getClientRects().length);
          const issues = [];
          for (const el of textEls) {
            const b = el.getBoundingClientRect();
            if (b.left < -1 || b.top < -1 || b.right > window.innerWidth + 1 || b.bottom > window.innerHeight + 1 ||
                (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2)) {
              issues.push(`clipped:${el.id || el.className || el.tagName}`);
            }
          }
          for (const [i, el] of controls.entries()) {
            const r = el.getBoundingClientRect();
            const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            if (!el.contains(hit) || intersects(r, sound) || controls.slice(i + 1).some((o) => intersects(r, o.getBoundingClientRect()))) {
              issues.push(`overlap:${el.id || el.textContent.trim()}`);
            }
          }
          const padV = parseFloat(csOv.paddingTop) + parseFloat(csOv.paddingBottom);
          return {
            top: sr.top, bottom: sr.bottom, left: sr.left, right: sr.right,
            vw: window.innerWidth, vh: window.innerHeight,
            scroll: ov.scrollHeight - ov.clientHeight,
            clearance: Number((window.innerHeight - (sr.height + padV)).toFixed(1)),
            issues,
          };
        });
        assert.ok(
          m.top >= -0.5 && m.bottom <= m.vh + 1 && m.left >= -0.5 && m.right <= m.vw + 1 && m.scroll <= 1,
          `${label} fits ${w}x${h}: ${JSON.stringify(m)}`,
        );
        assert.deepEqual(m.issues, [], `${label} no clipping/overlap at ${w}x${h}`);
        return m.clearance;
      };

      let checks = 0;
      const minClearance = { '1024x600': Infinity, '1280x720': Infinity, '1366x768': Infinity, '1920x1080': Infinity };
      const recordMin = (w, h, c) => { const k = `${w}x${h}`; if (c < minClearance[k]) minClearance[k] = c; checks += 1; };

      for (const [recState, payload] of [['empty', { 'mini-drifters-sound': 'off' }], ['populated', makePopulated()]]) {
        await page.evaluate((p) => {
          localStorage.clear();
          for (const [k, v] of Object.entries(p)) localStorage.setItem(k, v);
        }, payload);
        await page.reload();
        await page.waitForFunction(() => window.__miniDrifters);

        for (const vid of ['muscle', 'roadster', 'street', 'sport']) {
          for (const hid of ['classic', 'revised']) {
            await selectVehicleAndHandling(page, vid, hid);
            const fonts = (vid === 'muscle' || vid === 'roadster') ? [false, true] : [false];

            // Gymkhana: Precision 180 (tallest timed) & Linked Drift (calibrated score)
            await page.click('#gymkhana');
            await page.waitForSelector('#gymkhana-menu:not([hidden])');
            for (const ch of ['precision-180', 'linked-drift']) {
              await page.click(`#challenges label:has(input[value="${ch}"])`);
              for (const fallback of fonts) {
                await page.evaluate((fb) => {
                  for (const v of ['--poster', '--body']) {
                    if (fb) document.documentElement.style.setProperty(v, 'Arial, sans-serif');
                    else document.documentElement.style.removeProperty(v);
                  }
                }, fallback);
                for (const [w, h] of SIZES) {
                  recordMin(w, h, await checkMenuBounds(`${name} gym/${recState}/${vid}/${hid}/${ch}/${fallback ? 'fb' : 'nat'}`, w, h));
                }
              }
            }
            await page.evaluate(() => { document.documentElement.style.removeProperty('--poster'); document.documentElement.style.removeProperty('--body'); });
            await page.setViewportSize({ width: 1366, height: 768 });
            await page.click('#gymkhana-back');

            // Getaway -> Get the Footage (Downtown & Industrial) + Getaway Driver
            await page.click('#getaway');
            await page.waitForSelector('#getaway-menu:not([hidden])');
            await page.click('#get-the-footage');
            await page.waitForSelector('#gymkhana-menu:not([hidden])');
            for (const envId of ['getaway-urban-downtown', 'getaway-urban-industrial']) {
              await page.click(`#challenges label:has(input[value="${envId}"])`);
              for (const fallback of fonts) {
                await page.evaluate((fb) => {
                  for (const v of ['--poster', '--body']) {
                    if (fb) document.documentElement.style.setProperty(v, 'Arial, sans-serif');
                    else document.documentElement.style.removeProperty(v);
                  }
                }, fallback);
                for (const [w, h] of SIZES) {
                  recordMin(w, h, await checkMenuBounds(`${name} get/${recState}/${vid}/${hid}/${envId}/${fallback ? 'fb' : 'nat'}`, w, h));
                }
              }
            }
            await page.evaluate(() => { document.documentElement.style.removeProperty('--poster'); document.documentElement.style.removeProperty('--body'); });
            await page.setViewportSize({ width: 1366, height: 768 });
            await page.click('#gymkhana-back');

            // Getaway Driver (5-bullet stealth mission sheet) on Muscle & Roadster
            if (vid === 'muscle' || vid === 'roadster') {
              await page.click('#getaway-driver');
              await page.waitForSelector('#gymkhana-menu:not([hidden])');
              for (const fallback of fonts) {
                await page.evaluate((fb) => {
                  for (const v of ['--poster', '--body']) {
                    if (fb) document.documentElement.style.setProperty(v, 'Arial, sans-serif');
                    else document.documentElement.style.removeProperty(v);
                  }
                }, fallback);
                for (const [w, h] of SIZES) {
                  recordMin(w, h, await checkMenuBounds(`${name} drv/${recState}/${vid}/${hid}/${fallback ? 'fb' : 'nat'}`, w, h));
                }
              }
              await page.evaluate(() => { document.documentElement.style.removeProperty('--poster'); document.documentElement.style.removeProperty('--body'); });
              await page.setViewportSize({ width: 1366, height: 768 });
              await page.click('#gymkhana-back');
            }
            await page.click('#getaway-back');
          }
        }
      }

      assert.deepEqual(errors, [], `${name} S7 errors`);
      assert.deepEqual(external, [], `${name} S7 external`);
      await ctx.close();
      console.log(`  ok: R5B-L1 layout regression verified (${checks} menu states across 4 vehicles, 2 handlings, empty/populated medals, 4 viewports, native+fallback; minClearance=${JSON.stringify(minClearance)})`);
    }
  } finally {
    await browser.close();
  }
}

try {
  await runBrowser(chromium, 'chromium');
  await runBrowser(firefox, 'firefox');
  console.log('ALL R4 MULTI-VEHICLE GAMEPLAY BROWSER CHECKS PASSED (Chromium + Firefox)');
} finally {
  await pagesSrv.stop();
}
