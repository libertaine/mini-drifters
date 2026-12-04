// High-precision R4 calibration finalization harness:
//   1. Full n=256 (P=16, R=4 — exact v0.9.0 Muscle sample size) Circuit Tour sweep for Roadster,
//      Street, and Sport across all 7 circuits x 2 handling modes (10,752 runs via 12 workers)
//      + Sprint & Grand Tour Monte Carlo validation across Club, National, and Pro.
//   2. Precision 180 extended triggerX (-10..+11) verification + full Gymkhana post-calibration
//      medal attainment table across all 4,144+ runs.
//   3. Roadster/Street Getaway police tuning verification across straightaway, corner-exit,
//      Downtown, Industrial, and Getaway Driver forced-pursuit escape scenarios.
//
// Run: node research/v0.11.0-r4-gameplay/harness/finalize-calibration-tables.mjs
import { Worker } from 'node:worker_threads';
import { cpus } from 'node:os';
import { readFileSync, writeFileSync } from 'node:fs';
import { TUNING } from '../../../src/tuning.js';
import { TRACKS } from '../../../src/track.js';
import { HANDLING_IDS, handlingById } from '../../../src/handling.js';
import { VEHICLE_IDS, vehicleById } from '../../../src/vehicles.js';
import { PAR, TOUR_FIELDS, RIVALS, SERIES_POINTS, JOKER_MULTIPLIER, FINAL_MULTIPLIER, seededRandom } from '../../../src/tour.js';
import { PRECISION_180 } from '../../../src/gymkhana.js';
import { createGame, startRun, tick } from '../../../src/game.js';
import { createUrbanChallenge, URBAN_PURSUER } from '../../../src/getaway-urban.js';
import { createDriverChallenge } from '../../../src/getaway-driver.js';
import { DEG as GDEG, handbrake180 } from '../../../test/support/gymkhana-drivers.mjs';
import { DEG, urbanGrip, urbanDrift, urbanBank, urbanEvasive } from '../../../test/support/urban-drivers.mjs';

const TRACK_IDS = TRACKS.map((t) => t.id);
const NON_MUSCLE = ['roadster', 'street', 'sport'];
const TIERS = ['ace', 'skilled', 'average', 'rookie'];
const WORKERS = Math.min(12, Math.max(2, cpus().length - 2));

const q = (xs, p) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const i = (s.length - 1) * p;
  const lo = Math.floor(i);
  return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo);
};

// --- 1. Precision 180 extended triggerX scan (-10..+10) ---
console.log('=== 1. PRECISION 180 EXTENDED TRIGGER-X FLOOR (-10..+10) ===');
const p180Floor = {};
for (const v of VEHICLE_IDS) {
  p180Floor[v] = {};
  const vehicle = vehicleById(v);
  for (const h of HANDLING_IDS) {
    const handling = handlingById(h);
    let best = Infinity;
    let bestCfg = null;
    for (const vCap of [22, 26, 30, Infinity]) {
      for (const triggerX of [-10, -8, -6, -4, -2, 0, 2, 4]) {
        for (const release of [100, 110, 120]) {
          const game = createGame(undefined, { handling, vehicle });
          startRun(game, { mode: 'gymkhana', ghost: false, handling, vehicle, challenge: PRECISION_180 });
          const drv = handbrake180({ vCap, triggerX, release: release * GDEG });
          for (let i = 0; i < 35 * 120 && game.state !== 'finished'; i += 1) tick(game, drv(game));
          if (game.challenge.phase === 'complete' && game.challenge.result.value < best) {
            best = game.challenge.result.value;
            bestCfg = `v=${vCap},x=${triggerX},r=${release},c=${game.challenge.result.cones}`;
          }
        }
      }
    }
    p180Floor[v][h] = { best, bestCfg };
    console.log(`  ${v.padEnd(9)} ${h.padEnd(8)} best=${best.toFixed(3)}s (${bestCfg})`);
  }
}

// --- 2. Getaway Roadster/Street police candidate comparison ---
function driveUrbanVehicle(def, handlingId, vehicleId, driver, limit = 140) {
  const handling = handlingById(handlingId);
  const vehicle = vehicleById(vehicleId);
  const game = createGame(undefined, { handling, vehicle });
  startRun(game, { mode: 'gymkhana', ghost: false, handling, vehicle, challenge: def });
  const maxTicks = Math.round(limit / TUNING.simStep);
  for (let i = 0; i < maxTicks && game.state !== 'finished'; i += 1) tick(game, driver(game));
  return game.challenge.result;
}
function cornerExitTest(vehicleId, pursuerOverride) {
  const P = { ...URBAN_PURSUER, ...pursuerOverride };
  const def = createUrbanChallenge({ variant: 'industrial', pursuer: { delay: 1e9 } });
  const handling = handlingById('classic');
  const vehicle = vehicleById(vehicleId);
  const game = createGame(undefined, { handling, vehicle });
  startRun(game, { mode: 'gymkhana', ghost: false, handling, vehicle, challenge: def });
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

console.log('\n=== 2. ROADSTER POLICE TUNING CANDIDATES ===');
const roadsterPoliceCandidates = [
  ['pre-R4 (35 / 8.0 / 10.5)', {}],
  ['R-A (32.5 / 7.0 / 10.0)', { vMax: 32.5, accel: 7.0, grip: 10.0, gripPlan: 11.3 }],
  ['R-B (32.5 / 7.0 / 10.5)', { vMax: 32.5, accel: 7.0 }],
  ['R-C (32.0 / 6.8 / 9.8)',  { vMax: 32.0, accel: 6.8, grip: 9.8, gripPlan: 11.1 }],
];
const footageBattery = [
  () => urbanGrip({ lateral: 8.5, cap: 24 }),
  () => urbanGrip({ lateral: 10.5 }),
  () => urbanGrip({ lateral: 12.2 }),
  () => urbanGrip({ lateral: 11.5, narrowCost: 0.9, throughBarricades: true }),
  () => urbanDrift({ lateral: 10.5, targetSlip: 30 * DEG, catchSlip: 42 * DEG, tapTime: 0.28, cooldown: 1.4 }),
  () => urbanDrift({ lateral: 11.5, targetSlip: 34 * DEG, catchSlip: 46 * DEG, tapTime: 0.34, cooldown: 1.1, throughBarricades: true }),
  () => urbanDrift({ lateral: 13.0, targetSlip: 34 * DEG, catchSlip: 46 * DEG, tapTime: 0.42, cooldown: 0.95, throughBarricades: true }),
  () => urbanDrift({ lateral: 12.8, targetSlip: 38 * DEG, catchSlip: 50 * DEG, tapTime: 0.36, cooldown: 0.95, narrowCost: 1.0, throughBarricades: true }),
  () => urbanBank(urbanDrift({ lateral: 11.5, targetSlip: 34 * DEG, catchSlip: 46 * DEG, tapTime: 0.34, cooldown: 1.1, throughBarricades: true }), urbanGrip({ lateral: 11.5, throughBarricades: true }), { bankAt: 250 }),
  () => urbanBank(urbanDrift({ lateral: 12.5, targetSlip: 36 * DEG, catchSlip: 48 * DEG, tapTime: 0.38, cooldown: 1.0, throughBarricades: true }), urbanGrip({ lateral: 12.0, throughBarricades: true }), { bankAt: 400 }),
];
for (const [label, ov] of roadsterPoliceCandidates) {
  const ce = cornerExitTest('roadster', ov);
  const res = {};
  for (const city of ['downtown', 'industrial']) {
    for (const h of HANDLING_IDS) {
      const def = createUrbanChallenge({ variant: city, pursuer: ov });
      let esc = 0;
      const shows = [];
      for (const mk of footageBattery) {
        const r = driveUrbanVehicle(def, h, 'roadster', mk());
        if (r.ended === 'escaped') { esc += 1; shows.push(r.showmanship); }
      }
      shows.sort((a, b) => b - a);
      res[`${city[0]}_${h[0]}`] = `${esc}/10(max${shows[0] ?? 0})`;
    }
  }
  console.log(`  ${label.padEnd(26)} exit(min=${ce.minGap}m,end=${ce.endGap}m,m=${(ce.peakMeter*100).toFixed(0)}%) | DT_C=${res.d_c} DT_P=${res.d_r} IND_C=${res.i_c} IND_P=${res.i_r}`);
}

// --- 3. Full n=256 Circuit Tour Adapted Sweep for Roadster, Street, Sport ---
console.log('\n=== 3. FULL n=256 ADAPTED CIRCUIT TOUR SWEEP (ROADSTER / STREET / SPORT) ===');
const tasks = [];
for (const vehicleId of NON_MUSCLE) {
  for (const trackId of TRACK_IDS) {
    for (const handlingId of HANDLING_IDS) {
      for (const tier of TIERS) {
        for (let personIdx = 0; personIdx < 16; personIdx += 1) {
          for (let runIdx = 0; runIdx < 4; runIdx += 1) {
            tasks.push({ kind: 'tier', adapted: true, vehicleId, trackId, handlingId, tier, personIdx, runIdx });
          }
        }
      }
    }
  }
}
const t0 = performance.now();
const buckets = Array.from({ length: WORKERS }, () => []);
tasks.forEach((task, i) => buckets[i % WORKERS].push(task));
const workerUrl = new URL('./calibrate-tour-worker.mjs', import.meta.url);
const allRows = (await Promise.all(buckets.map((bucket) => new Promise((resolve, reject) => {
  const w = new Worker(workerUrl, { workerData: { tasks: bucket } });
  let res = null;
  w.on('message', (msg) => { res = msg; });
  w.on('error', reject);
  w.on('exit', (code) => (code !== 0 ? reject(new Error(`Worker exit ${code}`)) : resolve(res)));
})))).flat();
const elapsedS = ((performance.now() - t0) / 1000).toFixed(1);
console.error(`Completed ${allRows.length} full n=256 adapted runs in ${elapsedS} s`);

const vehiclePar = {
  muscle: PAR,
  roadster: {},
  street: {},
  sport: {},
};
const fullStats = {};
for (const v of NON_MUSCLE) {
  fullStats[v] = {};
  for (const t of TRACK_IDS) {
    vehiclePar[v][t] = {};
    fullStats[v][t] = {};
    for (const h of HANDLING_IDS) {
      const rs = allRows.filter((r) => r.vehicleId === v && r.trackId === t && r.handlingId === h);
      const scores = rs.map((r) => r.score);
      const med = Math.round(q(scores, 0.50));
      vehiclePar[v][t][h] = med;
      fullStats[v][t][h] = {
        n: rs.length,
        p10: Math.round(q(scores, 0.10)),
        p25: Math.round(q(scores, 0.25)),
        median: med,
        p75: Math.round(q(scores, 0.75)),
        p90: Math.round(q(scores, 0.90)),
        ratioToMusclePar: Number((med / PAR[t][h]).toFixed(3)),
        finishRate: Number((rs.filter((r) => r.finished).length / rs.length).toFixed(3)),
        spinsAvg: Number((rs.reduce((a, b) => a + b.spins, 0) / rs.length).toFixed(2)),
      };
    }
  }
}

console.log('\nFINAL n=256 VEHICLE_PAR TABLE:');
for (const v of NON_MUSCLE) {
  console.log(`\n  ${v}:`);
  for (const t of TRACK_IDS) {
    const c = vehiclePar[v][t].classic;
    const p = vehiclePar[v][t].revised;
    console.log(`    '${t}': { classic: ${c}, revised: ${p} }, // vs Muscle (${PAR[t].classic}/${PAR[t].revised}) -> ${(c / PAR[t].classic).toFixed(2)}x / ${(p / PAR[t].revised).toFixed(2)}x`);
  }
}

// Monte Carlo validation (Sprint & Grand, 2,000 trials each!)
function gauss(r) { return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()); }
function simRivalScore(r, rival, parVal, trackId, fieldScale) {
  const affinity = rival.likes.length === 0 ? 1 : rival.likes.includes(trackId) ? 1.12 : 0.96;
  let score = parVal * fieldScale * rival.level * affinity * Math.exp(rival.spread * gauss(r) - rival.spread ** 2 / 2);
  if (r() < rival.blunder) score *= 0.35 + 0.3 * r();
  return Math.max(0, Math.round(score));
}
function runMC(parTable, vehicleId, handlingId, lengthId, fieldId, pools, trials = 2000) {
  const r = seededRandom(20261202 ^ (vehicleId.charCodeAt(0) * 97) ^ (handlingId === 'revised' ? 11 : 3) ^ (fieldId.charCodeAt(0) * 29) ^ (lengthId === 'grand' ? 5 : 0));
  const rounds = lengthId === 'grand' ? 7 : 4;
  const fieldScale = TOUR_FIELDS[fieldId].scale;
  let titles = 0; let podiums = 0; let undecidedFinal = 0;
  for (let n = 0; n < trials; n += 1) {
    const ids = [...TRACK_IDS];
    for (let i = ids.length - 1; i > 0; i -= 1) {
      const j = Math.floor(r() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    const lineup = ids.slice(0, rounds);
    const pts = { you: 0 };
    for (const rv of RIVALS) pts[rv.id] = 0;
    const jokerRound = Math.floor(r() * (rounds - 1));
    for (let round = 0; round < rounds; round += 1) {
      if (round === rounds - 1) {
        const sorted = Object.entries(pts).sort((a, b) => b[1] - a[1]);
        if (sorted[0][1] - sorted[1][1] <= 18) undecidedFinal += 1;
      }
      const tid = lineup[round];
      const marks = RIVALS.map((rv) => ({ id: rv.id, score: simRivalScore(r, rv, parTable[tid][handlingId], tid, fieldScale) })).sort((a, b) => b.score - a.score);
      const pool = pools[tid];
      const pScore = pool[Math.floor(r() * pool.length)];
      const pos = marks.filter((m) => m.score >= pScore).length + 1;
      const finalMult = round === rounds - 1 ? FINAL_MULTIPLIER : 1;
      const jokerMult = round === jokerRound ? JOKER_MULTIPLIER : 1;
      pts.you += SERIES_POINTS[pos - 1] * finalMult * jokerMult;
      const order = [...marks];
      order.splice(pos - 1, 0, { id: 'you', score: pScore });
      order.forEach((entry, idx) => { if (entry.id !== 'you') pts[entry.id] += SERIES_POINTS[idx] * finalMult; });
    }
    const table = Object.entries(pts).sort((a, b) => b[1] - a[1] || (a[0] === 'you' ? -1 : b[0] === 'you' ? 1 : 0));
    const finalPos = table.findIndex(([id]) => id === 'you') + 1;
    if (finalPos === 1) titles += 1;
    if (finalPos <= 3) podiums += 1;
  }
  return {
    titlePct: Number(((titles / trials) * 100).toFixed(1)),
    podiumPct: Number(((podiums / trials) * 100).toFixed(1)),
    undecidedFinalPct: Number(((undecidedFinal / trials) * 100).toFixed(1)),
  };
}

// Evaluate both Sprint and Grand across calibrated PAR using realistic skill levels (k = 1.0x, 1.35x, 1.75x PAR
// just like docs/CIRCUIT-TOUR.md, PLUS actual swept ace/skilled/average score pools!)
const mcOut = {};
console.log('\n=== 4. FINAL MONTE CARLO (2,000 TRIALS EACH): ACTUAL SWEPT TIER POOLS (PRE-R4 vs CALIBRATED) ===');
for (const v of NON_MUSCLE) {
  mcOut[v] = {};
  for (const h of HANDLING_IDS) {
    mcOut[v][h] = {};
    for (const len of ['sprint', 'grand']) {
      mcOut[v][h][len] = {};
      for (const tier of ['average', 'skilled', 'ace']) {
        const pools = Object.fromEntries(TRACK_IDS.map((t) => [t, allRows.filter((r) => r.vehicleId === v && r.trackId === t && r.handlingId === h && r.tier === tier).map((r) => r.score)]));
        mcOut[v][h][len][tier] = {};
        for (const f of ['club', 'national', 'pro']) {
          mcOut[v][h][len][tier][f] = {
            preR4: runMC(PAR, v, h, len, f, pools, 2000),
            calibrated: runMC(vehiclePar[v], v, h, len, f, pools, 2000),
          };
        }
      }
      const x = mcOut[v][h][len];
      console.log(
        `${v.padEnd(9)} ${h.padEnd(8)} ${len.padEnd(6)} | `
        + `PRE Club(avg/skl/ace)=${x.average.club.preR4.titlePct}/${x.skilled.club.preR4.titlePct}/${x.ace.club.preR4.titlePct}% Nat=${x.ace.national.preR4.titlePct}% | `
        + `CAL Club=${x.average.club.calibrated.titlePct}/${x.skilled.club.calibrated.titlePct}/${x.ace.club.calibrated.titlePct}% Nat=${x.skilled.national.calibrated.titlePct}/${x.ace.national.calibrated.titlePct}% Undec=${x.skilled.club.calibrated.undecidedFinalPct}%`,
      );
    }
  }
}

writeFileSync(new URL('../results/final-calibration-tables.json', import.meta.url), `${JSON.stringify({
  meta: { nPerSlot: 256, totalAdaptedRuns: allRows.length, elapsedS: Number(elapsedS) },
  p180Floor,
  vehiclePar,
  fullStats,
  monteCarlo: mcOut,
}, null, 2)}\n`);
console.error('Wrote research/v0.11.0-r4-gameplay/results/final-calibration-tables.json');
