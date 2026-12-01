// Cross-worktree deterministic parity & benchmark qualification harness for Mini Drifters v0.11.0 R2B.
// Compares the R2B production integration candidate directly against:
//   1. Published v0.10.0 (9cfffde) in D:/Projects/mini-drifters (Muscle Classic & Power)
//   2. Accepted R1 prototype (6155707 / 6ed0d83 r1-control) in D:/Projects/mini-drifters-v0.11-r0-roadster
//      (Roadster Classic/Power, Street Classic/Power, Sport Classic)
//   3. Accepted R2A S2 prototype (588d26d / 6ed0d83 s2-context) in D:/Projects/mini-drifters-v0.11-r0-roadster
//      (Sport Power S2)
//   4. Accepted R1 FM I4 audio mappers & gearbox telemetry tuning
//
// Run from D:\Projects\mini-drifters-v0.11-r2b-integration:
//   node research/v0.11.0-r2b-vehicles/harness/verify-parity.mjs
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// --- Candidate (R2B Production Integration) ---
import { TUNING } from '../../../src/tuning.js';
import { trackById } from '../../../src/track.js';
import { handlingById } from '../../../src/handling.js';
import { createGame, startRun, tick } from '../../../src/game.js';
import { vehicleById, resolveVehicleTuning } from '../../../src/vehicles.js';
import { createVehicleCar, stepVehicleCar } from '../../../src/vehicle-physics.js';
import { S2_SPINOUT_POLICY, createSpinoutPolicyState, stepSpinoutPolicyScoring } from '../../../src/spinout-policy.js';
import { createScoring } from '../../../src/scoring.js';
import { mapFmI4 as prodMapFmI4, telemetryTuningForVehicle } from '../../../src/vehicle-audio.js';
import { gripDriver, driftDriver, recklessDriver } from '../../../test/support/drivers.mjs';

// --- Published v0.10.0 Baseline ---
const PROD_ROOT = 'D:/Projects/mini-drifters';
const prodGameMod = await import(pathToFileURL(`${PROD_ROOT}/src/game.js`).href);
const prodTrackMod = await import(pathToFileURL(`${PROD_ROOT}/src/track.js`).href);
const prodHandlingMod = await import(pathToFileURL(`${PROD_ROOT}/src/handling.js`).href);

// --- Accepted R1 / R2A Research Baseline ---
const LAB_ROOT = 'D:/Projects/mini-drifters-v0.11-r0-roadster';
const labSessionMod = await import(pathToFileURL(`${LAB_ROOT}/roadster-lab/vehicle-session.js`).href);
const labVehiclesMod = await import(pathToFileURL(`${LAB_ROOT}/roadster-lab/vehicles.js`).href);
const labPhysicsMod = await import(pathToFileURL(`${LAB_ROOT}/roadster-lab/vehicle-physics.js`).href);
const labPolicyMod = await import(pathToFileURL(`${LAB_ROOT}/roadster-lab/spinout-policy.js`).href);
const labAudioMod = await import(pathToFileURL(`${LAB_ROOT}/roadster-lab/roadster-audio.js`).href);
const labTrackMod = await import(pathToFileURL(`${LAB_ROOT}/src/track.js`).href);
const labHandlingMod = await import(pathToFileURL(`${LAB_ROOT}/src/handling.js`).href);
const labScoringMod = await import(pathToFileURL(`${LAB_ROOT}/src/scoring.js`).href);

const DEG = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const dt = TUNING.simStep;
const steps = (s) => Math.round(s / dt);

function sampleState(g) {
  const c = g.car;
  const sc = g.scoring;
  const lp = g.laps;
  return {
    x: c.x,
    y: c.y,
    heading: c.heading,
    vx: c.vx,
    vy: c.vy,
    speed: c.speed,
    forwardSpeed: c.forwardSpeed,
    lateralSpeed: c.lateralSpeed,
    slipAngle: c.slipAngle,
    yawRate: c.yawRate,
    steer: c.steer,
    wheelAngle: c.wheelAngle,
    wheelspin: c.wheelspin ?? 0,
    boost: c.boost ?? 0,
    drifting: sc.drifting ? 1 : 0,
    spinouts: sc.spinouts,
    score: sc.score,
    comboPoints: sc.combo ? sc.combo.points : 0,
    bestCombo: sc.bestCombo,
    lapsCompleted: lp.completed,
    lastLap: lp.lastLap ?? 0,
    lastImpact: g.lastImpact ?? 0,
  };
}

function comparePair(label, gRef, stepRef, gCand, stepCand, makeDriver, maxSeconds) {
  const drvRef = makeDriver();
  const drvCand = makeDriver();
  const hRef = createHash('sha256');
  const hCand = createHash('sha256');
  const maxDelta = {};
  let firstDiffTick = null;
  let firstDiffField = null;
  let ticks = 0;

  for (let i = 0; i < steps(maxSeconds); i += 1) {
    if (gRef.state === 'finished' && gCand.state === 'finished') break;
    const inpRef = drvRef(gRef);
    const inpCand = drvCand(gCand);
    stepRef(gRef, inpRef);
    stepCand(gCand, inpCand);
    ticks += 1;

    const a = sampleState(gRef);
    const b = sampleState(gCand);
    hRef.update(JSON.stringify(a));
    hCand.update(JSON.stringify(b));

    for (const key of Object.keys(a)) {
      const diff = Math.abs(a[key] - b[key]);
      if (diff > (maxDelta[key] ?? 0)) maxDelta[key] = diff;
      if (diff > 0 && firstDiffTick === null) {
        firstDiffTick = i + 1;
        firstDiffField = `${key}: ref=${a[key]} cand=${b[key]}`;
      }
    }
  }

  const refHash = hRef.digest('hex');
  const candHash = hCand.digest('hex');
  const exact = refHash === candHash && firstDiffTick === null;
  return {
    label,
    ticks,
    exact,
    refHash: refHash.slice(0, 16),
    candHash: candHash.slice(0, 16),
    fullCandHash: candHash,
    firstDiffTick,
    firstDiffField,
    maxDelta,
    summary: {
      lapsRef: gRef.laps.completed,
      lapsCand: gCand.laps.completed,
      bestLapRef: gRef.laps.bestLap,
      bestLapCand: gCand.laps.bestLap,
      scoreRef: gRef.scoring.score,
      scoreCand: gCand.scoring.score,
      spinoutsRef: gRef.scoring.spinouts,
      spinoutsCand: gCand.scoring.spinouts,
      stateRef: gRef.state,
      stateCand: gCand.state,
    },
  };
}

const results = {
  muscleVsV010: [],
  r1LineupVsLab: [],
  sportPowerS2VsR2A: [],
  r2aScenarios: [],
  r1Benchmarks: [],
  audioParity: [],
};

const TRACKS = ['original', 'switchback', 'dockyard', 'runway-27'];
const DRIVERS = [
  ['grip', gripDriver],
  ['drift', driftDriver],
  ['reckless', recklessDriver],
];

// 1. Muscle Classic & Power vs Published v0.10.0 (9cfffde)
for (const handlingId of ['classic', 'revised']) {
  for (const trackId of TRACKS) {
    for (const [drvName, makeDrv] of DRIVERS) {
      const gRef = prodGameMod.createGame(prodTrackMod.trackById(trackId), { handling: prodHandlingMod.handlingById(handlingId) });
      prodGameMod.startRun(gRef, { handling: prodHandlingMod.handlingById(handlingId) });
      const gCand = createGame(trackById(trackId), { handling: handlingById(handlingId), vehicle: vehicleById('muscle') });
      startRun(gCand, { handling: handlingById(handlingId), vehicle: vehicleById('muscle') });
      results.muscleVsV010.push(
        comparePair(`muscle/${handlingId}/${trackId}/${drvName}`, gRef, prodGameMod.tick, gCand, tick, makeDrv, 45),
      );
    }
  }
}

// 2. Roadster (Classic/Power), Street (Classic/Power), Sport Classic vs Accepted R1 Prototype
const r1Pairs = [
  ['roadster', 'classic'],
  ['roadster', 'revised'],
  ['street', 'classic'],
  ['street', 'revised'],
  ['sport', 'classic'],
];
for (const [vehicleId, handlingId] of r1Pairs) {
  for (const trackId of TRACKS) {
    for (const [drvName, makeDrv] of DRIVERS) {
      const labV = labVehiclesMod.vehicleById(vehicleId);
      const gRef = labSessionMod.createVehicleGame(labTrackMod.trackById(trackId), {
        handling: labHandlingMod.handlingById(handlingId),
        vehicle: labV,
        spinoutPolicy: 'r1-control',
      });
      labSessionMod.startVehicleRun(gRef, {
        handling: labHandlingMod.handlingById(handlingId),
        vehicle: labV,
        spinoutPolicy: 'r1-control',
      });
      const gCand = createGame(trackById(trackId), {
        handling: handlingById(handlingId),
        vehicle: vehicleById(vehicleId),
      });
      startRun(gCand, {
        handling: handlingById(handlingId),
        vehicle: vehicleById(vehicleId),
      });
      results.r1LineupVsLab.push(
        comparePair(`${vehicleId}/${handlingId}/${trackId}/${drvName}`, gRef, labSessionMod.tickVehicleGame, gCand, tick, makeDrv, 45),
      );
    }
  }
}

// 3. Sport Power S2 vs Accepted R2A Prototype (s2-context)
for (const trackId of TRACKS) {
  for (const [drvName, makeDrv] of DRIVERS) {
    const labV = labVehiclesMod.vehicleById('sport');
    const gRef = labSessionMod.createVehicleGame(labTrackMod.trackById(trackId), {
      handling: labHandlingMod.handlingById('revised'),
      vehicle: labV,
      spinoutPolicy: 's2-context',
    });
    labSessionMod.startVehicleRun(gRef, {
      handling: labHandlingMod.handlingById('revised'),
      vehicle: labV,
      spinoutPolicy: 's2-context',
    });
    const gCand = createGame(trackById(trackId), {
      handling: handlingById('revised'),
      vehicle: vehicleById('sport'),
    });
    startRun(gCand, {
      handling: handlingById('revised'),
      vehicle: vehicleById('sport'),
    });
    results.sportPowerS2VsR2A.push(
      comparePair(`sport/revised/${trackId}/${drvName}`, gRef, labSessionMod.tickVehicleGame, gCand, tick, makeDrv, 45),
    );
  }
}

// 4. R2A Targeted Scenarios: Tight-Corner Recovery, No-Countersteer Spin, Handbrake-Hold Spin, Hover 82 deg, 2 Hz Oscillator
{
  const runStandaloneScenario = (name, initCar, driverFn, duration) => {
    const labT = labVehiclesMod.resolveVehicleTuning(labVehiclesMod.SPORT_VEHICLE, 'revised');
    const candT = resolveVehicleTuning(vehicleById('sport'), 'revised');
    const carRef = labPhysicsMod.createVehicleCar({ x: 0, y: 0, heading: 0 }, labVehiclesMod.SPORT_VEHICLE);
    const carCand = createVehicleCar({ x: 0, y: 0, heading: 0 }, vehicleById('sport'));
    initCar(carRef);
    initCar(carCand);
    const scRef = labScoringMod.createScoring();
    const scCand = createScoring();
    const telRef = labPolicyMod.createSpinoutTelemetry('s2-context', 's2-context');
    const stCand = createSpinoutPolicyState();
    const hRef = createHash('sha256');
    const hCand = createHash('sha256');
    let ptsOver75 = 0;

    for (let i = 0; i < steps(duration); i += 1) {
      const t = i * dt;
      const inpRef = driverFn(carRef, t, i);
      const inpCand = driverFn(carCand, t, i);
      labPhysicsMod.stepVehicleCar(carRef, inpRef, 'road', dt, labT);
      stepVehicleCar(carCand, inpCand, 'road', dt, candT);

      const steerCmdRef = (inpRef.right ? 1 : 0) - (inpRef.left ? 1 : 0);
      const steerCmdCand = (inpCand.right ? 1 : 0) - (inpCand.left ? 1 : 0);

      labPolicyMod.stepVehicleScoring(scRef, telRef, {
        speed: carRef.speed, forwardSpeed: carRef.forwardSpeed, slipAngle: carRef.slipAngle,
        yawRate: carRef.yawRate, steer: carRef.steer, steerCmd: steerCmdRef, throttle: carRef.throttle,
        surface: 'road', offCourse: false, progressRate: Math.max(0, carRef.forwardSpeed),
        newGround: Math.max(0, carRef.forwardSpeed) * dt, handbrake: carRef.handbrake, impact: 0,
      }, dt, TUNING, labPolicyMod.S2_CONTEXT_POLICY, t);

      const ptsBefore = scCand.combo?.points ?? 0;
      stepSpinoutPolicyScoring(scCand, stCand, {
        speed: carCand.speed, forwardSpeed: carCand.forwardSpeed, slipAngle: carCand.slipAngle,
        yawRate: carCand.yawRate, steerCmd: steerCmdCand, surface: 'road', offCourse: false,
        progressRate: Math.max(0, carCand.forwardSpeed), newGround: Math.max(0, carCand.forwardSpeed) * dt,
        handbrake: carCand.handbrake, impact: 0,
      }, dt, TUNING, S2_SPINOUT_POLICY);
      if (Math.abs(carCand.slipAngle) >= TUNING.spinoutSlip && scCand.combo) {
        ptsOver75 += Math.max(0, scCand.combo.points - ptsBefore);
      }

      hRef.update(JSON.stringify([carRef.x, carRef.y, carRef.heading, carRef.slipAngle, scRef.score, scRef.spinouts, scRef.drifting]));
      hCand.update(JSON.stringify([carCand.x, carCand.y, carCand.heading, carCand.slipAngle, scCand.score, scCand.spinouts, scCand.drifting]));
    }
    const rH = hRef.digest('hex');
    const cH = hCand.digest('hex');
    results.r2aScenarios.push({
      name,
      exact: rH === cH,
      refHash: rH.slice(0, 16),
      candHash: cH.slice(0, 16),
      spinoutsRef: scRef.spinouts,
      spinoutsCand: scCand.spinouts,
      scoreRef: scRef.score,
      scoreCand: scCand.score,
      ptsOver75,
    });
  };

  let catchingRef = false;
  let catchingCand = false;
  // Clean tight-corner countersteer recovery
  runStandaloneScenario(
    'tight-corner-recovery',
    (c) => { c.vx = 16; c.boost = 0.55; catchingRef = false; catchingCand = false; },
    (c, t) => {
      const catching = Math.abs(c.slipAngle) * RAD_TO_DEG >= 65 || (t > 0.25 && Math.abs(c.slipAngle) * RAD_TO_DEG > 10 && c.throttle < 0.5);
      const dir = Math.abs(c.slipAngle) > 4 * DEG ? Math.sign(c.slipAngle) : 0;
      if (!catching && t < 0.55) return { up: true, down: false, left: false, right: true, handbrake: t < 0.20 };
      return { up: false, down: false, left: dir < 0, right: dir > 0, handbrake: false };
    },
    3.0,
  );
  // Genuine no-countersteer spin
  runStandaloneScenario(
    'no-countersteer-spin',
    (c) => { c.vx = 18; },
    (_c, t) => ({ up: true, down: false, left: false, right: true, handbrake: t < 0.20 }),
    3.0,
  );
  // Genuine handbrake-held spin
  runStandaloneScenario(
    'handbrake-held-spin',
    (c) => { c.vx = 22; },
    (c, t) => ({ up: t < 0.15, down: false, left: t >= 0.20, right: t < 0.20, handbrake: true }),
    2.5,
  );
}

// 5. Repeat Representative R1 Lineup Benchmarks (90 s full runs on Original, Switchback, Dockyard)
for (const vehicleId of ['muscle', 'roadster', 'street', 'sport']) {
  for (const handlingId of ['classic', 'revised']) {
    for (const trackId of ['original', 'switchback', 'dockyard']) {
      const g = createGame(trackById(trackId), { handling: handlingById(handlingId), vehicle: vehicleById(vehicleId) });
      startRun(g, { handling: handlingById(handlingId), vehicle: vehicleById(vehicleId) });
      const drv = driftDriver();
      let maxSpeed = 0;
      let peakSlipDeg = 0;
      for (let i = 0; i < steps(90) && g.state !== 'finished'; i += 1) {
        tick(g, drv(g));
        if (g.car.speed > maxSpeed) maxSpeed = g.car.speed;
        const slipDeg = Math.abs(g.car.slipAngle) * RAD_TO_DEG;
        if (g.car.speed > 5 && slipDeg > peakSlipDeg) peakSlipDeg = slipDeg;
      }
      results.r1Benchmarks.push({
        vehicleId,
        handlingId,
        trackId,
        laps: g.laps.completed,
        bestLap: g.laps.bestLap ? Number(g.laps.bestLap.toFixed(3)) : null,
        score: g.scoring.score,
        spinouts: g.scoring.spinouts,
        maxSpeed: Number(maxSpeed.toFixed(2)),
        peakSlipDeg: Number(peakSlipDeg.toFixed(1)),
      });
    }
  }
}

// 6. Audio Mapper & Telemetry Tuning Parity vs Accepted R1
for (const [vid, pid] of [['roadster', 'i4-roadster'], ['street', 'i4-street'], ['sport', 'i4-sport']]) {
  const refTuning = labAudioMod.telemetryTuningForProfile(pid, vid);
  const candTuning = telemetryTuningForVehicle(vid);
  const tuningMatch = JSON.stringify(refTuning) === JSON.stringify(candTuning);

  const testPoints = [
    { rpm: 900, throttle: 0, decel: 0, boost: 0, bov: 0 },
    { rpm: 3200, throttle: 0.45, decel: 0, boost: 0.25, bov: 0 },
    { rpm: 5800, throttle: 0.95, decel: 0, boost: 0.88, bov: 0 },
    { rpm: 6400, throttle: 0.02, decel: 0.82, boost: 0.15, bov: 0.72 },
    { rpm: 7400, throttle: 1.0, decel: 0, boost: 1.0, bov: 0 },
  ];
  let maxAudioDiff = 0;
  for (const pt of testPoints) {
    const a = labAudioMod.mapFmI4(pt, pid);
    const b = prodMapFmI4(pt, pid);
    for (const key of Object.keys(a)) {
      const d = Math.abs(a[key] - b[key]);
      if (d > maxAudioDiff) maxAudioDiff = d;
    }
  }
  results.audioParity.push({ vehicleId: vid, profileId: pid, tuningMatch, maxAudioDiff });
}

// --- Summary ---
const sections = [
  ['Muscle vs Published v0.10.0', results.muscleVsV010],
  ['R1 Lineup (Roadster/Street/Sport Classic) vs R1 Lab', results.r1LineupVsLab],
  ['Sport Power S2 vs R2A Lab', results.sportPowerS2VsR2A],
  ['R2A Standalone Scenarios', results.r2aScenarios],
];

let allExact = true;
for (const [title, rows] of sections) {
  const passed = rows.filter((r) => r.exact).length;
  console.log(`\n=== ${title}: ${passed}/${rows.length} EXACT ===`);
  for (const r of rows) {
    if (!r.exact) {
      allExact = false;
      console.log(`  DIFF ${r.label ?? r.name}: tick=${r.firstDiffTick} ${r.firstDiffField} ref=${r.refHash} cand=${r.candHash}`);
    }
  }
}

console.log('\n=== Audio Mapper & Gearbox Tuning Parity ===');
for (const a of results.audioParity) {
  console.log(`  ${a.vehicleId} (${a.profileId}): tuningMatch=${a.tuningMatch} maxMapperDiff=${a.maxAudioDiff}`);
  if (!a.tuningMatch || a.maxAudioDiff > 0) allExact = false;
}

writeFileSync(
  new URL('../parity-results.json', import.meta.url),
  `${JSON.stringify(results, null, 2)}\n`,
);
console.log(`\nOVERALL PARITY: ${allExact ? '100% BIT-FOR-BIT EXACT' : 'DIVERGENCE DETECTED'}`);
if (!allExact) process.exitCode = 1;
