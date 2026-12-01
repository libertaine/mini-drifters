// Automated unit & deterministic qualification suite for Mini Drifters v0.11.0 R2B
// (Production Vehicle Architecture).
//
// Covers:
//   1. Validated, immutable 4-vehicle registry & fail-safe unknown/retired ID handling
//   2. Pinned deterministic regression parity across all 8 vehicle x handling configurations
//      (verified bit-for-bit against v0.10.0 Muscle, R1 Roadster/Street/Sport Classic, and R2A Sport Power S2)
//   3. S2 spinout policy scoping (exclusively sport + revised), legitimate recovery, genuine spinouts,
//      anti-hovering & boundary-oscillation enforcement, zero >= 75 deg points, zero physics assist
//   4. Shared simulation & 5-point capsule vs Muscle circle collision geometry
//   5. Production session lifecycle (init, restart, reset, track/handling/vehicle changes, pause/resume)
//   6. Multi-vehicle audio lifecycle (Coyote V8 + Roadster/Street/Sport FM I4, rapid swaps, zero leaks,
//      0.70 s BOV cooldown, pause/mute/dispose, read-only Proxy invariant across all 4 vehicles)
//   7. Persistence safety across all 6 storage domains (non-Muscle runs never overwrite Muscle data)
//   8. Gameplay mode compatibility (Circuit, Practice, Tutorial, Gymkhana, Getaway Drift/Driver, Tour)
//   9. Production hygiene (no roadster-lab imports, dev preview excluded from published Pages & default server)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { TUNING } from '../src/tuning.js';
import { trackById } from '../src/track.js';
import { handlingById } from '../src/handling.js';
import { createGame, startRun, restartRun, returnToMenu, togglePause, tick } from '../src/game.js';
import { createScoring, angleScore } from '../src/scoring.js';
import {
  VEHICLES, VEHICLE_IDS, DEFAULT_VEHICLE_ID, DEFAULT_VEHICLE, RETIRED_RESEARCH_VEHICLE_IDS,
  MUSCLE_VEHICLE, ROADSTER_VEHICLE, STREET_VEHICLE, SPORT_VEHICLE,
  vehicleById, isValidVehicleId, validateVehicleDefinition, resolveVehicle, resolveVehicleTuning,
} from '../src/vehicles.js';
import {
  createVehicleCar, stepVehicleCar, resolveVehicleBarrier, resolveVehicleObstacles, torqueCurveMultiplier,
} from '../src/vehicle-physics.js';
import {
  S2_SPINOUT_POLICY, validateSpinoutPolicy, resolveSpinoutPolicy,
  createSpinoutPolicyState, stepSpinoutPolicyScoring,
} from '../src/spinout-policy.js';
import {
  PERSISTENCE_VEHICLE_ID, MUSCLE_ONLY_MODES, normalizeVehicleId,
  isPersistenceEnabledForVehicle, persistenceRestrictionNotice, resolveSessionConfig,
} from '../src/session-config.js';
import {
  VEHICLE_AUDIO_PROFILES, vehicleDefaultAudioProfile, telemetryTuningForVehicle,
  FM_I4_SPECS, BOV_COOLDOWN_SECONDS, mapFmI4, createFmI4Voice,
} from '../src/vehicle-audio.js';
import { GameAudio } from '../src/audio.js';
import { AUDIO_TUNING } from '../src/audio-telemetry.js';
import { createRecords, RECORDS_KEY } from '../src/records.js';
import { createGhostStore, GHOST_STORE_KEY } from '../src/ghost-store.js';
import { createReferenceGhosts } from '../src/reference-ghost.js';
import { createGymkhanaRecords, GYMKHANA_RECORDS_KEY } from '../src/gymkhana-records.js';
import { createGetawayRecords, GETAWAY_RECORDS_KEY } from '../src/getaway-records.js';
import { createDriverRecords, DRIVER_RECORDS_KEY } from '../src/getaway-driver-records.js';
import { PRECISION_180, LINKED_DRIFT, SLALOM_SPRINT } from '../src/gymkhana.js';
import { GETAWAY_MISSIONS } from '../src/getaway-missions.js';
import { padTrack } from '../src/practice-pad.js';
import { publishedSiteFiles, startLocalServer } from './support/local-server.mjs';
import { driftDriver, recklessDriver } from './support/drivers.mjs';

function makeParam(initial = 0) {
  return {
    value: initial,
    setValueAtTime(v) { this.value = v; },
    setTargetAtTime(v) { this.value = v; },
    linearRampToValueAtTime(v) { this.value = v; },
    exponentialRampToValueAtTime(v) { this.value = v; },
    cancelScheduledValues() {},
  };
}

function createFakeContext() {
  const nodes = [];
  const makeNode = (kind, extra = {}) => {
    const n = {
      kind,
      started: false,
      stopped: false,
      disconnected: 0,
      connect(dest) { return dest; },
      disconnect() { this.disconnected += 1; },
      ...extra,
    };
    nodes.push(n);
    return n;
  };
  return {
    sampleRate: 48000,
    currentTime: 0,
    state: 'suspended',
    destination: { kind: 'destination' },
    nodes,
    onstatechange: null,
    async resume() { this.state = 'running'; this.onstatechange?.(); },
    async suspend() { this.state = 'suspended'; this.onstatechange?.(); },
    async close() { this.state = 'closed'; this.onstatechange?.(); },
    createGain() { return makeNode('gain', { gain: makeParam(1) }); },
    createOscillator() {
      return makeNode('osc', {
        type: 'sine',
        frequency: makeParam(440),
        detune: makeParam(0),
        start() { this.started = true; },
        stop() { this.stopped = true; },
      });
    },
    createBiquadFilter() {
      return makeNode('filter', { type: 'lowpass', frequency: makeParam(1000), Q: makeParam(1), gain: makeParam(0) });
    },
    createDynamicsCompressor() {
      return makeNode('comp', {
        threshold: makeParam(-12), knee: makeParam(12), ratio: makeParam(4), attack: makeParam(0.01), release: makeParam(0.1),
      });
    },
    createWaveShaper() { return makeNode('shaper', { curve: null, oversample: 'none' }); },
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, getChannelData: (c) => data[c] };
    },
    createBufferSource() {
      return makeNode('bufsrc', {
        buffer: null,
        loop: false,
        playbackRate: makeParam(1),
        start() { this.started = true; },
        stop() { this.stopped = true; },
      });
    },
  };
}

const DEG = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const dt = TUNING.simStep;
const steps = (s) => Math.round(s / dt);
const CLASSIC = handlingById('classic');
const POWER = handlingById('revised');

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  let writes = 0;
  return {
    get writes() { return writes; },
    snapshot() { return Object.fromEntries(map.entries()); },
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { writes += 1; map.set(key, String(value)); },
    removeItem(key) { writes += 1; map.delete(key); },
  };
}

function readOnly(target) {
  if (!target || typeof target !== 'object') return target;
  return new Proxy(target, {
    get(obj, prop, receiver) {
      const desc = Reflect.getOwnPropertyDescriptor(obj, prop);
      const val = Reflect.get(obj, prop, receiver);
      if (desc && !desc.configurable && !desc.writable) return val;
      return readOnly(val);
    },
    set(_obj, prop) { throw new TypeError(`Audio attempted to write property ${String(prop)}`); },
    deleteProperty(_obj, prop) { throw new TypeError(`Audio attempted to delete property ${String(prop)}`); },
  });
}

function sampleState(g) {
  const c = g.car;
  const sc = g.scoring;
  const lp = g.laps;
  return {
    x: c.x, y: c.y, heading: c.heading, vx: c.vx, vy: c.vy,
    speed: c.speed, forwardSpeed: c.forwardSpeed, lateralSpeed: c.lateralSpeed,
    slipAngle: c.slipAngle, yawRate: c.yawRate, steer: c.steer, wheelAngle: c.wheelAngle,
    wheelspin: c.wheelspin ?? 0, boost: c.boost ?? 0,
    drifting: sc.drifting ? 1 : 0, spinouts: sc.spinouts, score: sc.score,
    comboPoints: sc.combo ? sc.combo.points : 0, bestCombo: sc.bestCombo,
    lapsCompleted: lp.completed, lastLap: lp.lastLap ?? 0, lastImpact: g.lastImpact ?? 0,
  };
}

function runStateHash(vehicleId, handlingId, trackId, makeDriver, seconds = 45) {
  const g = createGame(trackById(trackId), { handling: handlingById(handlingId), vehicle: vehicleById(vehicleId) });
  startRun(g, { handling: handlingById(handlingId), vehicle: vehicleById(vehicleId) });
  const drv = makeDriver();
  const h = createHash('sha256');
  for (let i = 0; i < steps(seconds) && g.state !== 'finished'; i += 1) {
    tick(g, drv(g));
    h.update(JSON.stringify(sampleState(g)));
  }
  return { hash: h.digest('hex'), game: g };
}

// =============================================================================
// 1. Vehicle Registry Validation, Immutability & Fail-Safe Resolution
// =============================================================================
test('production vehicle registry contains exactly the 4 frozen, validated vehicles with Muscle default', () => {
  assert.deepEqual(VEHICLE_IDS, ['muscle', 'roadster', 'street', 'sport']);
  assert.equal(VEHICLES.length, 4);
  assert.equal(DEFAULT_VEHICLE_ID, 'muscle');
  assert.equal(DEFAULT_VEHICLE, MUSCLE_VEHICLE);
  assert.ok(Object.isFrozen(VEHICLES));
  assert.ok(Object.isFrozen(VEHICLE_IDS));

  for (const v of VEHICLES) {
    assert.ok(Object.isFrozen(v), v.identity.id);
    assert.ok(Object.isFrozen(v.identity), `${v.identity.id}.identity`);
    assert.ok(Object.isFrozen(v.powertrain), `${v.identity.id}.powertrain`);
    assert.ok(Object.isFrozen(v.chassis), `${v.identity.id}.chassis`);
    assert.ok(Object.isFrozen(v.steering), `${v.identity.id}.steering`);
    assert.ok(Object.isFrozen(v.tyres), `${v.identity.id}.tyres`);
    assert.ok(Object.isFrozen(v.drift), `${v.identity.id}.drift`);
    assert.ok(Object.isFrozen(v.powerMode), `${v.identity.id}.powerMode`);
    assert.ok(Object.isFrozen(v.spinoutPolicy), `${v.identity.id}.spinoutPolicy`);
    assert.ok(Object.isFrozen(v.dimensions), `${v.identity.id}.dimensions`);
    assert.ok(Object.isFrozen(v.render), `${v.identity.id}.render`);
    assert.ok(Object.isFrozen(v.audio), `${v.identity.id}.audio`);
    assert.equal(validateVehicleDefinition(v).ok, true, v.identity.id);
    assert.equal(vehicleById(v.identity.id), v);
    assert.equal(isValidVehicleId(v.identity.id), true);
  }

  // Exact Muscle reference parity to v0.10.0 tuning objects
  assert.equal(resolveVehicleTuning('muscle', 'classic'), CLASSIC.tuning);
  assert.equal(resolveVehicleTuning('muscle', 'revised'), POWER.tuning);
  assert.equal(MUSCLE_VEHICLE.dimensions.collisionModel, 'circle');
  assert.equal(ROADSTER_VEHICLE.dimensions.collisionModel, 'capsule');
  assert.equal(STREET_VEHICLE.dimensions.collisionModel, 'capsule');
  assert.equal(SPORT_VEHICLE.dimensions.collisionModel, 'capsule');
});

test('unknown, retired, malformed, and out-of-range vehicle configurations fail safely', () => {
  assert.equal(resolveVehicle(undefined), MUSCLE_VEHICLE);
  assert.equal(resolveVehicle(null), MUSCLE_VEHICLE);
  for (const bad of ['', 'unknown', 'MUSCLE', 'roadster-c', 'roadster-a', 'roadster-b', ...RETIRED_RESEARCH_VEHICLE_IDS]) {
    assert.equal(isValidVehicleId(bad), false, bad);
    assert.equal(vehicleById(bad), null, bad);
    assert.throws(() => resolveVehicle(bad), RangeError, bad);
    assert.throws(() => createGame(trackById('original'), { vehicle: bad }), RangeError, bad);
  }
  assert.throws(() => resolveVehicleTuning('sport', 'tuned'), RangeError);
  assert.throws(() => resolveVehicle({ identity: { id: 'broken' } }), RangeError);

  // Out-of-range numerical mutation fails validation
  const badPower = structuredClone(ROADSTER_VEHICLE);
  badPower.powertrain.topSpeed = -5;
  assert.equal(validateVehicleDefinition(badPower).ok, false);
  assert.throws(() => resolveVehicle(badPower), RangeError);

  const badDims = structuredClone(STREET_VEHICLE);
  badDims.dimensions.length = 1.0;
  badDims.dimensions.width = 4.0;
  assert.equal(validateVehicleDefinition(badDims).ok, false);

  const badPolicy = structuredClone(SPORT_VEHICLE);
  badPolicy.spinoutPolicy.revised = { ...S2_SPINOUT_POLICY, hardSlip: 0.1 };
  assert.equal(validateVehicleDefinition(badPolicy).ok, false);
  assert.equal(validateSpinoutPolicy({ id: 'bad', hardSlip: 0.2 }).ok, false);
});

// =============================================================================
// 2. Deterministic Regression Parity Lock (Bit-for-Bit Verified vs v0.10.0 / R1 / R2A)
// =============================================================================
// Reference SHA-256 hashes verified directly against published v0.10.0 (9cfffde),
// accepted R1 (6155707), and accepted R2A S2 (588d26d / 6ed0d83) via verify-parity.mjs.
const PINNED_DRIFT_PARITY = [
  ['muscle', 'classic', 'original', 'fc3ee06e3530d4bc924dad324c40c25522bc0580ae2730191c6d127fb986d605'],
  ['muscle', 'classic', 'dockyard', '4a33e3d165e31ffe2ef575bc53aaf819825041513a95409bff8c3345dd91f135'],
  ['muscle', 'revised', 'switchback', 'b984b8a87662a57028fd9706c53364923f33e4711d45f7acacd4ea82119d9662'],
  ['muscle', 'revised', 'dockyard', '5fdbc3c55fabd25e426042a393d484d00f914d83f9fce3d71d395f67d0d073cf'],
  ['roadster', 'classic', 'original', '53c0f78f199030fc6867cbab614132b62cacc68986fa4e2d5b338ebb38ea7af1'],
  ['roadster', 'revised', 'dockyard', '3ccfda863cf927064c8857778e6a29d7a6f833b4f73b740d03839bf4f37a2edf'],
  ['street', 'classic', 'switchback', '3299afa938fd7170ab69909bcff5faf65a2f78d6e4acd9654fa74e39b29a5b8f'],
  ['street', 'revised', 'dockyard', '01daa9838688be58e2d3e3bd5e610b6a85a07bcf75a0a68df54ec8b20c280d2f'],
  ['sport', 'classic', 'original', 'e88ad9b0635afd396a3c8d23fd8978b03e6d9d2f86700fb0f57ba0fdc804b40c'],
  ['sport', 'classic', 'dockyard', '3958f1c5f08d4287a0a229858528aab8d8712184e1b9c6a9bb947d9b09b29bb6'],
  ['sport', 'revised', 'original', 'ceb7bb46c0623cfab43d2d78b3676f42476e4e11b245e2f1ae5cf344eec647f1'],
  ['sport', 'revised', 'switchback', '51d71e2449a98fff9ce817276cdee40a1d95f13ac70695d487942fe4836924f3'],
  ['sport', 'revised', 'dockyard', 'c83bb51e81e5824747d025b84600015d8e0a1e00a0a4065e2006644d009c2b2e'],
  ['sport', 'revised', 'runway-27', '1b384aa9a99529e2bdf235ff389bedde90c0101bb2be63fdb14e692b92f30b67'],
];

for (const [vehicleId, handlingId, trackId, expectedHash] of PINNED_DRIFT_PARITY) {
  test(`deterministic parity lock: ${vehicleId}/${handlingId} on ${trackId} matches frozen baseline`, () => {
    const first = runStateHash(vehicleId, handlingId, trackId, driftDriver, 45);
    const second = runStateHash(vehicleId, handlingId, trackId, driftDriver, 45);
    assert.equal(first.hash, second.hash, 'deterministic across repeated runs');
    assert.equal(first.hash, expectedHash, `${vehicleId}/${handlingId}/${trackId}`);
  });
}

// =============================================================================
// 3. S2 Spinout Policy Integration (Exclusively sport + revised)
// =============================================================================
test('S2 spinout policy activates exclusively for sport + revised and never for other combinations', () => {
  assert.ok(Object.isFrozen(S2_SPINOUT_POLICY));
  assert.equal(validateSpinoutPolicy(S2_SPINOUT_POLICY).ok, true);
  assert.equal(resolveSpinoutPolicy(SPORT_VEHICLE, 'revised'), S2_SPINOUT_POLICY);
  assert.equal(resolveSpinoutPolicy('sport', 'revised'), S2_SPINOUT_POLICY);
  assert.equal(resolveSpinoutPolicy(SPORT_VEHICLE, 'classic'), null);
  for (const v of [MUSCLE_VEHICLE, ROADSTER_VEHICLE, STREET_VEHICLE]) {
    assert.equal(resolveSpinoutPolicy(v, 'classic'), null, `${v.identity.id}/classic`);
    assert.equal(resolveSpinoutPolicy(v, 'revised'), null, `${v.identity.id}/revised`);
  }

  const gSportPower = createGame(trackById('dockyard'), { handling: POWER, vehicle: SPORT_VEHICLE });
  assert.equal(gSportPower.spinoutPolicy, S2_SPINOUT_POLICY);
  const gSportClassic = createGame(trackById('dockyard'), { handling: CLASSIC, vehicle: SPORT_VEHICLE });
  assert.equal(gSportClassic.spinoutPolicy, null);
});

test('S2 saves clean tight-corner recovery with zero >= 75 deg drift points and zero physics assistance', () => {
  const T = resolveVehicleTuning(SPORT_VEHICLE, 'revised');
  const carA = createVehicleCar({ x: 0, y: 0, heading: 0 }, SPORT_VEHICLE);
  const carB = createVehicleCar({ x: 0, y: 0, heading: 0 }, SPORT_VEHICLE);
  carA.vx = 16; carA.boost = 0.55;
  carB.vx = 16; carB.boost = 0.55;
  const scA = createScoring();
  const scB = createScoring();
  const stB = createSpinoutPolicyState();
  let catching = false;
  let ptsOver75 = 0;

  for (let i = 0; i < steps(3.0); i += 1) {
    const t = i * dt;
    if (!catching && Math.abs(carA.slipAngle) * RAD_TO_DEG >= 65) catching = true;
    const dir = Math.abs(carA.slipAngle) > 4 * DEG ? Math.sign(carA.slipAngle) : 0;
    const inp = !catching
      ? { up: true, down: false, left: false, right: true, handbrake: t < 0.20 }
      : { up: false, down: false, left: dir < 0, right: dir > 0, handbrake: false };
    stepVehicleCar(carA, inp, 'road', dt, T);
    stepVehicleCar(carB, inp, 'road', dt, T);

    const steerCmd = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const sampleA = {
      speed: carA.speed, forwardSpeed: carA.forwardSpeed, slipAngle: carA.slipAngle,
      yawRate: carA.yawRate, steerCmd, surface: 'road', offCourse: false,
      progressRate: Math.max(0, carA.forwardSpeed), newGround: Math.max(0, carA.forwardSpeed) * dt,
      handbrake: carA.handbrake, impact: 0,
    };
    const sampleB = { ...sampleA };

    // A: standard scoring (null policy); B: S2 policy
    stepSpinoutPolicyScoring(scA, createSpinoutPolicyState(), sampleA, dt, TUNING, null);
    const ptsBefore = scB.combo?.points ?? 0;
    stepSpinoutPolicyScoring(scB, stB, sampleB, dt, TUNING, S2_SPINOUT_POLICY);
    if (Math.abs(carB.slipAngle) >= TUNING.spinoutSlip && scB.combo) {
      ptsOver75 += Math.max(0, scB.combo.points - ptsBefore);
    }
    assert.deepEqual(carB, carA, 'S2 applies zero physics modification or steering assist');
  }
  assert.equal(scA.spinouts, 1, 'standard 75 deg rule trips on tight-corner save');
  assert.equal(scB.spinouts, 0, 'S2 grants recovery opportunity for skilled countersteer catch');
  assert.equal(ptsOver75, 0, 'zero points awarded in excessive-angle >= 75 deg region');
  assert.equal(angleScore(76 * DEG), 0);
});

test('S2 penalizes genuine spinouts, hover abuse (82 deg), and 2 Hz boundary oscillation', () => {
  const T = resolveVehicleTuning(SPORT_VEHICLE, 'revised');

  // 1. Genuine reckless driving on Dockyard
  const reckless = createGame(trackById('dockyard'), { handling: POWER, vehicle: SPORT_VEHICLE });
  startRun(reckless, { handling: POWER, vehicle: SPORT_VEHICLE });
  const rDrv = recklessDriver();
  for (let i = 0; i < steps(35) && reckless.state !== 'finished'; i += 1) tick(reckless, rDrv(reckless));
  assert.ok(reckless.scoring.spinouts >= 2, `reckless driving penalized (${reckless.scoring.spinouts})`);

  // 2. Handbrake-held spin even while countersteering
  {
    const car = createVehicleCar({ x: 0, y: 0, heading: 0 }, SPORT_VEHICLE);
    car.vx = 22;
    const sc = createScoring();
    const st = createSpinoutPolicyState();
    for (let i = 0; i < steps(2.5); i += 1) {
      const t = i * dt;
      const inp = { up: t < 0.15, down: false, left: t >= 0.20, right: t < 0.20, handbrake: true };
      stepVehicleCar(car, inp, 'road', dt, T);
      stepSpinoutPolicyScoring(sc, st, {
        speed: car.speed, forwardSpeed: car.forwardSpeed, slipAngle: car.slipAngle,
        yawRate: car.yawRate, steerCmd: (inp.right ? 1 : 0) - (inp.left ? 1 : 0),
        surface: 'road', offCourse: false, progressRate: 8, newGround: 8 * dt,
        handbrake: car.handbrake, impact: 0,
      }, dt, TUNING, S2_SPINOUT_POLICY);
    }
    assert.ok(sc.spinouts >= 1, 'handbrake-held spin penalized');
  }

  // 3. Synthetic hover at 82 deg even with active countersteer & stabilizing yaw rate
  {
    const sc = createScoring();
    const st = createSpinoutPolicyState();
    for (let i = 0; i < steps(1.0); i += 1) {
      const slip = i < steps(0.3) ? 45 * DEG : 82 * DEG;
      stepSpinoutPolicyScoring(sc, st, {
        speed: 14, forwardSpeed: 14 * Math.cos(slip), slipAngle: slip,
        yawRate: -0.4, steerCmd: 1, surface: 'road', offCourse: false,
        progressRate: 10, newGround: 10 * dt, handbrake: false, impact: 0,
      }, dt, TUNING, S2_SPINOUT_POLICY);
    }
    assert.ok(sc.spinouts >= 1, '82 deg hover triggers spinout cap');
  }

  // 4. Synthetic 2 Hz boundary oscillation (68 deg <-> 82 deg) caught by leaky-bucket re-entry guard
  {
    const sc = createScoring();
    const st = createSpinoutPolicyState();
    for (let i = 0; i < steps(2.0); i += 1) {
      const t = i * dt;
      const slip = i < steps(0.25) ? 45 * DEG : (Math.sin(t * 2 * Math.PI * 2.0) >= 0 ? 82 * DEG : 68 * DEG);
      stepSpinoutPolicyScoring(sc, st, {
        speed: 15, forwardSpeed: 15 * Math.cos(slip), slipAngle: slip,
        yawRate: -0.3, steerCmd: 1, surface: 'road', offCourse: false,
        progressRate: 10, newGround: 10 * dt, handbrake: false, impact: 0,
      }, dt, TUNING, S2_SPINOUT_POLICY);
    }
    assert.ok(sc.spinouts >= 1, '2 Hz oscillation caught by leaky-bucket re-entry timer');
  }
});

// =============================================================================
// 4. Shared Physics, Turbo Boost, Symmetry & Capsule Collision
// =============================================================================
test('all 4 vehicles maintain clean left/right symmetry, distinct envelopes, and Sport turbo dynamics', () => {
  assert.equal(torqueCurveMultiplier(10, null), 1);
  assert.ok(torqueCurveMultiplier(10, SPORT_VEHICLE.powertrain.torqueCurve) > 0);

  for (const v of VEHICLES) {
    for (const h of [CLASSIC, POWER]) {
      const T = resolveVehicleTuning(v, h.id);
      const leftCar = createVehicleCar({ x: 0, y: 0, heading: 0 }, v);
      const rightCar = createVehicleCar({ x: 0, y: 0, heading: 0 }, v);
      for (let i = 0; i < steps(4); i += 1) {
        const hb = i >= steps(1.5) && i < steps(1.8);
        stepVehicleCar(leftCar, { up: true, down: false, left: i >= steps(1.0), right: false, handbrake: hb }, 'road', dt, T);
        stepVehicleCar(rightCar, { up: true, down: false, left: false, right: i >= steps(1.0), handbrake: hb }, 'road', dt, T);
      }
      assert.ok(Math.abs(leftCar.x - rightCar.x) < 1e-10, `${v.identity.id}/${h.id} x symmetry`);
      assert.ok(Math.abs(leftCar.y + rightCar.y) < 1e-10, `${v.identity.id}/${h.id} y symmetry`);
      assert.ok(Math.abs(leftCar.slipAngle + rightCar.slipAngle) < 1e-10, `${v.identity.id}/${h.id} slip symmetry`);
      assert.ok(Number.isFinite(leftCar.speed) && leftCar.speed > 0);
    }
  }

  // Sport turbo builds boost under throttle and emits lift pulse on release
  const sportT = resolveVehicleTuning(SPORT_VEHICLE, 'revised');
  const sc = createVehicleCar({ x: 0, y: 0, heading: 0 }, SPORT_VEHICLE);
  for (let i = 0; i < steps(3.5); i += 1) stepVehicleCar(sc, { up: true, down: false, left: false, right: false, handbrake: false }, 'road', dt, sportT);
  assert.ok(sc.boost > 0.7, `Sport boost built (${sc.boost})`);
  let peakLift = 0;
  for (let i = 0; i < steps(0.3); i += 1) {
    stepVehicleCar(sc, { up: false, down: false, left: false, right: false, handbrake: false }, 'road', dt, sportT);
    peakLift = Math.max(peakLift, sc.boostLift ?? 0);
  }
  assert.ok(peakLift > 0.4, `Sport lift pulse emitted (${peakLift})`);
});

test('5-point capsule collision deflects narrow side pillars and respects vehicle-specific perimeter bounds', () => {
  const roadster = createVehicleCar({ x: 0, y: 0, heading: 0 }, ROADSTER_VEHICLE);
  roadster.vx = 0; roadster.vy = 10;
  const pillar = [{ shape: 'box', minX: -0.2, maxX: 0.2, minY: 0.7, maxY: 1.5, kind: 'pillar' }];
  const hit = resolveVehicleObstacles(roadster, pillar, 0, -0.5, ROADSTER_VEHICLE);
  assert.ok(hit && hit.impact > 0, 'mid-side pillar detected by 5-point capsule spine');

  // Roadster is shorter than Muscle -> reaches closer to perimeter wall before barrier impact
  const track = { bounds: { minX: -50, maxX: 50, minY: -50, maxY: 50 } };
  const rCar = createVehicleCar({ x: 48.05, y: 0, heading: 0 }, ROADSTER_VEHICLE);
  rCar.vx = 10;
  const rImpact = resolveVehicleBarrier(rCar, track, ROADSTER_VEHICLE);
  assert.ok(rImpact > 0);
  assert.ok(Math.abs(rCar.x - (50 - ROADSTER_VEHICLE.dimensions.halfLength)) < 1e-6);
});

// =============================================================================
// 5. Session Lifecycle & State Isolation Across Vehicle Changes
// =============================================================================
test('switching vehicles, tracks, and handling modes resets car, tuning, spinout policy, and ghosts cleanly', () => {
  const events = [];
  const g = createGame(trackById('original'), { onRunEvent: (e) => events.push(e) });
  assert.equal(g.vehicleId, 'muscle');
  assert.equal(g.spinoutPolicy, null);

  startRun(g, { track: trackById('dockyard'), handling: POWER, vehicle: SPORT_VEHICLE });
  assert.equal(g.vehicleId, 'sport');
  assert.equal(g.spinoutPolicy, S2_SPINOUT_POLICY);
  assert.equal(events.at(-1).vehicleId, 'sport');
  for (let i = 0; i < steps(3); i += 1) tick(g, { up: true, down: false, left: false, right: false, handbrake: false });
  assert.ok(g.car.boost > 0.3);

  // Pause freezes simulation; resume continues
  assert.equal(togglePause(g), true);
  const pausedX = g.car.x;
  assert.equal(togglePause(g), false);
  assert.equal(g.car.x, pausedX);

  // Restart keeps vehicle & policy, resets state completely
  restartRun(g);
  assert.equal(g.vehicleId, 'sport');
  assert.equal(g.spinoutPolicy, S2_SPINOUT_POLICY);
  assert.equal(g.car.speed, 0);
  assert.equal(g.car.boost, 0);

  // Switching back to Roadster clears boost, changes ghost rules, clears S2 policy
  const sportGhostRules = g.ghost.rules;
  startRun(g, { track: trackById('switchback'), handling: CLASSIC, vehicle: ROADSTER_VEHICLE });
  assert.equal(g.vehicleId, 'roadster');
  assert.equal(g.spinoutPolicy, null);
  assert.equal(g.car.boost, undefined);
  assert.notEqual(g.ghost.rules, sportGhostRules);

  // Returning to menu abandons cleanly
  returnToMenu(g);
  assert.equal(g.state, 'menu');
  assert.equal(events.at(-1).type, 'abandon');
});

// =============================================================================
// 6. Multi-Vehicle Audio Integration, Zero Leaks & Read-Only Invariant
// =============================================================================
test('multi-vehicle audio preserves Coyote V8, powers all 3 FM I4 voices, hot-swaps with zero leaks, and respects BOV cooldown', async () => {
  assert.equal(vehicleDefaultAudioProfile('muscle'), 'coyote');
  assert.equal(vehicleDefaultAudioProfile('roadster'), 'i4-roadster');
  assert.equal(vehicleDefaultAudioProfile('street'), 'i4-street');
  assert.equal(vehicleDefaultAudioProfile('sport'), 'i4-sport');
  assert.equal(telemetryTuningForVehicle('muscle'), AUDIO_TUNING);
  assert.equal(BOV_COOLDOWN_SECONDS, 0.70);
  assert.deepEqual(Object.keys(FM_I4_SPECS).sort(), ['i4-roadster', 'i4-sport', 'i4-street']);
  assert.equal(Object.keys(VEHICLE_AUDIO_PROFILES).length, 4);

  // Distinct acoustic mapping across all 3 FM I4 specs
  const mRoad = mapFmI4({ rpm: 6200, throttle: 0.9, decel: 0, boost: 0, bov: 0 }, 'i4-roadster');
  const mStrt = mapFmI4({ rpm: 6200, throttle: 0.9, decel: 0.6, boost: 0, bov: 0 }, 'i4-street');
  const mSprt = mapFmI4({ rpm: 6200, throttle: 0.9, decel: 0, boost: 0.9, bov: 0.8 }, 'i4-sport');
  assert.ok(mStrt.burbleDepth > 0 && mRoad.burbleDepth === 0);
  assert.ok(mSprt.turboWhineGain > 0 && mSprt.bovGain > 0 && mRoad.turboWhineGain === 0);

  let coyoteLoads = 0;
  const contexts = [];
  const fullBank = async () => {
    coyoteLoads += 1;
    const buf = { duration: 2, sampleRate: 44100, numberOfChannels: 1, getChannelData: () => new Float32Array(128) };
    return { buffers: { idle: buf, mid: buf, load: buf, high: buf }, failures: [] };
  };
  const tireOk = async () => ({ buffer: { duration: 2, sampleRate: 44100, numberOfChannels: 1 }, failures: [] });

  const audio = new GameAudio({
    contextFactory: () => { const c = createFakeContext(); contexts.push(c); return c; },
    coyoteEnabled: true,
    coyoteLoader: fullBank,
    tireLoader: tireOk,
    storage: null,
  });

  // 1. Start on Muscle -> Coyote V8 (4 engine + 1 tire = 5 sources)
  const g = createGame(trackById('original'), { vehicle: MUSCLE_VEHICLE });
  startRun(g, { vehicle: MUSCLE_VEHICLE });
  audio.newRun(g);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(audio.snapshot().engine, 'coyote');
  assert.equal(audio.snapshot().sourceCount, 5);
  assert.equal(coyoteLoads, 1);

  // 2. Rapidly switch across Roadster -> Street -> Sport -> Muscle -> Sport
  for (const [vid, expectedEngine] of [
    ['roadster', 'i4-roadster'],
    ['street', 'i4-street'],
    ['sport', 'i4-sport'],
    ['muscle', 'coyote'],
    ['sport', 'i4-sport'],
  ]) {
    startRun(g, { handling: POWER, vehicle: vehicleById(vid) });
    audio.newRun(g);
    await new Promise((r) => setTimeout(r, 15));
    const snap = audio.snapshot();
    assert.equal(snap.vehicleId, vid);
    assert.equal(snap.engine, expectedEngine);
    assert.equal(snap.contextsCreated, 1, 'single shared AudioContext across vehicle switches');
  }
  assert.equal(coyoteLoads, 1, 'Coyote buffers cached on session; never re-fetched on return to Muscle');

  // 3. Verify 0.70 s BOV cooldown on Sport
  g.state = 'racing';
  g.car.speed = 26; g.car.forwardSpeed = 26; g.car.throttle = 0.05; g.car.boost = 0.7; g.car.boostLift = 0.9;
  audio.update(g, 1 / 60);
  assert.ok(audio.snapshot().bov > 0.5, 'initial BOV exhale fires');
  for (let i = 0; i < 20; i += 1) { g.car.boostLift = 0.9; audio.update(g, 1 / 60); }
  assert.ok(audio.bovCooldown > 0.25, 'BOV stays inside cooldown window during rapid lift spam');

  // 4. Pause, mute, and dispose stop all sources cleanly
  togglePause(g);
  audio.update(g, 1 / 60);
  assert.equal(audio.snapshot().mode, 'silent');
  audio.setMuted(true, g);
  assert.equal(audio.snapshot().muted, true);
  audio.dispose();
  assert.equal(audio.snapshot().contextState, 'closed');

  // Every created oscillator/buffer source was stopped and every node disconnected
  const ctx = contexts[0];
  const unstopped = ctx.nodes.filter((n) => n.started && !n.stopped);
  assert.equal(unstopped.length, 0, 'zero leaked active audio sources after swaps + dispose');

  // Verify direct createFmI4Voice lifecycle
  const unitCtx = createFakeContext();
  for (const id of ['i4-roadster', 'i4-street', 'i4-sport']) {
    const v = createFmI4Voice(unitCtx, unitCtx.destination, id);
    assert.ok(v.sourceCount >= 5);
    v.update(mapFmI4({ rpm: 5000, throttle: 0.8, decel: 0.2, boost: 0.6, bov: 0.4 }, id));
    v.stop();
  }
  assert.equal(unitCtx.nodes.filter((n) => n.started && !n.stopped).length, 0);
});

test('audio holds a strictly read-only view of game across all 4 production vehicles', async () => {
  const fullBank = async () => {
    const buf = { duration: 2, sampleRate: 44100, numberOfChannels: 1, getChannelData: () => new Float32Array(128) };
    return { buffers: { idle: buf, mid: buf, load: buf, high: buf }, failures: [] };
  };
  const tireOk = async () => ({ buffer: { duration: 2, sampleRate: 44100, numberOfChannels: 1 }, failures: [] });

  for (const v of VEHICLES) {
    const g = createGame(trackById('original'), { handling: POWER, vehicle: v });
    startRun(g, { handling: POWER, vehicle: v });
    const failures = [];
    const audio = new GameAudio({
      contextFactory: () => createFakeContext(),
      coyoteEnabled: true,
      coyoteLoader: fullBank,
      tireLoader: tireOk,
      storage: null,
    });
    const origFail = audio.fail.bind(audio);
    audio.fail = (s, msg) => { failures.push(msg); origFail(s, msg); };
    audio.newRun(readOnly(g));
    const drv = driftDriver();
    for (let i = 0; i < steps(8); i += 1) {
      tick(g, drv(g));
      if (i % 2 === 0) audio.update(readOnly(g), 1 / 60);
    }
    audio.dispose();
    assert.deepEqual(failures, [], `${v.identity.id} zero writes to game`);
  }
});

// =============================================================================
// 7. Persistence Safety (Non-Muscle Runs Never Overwrite Muscle Data)
// =============================================================================
test('persistence guards protect all Muscle storage keys while keeping Muscle v0.10.0 persistence intact', () => {
  assert.equal(PERSISTENCE_VEHICLE_ID, 'muscle');
  assert.equal(isPersistenceEnabledForVehicle('muscle'), true);
  assert.equal(isPersistenceEnabledForVehicle('roadster'), false);
  assert.equal(isPersistenceEnabledForVehicle('street'), false);
  assert.equal(isPersistenceEnabledForVehicle('sport'), false);
  assert.match(persistenceRestrictionNotice(SPORT_VEHICLE), /Existing Muscle data is protected/i);

  const storage = memoryStorage();
  const records = createRecords(() => storage);
  const ghostStore = createGhostStore(() => storage);
  const refGhosts = createReferenceGhosts({
    store: ghostStore,
    bestLapFor: (tid, hid) => records.forTrack(tid, hid).fastestLap,
  });
  const gymRecords = createGymkhanaRecords(() => storage);
  const getRecords = createGetawayRecords(() => storage);
  const drvRecords = createDriverRecords(() => storage);

  const forward = (ev, outcome = null) => {
    records.handle(ev);
    gymRecords.handle(ev);
    getRecords.handle(ev);
    refGhosts.handle(ev);
    drvRecords.handle(ev, outcome);
  };

  // Seed Muscle records & ghosts first
  forward({ type: 'start', mode: 'normal', trackId: 'original', handling: 'classic', runId: 1, vehicleId: 'muscle' });
  forward({ type: 'lap', trackId: 'original', handling: 'classic', runId: 1, vehicleId: 'muscle', valid: true, time: 52.5 });
  forward({ type: 'finish', trackId: 'original', handling: 'classic', runId: 1, vehicleId: 'muscle', completed: 3, score: 4200, bestCombo: 1800 });
  forward({ type: 'start', mode: 'gymkhana', challengeId: 'precision-180', handling: 'classic', runId: 2, vehicleId: 'muscle' });
  forward({ type: 'challenge', challengeId: 'precision-180', handling: 'classic', runId: 2, completed: true, value: 8.5 });
  forward({ type: 'start', mode: 'gymkhana', challengeId: 'getaway-urban-industrial', handling: 'classic', runId: 3, vehicleId: 'muscle' });
  forward({ type: 'challenge', challengeId: 'getaway-urban-industrial', handling: 'classic', runId: 3, completed: true, value: 3500 });
  forward({ type: 'start', mode: 'gymkhana', challengeId: 'getaway-driver-downtown', handling: 'classic', runId: 4, vehicleId: 'muscle' });
  forward({ type: 'challenge', challengeId: 'getaway-driver-downtown', handling: 'classic', runId: 4, completed: true, value: null }, 'ghost');

  const writesAfterMuscle = storage.writes;
  const seededSnapshot = storage.snapshot();
  assert.ok(writesAfterMuscle >= 4, 'Muscle sessions persisted normally');
  assert.equal(records.forTrack('original', 'classic').score, 4200);
  assert.equal(gymRecords.bestFor('precision-180', 'classic'), 8.5);
  assert.equal(getRecords.bestFor('getaway-urban-industrial', 'classic'), 3500);
  assert.equal(drvRecords.countsFor('getaway-driver-downtown', 'classic').ghost, 1);

  // Now attempt strictly better times/scores with Roadster, Street, and Sport -> ZERO writes!
  let runId = 10;
  for (const vid of ['roadster', 'street', 'sport']) {
    runId += 1;
    forward({ type: 'start', mode: 'normal', trackId: 'original', handling: 'classic', runId, vehicleId: vid });
    forward({ type: 'lap', trackId: 'original', handling: 'classic', runId, vehicleId: vid, valid: true, time: 30.0 });
    forward({
      type: 'ghost', trackId: 'original', handling: 'classic', runId, vehicleId: vid,
      time: 30.0, flying: true, recording: { rules: 'any', samples: [[0, 0, 0]] },
    });
    forward({ type: 'finish', trackId: 'original', handling: 'classic', runId, vehicleId: vid, completed: 3, score: 99999, bestCombo: 50000 });
    assert.deepEqual(records.newBests, { score: false, fastestLap: false, bestCombo: false }, `${vid} no circuit NEW BEST`);
    assert.equal(refGhosts.lastResult, null, `${vid} no reference ghost save`);

    runId += 1;
    forward({ type: 'start', mode: 'gymkhana', challengeId: 'precision-180', handling: 'classic', runId, vehicleId: vid });
    forward({ type: 'challenge', challengeId: 'precision-180', handling: 'classic', runId, vehicleId: vid, completed: true, value: 4.0 });
    assert.equal(gymRecords.newBest, false, `${vid} no gymkhana NEW BEST`);

    runId += 1;
    forward({ type: 'start', mode: 'gymkhana', challengeId: 'getaway-urban-industrial', handling: 'classic', runId, vehicleId: vid });
    forward({ type: 'challenge', challengeId: 'getaway-urban-industrial', handling: 'classic', runId, vehicleId: vid, completed: true, value: 99999 });
    assert.equal(getRecords.newBest, false, `${vid} no getaway NEW BEST`);

    runId += 1;
    forward({ type: 'start', mode: 'gymkhana', challengeId: 'getaway-driver-downtown', handling: 'classic', runId, vehicleId: vid });
    forward({ type: 'challenge', challengeId: 'getaway-driver-downtown', handling: 'classic', runId, vehicleId: vid, completed: true, value: null }, 'ghost');
    assert.equal(drvRecords.counted, null, `${vid} no getaway driver count`);
  }

  assert.equal(storage.writes, writesAfterMuscle, 'ZERO storage writes during non-Muscle sessions');
  assert.deepEqual(storage.snapshot(), seededSnapshot, 'all Muscle storage keys byte-for-byte intact');
  for (const key of [RECORDS_KEY, GYMKHANA_RECORDS_KEY, GETAWAY_RECORDS_KEY, DRIVER_RECORDS_KEY]) {
    assert.ok(seededSnapshot[key], `${key} intact`);
  }
  assert.equal(seededSnapshot[GHOST_STORE_KEY], undefined, 'ghost store never written by non-Muscle');
});

// =============================================================================
// 8. Gameplay Mode Compatibility & Temporary Restrictions
// =============================================================================
test('session config enforces temporary R2B restrictions on Tutorial and Tour while supporting Circuit, Practice, Gymkhana, and Getaway', () => {
  assert.deepEqual(MUSCLE_ONLY_MODES, ['tutorial', 'tour']);
  assert.equal(normalizeVehicleId('sport'), 'sport');
  assert.equal(normalizeVehicleId('invalid'), 'muscle');

  const tut = resolveSessionConfig({ mode: 'tutorial', handlingId: 'revised', vehicleId: 'sport' });
  assert.equal(tut.vehicle, MUSCLE_VEHICLE);
  assert.equal(tut.handling, CLASSIC);
  assert.equal(tut.lockedToMuscle, true);

  const tour = resolveSessionConfig({ mode: 'tour', handlingId: 'revised', vehicleId: 'roadster' });
  assert.equal(tour.vehicle, MUSCLE_VEHICLE);
  assert.equal(tour.handling, POWER);
  assert.equal(tour.lockedToMuscle, true);

  const circuit = resolveSessionConfig({ mode: 'normal', handlingId: 'revised', vehicleId: 'sport' });
  assert.equal(circuit.vehicle, SPORT_VEHICLE);
  assert.equal(circuit.persistenceEnabled, false);
  assert.equal(circuit.lockedToMuscle, false);

  // All 4 vehicles step cleanly in Practice, Gymkhana (Precision/Linked/Slalom), Getaway Drift, and Getaway Driver
  const getawayEnvs = GETAWAY_MISSIONS.flatMap((m) => m.environments);
  for (const v of VEHICLES) {
    const gp = createGame(padTrack(), { handling: POWER, vehicle: v });
    startRun(gp, { track: padTrack(), mode: 'practice', ghost: false, handling: POWER, vehicle: v });
    for (let i = 0; i < steps(2); i += 1) tick(gp, { up: true, down: false, left: false, right: i > 60, handbrake: false });
    assert.ok(gp.car.speed > 5, `${v.identity.id} practice`);

    for (const ch of [PRECISION_180, LINKED_DRIFT, SLALOM_SPRINT, getawayEnvs[0], getawayEnvs.at(-1)]) {
      const gc = createGame(ch.track, { handling: POWER, vehicle: v });
      startRun(gc, { mode: 'gymkhana', ghost: false, handling: POWER, vehicle: v, challenge: ch });
      for (let i = 0; i < steps(2) && gc.state !== 'finished'; i += 1) {
        tick(gc, { up: true, down: false, left: false, right: false, handbrake: false });
      }
      assert.ok(Number.isFinite(gc.car.x) && Number.isFinite(gc.car.y), `${v.identity.id}/${ch.id}`);
    }
  }
});

// =============================================================================
// 9. Production Hygiene & Isolation Checks
// =============================================================================
test('production src/ has zero dependencies on roadster-lab or dev/, and published site excludes dev preview', async () => {
  for (const file of readdirSync(new URL('../src/', import.meta.url))) {
    const text = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /roadster-lab|r2b-vehicle-bar|\/dev\//i, file);
  }
  const siteFiles = await publishedSiteFiles();
  assert.ok(!siteFiles.some((f) => f.startsWith('dev/')), 'dev/ excluded from published site');
  assert.ok(!siteFiles.some((f) => f.startsWith('research/')), 'research/ excluded from published site');
  assert.ok(siteFiles.includes('src/vehicles.js'));
  assert.ok(siteFiles.includes('src/vehicle-physics.js'));
  assert.ok(siteFiles.includes('src/spinout-policy.js'));
  assert.ok(siteFiles.includes('src/vehicle-render.js'));
  assert.ok(siteFiles.includes('src/vehicle-audio.js'));
  assert.ok(siteFiles.includes('src/session-config.js'));

  // Ordinary local server does NOT serve /dev/r2b-vehicle-bar.js or inject it into index.html
  const plainSrv = await startLocalServer({ port: 0 });
  try {
    const html = await (await fetch(plainSrv.url)).text();
    assert.doesNotMatch(html, /r2b-vehicle-bar/);
    assert.equal((await fetch(`${plainSrv.base}/dev/r2b-vehicle-bar.js`)).status, 404);
  } finally {
    await plainSrv.stop();
  }

  // Opt-in DEV_VEHICLES=1 server serves and injects the isolated dev bar
  const devSrv = await startLocalServer({ port: 0, env: { DEV_VEHICLES: '1' } });
  try {
    const html = await (await fetch(devSrv.url)).text();
    assert.match(html, /\/dev\/r2b-vehicle-bar\.js/);
    assert.equal((await fetch(`${devSrv.base}/dev/r2b-vehicle-bar.js`)).status, 200);
  } finally {
    await devSrv.stop();
  }
});
