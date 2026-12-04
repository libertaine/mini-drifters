// Multi-vehicle Gymkhana calibration benchmark harness (v0.11.0 R4).
// Evaluates all 4 Gymkhana challenges x 4 vehicles x 2 handling modes across multi-strategy
// deterministic driver grids (conservative, grip, deliberate drift, aggressive skilled,
// reckless, and exploit probes), anchored against Muscle's accepted v0.7.0 medal targets.
//
// Run: node research/v0.11.0-r4-gameplay/harness/calibrate-gymkhana.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { TUNING } from '../../../src/tuning.js';
import { createGame, startRun, tick } from '../../../src/game.js';
import { HANDLING_IDS, handlingById } from '../../../src/handling.js';
import { VEHICLE_IDS, vehicleById } from '../../../src/vehicles.js';
import { PRECISION_180, LINKED_DRIFT, ONE_DRIFT, SLALOM_SPRINT } from '../../../src/gymkhana.js';
import { MEDAL_TARGETS, medalFor } from '../../../src/medals.js';
import {
  DEG, handbrake180, gripUturn, threePoint,
  courseGrip, courseDrift, courseReckless, courseDonut, courseWeave,
  slalomWeave, slalomStraight,
} from '../../../test/support/gymkhana-drivers.mjs';

function driveVehicle(def, handlingId, vehicleId, driver, limit = 65) {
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

const results = {
  meta: { totalRuns: 0 },
  challenges: {
    'precision-180': {},
    'linked-drift': {},
    'one-drift': {},
    'slalom-sprint': {},
  },
};

let totalRuns = 0;

// 1. Precision 180 grid (lower total time is better; Bronze = 30 s)
const p180Configs = [];
for (const vCap of [16, 20, 24, 28, Infinity]) {
  for (const triggerX of [-4, -1, 2, 5, 8, 11]) {
    for (const release of [95, 110, 125]) {
      for (const throttleInTurn of [false, true]) {
        p180Configs.push({
          name: `hb_v${vCap}_x${triggerX}_r${release}_t${throttleInTurn ? 1 : 0}`,
          kind: 'slide',
          make: () => handbrake180({ vCap, triggerX, release: release * DEG, throttleInTurn }),
        });
      }
    }
  }
}
for (const vTurn of [4.5, 6.0, 7.5, 9.0]) {
  p180Configs.push({ name: `grip_${vTurn}`, kind: 'grip', make: () => gripUturn({ vTurn }) });
}
for (const vCap of [14, 20]) {
  p180Configs.push({ name: `3pt_${vCap}`, kind: 'conservative', make: () => threePoint({ vCap }) });
}

for (const v of VEHICLE_IDS) {
  results.challenges['precision-180'][v] = {};
  for (const h of HANDLING_IDS) {
    const completed = [];
    const cleanCompleted = [];
    const gripCompleted = [];
    const conservativeCompleted = [];
    let failed = 0;
    for (const cfg of p180Configs) {
      totalRuns += 1;
      const out = driveVehicle(PRECISION_180, h, v, cfg.make(), 35);
      if (out.phase === 'complete' && out.result?.value != null) {
        const val = out.result.value;
        completed.push({ name: cfg.name, kind: cfg.kind, value: val, cones: out.result.cones, technique: out.result.technique });
        if (out.result.cones === 0) cleanCompleted.push(val);
        if (cfg.kind === 'grip') gripCompleted.push(val);
        if (cfg.kind === 'conservative') conservativeCompleted.push(val);
      } else failed += 1;
    }
    const vals = completed.map((x) => x.value).sort((a, b) => a - b);
    const slideVals = completed.filter((x) => x.kind === 'slide').map((x) => x.value).sort((a, b) => a - b);
    const cleanSorted = [...cleanCompleted].sort((a, b) => a - b);
    results.challenges['precision-180'][v][h] = {
      tested: p180Configs.length,
      completed: completed.length,
      failed,
      completionRate: Number((completed.length / p180Configs.length).toFixed(3)),
      best: vals[0] ?? null,
      bestClean: cleanSorted[0] ?? null,
      slideP10: slideVals.length ? Number(q(slideVals, 0.10).toFixed(3)) : null,
      slideP25: slideVals.length ? Number(q(slideVals, 0.25).toFixed(3)) : null,
      slideMed: slideVals.length ? Number(q(slideVals, 0.50).toFixed(3)) : null,
      cleanP10: cleanSorted.length ? Number(q(cleanSorted, 0.10).toFixed(3)) : null,
      cleanP25: cleanSorted.length ? Number(q(cleanSorted, 0.25).toFixed(3)) : null,
      cleanMed: cleanSorted.length ? Number(q(cleanSorted, 0.50).toFixed(3)) : null,
      bestGrip: gripCompleted.length ? Math.min(...gripCompleted) : null,
      best3pt: conservativeCompleted.length ? Math.min(...conservativeCompleted) : null,
      preR4GoldPct: slideVals.length ? Number(((slideVals.filter((x) => medalFor(PRECISION_180, h, x) === 'gold').length / slideVals.length) * 100).toFixed(1)) : 0,
      preR4SilverPlusPct: slideVals.length ? Number(((slideVals.filter((x) => ['gold', 'silver'].includes(medalFor(PRECISION_180, h, x))).length / slideVals.length) * 100).toFixed(1)) : 0,
    };
  }
}

// 2 & 3. Linked Drift & One Drift grids (higher score is better; Bronze = 1 pt)
const courseConfigs = [];
for (const targetSlip of [22, 28, 34, 40, 46]) {
  for (const lateral of [7.5, 9.0, 10.5, 12.0]) {
    for (const tapTime of [0.22, 0.34, 0.46]) {
      for (const cooldown of [0.85, 1.35]) {
        courseConfigs.push({
          name: `cd_s${targetSlip}_l${lateral}_t${tapTime}_c${cooldown}`,
          kind: targetSlip <= 24 && lateral <= 8 ? 'conservative' : targetSlip >= 38 ? 'aggressive' : 'drift',
          make: () => courseDrift({
            targetSlip: targetSlip * DEG,
            catchSlip: (targetSlip + 10) * DEG,
            lateral,
            tapTime,
            cooldown,
            minCorner: 1 / 95,
          }),
        });
      }
    }
  }
}
courseConfigs.push({ name: 'grip_10', kind: 'grip', make: () => courseGrip({ lateral: 10 }) });
courseConfigs.push({ name: 'reckless', kind: 'reckless', make: () => courseReckless() });
courseConfigs.push({ name: 'exploit_donut', kind: 'exploit', make: () => courseDonut(courseDrift({ targetSlip: 34 * DEG, catchSlip: 44 * DEG, lateral: 10, tapTime: 0.34, cooldown: 1.0 })) });
courseConfigs.push({ name: 'exploit_weave', kind: 'exploit', make: () => courseWeave(courseDrift({ targetSlip: 34 * DEG, catchSlip: 44 * DEG, lateral: 10, tapTime: 0.34, cooldown: 1.0 })) });

for (const def of [LINKED_DRIFT, ONE_DRIFT]) {
  for (const v of VEHICLE_IDS) {
    results.challenges[def.id][v] = {};
    for (const h of HANDLING_IDS) {
      const driftCompleted = [];
      let gripScore = null;
      let recklessScore = null;
      let donutScore = null;
      let weaveScore = null;
      let driftAttempts = 0;
      let spinsSum = 0;

      for (const cfg of courseConfigs) {
        totalRuns += 1;
        const out = driveVehicle(def, h, v, cfg.make(), 62);
        const val = out.phase === 'complete' ? out.result?.value : null;
        if (cfg.kind === 'grip') gripScore = val;
        else if (cfg.kind === 'reckless') recklessScore = val;
        else if (cfg.name === 'exploit_donut') donutScore = val;
        else if (cfg.name === 'exploit_weave') weaveScore = val;
        else {
          driftAttempts += 1;
          spinsSum += out.result?.spinouts ?? 0;
          if (val !== null) driftCompleted.push(val);
        }
      }
      const pos = driftCompleted.filter((x) => x > 0).sort((a, b) => a - b);
      const all = [...driftCompleted].sort((a, b) => a - b);
      results.challenges[def.id][v][h] = {
        tested: driftAttempts,
        completed: all.length,
        scored: pos.length,
        completionRate: Number((all.length / driftAttempts).toFixed(3)),
        best: all.length ? all[all.length - 1] : 0,
        p50All: all.length ? Math.round(q(all, 0.50)) : 0,
        p75All: all.length ? Math.round(q(all, 0.75)) : 0,
        p90All: all.length ? Math.round(q(all, 0.90)) : 0,
        p50Pos: pos.length ? Math.round(q(pos, 0.50)) : 0,
        p75Pos: pos.length ? Math.round(q(pos, 0.75)) : 0,
        p90Pos: pos.length ? Math.round(q(pos, 0.90)) : 0,
        p95Pos: pos.length ? Math.round(q(pos, 0.95)) : 0,
        spinsAvg: Number((spinsSum / driftAttempts).toFixed(2)),
        gripScore,
        recklessScore,
        donutScore,
        weaveScore,
        preR4GoldPct: pos.length ? Number(((pos.filter((x) => medalFor(def, h, x) === 'gold').length / pos.length) * 100).toFixed(1)) : 0,
        preR4SilverPlusPct: pos.length ? Number(((pos.filter((x) => ['gold', 'silver'].includes(medalFor(def, h, x))).length / pos.length) * 100).toFixed(1)) : 0,
      };
    }
  }
}

// 4. Slalom Sprint grid (lower total time is better; Bronze = 40 s)
const slalomConfigs = [];
for (const speed of [13, 15, 17, 19, 21, 23, 25, 27, 29, 32]) {
  for (const amp of [2.2, 2.7, 3.3, 4.0]) {
    for (const tap of [0, 0.08]) {
      slalomConfigs.push({
        name: `sl_v${speed}_a${amp}_t${tap}`,
        kind: speed <= 15 ? 'conservative' : speed >= 25 ? 'aggressive' : 'competent',
        make: () => slalomWeave({ speed, amp, tap }),
      });
    }
  }
}
for (const amp of [2.4, 3.0, 3.6]) {
  slalomConfigs.push({ name: `sl_flat_a${amp}`, kind: 'aggressive', make: () => slalomWeave({ amp, flat: true }) });
}
slalomConfigs.push({ name: 'straight', kind: 'reckless', make: () => slalomStraight() });

for (const v of VEHICLE_IDS) {
  results.challenges['slalom-sprint'][v] = {};
  for (const h of HANDLING_IDS) {
    const completed = [];
    const cleanCompleted = [];
    let straightOutcome = null;
    for (const cfg of slalomConfigs) {
      totalRuns += 1;
      const out = driveVehicle(SLALOM_SPRINT, h, v, cfg.make(), 45);
      if (cfg.kind === 'reckless') {
        straightOutcome = { phase: out.phase, reason: out.reason };
        continue;
      }
      if (out.phase === 'complete' && out.result?.value != null) {
        completed.push({ name: cfg.name, value: out.result.value, cones: out.result.cones, time: out.result.time });
        if (out.result.cones === 0) cleanCompleted.push(out.result.value);
      }
    }
    const vals = completed.map((x) => x.value).sort((a, b) => a - b);
    const cleanSorted = [...cleanCompleted].sort((a, b) => a - b);
    const tested = slalomConfigs.length - 1;
    results.challenges['slalom-sprint'][v][h] = {
      tested,
      completed: completed.length,
      cleanCompleted: cleanCompleted.length,
      completionRate: Number((completed.length / tested).toFixed(3)),
      best: vals[0] ?? null,
      bestClean: cleanSorted[0] ?? null,
      p10: vals.length ? Number(q(vals, 0.10).toFixed(3)) : null,
      p25: vals.length ? Number(q(vals, 0.25).toFixed(3)) : null,
      median: vals.length ? Number(q(vals, 0.50).toFixed(3)) : null,
      cleanP10: cleanSorted.length ? Number(q(cleanSorted, 0.10).toFixed(3)) : null,
      cleanP25: cleanSorted.length ? Number(q(cleanSorted, 0.25).toFixed(3)) : null,
      cleanMed: cleanSorted.length ? Number(q(cleanSorted, 0.50).toFixed(3)) : null,
      straightOutcome,
      preR4GoldPct: vals.length ? Number(((vals.filter((x) => medalFor(SLALOM_SPRINT, h, x) === 'gold').length / vals.length) * 100).toFixed(1)) : 0,
      preR4SilverPlusPct: vals.length ? Number(((vals.filter((x) => ['gold', 'silver'].includes(medalFor(SLALOM_SPRINT, h, x))).length / vals.length) * 100).toFixed(1)) : 0,
    };
  }
}

results.meta.totalRuns = totalRuns;

// Print summary tables
for (const cid of ['precision-180', 'linked-drift', 'one-drift', 'slalom-sprint']) {
  console.log(`\n=== GYMKHANA: ${cid} ===`);
  for (const v of VEHICLE_IDS) {
    for (const h of HANDLING_IDS) {
      const s = results.challenges[cid][v][h];
      if (cid === 'precision-180') {
        console.log(`${v.padEnd(9)} ${h.padEnd(8)} comp=${s.completed}/${s.tested} best=${s.best} cleanBest=${s.bestClean} p10=${s.slideP10} p25=${s.slideP25} med=${s.slideMed} grip=${s.bestGrip} | preG=${s.preR4GoldPct}% preS+=${s.preR4SilverPlusPct}%`);
      } else if (cid === 'slalom-sprint') {
        console.log(`${v.padEnd(9)} ${h.padEnd(8)} comp=${s.completed}/${s.tested} clean=${s.cleanCompleted} best=${s.best} cleanBest=${s.bestClean} p10=${s.p10} p25=${s.p25} med=${s.median} | preG=${s.preR4GoldPct}% preS+=${s.preR4SilverPlusPct}%`);
      } else {
        console.log(`${v.padEnd(9)} ${h.padEnd(8)} comp=${s.completed}/${s.tested} pos=${s.scored} best=${s.best} p50=${s.p50Pos} p75=${s.p75Pos} p90=${s.p90Pos} p95=${s.p95Pos} spins=${s.spinsAvg} weave=${s.weaveScore} donut=${s.donutScore} | preG=${s.preR4GoldPct}% preS+=${s.preR4SilverPlusPct}%`);
      }
    }
  }
}

const outDir = new URL('../results/', import.meta.url);
mkdirSync(outDir, { recursive: true });
writeFileSync(new URL('../results/gymkhana-calibration.json', import.meta.url), `${JSON.stringify(results, null, 2)}\n`);
console.error(`Completed ${totalRuns} Gymkhana runs; wrote results/gymkhana-calibration.json`);
