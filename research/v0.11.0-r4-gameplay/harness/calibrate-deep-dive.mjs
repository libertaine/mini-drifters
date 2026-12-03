// Deep-dive diagnostic for R4 calibration decisions:
//   1. Circuit Tour: Compare 3 data-driven PAR models + test clean high-skill ceiling drivers across all 56 slots
//   2. Gymkhana: Verify candidate per-vehicle medal thresholds against the full 4,144-run dataset
//   3. Getaway: Inspect Industrial bust causes, test post-detection 'lost them' chases in Getaway Driver,
//      and compare unmodified police vs gentle vehicle-aware police tuning for Roadster on Industrial & Downtown
import { readFileSync, writeFileSync } from 'node:fs';
import { TUNING } from '../../../src/tuning.js';
import { TRACKS, trackById } from '../../../src/track.js';
import { HANDLING_IDS, handlingById } from '../../../src/handling.js';
import { VEHICLE_IDS, vehicleById } from '../../../src/vehicles.js';
import { createGame, startRun, tick, countedScore } from '../../../src/game.js';
import { PAR, TOUR_FIELDS, RIVALS, SERIES_POINTS, JOKER_MULTIPLIER, FINAL_MULTIPLIER, seededRandom } from '../../../src/tour.js';
import { createUrbanChallenge, URBAN_PURSUER } from '../../../src/getaway-urban.js';
import { createDriverChallenge } from '../../../src/getaway-driver.js';
import { driftDriver } from '../../../test/support/drivers.mjs';
import { DEG, urbanGrip, urbanDrift, urbanBank } from '../../../test/support/urban-drivers.mjs';

const TRACK_IDS = TRACKS.map((t) => t.id);
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

// --- 1. Inspect Industrial Get the Footage bust causes from baseline results ---
const gw = JSON.parse(readFileSync(new URL('../results/getaway-calibration.json', import.meta.url), 'utf8'));
console.log('=== 1. INDUSTRIAL GET THE FOOTAGE PER-DRIVER DETAIL (MUSCLE vs ROADSTER vs STREET vs SPORT) ===');
for (const v of VEHICLE_IDS) {
  for (const h of ['classic', 'revised']) {
    const runs = gw.footage.industrial[v][h].runs.filter((r) => r.kind !== 'reckless');
    const escList = runs.filter((r) => r.escaped).map((r) => `${r.driver}(${r.showmanship},g${r.minGap})`);
    const bustList = runs.filter((r) => r.busted).map((r) => `${r.driver}(t=${r.time}s,w=${r.wallHits},sp=${r.spins})`);
    console.log(`${v.padEnd(9)} ${h.padEnd(8)} ESC[${escList.length}]: ${escList.slice(0, 5).join(', ')}`);
    console.log(`                  BUST[${bustList.length}]: ${bustList.slice(0, 5).join(', ')}`);
  }
}

// --- 2. Test candidate Getaway police adjustments for Roadster/Street/Sport (leaving Muscle untouched!) ---
function driveUrbanVehicle(def, handlingId, vehicleId, driver, limit = 140) {
  const handling = handlingById(handlingId);
  const vehicle = vehicleById(vehicleId);
  const game = createGame(undefined, { handling, vehicle });
  startRun(game, { mode: 'gymkhana', ghost: false, handling, vehicle, challenge: def });
  const maxTicks = Math.round(limit / TUNING.simStep);
  for (let i = 0; i < maxTicks && game.state !== 'finished'; i += 1) tick(game, driver(game));
  return game.challenge.result;
}

// Corner-exit pursuit probe: car exits a slow hairpin at 12 m/s with police 14 m behind at 12 m/s,
// then accelerates down a 200 m straightaway (tests whether Roadster gets run down on straight exits).
function cornerExitPursuitTest(vehicleId, handlingId, pursuerOverride = {}) {
  const P = { ...URBAN_PURSUER, ...pursuerOverride };
  const def = createUrbanChallenge({ variant: 'industrial', pursuer: { delay: 1e9 } });
  const handling = handlingById(handlingId);
  const vehicle = vehicleById(vehicleId);
  const game = createGame(undefined, { handling, vehicle });
  startRun(game, { mode: 'gymkhana', ghost: false, handling, vehicle, challenge: def });
  // Industrial wide north straightaway (y = 0, x from 0 to 320)
  game.car.x = 15; game.car.y = 0; game.car.heading = 0; game.car.vx = 12; game.car.vy = 0; game.car.speed = 12; game.car.forwardSpeed = 12;
  let px = 1; let pv = 12; let minGap = 14; let meter = 0; let peakMeter = 0;
  const dt = TUNING.simStep;
  for (let i = 0; i < Math.round(10 / dt); i += 1) {
    tick(game, { up: true, down: false, left: false, right: false, handbrake: false });
    pv = Math.min(P.vMax, pv + P.accel * dt);
    px += pv * dt;
    const gap = Math.max(0, game.car.x - px);
    minGap = Math.min(minGap, gap);
    meter = Math.max(0, Math.min(1, meter + (gap < 9 ? 0.5 : -0.35) * dt));
    peakMeter = Math.max(peakMeter, meter);
  }
  return { minGap: Number(minGap.toFixed(1)), endGap: Number((game.car.x - px).toFixed(1)), peakMeter: Number(peakMeter.toFixed(2)) };
}

console.log('\n=== 2. CORNER-EXIT STRAIGHTAWAY PURSUIT PROBE (car 12 m/s, cop 14 m behind at 12 m/s, 10s straight) ===');
const POLICE_CANDIDATES = {
  muscle:   {}, // Frozen v0.10.0
  roadster: { vMax: 33.0, accel: 7.4 }, // Preserves +3.2 m/s top-speed edge and proportional launch margin without rubber-banding
  street:   { vMax: 34.0, accel: 7.7 }, // Preserves +4.4 m/s top-speed edge
  sport:    {}, // 40.5 m/s (+5.5 m/s edge), strong turbo launch -> standard 35 m/s / 8 m/s^2 police
};
for (const v of VEHICLE_IDS) {
  const pre = cornerExitPursuitTest(v, 'classic', {});
  const cal = cornerExitPursuitTest(v, 'classic', POLICE_CANDIDATES[v]);
  console.log(`${v.padEnd(9)} PRE(vMax=35,a=8): minGap=${pre.minGap}m endGap=${pre.endGap}m peakM=${(pre.peakMeter*100).toFixed(0)}% | CAL(vMax=${POLICE_CANDIDATES[v].vMax??35},a=${POLICE_CANDIDATES[v].accel??8}): minGap=${cal.minGap}m endGap=${cal.endGap}m peakM=${(cal.peakMeter*100).toFixed(0)}%`);
}

// Test candidate police tuning on Downtown & Industrial Get the Footage!
const testFootageDrivers = [
  { name: 'grip_comp', make: () => urbanGrip({ lateral: 10.5 }) },
  { name: 'grip_fast', make: () => urbanGrip({ lateral: 12.0 }) },
  { name: 'grip_alley', make: () => urbanGrip({ lateral: 11.5, narrowCost: 0.9, throughBarricades: true }) },
  { name: 'drift_mod', make: () => urbanDrift({ lateral: 10.5, targetSlip: 30 * DEG, catchSlip: 42 * DEG, tapTime: 0.28, cooldown: 1.4 }) },
  { name: 'drift_delib', make: () => urbanDrift({ lateral: 11.5, targetSlip: 34 * DEG, catchSlip: 46 * DEG, tapTime: 0.34, cooldown: 1.1, throughBarricades: true }) },
  { name: 'drift_high', make: () => urbanDrift({ lateral: 13.0, targetSlip: 34 * DEG, catchSlip: 46 * DEG, tapTime: 0.42, cooldown: 0.95, throughBarricades: true }) },
  { name: 'bank_250', make: () => urbanBank(urbanDrift({ lateral: 11.5, targetSlip: 34 * DEG, catchSlip: 46 * DEG, tapTime: 0.34, cooldown: 1.1, throughBarricades: true }), urbanGrip({ lateral: 11.5, throughBarricades: true }), { bankAt: 250 }) },
  { name: 'bank_400', make: () => urbanBank(urbanDrift({ lateral: 12.5, targetSlip: 36 * DEG, catchSlip: 48 * DEG, tapTime: 0.38, cooldown: 1.0, throughBarricades: true }), urbanGrip({ lateral: 12.0, throughBarricades: true }), { bankAt: 400 }) },
];

console.log('\n=== 3. GET THE FOOTAGE: PRE-R4 vs CANDIDATE POLICE TUNING (8 REPRESENTATIVE DRIVERS) ===');
for (const variant of ['downtown', 'industrial']) {
  console.log(`-- ${variant.toUpperCase()} --`);
  for (const v of VEHICLE_IDS) {
    for (const h of HANDLING_IDS) {
      const defPre = createUrbanChallenge({ variant });
      const defCal = createUrbanChallenge({ variant, pursuer: POLICE_CANDIDATES[v] });
      let preEsc = 0, calEsc = 0;
      const calShows = [];
      for (const d of testFootageDrivers) {
        const rPre = driveUrbanVehicle(defPre, h, v, d.make());
        const rCal = driveUrbanVehicle(defCal, h, v, d.make());
        if (rPre.ended === 'escaped') preEsc += 1;
        if (rCal.ended === 'escaped') { calEsc += 1; calShows.push(rCal.showmanship); }
      }
      calShows.sort((a, b) => b - a);
      console.log(`  ${v.padEnd(9)} ${h.padEnd(8)} PRE esc=${preEsc}/8 -> CAL esc=${calEsc}/8  topCalShows=${JSON.stringify(calShows.slice(0, 4))}`);
    }
  }
}

// --- 4. Post-detection 'Lost them' chase test in Getaway Driver ---
// Strategy: sprint aggressively to draw pursuit, then once pursuing, take alleys/loops fast to break LOS and escape!
function baitAndEscapeDriver() {
  const fast = urbanGrip({ lateral: 12.0, narrowCost: 0.85, throughBarricades: true });
  const escape = urbanGrip({ lateral: 12.2, narrowCost: 0.75, throughBarricades: true, via: { afterCamera: 0, nodes: ['C1', 'C2', 'B2', 'B3', 'A3'] } });
  const calm = urbanGrip({ lateral: 8.5, cap: 18 });
  return (game) => {
    const run = game.challenge;
    if (run.escapes > 0 && !run.pursuing) return calm(game);
    if (run.pursuing) return escape(game);
    return fast(game);
  };
}

console.log('\n=== 4. GETAWAY DRIVER: POST-DETECTION CHASE ESCAPE (5 PHASES) ===');
for (const v of VEHICLE_IDS) {
  for (const h of HANDLING_IDS) {
    const res = { lost: 0, busted: 0, other: 0, maxPursuit: 0 };
    for (const phase of [0, 35, 70, 105, 140]) {
      const def = createDriverChallenge({ phase });
      const r = driveUrbanVehicle(def, h, v, baitAndEscapeDriver(), 155);
      if (r.outcome === 'lost them') res.lost += 1;
      else if (r.outcome === 'busted') res.busted += 1;
      else res.other += 1;
      res.maxPursuit = Math.max(res.maxPursuit, r.pursuitTime);
    }
    console.log(`  ${v.padEnd(9)} ${h.padEnd(8)} lostThem=${res.lost}/5 busted=${res.busted}/5 stealthOther=${res.other}/5 maxChase=${res.maxPursuit.toFixed(1)}s`);
  }
}

// --- 5. Circuit Tour High-Skill Ceiling Sweep & PAR Model Comparison ---
console.log('\n=== 5. CIRCUIT TOUR HIGH-SKILL CEILING SCAN (ZERO-MISTAKE TUNED DRIFT DRIVERS) ===');
const tourData = JSON.parse(readFileSync(new URL('../results/tour-calibration.json', import.meta.url), 'utf8'));
const ceilingGrid = [];
for (const targetSlip of [30, 36, 42]) {
  for (const lateral of [9.0, 10.5, 12.0]) {
    for (const tapTime of [0.26, 0.36, 0.46]) {
      ceilingGrid.push({ targetSlip: targetSlip * DEG, catchSlip: (targetSlip + 12) * DEG, lateral, tapTime, cooldown: 0.9, minCorner: 1 / 100 });
    }
  }
}

const ceilings = {};
for (const v of VEHICLE_IDS) {
  ceilings[v] = {};
  const vehicle = vehicleById(v);
  for (const h of HANDLING_IDS) {
    ceilings[v][h] = {};
    const handling = handlingById(h);
    const ratiosToStd = [];
    const ratiosToAdp = [];
    const ratiosToMusclePar = [];
    for (const tid of TRACK_IDS) {
      const track = trackById(tid);
      let bestScore = 0;
      for (const cfg of ceilingGrid) {
        const g = createGame(track, { handling, vehicle });
        startRun(g, { track, handling, vehicle });
        const drv = driftDriver(cfg);
        while (g.state !== 'finished' && g.runTime < 300) tick(g, drv(g));
        const sc = g.state === 'finished' ? g.results.score : countedScore(g);
        if (sc > bestScore) bestScore = sc;
      }
      ceilings[v][h][tid] = bestScore;
      const stdMed = tourData.standard[v][tid][h].median;
      const adpMed = v === 'muscle' ? PAR[tid][h] : tourData.adapted[v][tid][h].median;
      ratiosToStd.push(bestScore / stdMed);
      ratiosToAdp.push(bestScore / adpMed);
      ratiosToMusclePar.push(bestScore / PAR[tid][h]);
    }
    console.log(
      `  ${v.padEnd(9)} ${h.padEnd(8)} best/MusclePAR=${mean(ratiosToMusclePar).toFixed(2)}x  best/stdMed=${mean(ratiosToStd).toFixed(2)}x  best/adpMed=${mean(ratiosToAdp).toFixed(2)}x  minBest/adp=${Math.min(...ratiosToAdp).toFixed(2)}x`,
    );
  }
}

// Compare 3 candidate PAR formulas on Circuit Tour:
//   Model A: stdMedian (exact v0.9.0 skillDriver median for each car)
//   Model B: adpMedian (adapted-chassis skillDriver median)
//   Model C: Data-driven blend anchored to Muscle's ceiling ratio (so bestScore / PAR matches Muscle's 1.78-1.95x headroom!)
console.log('\n=== 6. CIRCUIT TOUR PAR MODEL COMPARISON (HEADROOM & PRO FEASIBILITY) ===');
for (const v of VEHICLE_IDS) {
  for (const h of HANDLING_IDS) {
    const mBestOverPar = mean(TRACK_IDS.map((t) => ceilings.muscle[h][t] / PAR[t][h]));
    const vBestOverStd = mean(TRACK_IDS.map((t) => ceilings[v][h][t] / tourData.standard[v][t][h].median));
    const vBestOverAdp = mean(TRACK_IDS.map((t) => ceilings[v][h][t] / (v === 'muscle' ? PAR[t][h] : tourData.adapted[v][t][h].median)));
    // What multiplier on stdMedian or adpMedian gives exact Muscle ceiling parity?
    const impliedScaleVsMusclePar = mean(TRACK_IDS.map((t) => ceilings[v][h][t] / ceilings.muscle[h][t]));
    console.log(`  ${v.padEnd(9)} ${h.padEnd(8)} MuscleCeil/PAR=${mBestOverPar.toFixed(2)}x | ThisCarCeil/stdMed=${vBestOverStd.toFixed(2)}x  ThisCarCeil/adpMed=${vBestOverAdp.toFixed(2)}x  ThisCarCeil/MuscleCeil=${impliedScaleVsMusclePar.toFixed(3)}x`);
  }
}

writeFileSync(new URL('../results/deep-dive-calibration.json', import.meta.url), `${JSON.stringify({ ceilings }, null, 2)}\n`);
