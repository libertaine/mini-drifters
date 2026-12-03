// Multi-vehicle Circuit Tour calibration sweep + Championship Monte Carlo (v0.11.0 R4).
// Replicates the v0.9.0 R2 methodology (4 skill tiers x P people x R runs across all 7 circuits
// and both Classic & Power handling) for all 4 accepted vehicles, PLUS adapted-tier sweeps and
// 7 explicit driving archetypes (conservative, grip, deliberate-drift, skilled-adapted,
// aggressive-skilled, reckless, exploit-weave).
//
// Run: node research/v0.11.0-r4-gameplay/harness/calibrate-tour.mjs
import { Worker } from 'node:worker_threads';
import { cpus } from 'node:os';
import { writeFileSync, mkdirSync } from 'node:fs';
import { TRACKS } from '../../../src/track.js';
import { HANDLING_IDS } from '../../../src/handling.js';
import { VEHICLE_IDS } from '../../../src/vehicles.js';
import { PAR, TOUR_FIELDS, RIVALS, SERIES_POINTS, JOKER_MULTIPLIER, FINAL_MULTIPLIER, seededRandom } from '../../../src/tour.js';

const P = Number(process.argv[2] ?? 12); // 12 people x 4 tiers x 3 runs = 144 runs per vehicle x circuit x mode (8,064 total!)
const R = Number(process.argv[3] ?? 3);
const ADAPTED_P = 6; // 6 people x 4 tiers x 2 runs = 48 adapted runs per non-Muscle vehicle x circuit x mode (2,016 runs)
const ADAPTED_R = 2;
const WORKERS = Math.min(12, Math.max(2, cpus().length - 2));

const TRACK_IDS = TRACKS.map((t) => t.id);
const TIERS = ['ace', 'skilled', 'average', 'rookie'];
const ARCHETYPES = ['conservative', 'grip', 'deliberate-drift', 'skilled-adapted', 'aggressive-skilled', 'reckless', 'exploit-weave'];

const tasks = [];
// 1. Standard v0.9.0 R2 skillDriver sweep across all 4 vehicles x 7 circuits x 2 modes
for (const vehicleId of VEHICLE_IDS) {
  for (const trackId of TRACK_IDS) {
    for (const handlingId of HANDLING_IDS) {
      for (const tier of TIERS) {
        for (let personIdx = 0; personIdx < P; personIdx += 1) {
          for (let runIdx = 0; runIdx < R; runIdx += 1) {
            tasks.push({ kind: 'tier', adapted: false, vehicleId, trackId, handlingId, tier, personIdx, runIdx });
          }
        }
      }
      // 2. Adapted-style skillDriver sweep for non-Muscle cars (measures human adaptation to car chassis)
      if (vehicleId !== 'muscle') {
        for (const tier of TIERS) {
          for (let personIdx = 0; personIdx < ADAPTED_P; personIdx += 1) {
            for (let runIdx = 0; runIdx < ADAPTED_R; runIdx += 1) {
              tasks.push({ kind: 'tier', adapted: true, vehicleId, trackId, handlingId, tier, personIdx, runIdx });
            }
          }
        }
      }
      // 3. Explicit multi-strategy archetypes
      for (const archetype of ARCHETYPES) {
        tasks.push({ kind: 'archetype', vehicleId, trackId, handlingId, archetype });
      }
    }
  }
}

const t0 = performance.now();
console.error(`Dispatching ${tasks.length} 3-lap circuit runs across ${WORKERS} workers...`);

// Round-robin distribute tasks so heavy/light combos stay balanced across workers
const buckets = Array.from({ length: WORKERS }, () => []);
tasks.forEach((task, i) => buckets[i % WORKERS].push(task));

const workerUrl = new URL('./calibrate-tour-worker.mjs', import.meta.url);
const allRows = (await Promise.all(buckets.map((bucket) => new Promise((resolve, reject) => {
  const w = new Worker(workerUrl, { workerData: { tasks: bucket } });
  let res = null;
  w.on('message', (msg) => { res = msg; });
  w.on('error', reject);
  w.on('exit', (code) => {
    if (code !== 0) reject(new Error(`Worker exited ${code}`));
    else resolve(res);
  });
})))).flat();

const elapsedS = ((performance.now() - t0) / 1000).toFixed(1);
console.error(`Completed ${allRows.length} runs in ${elapsedS} s`);

const q = (xs, p) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const i = (s.length - 1) * p;
  const lo = Math.floor(i);
  return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo);
};
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const variance = (xs) => {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1);
};

// Summarize per vehicle x track x handling
const summary = {
  meta: { totalRuns: allRows.length, standardPerSlot: P * R * TIERS.length, adaptedPerSlot: ADAPTED_P * ADAPTED_R * TIERS.length, elapsedS: Number(elapsedS) },
  standard: {},
  adapted: {},
  archetypes: {},
  ratiosVsMusclePar: {},
  candidatePar: {},
  monteCarlo: {},
};

for (const v of VEHICLE_IDS) {
  summary.standard[v] = {};
  summary.adapted[v] = {};
  summary.archetypes[v] = {};
  summary.ratiosVsMusclePar[v] = {};
  summary.candidatePar[v] = {};

  for (const t of TRACK_IDS) {
    summary.standard[v][t] = {};
    summary.adapted[v][t] = {};
    summary.archetypes[v][t] = {};
    summary.ratiosVsMusclePar[v][t] = {};
    summary.candidatePar[v][t] = {};

    for (const h of HANDLING_IDS) {
      const std = allRows.filter((r) => r.kind === 'tier' && r.vehicleId === v && r.trackId === t && r.handlingId === h);
      const scores = std.map((r) => r.score);
      const laps = std.filter((r) => r.bestLap !== null).map((r) => r.bestLap);
      const stat = {
        n: std.length,
        p10: Math.round(q(scores, 0.1)),
        p25: Math.round(q(scores, 0.25)),
        median: Math.round(q(scores, 0.5)),
        p75: Math.round(q(scores, 0.75)),
        p90: Math.round(q(scores, 0.9)),
        mean: Math.round(mean(scores)),
        cv: Number((Math.sqrt(variance(scores)) / Math.max(1, mean(scores))).toFixed(3)),
        finishRate: Number((std.filter((r) => r.finished).length / std.length).toFixed(3)),
        bestLapMed: Number(q(laps, 0.5).toFixed(2)),
        timeMed: Number(q(std.map((r) => r.time), 0.5).toFixed(1)),
        spinsAvg: Number(mean(std.map((r) => r.spins)).toFixed(2)),
        collisionsAvg: Number(mean(std.map((r) => r.collisions)).toFixed(2)),
        voidedAvg: Number(mean(std.map((r) => r.voided)).toFixed(3)),
        avgDriftSlipDeg: Number(mean(std.map((r) => r.avgDriftSlipDeg)).toFixed(1)),
        cleanSavesAvg: Number(mean(std.map((r) => r.cleanSaves)).toFixed(2)),
      };
      summary.standard[v][t][h] = stat;

      if (v !== 'muscle') {
        const adp = allRows.filter((r) => r.kind === 'adapted-tier' && r.vehicleId === v && r.trackId === t && r.handlingId === h);
        const as = adp.map((r) => r.score);
        summary.adapted[v][t][h] = {
          n: adp.length,
          p25: Math.round(q(as, 0.25)),
          median: Math.round(q(as, 0.5)),
          p75: Math.round(q(as, 0.75)),
          p90: Math.round(q(as, 0.9)),
          mean: Math.round(mean(as)),
          cv: Number((Math.sqrt(variance(as)) / Math.max(1, mean(as))).toFixed(3)),
          finishRate: Number((adp.filter((r) => r.finished).length / adp.length).toFixed(3)),
          spinsAvg: Number(mean(adp.map((r) => r.spins)).toFixed(2)),
        };
      }

      const archs = {};
      for (const a of ARCHETYPES) {
        const row = allRows.find((r) => r.kind === 'archetype' && r.vehicleId === v && r.trackId === t && r.handlingId === h && r.tier === a);
        archs[a] = row ? {
          score: row.score,
          finished: row.finished,
          bestLap: row.bestLap,
          spins: row.spins,
          collisions: row.collisions,
          voided: row.voided,
          cleanSaves: row.cleanSaves,
        } : null;
      }
      summary.archetypes[v][t][h] = archs;

      const musclePar = PAR[t][h];
      summary.ratiosVsMusclePar[v][t][h] = {
        stdMedianVsMusclePar: Number((stat.median / musclePar).toFixed(3)),
        adaptedMedianVsMusclePar: v === 'muscle' ? Number((stat.median / musclePar).toFixed(3)) : Number((summary.adapted[v][t][h].median / musclePar).toFixed(3)),
        skilledAdaptedVsMusclePar: Number((archs['skilled-adapted'].score / musclePar).toFixed(3)),
        aggressiveVsMusclePar: Number((archs['aggressive-skilled'].score / musclePar).toFixed(3)),
        exploitWeaveVsSkilled: Number((archs['exploit-weave'].score / Math.max(1, archs['skilled-adapted'].score)).toFixed(3)),
      };

      // Candidate PAR: Muscle stays byte-for-byte PAR[t][h];
      // for non-Muscle, compare pure standard-tier median vs adapted-tier median!
      summary.candidatePar[v][t][h] = v === 'muscle'
        ? PAR[t][h]
        : summary.adapted[v][t][h].median;
    }
  }
}

// Print clean console tables
console.log('\n=== STANDARD SKILL-TIER MEDIANS vs ACCEPTED MUSCLE PAR ===');
console.log('track                 mode     MusclePAR  M_med(r)    R_std(r)    R_adp(r)    St_std(r)   St_adp(r)   Sp_std(r)   Sp_adp(r)');
for (const t of TRACK_IDS) {
  for (const h of HANDLING_IDS) {
    const mp = PAR[t][h];
    const fmt = (val) => `${String(val).padStart(5)}(${(val / mp).toFixed(2)})`;
    console.log(
      t.padEnd(21),
      h.padEnd(8),
      String(mp).padStart(9),
      fmt(summary.standard.muscle[t][h].median).padStart(11),
      fmt(summary.standard.roadster[t][h].median).padStart(11),
      fmt(summary.adapted.roadster[t][h].median).padStart(11),
      fmt(summary.standard.street[t][h].median).padStart(11),
      fmt(summary.adapted.street[t][h].median).padStart(11),
      fmt(summary.standard.sport[t][h].median).padStart(11),
      fmt(summary.adapted.sport[t][h].median).padStart(11),
    );
  }
}

console.log('\n=== ARCHETYPE AVERAGES ACROSS ALL 7 CIRCUITS (RATIO TO MUSCLE PAR) ===');
for (const v of VEHICLE_IDS) {
  for (const h of HANDLING_IDS) {
    const parts = ARCHETYPES.map((a) => {
      const avg = mean(TRACK_IDS.map((t) => summary.archetypes[v][t][h][a].score / PAR[t][h]));
      return `${a.slice(0, 7)}=${avg.toFixed(2)}`;
    });
    const stdAvg = mean(TRACK_IDS.map((t) => summary.standard[v][t][h].median / PAR[t][h]));
    const adpAvg = v === 'muscle' ? stdAvg : mean(TRACK_IDS.map((t) => summary.adapted[v][t][h].median / PAR[t][h]));
    console.log(`${v.padEnd(9)} ${h.padEnd(8)} std=${stdAvg.toFixed(2)} adp=${adpAvg.toFixed(2)} | ${parts.join('  ')}`);
  }
}

// Monte Carlo Championship Simulation: Pre-R4 (Muscle PAR) vs Calibrated R4 PAR
// Uses actual sampled run distributions from our sweep!
function gauss(r) {
  return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
}
function simRivalScore(r, rival, parVal, trackId, fieldScale) {
  const affinity = rival.likes.length === 0 ? 1 : rival.likes.includes(trackId) ? 1.12 : 0.96;
  let score = parVal * fieldScale * rival.level * affinity * Math.exp(rival.spread * gauss(r) - rival.spread ** 2 / 2);
  if (r() < rival.blunder) score *= 0.35 + 0.3 * r();
  return Math.max(0, Math.round(score));
}

function runTourMonteCarlo(parTable, vehicleId, handlingId, lengthId, fieldId, playerPools, trials = 1500) {
  const r = seededRandom(20261202 ^ (vehicleId.charCodeAt(0) * 131) ^ (handlingId === 'revised' ? 7 : 1) ^ (fieldId.charCodeAt(0) * 17) ^ (lengthId === 'grand' ? 3 : 0));
  const rounds = lengthId === 'grand' ? 7 : 4;
  const fieldScale = TOUR_FIELDS[fieldId].scale;
  let titles = 0;
  let podiums = 0;
  let undecidedFinal = 0;

  for (let n = 0; n < trials; n += 1) {
    // Draw random lineup
    const ids = [...TRACK_IDS];
    for (let i = ids.length - 1; i > 0; i -= 1) {
      const j = Math.floor(r() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    const lineup = ids.slice(0, rounds);
    const pts = { you: 0 };
    for (const rv of RIVALS) pts[rv.id] = 0;

    // Simple smart Joker: play on round with highest player-relative edge before final (here round 0 or best pre-final)
    const jokerRound = Math.floor(r() * (rounds - 1));

    for (let round = 0; round < rounds; round += 1) {
      if (round === rounds - 1) {
        // Check if title undecided entering final round
        const sorted = Object.entries(pts).sort((a, b) => b[1] - a[1]);
        const gap = sorted[0][1] - sorted[1][1];
        if (gap <= 18) undecidedFinal += 1;
      }
      const tid = lineup[round];
      const parVal = parTable[tid][handlingId];
      const marks = RIVALS.map((rv) => ({ id: rv.id, score: simRivalScore(r, rv, parVal, tid, fieldScale) }))
        .sort((a, b) => b.score - a.score);
      const pool = playerPools[tid];
      const pScore = pool[Math.floor(r() * pool.length)];
      const above = marks.filter((m) => m.score >= pScore).length;
      const pos = above + 1;
      const finalMult = round === rounds - 1 ? FINAL_MULTIPLIER : 1;
      const jokerMult = round === jokerRound ? JOKER_MULTIPLIER : 1;
      pts.you += SERIES_POINTS[pos - 1] * finalMult * jokerMult;
      const order = [...marks];
      order.splice(pos - 1, 0, { id: 'you', score: pScore });
      order.forEach((entry, idx) => {
        if (entry.id !== 'you') pts[entry.id] += SERIES_POINTS[idx] * finalMult;
      });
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

// Compare Pre-R4 (Muscle PAR) vs Adapted-Median Candidate PAR across vehicles using actual ace/skilled/average pools
console.log('\n=== SPRINT TOUR MONTE CARLO WIN RATES (PRE-R4 MUSCLE PAR vs CANDIDATE ADAPTED PAR) ===');
for (const v of VEHICLE_IDS) {
  summary.monteCarlo[v] = {};
  for (const h of HANDLING_IDS) {
    summary.monteCarlo[v][h] = {};
    const kind = v === 'muscle' ? 'tier' : 'adapted-tier';
    for (const skillGroup of ['average', 'skilled', 'ace']) {
      const pools = Object.fromEntries(TRACK_IDS.map((t) => [
        t,
        allRows.filter((r) => r.kind === kind && r.vehicleId === v && r.trackId === t && r.handlingId === h && r.tier === skillGroup).map((r) => r.score),
      ]));
      const pre = {};
      const cal = {};
      for (const f of ['club', 'national', 'pro']) {
        pre[f] = runTourMonteCarlo(PAR, v, h, 'sprint', f, pools, 1200);
        cal[f] = runTourMonteCarlo(summary.candidatePar[v], v, h, 'sprint', f, pools, 1200);
      }
      summary.monteCarlo[v][h][skillGroup] = { preR4: pre, calibrated: cal };
    }
    const mc = summary.monteCarlo[v][h];
    console.log(
      `${v.padEnd(9)} ${h.padEnd(8)} | `
      + `PRE Club(avg/skl/ace)=${mc.average.preR4.club.titlePct}/${mc.skilled.preR4.club.titlePct}/${mc.ace.preR4.club.titlePct}% `
      + `Nat=${mc.average.preR4.national.titlePct}/${mc.skilled.preR4.national.titlePct}/${mc.ace.preR4.national.titlePct}% `
      + `Pro=${mc.ace.preR4.pro.titlePct}% | `
      + `CAL Club=${mc.average.calibrated.club.titlePct}/${mc.skilled.calibrated.club.titlePct}/${mc.ace.calibrated.club.titlePct}% `
      + `Nat=${mc.average.calibrated.national.titlePct}/${mc.skilled.calibrated.national.titlePct}/${mc.ace.calibrated.national.titlePct}% `
      + `Pro=${mc.ace.calibrated.pro.titlePct}%`,
    );
  }
}

const outDir = new URL('../results/', import.meta.url);
mkdirSync(outDir, { recursive: true });
writeFileSync(new URL('../results/tour-calibration.json', import.meta.url), `${JSON.stringify(summary, null, 2)}\n`);
console.error('Wrote research/v0.11.0-r4-gameplay/results/tour-calibration.json');
