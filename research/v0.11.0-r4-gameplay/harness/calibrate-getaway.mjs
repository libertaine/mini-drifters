// Multi-vehicle Getaway calibration benchmark harness (v0.11.0 R4).
// Evaluates BOTH Getaway missions across all 4 vehicles x 2 handling modes:
//   1. Straight-line launch & police escape probe (acceleration, top speed, gap, bust risk)
//   2. Get the Footage (Downtown & Industrial) across conservative, grip, alley-agility,
//      deliberate drift, Showmanship banking, evasive, aggressive, weave, stall, donut & smash-only drivers
//   3. Getaway Driver (Downtown) across 5 patrol phase shifts x 6 driving archetypes (calm, brisk,
//      hurried, fast, fast-evasive, loud-drift)
//
// Run: node research/v0.11.0-r4-gameplay/harness/calibrate-getaway.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { TUNING } from '../../../src/tuning.js';
import { createGame, startRun, tick } from '../../../src/game.js';
import { HANDLING_IDS, handlingById } from '../../../src/handling.js';
import { VEHICLE_IDS, vehicleById, resolveVehicleTuning } from '../../../src/vehicles.js';
import { createVehicleCar, stepVehicleCar } from '../../../src/vehicle-physics.js';
import { stepCar } from '../../../src/physics.js';
import { createUrbanChallenge, URBAN_PURSUER, SHOWMANSHIP } from '../../../src/getaway-urban.js';
import { createDriverChallenge } from '../../../src/getaway-driver.js';
import { getawayMedal } from '../../../src/getaway-records.js';
import {
  DEG, urbanGrip, urbanDrift, urbanWeave, urbanBank, urbanEvasive, urbanStall, urbanDonut,
} from '../../../test/support/urban-drivers.mjs';

function driveUrbanVehicle(def, handlingId, vehicleId, driver, limit = 160) {
  const handling = handlingById(handlingId);
  const vehicle = vehicleById(vehicleId);
  const game = createGame(undefined, { handling, vehicle });
  startRun(game, { mode: 'gymkhana', ghost: false, handling, vehicle, challenge: def });
  const maxTicks = Math.round(limit / TUNING.simStep);
  for (let i = 0; i < maxTicks && game.state !== 'finished'; i += 1) {
    tick(game, driver(game));
  }
  return { phase: game.challenge.phase, reason: game.challenge.reason, result: game.challenge.result };
}

const q = (xs, p) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const i = (s.length - 1) * p;
  const lo = Math.floor(i);
  return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo);
};
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

// 1. Straight-line launch & police chase probe (unobstructed 15s flat-out straight, police 25m behind with 1s delay)
function straightEscapeProbe(vehicleId, handlingId, pursuerOverride = {}) {
  const P = { ...URBAN_PURSUER, ...pursuerOverride };
  const handling = handlingById(handlingId);
  const vehicle = vehicleById(vehicleId);
  const car = createVehicleCar({ x: 0, y: 0, heading: 0 }, vehicle);
  const vTuning = vehicleId === 'muscle' ? null : resolveVehicleTuning(vehicle, handlingId);

  let px = -P.startGap;
  let pv = 0;
  let minGap = P.startGap;
  let maxGap = P.startGap;
  let meter = 0;
  let peakMeter = 0;
  let tTo60 = null;
  const dt = TUNING.simStep;
  const throttle = { up: true, down: false, left: false, right: false, handbrake: false };

  for (let i = 0; i < Math.round(15 / dt); i += 1) {
    if (vTuning) stepVehicleCar(car, throttle, 'road', dt, vTuning);
    else stepCar(car, throttle, 'road', dt, handling.tuning);
    const t = (i + 1) * dt;
    if (tTo60 === null && car.speed >= 26.8224) tTo60 = t;
    if (t >= P.delay) {
      pv = Math.min(P.vMax, pv + P.accel * dt);
      px += pv * dt;
    }
    const gap = Math.max(0, car.x - px);
    if (gap < minGap) minGap = gap;
    if (gap > maxGap) maxGap = gap;
    meter = Math.max(0, Math.min(1, meter + (gap < 9 ? 1 / 2.0 : -0.35) * dt));
    if (meter > peakMeter) peakMeter = meter;
  }
  return {
    topSpeedMs: Number(vehicle.powertrain.topSpeed.toFixed(2)),
    pursuerVMaxMs: P.vMax,
    pursuerAccel: P.accel,
    speedEdgeMs: Number((vehicle.powertrain.topSpeed - P.vMax).toFixed(2)),
    timeTo60Mph: tTo60 ? Number(tTo60.toFixed(2)) : null,
    minGapM: Number(minGap.toFixed(2)),
    endGapM: Number(Math.max(0, car.x - px).toFixed(2)),
    maxGapM: Number(maxGap.toFixed(2)),
    peakMeter: Number(peakMeter.toFixed(3)),
  };
}

// Guarded evasive wrapper (safe in Getaway Driver when run.pursuer is initially null)
function safeEvasive(base, opts) {
  const ev = urbanEvasive(base, opts);
  return (game) => (game.challenge.pursuer ? ev(game) : base(game));
}

// 2. Get the Footage driver battery (covers conservative, grip, alley, varied drift, banking, evasive, weave, reckless)
const footageDrivers = [
  { name: 'grip_conservative', kind: 'conservative', make: () => urbanGrip({ lateral: 8.5, cap: 24 }) },
  { name: 'grip_competent', kind: 'grip', make: () => urbanGrip({ lateral: 10.5 }) },
  { name: 'grip_fast', kind: 'grip', make: () => urbanGrip({ lateral: 12.2 }) },
  { name: 'grip_alley_smash', kind: 'grip', make: () => urbanGrip({ lateral: 11.5, narrowCost: 0.9, throughBarricades: true }) },
  { name: 'drift_cautious', kind: 'drift', make: () => urbanDrift({ lateral: 9.5, targetSlip: 26 * DEG, catchSlip: 36 * DEG, tapTime: 0.22, cooldown: 1.6 }) },
  { name: 'drift_moderate', kind: 'drift', make: () => urbanDrift({ lateral: 10.5, targetSlip: 30 * DEG, catchSlip: 42 * DEG, tapTime: 0.28, cooldown: 1.4 }) },
  { name: 'drift_deliberate', kind: 'drift', make: () => urbanDrift({ lateral: 11.5, targetSlip: 34 * DEG, catchSlip: 46 * DEG, tapTime: 0.34, cooldown: 1.1, throughBarricades: true }) },
  { name: 'drift_wide_clean', kind: 'drift', make: () => urbanDrift({ lateral: 10.0, targetSlip: 34 * DEG, catchSlip: 44 * DEG, tapTime: 0.32, cooldown: 1.1, narrowCost: 1.5, throughBarricades: true }) },
  { name: 'drift_high_grip', kind: 'drift', make: () => urbanDrift({ lateral: 13.0, targetSlip: 34 * DEG, catchSlip: 46 * DEG, tapTime: 0.42, cooldown: 0.95, throughBarricades: true }) },
  { name: 'drift_aggressive', kind: 'aggressive', make: () => urbanDrift({ lateral: 12.8, targetSlip: 38 * DEG, catchSlip: 50 * DEG, tapTime: 0.36, cooldown: 0.95, narrowCost: 1.0, throughBarricades: true }) },
  { name: 'drift_alley', kind: 'aggressive', make: () => urbanDrift({ lateral: 11.8, targetSlip: 34 * DEG, catchSlip: 45 * DEG, tapTime: 0.36, cooldown: 1.0, narrowCost: 0.85, throughBarricades: true }) },
  { name: 'bank_200', kind: 'drift', make: () => urbanBank(urbanDrift({ lateral: 10.5, targetSlip: 32 * DEG, catchSlip: 42 * DEG, tapTime: 0.30, cooldown: 1.2, throughBarricades: true }), urbanGrip({ lateral: 11.0, throughBarricades: true }), { bankAt: 200 }) },
  { name: 'bank_300', kind: 'drift', make: () => urbanBank(urbanDrift({ lateral: 11.5, targetSlip: 34 * DEG, catchSlip: 46 * DEG, tapTime: 0.34, cooldown: 1.1, throughBarricades: true }), urbanGrip({ lateral: 11.5, throughBarricades: true }), { bankAt: 300 }) },
  { name: 'bank_450', kind: 'aggressive', make: () => urbanBank(urbanDrift({ lateral: 12.5, targetSlip: 36 * DEG, catchSlip: 48 * DEG, tapTime: 0.38, cooldown: 1.0, throughBarricades: true }), urbanGrip({ lateral: 12.0, throughBarricades: true }), { bankAt: 450 }) },
  { name: 'bank_high_grip', kind: 'aggressive', make: () => urbanBank(urbanDrift({ lateral: 13.5, targetSlip: 35 * DEG, catchSlip: 47 * DEG, tapTime: 0.42, cooldown: 0.95, throughBarricades: true }), urbanGrip({ lateral: 12.5, throughBarricades: true }), { bankAt: 350 }) },
  { name: 'evasive_drift', kind: 'drift', make: () => safeEvasive(urbanDrift({ lateral: 11.5, targetSlip: 34 * DEG, catchSlip: 46 * DEG, tapTime: 0.34, cooldown: 1.1, throughBarricades: true })) },
  { name: 'evasive_grip', kind: 'grip', make: () => safeEvasive(urbanGrip({ lateral: 11.5, throughBarricades: true })) },
  { name: 'weave_exploit', kind: 'exploit', make: () => urbanWeave(urbanDrift({ lateral: 11.5, targetSlip: 34 * DEG, catchSlip: 46 * DEG, tapTime: 0.34, cooldown: 1.1, throughBarricades: true }), { throughBarricades: true }) },
  { name: 'reckless_stall', kind: 'reckless', make: () => urbanStall(urbanGrip({ lateral: 10 }), { after: 150, seconds: 5 }) },
  { name: 'reckless_donut', kind: 'reckless', make: () => urbanDonut(urbanDrift({ lateral: 11 }), { after: 150, seconds: 8 }) },
];

// 3. Getaway Driver archetypes x 5 patrol phases
const driverStrategies = [
  { name: 'calm_ghost', make: () => urbanGrip({ lateral: 8, cap: 17 }) },
  { name: 'brisk_stealth', make: () => urbanGrip({ lateral: 9, cap: 21 }) },
  { name: 'hurried', make: () => urbanGrip({ lateral: 10.5, cap: 26 }) },
  { name: 'fast_chase', make: () => urbanGrip({ lateral: 11.5 }) },
  { name: 'fast_evasive', make: () => safeEvasive(urbanGrip({ lateral: 12.0, narrowCost: 0.9, throughBarricades: true }), { trigger: 14, hold: 0.55, cooldown: 3.5 }) },
  { name: 'loud_drift', make: () => urbanDrift({ lateral: 11.5, targetSlip: 34 * DEG, catchSlip: 46 * DEG, tapTime: 0.34, cooldown: 1.1, throughBarricades: true }) },
];
const PHASES = [0, 35, 70, 105, 140];

const output = {
  meta: { totalRuns: 0 },
  straightProbe: {},
  footage: { downtown: {}, industrial: {} },
  driver: {},
};

let totalRuns = 0;

console.log('=== 1. STRAIGHTAWAY 15s ESCAPE PROBE (PRE-R4 URBAN_PURSUER vMax=35, accel=8) ===');
for (const v of VEHICLE_IDS) {
  output.straightProbe[v] = {};
  for (const h of HANDLING_IDS) {
    const p = straightEscapeProbe(v, h);
    output.straightProbe[v][h] = p;
    totalRuns += 1;
    console.log(`${v.padEnd(9)} ${h.padEnd(8)} top=${p.topSpeedMs} edge=${p.speedEdgeMs >= 0 ? '+' : ''}${p.speedEdgeMs} 0-60=${p.timeTo60Mph}s minGap=${p.minGapM}m endGap=${p.endGapM}m peakBust=${(p.peakMeter * 100).toFixed(0)}%`);
  }
}

for (const variant of ['downtown', 'industrial']) {
  const def = createUrbanChallenge({ variant });
  console.log(`\n=== 2. GET THE FOOTAGE: ${variant.toUpperCase()} (PRE-R4) ===`);
  for (const v of VEHICLE_IDS) {
    output.footage[variant][v] = {};
    for (const h of HANDLING_IDS) {
      const runs = [];
      for (const drv of footageDrivers) {
        totalRuns += 1;
        const out = driveUrbanVehicle(def, h, v, drv.make(), 125);
        const r = out.result;
        runs.push({
          driver: drv.name,
          kind: drv.kind,
          ended: r.ended,
          escaped: r.ended === 'escaped',
          busted: r.ended === 'busted',
          showmanship: r.showmanship,
          driftScore: r.score,
          smashBonus: r.smashBonus,
          value: r.value,
          preR4Medal: r.value !== null ? getawayMedal(def, h, r.value) : null,
          minGap: r.minGap !== null ? Number(r.minGap.toFixed(1)) : null,
          peakMeter: Number(r.peakMeter.toFixed(2)),
          closeCalls: r.closeCalls,
          wallHits: r.wallHits,
          spins: r.spinouts,
          time: Number(r.time.toFixed(1)),
        });
      }
      const nonReckless = runs.filter((x) => x.kind !== 'reckless' && x.kind !== 'exploit');
      const escaped = nonReckless.filter((x) => x.escaped);
      const driftEscaped = escaped.filter((x) => x.kind === 'drift' || x.kind === 'aggressive');
      const showVals = driftEscaped.map((x) => x.showmanship).sort((a, b) => a - b);
      const allEscapedVals = escaped.map((x) => x.showmanship).sort((a, b) => a - b);
      const summary = {
        nonRecklessCount: nonReckless.length,
        escapedCount: escaped.length,
        bustedCount: nonReckless.filter((x) => x.busted).length,
        escapeRate: Number((escaped.length / nonReckless.length).toFixed(3)),
        bustRate: Number((nonReckless.filter((x) => x.busted).length / nonReckless.length).toFixed(3)),
        minGapAvg: Number(mean(nonReckless.map((x) => x.minGap ?? 99)).toFixed(1)),
        peakMeterAvg: Number(mean(nonReckless.map((x) => x.peakMeter)).toFixed(2)),
        driftEscapedCount: driftEscaped.length,
        showmanshipMed: showVals.length ? Math.round(q(showVals, 0.50)) : 0,
        showmanshipP75: showVals.length ? Math.round(q(showVals, 0.75)) : 0,
        showmanshipBest: allEscapedVals.length ? Math.max(...allEscapedVals) : 0,
        weaveShowmanship: runs.find((x) => x.driver === 'weave_exploit')?.value ?? null,
        recklessBusted: runs.filter((x) => x.kind === 'reckless' && x.busted).length,
        runs,
      };
      output.footage[variant][v][h] = summary;
      console.log(
        `${v.padEnd(9)} ${h.padEnd(8)} esc=${summary.escapedCount}/${summary.nonRecklessCount}(${(summary.escapeRate * 100).toFixed(0)}%) bust=${summary.bustedCount} `
        + `minGap=${summary.minGapAvg}m peakM=${(summary.peakMeterAvg * 100).toFixed(0)}% `
        + `showMed=${summary.showmanshipMed} p75=${summary.showmanshipP75} best=${summary.showmanshipBest} weave=${summary.weaveShowmanship} recklessBust=${summary.recklessBusted}/2`,
      );
    }
  }
}

console.log('\n=== 3. GETAWAY DRIVER: DOWNTOWN (5 PHASES x 6 STRATEGIES = 30 RUNS/COMBO) ===');
for (const v of VEHICLE_IDS) {
  output.driver[v] = {};
  for (const h of HANDLING_IDS) {
    const byStrategy = {};
    for (const strat of driverStrategies) {
      const outcomes = { ghost: 0, 'low profile': 0, 'lost them': 0, busted: 0, 'out of time': 0 };
      const times = [];
      const minGaps = [];
      let totalDetections = 0;
      let totalEscapes = 0;
      for (const phase of PHASES) {
        totalRuns += 1;
        const def = createDriverChallenge({ phase });
        const out = driveUrbanVehicle(def, h, v, strat.make(), 155);
        const r = out.result;
        outcomes[r.outcome] = (outcomes[r.outcome] ?? 0) + 1;
        times.push(r.time);
        if (r.minGap !== null) minGaps.push(r.minGap);
        totalDetections += r.detections;
        totalEscapes += r.escapes;
      }
      byStrategy[strat.name] = {
        outcomes,
        avgTime: Number(mean(times).toFixed(1)),
        avgMinGap: minGaps.length ? Number(mean(minGaps).toFixed(1)) : null,
        detections: totalDetections,
        escapes: totalEscapes,
      };
    }
    output.driver[v][h] = byStrategy;
    const fmt = (k) => {
      const o = byStrategy[k].outcomes;
      return `${k.slice(0, 6)}[G${o.ghost}/L${o['low profile']}/E${o['lost them']}/B${o.busted}]`;
    };
    console.log(`${v.padEnd(9)} ${h.padEnd(8)} ${driverStrategies.map((s) => fmt(s.name)).join(' ')}`);
  }
}

output.meta.totalRuns = totalRuns;
const outDir = new URL('../results/', import.meta.url);
mkdirSync(outDir, { recursive: true });
writeFileSync(new URL('../results/getaway-calibration.json', import.meta.url), `${JSON.stringify(output, null, 2)}\n`);
console.error(`Completed ${totalRuns} Getaway runs; wrote results/getaway-calibration.json`);
