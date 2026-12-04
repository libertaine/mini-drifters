// Adversarial R4 verification harness: hammers per-vehicle Circuit Tour storage isolation,
// downgrade/re-upgrade safety (against both portable test/support/v010/ and live v0.10.0 checkout),
// cross-vehicle poisoning, multi-tab conflicts, and calibrated Gymkhana/Getaway medal boundaries.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { TRACKS } from '../../../src/track.js';
import { HANDLING_IDS } from '../../../src/handling.js';
import { VEHICLE_IDS, RETIRED_RESEARCH_VEHICLE_IDS } from '../../../src/vehicles.js';
import {
  TOUR_FIELDS, TOUR_LENGTHS, PAR, VEHICLE_PAR, parFor, createTour,
  recordRound, useRestart, leaveRound, retireTour, tourVehicleId, isTour,
} from '../../../src/tour.js';
import {
  TOUR_STORE_KEY, VEHICLE_TOUR_STORE_KEYS, createTourStore,
  bestsKey, readTourStore, sameTour,
} from '../../../src/tour-store.js';
import { GYMKHANA_CHALLENGES } from '../../../src/gymkhana.js';
import { medalTargets, medalFor, nextMedal } from '../../../src/medals.js';
import { GETAWAY_MISSIONS } from '../../../src/getaway-missions.js';
import { urbanTargets } from '../../../src/getaway-urban.js';
import { getawayMedal } from '../../../src/getaway-records.js';

const GOLDEN_V010 = JSON.parse(
  readFileSync(new URL('../../../test/fixtures/v0.10.0-legacy-storage.json', import.meta.url), 'utf8'),
);

function memStorage(initial = {}) {
  const map = new Map(Object.entries(initial).filter(([, v]) => typeof v === 'string'));
  return {
    map,
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    snapshot() { return Object.fromEntries([...map.entries()].sort()); },
  };
}

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks += 1; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks += 1; };

const t0 = Date.now();

// 1. Exhaustive Tour matrix: 4 vehicles x 2 lengths x 3 fields x 2 handlings x 25 seeds = 1,200 full championships
let completedTours = 0;
for (const vid of VEHICLE_IDS) {
  for (const length of Object.keys(TOUR_LENGTHS)) {
    for (const field of Object.keys(TOUR_FIELDS)) {
      for (const handling of HANDLING_IDS) {
        for (let s = 1; s <= 25; s += 1) {
          const seed = (s * 2654435761) >>> 0;
          const t0Tour = { ...createTour({ seed, length, field, handling, vehicleId: vid }), attempt: `a-${vid}-${s}` };
          eq(tourVehicleId(t0Tour), vid);
          ok(isTour(t0Tour));
          const expectedKey = vid === 'muscle' ? `${length}|${field}|${handling}` : `${length}|${field}|${handling}|${vid}`;
          eq(bestsKey(t0Tour), expectedKey);
          let cur = t0Tour;
          const st = memStorage();
          const store = createTourStore(() => st);
          ok(store.begin(cur, null).ok);
          while (cur.status === 'active') {
            const mark = cur.marks[cur.round][0].score;
            const useJ = cur.round === 0 && cur.jokerRound === null;
            const nxt = recordRound(cur, { score: mark + (s % 2 === 0 ? 50 : -500), joker: useJ });
            ok(store.update(cur, nxt).ok);
            cur = nxt;
          }
          const loaded = store.load(vid);
          eq(loaded.status, 'ok');
          eq(loaded.active, null);
          eq(loaded.bests[expectedKey].finished, 1);
          // Zero cross-namespace leakage
          for (const otherVid of VEHICLE_IDS) {
            if (otherVid === vid) continue;
            eq(st.getItem(VEHICLE_TOUR_STORE_KEYS[otherVid]), null);
          }
          completedTours += 1;
        }
      }
    }
  }
}

// 2. Cross-vehicle poisoning & invalid ID fuzzing
const badIds = ['', ' ', 'unknown', 'MUSCLE', 'Sport', 'Roadster', 'Street', '__proto__', 'constructor', 'toString', null, 42, {}, [], ...RETIRED_RESEARCH_VEHICLE_IDS];
const poisonBase = memStorage({ [TOUR_STORE_KEY]: GOLDEN_V010.keys[TOUR_STORE_KEY] });
const poisonStore = createTourStore(() => poisonBase);
for (const vid of ['roadster', 'street', 'sport']) {
  const t = { ...createTour({ seed: 700 + vid.length, vehicleId: vid }), attempt: `p-${vid}` };
  ok(poisonStore.begin(t, null).ok);
}
const snapBeforePoison = poisonBase.snapshot();
for (const bad of badIds) {
  const fake = { ...createTour({ seed: 123, vehicleId: 'muscle' }), vehicleId: bad, attempt: 'bad' };
  eq(poisonStore.begin(fake, null).ok, false);
  eq(poisonStore.recover(fake).ok, false);
  eq(poisonStore.update(fake, fake).ok, false);
  eq(poisonStore.setDriving(fake, 0), false);
  eq(poisonStore.load(bad).status, 'unavailable');
}
assert.deepEqual(poisonBase.snapshot(), snapBeforePoison);
checks += 1;

// Cross-namespace active/history/bests smuggling check across all 16 vehicle pairs
for (const targetVid of VEHICLE_IDS) {
  for (const smuggledVid of VEHICLE_IDS) {
    if (targetVid === smuggledVid) continue;
    const raw = JSON.parse(poisonBase.getItem(VEHICLE_TOUR_STORE_KEYS[targetVid]));
    const smuggledActive = createTour({ seed: 55, vehicleId: smuggledVid });
    eq(readTourStore(JSON.stringify({ ...raw, active: smuggledActive }), targetVid).status, 'corrupt');
    const badBests = { ...raw.bests, [`sprint|club|classic|${smuggledVid}`]: { finished: 1, champion: 1, podium: 1, sweeps: 0, bestPlace: 1, bestTrophy: 'gold', bestPoints: 40 } };
    eq(readTourStore(JSON.stringify({ ...raw, bests: badBests }), targetVid).status, 'corrupt');
  }
}

// 3. Multi-tab concurrency matrix (16 vehicle pairs)
for (const vA of VEHICLE_IDS) {
  for (const vB of VEHICLE_IDS) {
    const s = memStorage();
    const tab1 = createTourStore(() => s);
    const tab2 = createTourStore(() => s);
    const tA = { ...createTour({ seed: 1001, vehicleId: vA }), attempt: `m-${vA}` };
    ok(tab1.begin(tA, null).ok);
    if (vA === vB) {
      const r1b = recordRound(tA, { score: 9000 });
      ok(tab2.update(tA, r1b).ok);
      const r1a = recordRound(tA, { score: 8500 });
      eq(tab1.update(tA, r1a).reason, 'moved');
    } else {
      const tB = { ...createTour({ seed: 1002, vehicleId: vB }), attempt: `m-${vB}` };
      ok(tab2.begin(tB, null).ok);
      ok(tab1.update(tA, recordRound(tA, { score: 9000 })).ok);
      ok(tab2.update(tB, recordRound(tB, { score: 9100 })).ok);
      eq(tab1.load(vA).active.round, 1);
      eq(tab2.load(vB).active.round, 1);
    }
  }
}

// 4. Live downgrade & re-upgrade across 20 randomized states (portable v0.10.0 + live checkout)
const downgradeTargets = [
  { label: 'portable-v010', load: (f) => import(new URL(`../../../test/support/v010/${f}`, import.meta.url).href) },
];
if (existsSync('D:/Projects/mini-drifters/src/tour-store.js')) {
  downgradeTargets.push({ label: 'live-v010', load: (f) => import(pathToFileURL(`D:/Projects/mini-drifters/src/${f}`).href) });
}
const downgradeResults = [];
for (const target of downgradeTargets) {
  const { createTourStore: oldCreateTourStore } = await target.load('tour-store.js');
  const { recordRound: oldRecordRound } = await target.load('tour.js');
  let trials = 0;
  for (let i = 0; i < 20; i += 1) {
    const st = memStorage(GOLDEN_V010.keys);
    const r4 = createTourStore(() => st);
    // Create/advance all 3 non-Muscle vehicles + Muscle
    for (const vid of ['roadster', 'street', 'sport']) {
      const t = { ...createTour({ seed: 5000 + i * 10 + vid.length, field: ['club', 'national', 'pro'][i % 3], handling: HANDLING_IDS[i % 2], vehicleId: vid }), attempt: `dg-${vid}-${i}` };
      ok(r4.begin(t, null).ok);
      let c = t;
      for (let r = 0; r <= (i % 3); r += 1) {
        const nxt = recordRound(c, { score: c.marks[c.round][0].score + 10 });
        ok(r4.update(c, nxt).ok);
        c = nxt;
      }
    }
    const oldStore = oldCreateTourStore(() => st);
    const oldLoaded = oldStore.load();
    eq(oldLoaded.status, 'ok');
    ok(oldLoaded.active !== null);
    const oldNext = oldRecordRound(oldLoaded.active, { score: 11000 });
    ok(oldStore.update(oldLoaded.active, oldNext).ok);
    const up = createTourStore(() => st);
    eq(up.load('muscle').status, 'ok');
    eq(up.load('muscle').active.round, oldLoaded.active.round + 1);
    for (const vid of ['roadster', 'street', 'sport']) {
      const l = up.load(vid);
      eq(l.status, 'ok');
      eq(l.active.round, (i % 3) + 1);
    }
    trials += 1;
  }
  downgradeResults.push({ target: target.label, trials, passed: true });
}

// 5. Exhaustive Gymkhana & Getaway medal boundary sweep
for (const vid of VEHICLE_IDS) {
  for (const hid of HANDLING_IDS) {
    for (const ch of GYMKHANA_CHALLENGES) {
      const t = medalTargets(ch, hid, vid);
      ok(t !== null);
      if (ch.kind === 'time') {
        for (const [val, expect] of [
          [t.gold - 0.001, 'gold'], [t.gold, 'gold'], [t.gold + 0.001, 'silver'],
          [t.silver, 'silver'], [t.silver + 0.001, 'bronze'],
          [t.bronze, 'bronze'], [t.bronze + 0.001, null],
        ]) eq(medalFor(ch, hid, val, vid), expect);
      } else {
        for (const [val, expect] of [
          [t.gold + 1, 'gold'], [t.gold, 'gold'], [t.gold - 1, 'silver'],
          [t.silver, 'silver'], [t.silver - 1, 'bronze'],
          [t.bronze, 'bronze'], [0, null],
        ]) eq(medalFor(ch, hid, val, vid), expect);
      }
    }
    for (const env of GETAWAY_MISSIONS[0].environments) {
      const t = urbanTargets(env, hid, vid);
      ok(t !== null);
      for (const [val, expect] of [
        [t.gold + 1, 'gold'], [t.gold, 'gold'], [t.gold - 1, 'silver'],
        [t.silver, 'silver'], [t.silver - 1, 'bronze'], [0, 'bronze'],
      ]) eq(getawayMedal(env, hid, val, vid), expect);
    }
  }
}

const elapsedMs = Date.now() - t0;
const report = {
  generatedAt: new Date().toISOString(),
  totalChecks: checks,
  failures: 0,
  completedTours,
  downgradeResults,
  elapsedMs,
};
writeFileSync(new URL('../results/r4-tour-audit.json', import.meta.url), `${JSON.stringify(report, null, 2)}\n`);
console.log(`R4 adversarial audit PASSED: ${checks.toLocaleString('en-US')} checks, 0 failures (${completedTours} full Tours, ${elapsedMs} ms)`);
