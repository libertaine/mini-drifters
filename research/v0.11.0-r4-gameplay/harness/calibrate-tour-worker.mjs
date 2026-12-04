// Worker thread for multi-vehicle Circuit Tour calibration sweep (v0.11.0 R4).
// Uses the exact v0.9.0 R2 skillDriver tier family (ace, skilled, average, rookie)
// plus explicit multi-strategy archetypes (conservative, grip, deliberate-drift,
// vehicle-adapted skilled drift, aggressive skilled, reckless, and weave-exploit).
import { parentPort, workerData } from 'node:worker_threads';
import { TUNING } from '../../../src/tuning.js';
import { trackById, projectOnTrack } from '../../../src/track.js';
import { handlingById } from '../../../src/handling.js';
import { vehicleById } from '../../../src/vehicles.js';
import { createGame, startRun, tick, countedScore } from '../../../src/game.js';
import { gripDriver, driftDriver, recklessDriver } from '../../../test/support/drivers.mjs';

const DEG = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const between = (r, lo, hi) => lo + (hi - lo) * r();

// Exact v0.9.0 R2 skillDriver tiers (preserved verbatim for apples-to-apples Muscle PAR parity).
const TIERS = Object.freeze({
  ace:     { slip: [30, 36], lateral: [8.6, 9.6], tap: [0.24, 0.32], cooldown: [1.1, 1.4], minCorner: [70, 95], overhold: 0.004, hesitate: 0.01, wide: 0.002 },
  skilled: { slip: [28, 38], lateral: [8.0, 9.4], tap: [0.22, 0.36], cooldown: [1.1, 1.6], minCorner: [65, 100], overhold: 0.012, hesitate: 0.03, wide: 0.006 },
  average: { slip: [24, 40], lateral: [7.2, 9.0], tap: [0.2, 0.4], cooldown: [1.2, 1.9], minCorner: [55, 110], overhold: 0.025, hesitate: 0.06, wide: 0.012 },
  rookie:  { slip: [20, 44], lateral: [6.5, 8.6], tap: [0.18, 0.45], cooldown: [1.3, 2.2], minCorner: [50, 120], overhold: 0.05, hesitate: 0.1, wide: 0.025 },
});
const TIER_NAMES = Object.keys(TIERS);

// Vehicle-adapted skilled drift profiles: accounts for Roadster's higher mechanical grip
// (needs higher entry speed & slightly longer initiation), Street's flick agility,
// and Sport's deeper angle window, without modifying vehicle physics.
const ADAPTED_PARAMS = Object.freeze({
  muscle:   { targetSlip: 35 * DEG, catchSlip: 45 * DEG, lateral: 9.4,  tapTime: 0.30, cooldown: 1.05, minCorner: 1 / 92 },
  roadster: { targetSlip: 34 * DEG, catchSlip: 46 * DEG, lateral: 11.4, tapTime: 0.42, cooldown: 0.95, minCorner: 1 / 95 },
  street:   { targetSlip: 35 * DEG, catchSlip: 47 * DEG, lateral: 9.8,  tapTime: 0.28, cooldown: 1.00, minCorner: 1 / 95 },
  sport:    { targetSlip: 38 * DEG, catchSlip: 52 * DEG, lateral: 9.8,  tapTime: 0.27, cooldown: 1.00, minCorner: 1 / 95 },
});

function skillDriver(tierName, seed, runSeed, { lateralBonus = 0, tapBonus = 0 } = {}) {
  const tier = TIERS[tierName];
  const r = rng(seed);
  const params = {
    targetSlip: between(r, ...tier.slip) * DEG,
    catchSlip: (between(r, ...tier.slip) + between(r, 5, 12)) * DEG,
    lateral: between(r, ...tier.lateral) + lateralBonus,
    tapTime: between(r, ...tier.tap) + tapBonus,
    cooldown: between(r, ...tier.cooldown),
    minCorner: 1 / between(r, ...tier.minCorner),
  };
  const base = driftDriver(params);
  const m = rng(runSeed * 7919 + 13);
  let mistake = null;
  let next = 0;
  const step = 1 / 15;
  return (game) => {
    const keys = { ...base(game) };
    const t = game.ticks * TUNING.simStep;
    if (game.state === 'racing' && t >= next) {
      next = t + step;
      if (!mistake) {
        const p = (rate) => m() < rate * step;
        const sliding = Math.abs(game.car.slipAngle) > 10 * DEG;
        if (sliding && p(tier.overhold)) mistake = { kind: 'overhold', until: t + between(m, 0.35, 0.8) };
        else if (p(tier.hesitate)) mistake = { kind: 'hesitate', until: t + between(m, 0.15, 0.4), keys: { ...keys } };
        else if (p(tier.wide)) mistake = { kind: 'wide', until: t + between(m, 0.3, 0.7) };
      }
    }
    if (mistake) {
      if (t >= mistake.until) mistake = null;
      else if (mistake.kind === 'overhold') { keys.handbrake = true; keys.up = true; }
      else if (mistake.kind === 'hesitate') return mistake.keys;
      else if (mistake.kind === 'wide') { keys.left = false; keys.right = false; }
    }
    return keys;
  };
}

// Exploit probe: fishtail weaving on straight sections combined with driftDriver in corners.
function weaveExploitDriver(base) {
  return (game) => {
    const { car, track } = game;
    const at = projectOnTrack(track, car.x, car.y);
    const idx = Math.round((at.s % track.length) / track.step) % track.points.length;
    const ahead = Math.round(((at.s + 24) % track.length) / track.step) % track.points.length;
    const straight = Math.abs(track.points[idx].curvature) < 0.004
      && Math.abs(track.points[ahead].curvature) < 0.004
      && Math.abs(at.offset) < 4.5;
    if (!straight || car.speed < 16) return base(game);
    const t = game.ticks * TUNING.simStep;
    const phase = (t % 1.05) / 1.05;
    const right = phase < 0.5;
    return { up: true, down: false, left: !right, right, handbrake: (phase % 0.5) < 0.16 };
  };
}

function makeArchetype(name, vehicleId) {
  switch (name) {
    case 'conservative':
      return driftDriver({ targetSlip: 20 * DEG, catchSlip: 28 * DEG, tapTime: 0.18, lateral: 7.0, cooldown: 2.0, minCorner: 1 / 55 });
    case 'grip':
      return gripDriver();
    case 'deliberate-drift':
      return driftDriver();
    case 'skilled-adapted':
      return driftDriver(ADAPTED_PARAMS[vehicleId]);
    case 'aggressive-skilled':
      return driftDriver({ targetSlip: 40 * DEG, catchSlip: 52 * DEG, tapTime: 0.34, lateral: 10.2, cooldown: 0.9, minCorner: 1 / 100 });
    case 'reckless':
      return recklessDriver();
    case 'exploit-weave':
      return weaveExploitDriver(driftDriver(ADAPTED_PARAMS[vehicleId]));
    default:
      throw new Error(`Unknown archetype: ${name}`);
  }
}

function runEvent(vehicleId, trackId, handlingId, driver, limit = 420) {
  const track = trackById(trackId);
  const handling = handlingById(handlingId);
  const vehicle = vehicleById(vehicleId);
  const g = createGame(track, { handling, vehicle });
  startRun(g, { track, handling, vehicle });

  let collisions = 0;
  let lastImpactAt = -1;
  let slipSum = 0;
  let driftTicks = 0;
  let peakSlipDeg = 0;
  let highSlipEntries = 0;
  let wasOver75 = false;
  let offTrackTicks = 0;
  let totalTicks = 0;

  while (g.state !== 'finished' && g.runTime < limit) {
    tick(g, driver(g));
    totalTicks += 1;
    if (g.lastImpact > 2 && g.runTime - lastImpactAt > 0.5) {
      collisions += 1;
      lastImpactAt = g.runTime;
    }
    if (!g.onCourse) offTrackTicks += 1;
    const slipDeg = Math.abs(g.car.slipAngle) * RAD_TO_DEG;
    if (g.car.speed > 5) {
      if (slipDeg > peakSlipDeg) peakSlipDeg = slipDeg;
      if (slipDeg >= 75) {
        if (!wasOver75) { highSlipEntries += 1; wasOver75 = true; }
      } else if (slipDeg < 60) {
        wasOver75 = false;
      }
    }
    if (g.scoring.drifting) {
      slipSum += slipDeg;
      driftTicks += 1;
    }
  }

  const finished = g.state === 'finished';
  const spins = g.scoring.spinouts;
  return {
    vehicleId,
    trackId,
    handlingId,
    finished,
    score: finished ? g.results.score : countedScore(g),
    time: Number(g.runTime.toFixed(3)),
    bestLap: g.laps.bestLap ? Number(g.laps.bestLap.toFixed(3)) : null,
    voided: g.laps.voided,
    forfeited: g.forfeited,
    spins,
    collisions,
    offTrackPct: totalTicks ? Number(((offTrackTicks / totalTicks) * 100).toFixed(1)) : 0,
    driftPct: totalTicks ? Number(((driftTicks / totalTicks) * 100).toFixed(1)) : 0,
    avgDriftSlipDeg: driftTicks ? Number((slipSum / driftTicks).toFixed(1)) : 0,
    peakSlipDeg: Number(peakSlipDeg.toFixed(1)),
    highSlipEntries,
    cleanSaves: Math.max(0, highSlipEntries - spins),
    bestCombo: finished ? g.results.bestCombo : g.countedBestCombo,
    bestMultiplier: finished ? g.results.bestMultiplier : g.countedBestMultiplier,
  };
}

const { tasks } = workerData;
const rows = [];
for (const task of tasks) {
  if (task.kind === 'tier') {
    const { vehicleId, trackId, handlingId, tier, personIdx, runIdx, adapted } = task;
    const seed = 1000 * (TIER_NAMES.indexOf(tier) + 1) + personIdx;
    const bonus = adapted && vehicleId === 'roadster'
      ? { lateralBonus: 2.2, tapBonus: 0.10 }
      : adapted && vehicleId === 'street'
        ? { lateralBonus: 0.6, tapBonus: 0.0 }
        : adapted && vehicleId === 'sport'
          ? { lateralBonus: 0.6, tapBonus: -0.02 }
          : { lateralBonus: 0, tapBonus: 0 };
    const drv = skillDriver(tier, seed, seed * 31 + runIdx * 977 + 5, bonus);
    rows.push({
      kind: adapted ? 'adapted-tier' : 'tier',
      tier,
      person: `${tier}-${personIdx}`,
      run: runIdx,
      ...runEvent(vehicleId, trackId, handlingId, drv),
    });
  } else {
    const { vehicleId, trackId, handlingId, archetype } = task;
    rows.push({
      kind: 'archetype',
      tier: archetype,
      person: archetype,
      run: 0,
      ...runEvent(vehicleId, trackId, handlingId, makeArchetype(archetype, vehicleId)),
    });
  }
}

parentPort.postMessage(rows);
