// Comprehensive R4 multi-vehicle gameplay integration, calibration, downgrade-safe Tour storage,
// and portable v0.10.0 rollback verification suite for Mini Drifters v0.11.0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  verifyPortableV010Fixtures,
  resolvePinnedV010Checkout,
} from './support/v010-provenance.mjs';

import { TRACKS } from '../src/track.js';
import { HANDLING_IDS, handlingById } from '../src/handling.js';
import {
  VEHICLES,
  VEHICLE_IDS,
  DEFAULT_VEHICLE_ID,
  RETIRED_RESEARCH_VEHICLE_IDS,
  MUSCLE_VEHICLE,
  ROADSTER_VEHICLE,
  STREET_VEHICLE,
  SPORT_VEHICLE,
  vehicleById,
  resolveVehicleTuning,
} from '../src/vehicles.js';
import {
  MUSCLE_ONLY_MODES,
  isTourUnlockedForVehicle,
  isMedalCalibratedForVehicle,
  resolveSessionConfig,
} from '../src/session-config.js';
import {
  PAR,
  VEHICLE_PAR,
  TOUR_FIELDS,
  TOUR_LENGTHS,
  TOUR_VEHICLE_IDS,
  parFor,
  createTour,
  recordRound,
  useRestart,
  leaveRound,
  retireTour,
  standings,
  tourOutcome,
  tourVehicleId,
  isTour,
} from '../src/tour.js';
import {
  TOUR_STORE_KEY,
  VEHICLE_TOUR_STORE_KEYS,
  TOUR_STORE_VERSION,
  tourStoreKeyFor,
  resolveTourVehicleId,
  bestsKey,
  readTourStore,
  createTourStore,
} from '../src/tour-store.js';
import {
  GYMKHANA_CHALLENGES,
  PRECISION_180,
  LINKED_DRIFT,
  ONE_DRIFT,
  SLALOM_SPRINT,
} from '../src/gymkhana.js';
import {
  MEDAL_TARGETS,
  VEHICLE_MEDAL_TARGETS,
  medalTargets,
  medalFor,
  nextMedal,
  needsMillisecondDisplay,
  formatMedalValue,
} from '../src/medals.js';
import {
  GYMKHANA_RECORDS_KEY,
  VEHICLE_GYMKHANA_RECORDS_KEY,
  createGymkhanaRecords,
  recordRules,
} from '../src/gymkhana-records.js';
import {
  URBAN_PURSUER,
  VEHICLE_PURSUER_OVERRIDES,
  VEHICLE_URBAN_TARGETS,
  pursuerTuningForVehicle,
  urbanTargets,
  createUrbanChallenge,
} from '../src/getaway-urban.js';
import { GETAWAY_MISSIONS } from '../src/getaway-missions.js';
import {
  GETAWAY_RECORDS_KEY,
  VEHICLE_GETAWAY_RECORDS_KEY,
  getawayMedal,
  createGetawayRecords,
} from '../src/getaway-records.js';
import { createGame, startRun, tick } from '../src/game.js';
import { createVehicleCar, stepVehicleCar } from '../src/vehicle-physics.js';
import { stepCar } from '../src/physics.js';
import { TUNING } from '../src/tuning.js';

const GOLDEN_V010 = JSON.parse(
  readFileSync(new URL('./fixtures/v0.10.0-legacy-storage.json', import.meta.url), 'utf8'),
);

function memoryStorage(initial = {}, { failGetKeys = new Set(), failSetKeys = new Set() } = {}) {
  const map = new Map(Object.entries(initial).filter(([, v]) => typeof v === 'string'));
  return {
    map,
    getItem(k) {
      if (failGetKeys.has(k)) throw new Error('SecurityError');
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      if (failSetKeys.has(k)) throw new Error('QuotaExceededError');
      map.set(String(k), String(v));
    },
    removeItem(k) { map.delete(k); },
    snapshot() { return Object.fromEntries([...map.entries()].sort()); },
  };
}

// =============================================================================
// 1. Circuit Tour Per-Vehicle PAR & Competition Calibration
// =============================================================================
test('R4 Circuit Tour VEHICLE_PAR covers all 56 vehicle x circuit x handling slots and preserves Muscle PAR exactly', () => {
  assert.ok(Object.isFrozen(VEHICLE_PAR));
  assert.equal(VEHICLE_PAR.muscle, PAR, 'Muscle VEHICLE_PAR references exact v0.10.0 PAR');

  let count = 0;
  for (const vid of VEHICLE_IDS) {
    assert.ok(Object.isFrozen(VEHICLE_PAR[vid]), `VEHICLE_PAR.${vid} frozen`);
    for (const track of TRACKS) {
      for (const hid of HANDLING_IDS) {
        const p = parFor(track.id, hid, vid);
        assert.ok(Number.isSafeInteger(p) && p >= 2500 && p <= 15000, `${vid}/${track.id}/${hid} PAR=${p}`);
        count += 1;
      }
      // Physics ordering reflected cleanly in data-driven medians: Roadster < Muscle & Sport on all circuits;
      // Power ordering Roadster < Muscle < Sport holds across all 7 circuits!
      const rC = parFor(track.id, 'classic', 'roadster');
      const mC = parFor(track.id, 'classic', 'muscle');
      const sC = parFor(track.id, 'classic', 'sport');
      const rP = parFor(track.id, 'revised', 'roadster');
      const mP = parFor(track.id, 'revised', 'muscle');
      const sP = parFor(track.id, 'revised', 'sport');
      assert.ok(rC < mC && rC < sC, `Classic Roadster < Muscle & Sport on ${track.id}: R=${rC}, M=${mC}, S=${sC}`);
      assert.ok(rP < mP && mP < sP, `Power PAR ordering on ${track.id}: ${rP} < ${mP} < ${sP}`);
    }
  }
  assert.equal(count, 56);

  // Unknown vehicle/track/handling fail safely (return null, never fall back silently to Muscle)
  assert.equal(parFor('original', 'classic', 'unknown'), null);
  assert.equal(parFor('original', 'classic', 'roadster-c'), null);
  assert.equal(parFor('unknown-track', 'classic', 'sport'), null);
  assert.equal(parFor('original', 'drift-pro', 'sport'), null);
});

test('R4 Circuit Tour rival marks scale cleanly per vehicle while preserving deterministic lineups and Tour rules', () => {
  const seed = 20260404;
  const byVeh = Object.fromEntries(
    VEHICLE_IDS.map((vid) => [vid, createTour({ seed, length: 'sprint', field: 'national', handling: 'revised', vehicleId: vid })]),
  );

  // Same seed draws identical circuit lineup across vehicles; rival marks scale by vehicle PAR
  for (const vid of VEHICLE_IDS) {
    assert.deepEqual(byVeh[vid].lineup, byVeh.muscle.lineup, `${vid} shares deterministic seed lineup`);
    assert.equal(byVeh[vid].vehicleId, vid);
    assert.equal(isTour(byVeh[vid]), true);
  }
  for (let i = 0; i < 4; i += 1) {
    const rTop = byVeh.roadster.marks[i][0].score;
    const mTop = byVeh.muscle.marks[i][0].score;
    const sTop = byVeh.sport.marks[i][0].score;
    assert.ok(rTop < mTop && mTop < sTop, `Round ${i + 1} top mark scales: Roadster ${rTop} < Muscle ${mTop} < Sport ${sTop}`);
  }

  // Full 4-round championship rules (Joker, restart, double-points final) operate identically on Sport Power
  let t = byVeh.sport;
  t = useRestart(t);
  assert.equal(t.restartsLeft, 1);
  // Round 1 with Joker
  t = recordRound(t, { score: t.marks[0][0].score + 100, joker: true });
  assert.equal(t.results[0].points, 20, 'Joker doubles R1 win to 20 pts');
  assert.equal(t.jokerRound, 0);
  // Rounds 2 & 3
  t = recordRound(t, { score: t.marks[1][1].score + 1 }); // P2 = 7 pts
  t = recordRound(t, { score: t.marks[2][0].score + 1 }); // P1 = 10 pts
  // Final round counts double automatically (cannot use Joker again)
  t = recordRound(t, { score: t.marks[3][0].score + 1 }); // P1 x2 = 20 pts
  assert.equal(t.status, 'complete');
  assert.equal(t.results[3].points, 20, 'Final round counts double');
  const outcome = tourOutcome(t);
  assert.equal(outcome.place, 1);
  assert.equal(outcome.points, 57);
  assert.equal(outcome.champion, true);
  assert.equal(tourVehicleId(t), 'sport');
});

// =============================================================================
// 2. Downgrade-Safe Per-Vehicle Circuit Tour Storage (Mandatory Architecture Gate)
// =============================================================================
test('R4 Circuit Tour storage isolates Muscle and non-Muscle namespaces, supports simultaneous active Tours, and rejects bad vehicleIds', () => {
  assert.deepEqual(VEHICLE_TOUR_STORE_KEYS, {
    muscle: 'mini-drifters-tour-v1',
    roadster: 'mini-drifters-tour-roadster-v1',
    street: 'mini-drifters-tour-street-v1',
    sport: 'mini-drifters-tour-sport-v1',
  });
  for (const vid of VEHICLE_IDS) {
    assert.equal(tourStoreKeyFor(vid), VEHICLE_TOUR_STORE_KEYS[vid]);
    assert.equal(resolveTourVehicleId(vid), vid);
  }
  assert.equal(resolveTourVehicleId(undefined), 'muscle');
  for (const bad of ['', 'unknown', 'MUSCLE', 'Sport', 'roadster-c', '__proto__', null, 42]) {
    assert.equal(resolveTourVehicleId(bad), null, `resolveTourVehicleId rejects ${String(bad)}`);
    assert.equal(tourStoreKeyFor(bad), null, `tourStoreKeyFor rejects ${String(bad)}`);
  }

  const storage = memoryStorage({ [TOUR_STORE_KEY]: GOLDEN_V010.keys[TOUR_STORE_KEY] });
  const muscleBefore = storage.getItem(TOUR_STORE_KEY);
  const store = createTourStore(() => storage);

  // Start simultaneous independent Tours for Roadster, Street, and Sport
  const tours = {};
  for (const [idx, vid] of ['roadster', 'street', 'sport'].entries()) {
    const t = { ...createTour({ seed: 1000 + idx, length: 'sprint', field: 'club', handling: 'revised', vehicleId: vid }), attempt: `att-${vid}` };
    assert.equal(store.begin(t, null).ok, true, `begin ${vid}`);
    const r1 = recordRound(t, { score: t.marks[0][0].score + 50 });
    assert.equal(store.update(t, r1).ok, true, `advance ${vid} round 1`);
    tours[vid] = r1;
  }

  // Muscle key stayed 100% byte-for-byte untouched!
  assert.equal(storage.getItem(TOUR_STORE_KEY), muscleBefore, 'Muscle Tour key completely untouched by non-Muscle Tours');

  // Every non-Muscle key carries explicit top-level vehicleId & entry vehicleId
  for (const vid of ['roadster', 'street', 'sport']) {
    const raw = storage.getItem(VEHICLE_TOUR_STORE_KEYS[vid]);
    assert.ok(raw, `${vid} Tour key exists`);
    const parsed = JSON.parse(raw);
    assert.equal(parsed.version, TOUR_STORE_VERSION);
    assert.equal(parsed.vehicleId, vid);
    assert.equal(parsed.active.vehicleId, vid);
    assert.equal(store.load(vid).active.round, 1);
  }

  // peekOtherActives reports all 3 sibling active Tours read-only without mutating anything
  const beforePeek = storage.snapshot();
  const othersForSport = store.peekOtherActives('sport');
  assert.deepEqual(othersForSport.map((o) => o.vehicleId).sort(), ['muscle', 'roadster', 'street']);
  assert.deepEqual(storage.snapshot(), beforePeek, 'peekOtherActives never writes');

  // Complete Sport Tour -> records 4-part bests key in sport namespace ONLY
  let sp = tours.sport;
  while (sp.status === 'active') {
    const next = recordRound(sp, { score: sp.marks[sp.round][0].score + 10 });
    assert.equal(store.update(sp, next).ok, true);
    sp = next;
  }
  const spLoaded = store.load('sport');
  assert.equal(spLoaded.active, null);
  assert.equal(spLoaded.bests['sprint|club|revised|sport'].finished, 1);
  assert.equal(spLoaded.bests['sprint|club|revised|sport'].champion, 1);
  assert.equal(spLoaded.history[0].vehicleId, 'sport');
  assert.equal(storage.getItem(TOUR_STORE_KEY), muscleBefore, 'Completing Sport Tour still leaves Muscle key byte-for-byte identical');

  // Unknown/retired/malformed vehicleIds NEVER write to any namespace
  const beforeBad = storage.snapshot();
  for (const bad of ['', 'unknown', 'roadster-c', 'MUSCLE', '__proto__', null, 42]) {
    const fake = { ...createTour({ seed: 99, vehicleId: 'muscle' }), vehicleId: bad, attempt: 'bad' };
    assert.deepEqual(store.begin(fake, null), { ok: false, reason: 'invalid vehicle' });
    assert.deepEqual(store.recover(fake), { ok: false, reason: 'invalid vehicle' });
    assert.deepEqual(store.update(fake, fake), { ok: false, reason: 'invalid vehicle' });
    assert.equal(store.setDriving(fake, 0), false);
    assert.equal(store.load(bad).status, 'unavailable');
  }
  assert.deepEqual(storage.snapshot(), beforeBad, 'No namespace mutated by invalid vehicleIds');
});

test('R4 Circuit Tour storage isolates corruption, future schemas, quota failures, and multi-tab conflicts per vehicle', () => {
  const storage = memoryStorage({ [TOUR_STORE_KEY]: GOLDEN_V010.keys[TOUR_STORE_KEY] });
  const tabA = createTourStore(() => storage);
  const tabB = createTourStore(() => storage);

  // Start Roadster & Sport Tours
  const r0 = { ...createTour({ seed: 11, length: 'sprint', field: 'club', handling: 'classic', vehicleId: 'roadster' }), attempt: 'r0' };
  const s0 = { ...createTour({ seed: 22, length: 'sprint', field: 'club', handling: 'revised', vehicleId: 'sport' }), attempt: 's0' };
  assert.equal(tabA.begin(r0, null).ok, true);
  assert.equal(tabA.begin(s0, null).ok, true);

  // Multi-tab concurrency: Tab B advances Sport R1 -> Tab A's stale Sport update is rejected ('moved'),
  // while Tab A's Roadster R1 succeeds cleanly with zero interference!
  const s1ByB = recordRound(s0, { score: 10000 });
  assert.equal(tabB.update(s0, s1ByB).ok, true);
  const s1ByA = recordRound(s0, { score: 9000 });
  assert.deepEqual(tabA.update(s0, s1ByA), { ok: false, reason: 'moved' });
  const r1ByA = recordRound(r0, { score: 6500 });
  assert.equal(tabA.update(r0, r1ByA).ok, true, 'Roadster update unaffected by Sport tab conflict');

  // Corrupting Sport key NEVER impacts Muscle or Roadster
  storage.setItem(VEHICLE_TOUR_STORE_KEYS.sport, '{corrupt-json');
  assert.equal(tabA.load('sport').status, 'corrupt');
  assert.equal(tabA.load('muscle').status, 'ok');
  assert.equal(tabA.load('roadster').status, 'ok');
  assert.equal(tabA.load('roadster').active.round, 1);

  // Future schema version in Street sets readOnlyFor('street') only
  storage.setItem(VEHICLE_TOUR_STORE_KEYS.street, JSON.stringify({ version: 9, vehicleId: 'street', active: null, history: [], bests: {} }));
  assert.equal(tabA.load('street').status, 'unsupported');
  assert.equal(tabA.readOnlyFor('street'), true);
  assert.equal(tabA.readOnlyFor('muscle'), false);
  assert.equal(tabA.readOnlyFor('roadster'), false);

  // Cross-vehicle poisoning: Sport active entry smuggled into Muscle key -> rejected as corrupt
  const poisonedMuscle = JSON.parse(storage.getItem(TOUR_STORE_KEY));
  poisonedMuscle.active = s0;
  assert.equal(readTourStore(JSON.stringify(poisonedMuscle), 'muscle').status, 'corrupt');

  // Cross-vehicle poisoning: Muscle active entry smuggled into Roadster key -> rejected as corrupt
  const poisonedRoadster = JSON.parse(storage.getItem(VEHICLE_TOUR_STORE_KEYS.roadster));
  poisonedRoadster.active = createTour({ seed: 33, vehicleId: 'muscle' });
  assert.equal(readTourStore(JSON.stringify(poisonedRoadster), 'roadster').status, 'corrupt');

  // Quota/denied writes on Sport leave existing Roadster & Muscle bytes untouched
  const failing = memoryStorage(storage.snapshot(), { failSetKeys: new Set([VEHICLE_TOUR_STORE_KEYS.sport]) });
  const failStore = createTourStore(() => failing);
  const mSnap = failing.getItem(TOUR_STORE_KEY);
  const rSnap = failing.getItem(VEHICLE_TOUR_STORE_KEYS.roadster);
  const loadedSport = failStore.load('sport');
  assert.equal(failStore.begin(s0, loadedSport.snapshot, { replaceDamaged: true }).ok, false);
  assert.equal(failStore.availableFor('sport'), false);
  assert.equal(failStore.availableFor('muscle'), true);
  assert.equal(failStore.availableFor('roadster'), true);
  assert.equal(failing.getItem(TOUR_STORE_KEY), mSnap);
  assert.equal(failing.getItem(VEHICLE_TOUR_STORE_KEYS.roadster), rSnap);
});

// =============================================================================
// 3. Full Release-Blocking Downgrade & Re-Upgrade Test (Portable + Live Checkout)
// =============================================================================
test('R4 release gate: downgrade to published v0.10.0 after Roadster/Street/Sport Tours preserves Muscle & restores all vehicles on re-upgrade', async (t) => {
  // Enforce full cryptographic provenance of test/support/v010/ (F-1: pinned baseline +
  // manifest + local file hashes + direct comparison against git commit 9cfffde when present).
  const prov = verifyPortableV010Fixtures({
    v010Dir: new URL('./support/v010/', import.meta.url),
    repoRoot: new URL('../', import.meta.url),
  });
  assert.equal(prov.ok, true);
  assert.equal(prov.fileCount, 8);
  t.diagnostic(`portable v0.10.0 provenance ok (gitVerified=${prov.gitVerified}${prov.gitSkipReason ? `, ${prov.gitSkipReason}` : ''})`);

  // Create a rich v0.11.0 R4 storage state starting from golden v0.10.0
  const baseStorage = memoryStorage(GOLDEN_V010.keys);
  const r4Store = createTourStore(() => baseStorage);
  // Start active Tours for Roadster, Street, and Sport + finish one Roadster Tour for bests/history
  const rFinished = { ...createTour({ seed: 401, length: 'sprint', field: 'club', handling: 'classic', vehicleId: 'roadster' }), attempt: 'rf1' };
  assert.equal(r4Store.begin(rFinished, null).ok, true);
  let cur = rFinished;
  while (cur.status === 'active') {
    const next = recordRound(cur, { score: cur.marks[cur.round][0].score + 100 });
    assert.equal(r4Store.update(cur, next).ok, true);
    cur = next;
  }
  const activeR = { ...createTour({ seed: 402, length: 'grand', field: 'national', handling: 'revised', vehicleId: 'roadster' }), attempt: 'ra1' };
  const activeSt = { ...createTour({ seed: 403, length: 'sprint', field: 'club', handling: 'classic', vehicleId: 'street' }), attempt: 'sta1' };
  const activeSp = { ...createTour({ seed: 404, length: 'sprint', field: 'pro', handling: 'revised', vehicleId: 'sport' }), attempt: 'spa1' };
  assert.equal(r4Store.begin(activeR, r4Store.load('roadster').snapshot).ok, true);
  assert.equal(r4Store.begin(activeSt, null).ok, true);
  assert.equal(r4Store.begin(activeSp, null).ok, true);
  const spR1 = recordRound(activeSp, { score: activeSp.marks[0][0].score + 200, joker: true });
  assert.equal(r4Store.update(activeSp, spR1).ok, true);

  async function runDowngradeCycle(loadV010, label) {
    const storage = memoryStorage(baseStorage.snapshot());
    const { createTourStore: v010TourStore } = await loadV010('tour-store.js');
    const { recordRound: v010RecordRound, createTour: v010CreateTour } = await loadV010('tour.js');

    // Downgrade to v0.10.0: Muscle Tour MUST load cleanly with zero corruption!
    const oldStore = v010TourStore(() => storage);
    const oldLoaded = oldStore.load();
    assert.equal(oldLoaded.status, 'ok', `${label}: v0.10.0 loads Muscle Tour cleanly`);
    assert.ok(oldLoaded.active, `${label}: v0.10.0 sees active Muscle Tour`);
    const origRound = oldLoaded.active.round;

    // Advance and complete Muscle Tour in v0.10.0, then start a brand-new v0.10.0 Muscle Tour
    let mCur = oldLoaded.active;
    while (mCur.status === 'active') {
      const next = v010RecordRound(mCur, { score: 12000 });
      assert.equal(oldStore.update(mCur, next).ok, true, `${label}: v0.10.0 advances Muscle round`);
      mCur = next;
    }
    const afterDone = oldStore.load();
    assert.equal(afterDone.status, 'ok');
    assert.equal(afterDone.active, null);
    const freshV010 = { ...v010CreateTour({ seed: 9999, length: 'sprint', field: 'club', handling: 'classic' }), attempt: 'v010-new' };
    assert.equal(oldStore.begin(freshV010, afterDone.snapshot).ok, true, `${label}: v0.10.0 starts new Muscle Tour`);
    assert.ok(origRound >= 0);

    // Re-upgrade back to v0.11.0 R4: Muscle's v0.10.0 work AND all 3 non-Muscle Tours survive intact!
    const upgraded = createTourStore(() => storage);
    const upM = upgraded.load('muscle');
    assert.equal(upM.status, 'ok', `${label}: v0.11.0 reads v0.10.0 Muscle Tour`);
    assert.equal(upM.active.code, freshV010.code);
    assert.equal(tourVehicleId(upM.active), 'muscle');

    const upR = upgraded.load('roadster');
    assert.equal(upR.status, 'ok', `${label}: Roadster Tour restored`);
    assert.equal(upR.active.code, activeR.code);
    assert.equal(upR.bests['sprint|club|classic|roadster'].champion, 1);

    const upSt = upgraded.load('street');
    assert.equal(upSt.status, 'ok', `${label}: Street Tour restored`);
    assert.equal(upSt.active.code, activeSt.code);

    const upSp = upgraded.load('sport');
    assert.equal(upSp.status, 'ok', `${label}: Sport Tour restored`);
    assert.equal(upSp.active.code, activeSp.code);
    assert.equal(upSp.active.round, 1);
    assert.equal(upSp.active.jokerRound, 0);
  }

  await runDowngradeCycle((file) => import(new URL(`./support/v010/${file}`, import.meta.url).href), 'portable-v010');

  const liveCheckout = resolvePinnedV010Checkout();
  if (liveCheckout.available) {
    t.diagnostic(`live v0.10.0 cross-check running (${liveCheckout.reason})`);
    await runDowngradeCycle((file) => import(pathToFileURL(`${liveCheckout.root}/src/${file}`).href), 'live-checkout-v010');
  } else {
    t.diagnostic(`live v0.10.0 cross-check skipped (${liveCheckout.reason}); portable v0.10.0 verified`);
  }
});

// =============================================================================
// 3B. R5A Save-Safety Regressions (Independent R4-V Finding F-5: m5 & m8)
// =============================================================================
test('R5A save-safety (F-5 / m5): stale snapshot guard refuses update and begin even when active Tour identity still matches sameTour', () => {
  for (const vid of VEHICLE_IDS) {
    const key = VEHICLE_TOUR_STORE_KEYS[vid];
    const storage = memoryStorage();
    const store = createTourStore(() => storage);

    const t0 = { ...createTour({ seed: 700 + VEHICLE_IDS.indexOf(vid), length: 'sprint', field: 'club', handling: 'classic', vehicleId: vid }), attempt: `f5-m5-${vid}` };
    assert.equal(store.begin(t0, null).ok, true, `${vid}: initial begin`);

    // Tab A reads snapshot before Tab B mutates storage in a way that leaves sameTour(active, expect) TRUE:
    // 1. Tab B marks the current round as driving (`driving` is ignored by sameTour, but changes snapshot bytes!).
    const loadedA = store.load(vid);
    assert.equal(loadedA.status, 'ok');
    assert.equal(store.setDriving(loadedA.active, loadedA.active.round), true, `${vid}: Tab B sets driving marker`);
    const bytesAfterDriving = storage.getItem(key);
    assert.notEqual(bytesAfterDriving, loadedA.snapshot, `${vid}: driving marker changed stored snapshot`);

    // Tab A attempts update with its stale snapshot across recordRound, useRestart, leaveRound, and retireTour:
    const nextRecord = recordRound(loadedA.active, { score: 8500 });
    const nextRestart = useRestart(loadedA.active);
    const nextLeave = leaveRound(loadedA.active).tour;
    const nextRetire = retireTour(loadedA.active);
    for (const [label, nextTour] of [
      ['recordRound', nextRecord],
      ['useRestart', nextRestart],
      ['leaveRound', nextLeave],
      ['retireTour', nextRetire],
    ]) {
      assert.deepEqual(
        store.update(loadedA.active, nextTour, { snapshot: loadedA.snapshot }),
        { ok: false, reason: 'moved' },
        `${vid} ${label}: stale snapshot must fail with 'moved' even though sameTour(active, expect) is true`,
      );
      assert.equal(storage.getItem(key), bytesAfterDriving, `${vid} ${label}: rejected stale update leaves bytes untouched`);
    }

    // Tab A also attempts begin with its stale snapshot -> must fail with 'moved' and leave bytes untouched.
    const fresh = { ...createTour({ seed: 900 + VEHICLE_IDS.indexOf(vid), length: 'sprint', field: 'club', handling: 'classic', vehicleId: vid }), attempt: `f5-m5-fresh-${vid}` };
    assert.deepEqual(
      store.begin(fresh, loadedA.snapshot),
      { ok: false, reason: 'moved' },
      `${vid} begin: stale snapshot must fail with 'moved'`,
    );
    assert.equal(storage.getItem(key), bytesAfterDriving, `${vid} begin: rejected stale begin leaves bytes untouched`);

    // 2. With the current snapshot, update succeeds cleanly.
    const current = store.load(vid);
    assert.equal(store.update(current.active, nextRecord, { snapshot: current.snapshot }).ok, true, `${vid}: update with fresh snapshot succeeds`);
  }
});

test('R5A save-safety (F-5 / m8): Muscle Tour key rejects smuggled non-Muscle top-level vehicleId stamp and preserves exact v0.10.0 write shape', async () => {
  const { readTourStore: v010ReadTourStore } = await import(new URL('./support/v010/tour-store.js', import.meta.url).href);

  // Part A: Smuggling a non-Muscle (or invalid) top-level vehicleId stamp into mini-drifters-tour-v1
  // MUST read as corrupt/structure, refuse plain begin/update, and strip the bad stamp on authorized replacement.
  const baseMuscleRaw = GOLDEN_V010.keys[TOUR_STORE_KEY];
  const baseMuscleObj = JSON.parse(baseMuscleRaw);
  for (const badStamp of ['roadster', 'street', 'sport', 'unknown', '', null, 42]) {
    const smuggledRaw = JSON.stringify({ ...baseMuscleObj, vehicleId: badStamp });
    const inspected = readTourStore(smuggledRaw, 'muscle');
    assert.equal(inspected.status, 'corrupt', `smuggled top-level vehicleId=${String(badStamp)} must be corrupt`);
    assert.equal(inspected.issue, 'structure', `smuggled top-level vehicleId=${String(badStamp)} issue is structure`);
    assert.equal(Object.hasOwn(inspected.data, 'vehicleId'), false, `sanitized Muscle data strips bad vehicleId=${String(badStamp)}`);

    const storage = memoryStorage({ [TOUR_STORE_KEY]: smuggledRaw });
    const store = createTourStore(() => storage);
    const loaded = store.load('muscle');
    assert.equal(loaded.status, 'corrupt', `store.load('muscle') rejects smuggled stamp ${String(badStamp)}`);
    assert.equal(loaded.issue, 'structure');
    assert.equal(loaded.setAside, true);

    const freshMuscle = { ...createTour({ seed: 801, length: 'sprint', field: 'club', handling: 'classic', vehicleId: 'muscle' }), attempt: `m8-${String(badStamp)}` };
    assert.deepEqual(
      store.begin(freshMuscle, loaded.snapshot),
      { ok: false, reason: 'damaged' },
      `plain begin must refuse damaged Muscle key stamped ${String(badStamp)}`,
    );
    assert.equal(storage.getItem(TOUR_STORE_KEY), smuggledRaw, `plain begin leaves damaged bytes intact (${String(badStamp)})`);

    const nextFromActive = recordRound(baseMuscleObj.active, { score: 9000 });
    assert.deepEqual(
      store.update(baseMuscleObj.active, nextFromActive, { snapshot: loaded.snapshot }),
      { ok: false, reason: 'damaged' },
      `update must refuse damaged Muscle key stamped ${String(badStamp)}`,
    );
    assert.equal(storage.getItem(TOUR_STORE_KEY), smuggledRaw, `update leaves damaged bytes intact (${String(badStamp)})`);

    // Authorized replacement succeeds and writes clean v0.10.0 Muscle envelope without top-level vehicleId.
    const replaced = store.begin(freshMuscle, loaded.snapshot, { replaceDamaged: true });
    assert.equal(replaced.ok, true, `replaceDamaged recovers Muscle key stamped ${String(badStamp)}`);
    const afterRaw = storage.getItem(TOUR_STORE_KEY);
    const afterObj = JSON.parse(afterRaw);
    assert.equal(Object.hasOwn(afterObj, 'vehicleId'), false, 'replaced Muscle key has no top-level vehicleId');
    assert.equal(v010ReadTourStore(afterRaw).status, 'ok', 'replaced Muscle key reads ok in v0.10.0');
  }

  // Part B: Every Muscle write operation preserves exact v0.10.0 envelope shape (no top-level vehicleId,
  // strictly 3-part bests keys, and v0.10.0 readable).
  const assertMuscleShape = (raw, label) => {
    const parsed = JSON.parse(raw);
    assert.equal(parsed.version, TOUR_STORE_VERSION, `${label}: version 1`);
    assert.equal(Object.hasOwn(parsed, 'vehicleId'), false, `${label}: no top-level vehicleId on Muscle key`);
    assert.deepEqual(Object.keys(parsed).sort(), ['active', 'bests', 'history', 'version'], `${label}: exact v0.10.0 top-level keys`);
    for (const k of Object.keys(parsed.bests)) {
      assert.equal(k.split('|').length, 3, `${label}: strictly 3-part bests key (${k})`);
    }
    assert.equal(v010ReadTourStore(raw).status, 'ok', `${label}: portable v0.10.0 reads Muscle key ok`);
  };

  const storage = memoryStorage();
  const store = createTourStore(() => storage);
  // 1. recover (empty key) with legacy Muscle Tour omitting active.vehicleId
  const legacyTour = { ...createTour({ seed: 802, length: 'sprint', field: 'club', handling: 'classic', vehicleId: 'muscle' }), attempt: 'm8-legacy' };
  delete legacyTour.vehicleId;
  assert.equal(store.recover(legacyTour).ok, true);
  assertMuscleShape(storage.getItem(TOUR_STORE_KEY), 'recover');

  // 2. setDriving
  assert.equal(store.setDriving(legacyTour, 0), true);
  assertMuscleShape(storage.getItem(TOUR_STORE_KEY), 'setDriving');

  // 3. useRestart + recordRound through completion
  let cur = useRestart(legacyTour);
  assert.equal(store.update(legacyTour, cur).ok, true);
  assertMuscleShape(storage.getItem(TOUR_STORE_KEY), 'useRestart');
  while (cur.status === 'active') {
    const next = recordRound(cur, { score: cur.marks[cur.round][0].score + 50 });
    assert.equal(store.update(cur, next).ok, true);
    assertMuscleShape(storage.getItem(TOUR_STORE_KEY), `recordRound-${cur.round}`);
    cur = next;
  }
  const doneParsed = JSON.parse(storage.getItem(TOUR_STORE_KEY));
  assert.equal(Object.hasOwn(doneParsed.history[0], 'vehicleId'), false, 'legacy Muscle history omits vehicleId');
  assert.ok(doneParsed.bests['sprint|club|classic'], '3-part Muscle best recorded');

  // 4. begin new Muscle Tour and retire it
  const m2 = { ...createTour({ seed: 803, length: 'sprint', field: 'national', handling: 'revised', vehicleId: 'muscle' }), attempt: 'm8-retire' };
  assert.equal(store.begin(m2, store.load('muscle').snapshot).ok, true);
  assertMuscleShape(storage.getItem(TOUR_STORE_KEY), 'begin');
  assert.equal(store.update(m2, retireTour(m2)).ok, true);
  assertMuscleShape(storage.getItem(TOUR_STORE_KEY), 'retire');
});

// =============================================================================
// 4. Gymkhana Calibrated Medals & Pre-R4 Raw Best Recalculation
// =============================================================================
test('R4 Gymkhana VEHICLE_MEDAL_TARGETS cover all 4 vehicles cleanly and recalculate pre-R4 raw bests with zero storage writes', () => {
  assert.ok(Object.isFrozen(VEHICLE_MEDAL_TARGETS));
  assert.equal(VEHICLE_MEDAL_TARGETS.muscle, MEDAL_TARGETS, 'Muscle targets match v0.10.0 exactly');

  for (const vid of VEHICLE_IDS) {
    assert.equal(isMedalCalibratedForVehicle(vid), true);
    for (const def of GYMKHANA_CHALLENGES) {
      for (const hid of HANDLING_IDS) {
        const t = medalTargets(def, hid, vid);
        assert.ok(t, `targets exist for ${vid}/${def.id}/${hid}`);
        if (def.kind === 'time') {
          assert.ok(t.gold < t.silver && t.silver < t.bronze, `${vid}/${def.id}/${hid}: ${t.gold} < ${t.silver} < ${t.bronze}`);
          assert.equal(medalFor(def, hid, t.gold, vid), 'gold');
          assert.equal(medalFor(def, hid, t.gold + 0.001, vid), 'silver');
          assert.equal(medalFor(def, hid, t.silver, vid), 'silver');
          assert.equal(medalFor(def, hid, t.bronze, vid), 'bronze');
          assert.equal(medalFor(def, hid, t.bronze + 0.001, vid), null);
          assert.equal(needsMillisecondDisplay(def, hid, t.gold + 0.003, vid), true);
          assert.match(formatMedalValue(def, hid, t.gold + 0.003, vid), /\.\d{3} s$/);
        } else {
          assert.ok(t.gold > t.silver && t.silver > t.bronze && t.bronze >= 1, `${vid}/${def.id}/${hid}`);
          assert.equal(medalFor(def, hid, t.gold, vid), 'gold');
          assert.equal(medalFor(def, hid, t.gold - 1, vid), 'silver');
          assert.equal(medalFor(def, hid, t.silver, vid), 'silver');
          assert.equal(medalFor(def, hid, t.bronze, vid), 'bronze');
          assert.equal(medalFor(def, hid, 0, vid), null);
        }
      }
    }
  }

  // Roadster calibrated Linked Drift Power target allows Gold at 550 (whereas Muscle Power requires 950)
  assert.equal(medalFor(LINKED_DRIFT, 'revised', 560, 'roadster'), 'gold');
  assert.equal(medalFor(LINKED_DRIFT, 'revised', 560, 'muscle'), 'silver');
  assert.equal(nextMedal(LINKED_DRIFT, 'revised', 560, 'roadster'), null);
  assert.deepEqual(nextMedal(LINKED_DRIFT, 'revised', 560, 'muscle'), { medal: 'gold', target: 950 });

  // Unknown/retired vehicleIds strictly return null/false (never Muscle fallback)
  for (const bad of ['', 'unknown', 'roadster-c', 'MUSCLE', null]) {
    assert.equal(medalTargets(LINKED_DRIFT, 'classic', bad), null);
    assert.equal(medalFor(LINKED_DRIFT, 'classic', 9999, bad), null);
    assert.equal(nextMedal(LINKED_DRIFT, 'classic', 100, bad), null);
    assert.equal(needsMillisecondDisplay(PRECISION_180, 'classic', 7.601, bad), false);
  }

  // Pre-R4 raw non-Muscle Gymkhana bests in storage automatically derive calibrated medals with ZERO writes!
  const preR4Raw = JSON.stringify({
    version: 1,
    vehicles: {
      roadster: {
        challenges: {
          'linked-drift': { revised: { [recordRules(LINKED_DRIFT)]: { best: 560 } } },
          'precision-180': { classic: { [recordRules(PRECISION_180)]: { best: 7.95 } } },
        },
      },
    },
  });
  const storage = memoryStorage({
    [GYMKHANA_RECORDS_KEY]: GOLDEN_V010.keys[GYMKHANA_RECORDS_KEY],
    [VEHICLE_GYMKHANA_RECORDS_KEY]: preR4Raw,
  });
  const snapBefore = storage.snapshot();
  const gymRec = createGymkhanaRecords(() => storage);
  const rLinked = gymRec.bestFor('linked-drift', 'revised', 'roadster');
  const rP180 = gymRec.bestFor('precision-180', 'classic', 'roadster');
  assert.equal(rLinked, 560);
  assert.equal(rP180, 7.95);
  assert.equal(medalFor(LINKED_DRIFT, 'revised', rLinked, 'roadster'), 'gold');
  assert.equal(medalFor(PRECISION_180, 'classic', rP180, 'roadster'), 'gold');
  assert.deepEqual(storage.snapshot(), snapBefore, 'Deriving R4 medals from pre-R4 raw bests performs zero storage writes');
});

// =============================================================================
// 5. Getaway Pursuit & Showmanship Calibration
// =============================================================================
test('R4 Getaway pursuer tuning and Showmanship targets preserve Muscle exactly and make Roadster/Street/Sport fair', () => {
  assert.ok(Object.isFrozen(VEHICLE_PURSUER_OVERRIDES));
  assert.ok(Object.isFrozen(VEHICLE_URBAN_TARGETS));
  assert.equal(pursuerTuningForVehicle(URBAN_PURSUER, 'muscle'), URBAN_PURSUER, 'Muscle pursuer exact identity');
  assert.equal(pursuerTuningForVehicle(URBAN_PURSUER, 'sport'), URBAN_PURSUER, 'Sport pursuer exact standard');

  const pRoadster = pursuerTuningForVehicle(URBAN_PURSUER, 'roadster');
  assert.ok(pRoadster.vMax < ROADSTER_VEHICLE.powertrain.topSpeed, 'Roadster outruns police on straightaway');
  assert.ok(pRoadster.accel < URBAN_PURSUER.accel, 'Roadster police accel moderated for corner exits');
  assert.equal(pRoadster.vMax, 32.0);
  assert.equal(pRoadster.accel, 6.8);

  // Corner-exit open-road acceleration probe (10 s straight): flat-out Roadster exiting at 12 m/s with 14 m gap stays clear
  const rTuning = resolveVehicleTuning(ROADSTER_VEHICLE, 'classic');
  const car = createVehicleCar({ x: 14, y: 0, heading: 0 }, ROADSTER_VEHICLE);
  car.vx = 12; car.speed = 12; car.forwardSpeed = 12;
  let px = 0, pv = 12, minGap = 14;
  for (let i = 0; i < 1200; i += 1) {
    stepVehicleCar(car, { up: true, down: false, left: false, right: false, handbrake: false }, 'road', TUNING.simStep, rTuning);
    pv = Math.min(pRoadster.vMax, pv + pRoadster.accel * TUNING.simStep);
    px += pv * TUNING.simStep;
    minGap = Math.min(minGap, car.x - px);
  }
  assert.ok(minGap > 6, `Roadster corner-exit minGap=${minGap.toFixed(1)}m > 6m`);
  assert.ok(car.x - px > 15, `Roadster pulls away on straight (endGap=${(car.x - px).toFixed(1)}m)`);

  // Verify slow/stopped Roadster STILL gets busted cleanly in Getaway (police remain real threat!)
  const dtDef = createUrbanChallenge({ variant: 'downtown' });
  const g = createGame(dtDef.track, { handling: handlingById('classic'), vehicle: ROADSTER_VEHICLE });
  startRun(g, { mode: 'gymkhana', ghost: false, handling: handlingById('classic'), vehicle: ROADSTER_VEHICLE, challenge: dtDef });
  tick(g, { up: true, down: false, left: false, right: false, handbrake: false });
  for (let i = 0; i < 120 * 20 && g.state !== 'finished'; i += 1) {
    tick(g, { up: false, down: false, left: false, right: false, handbrake: false });
  }
  assert.equal(g.challenge.phase, 'failed');
  assert.equal(g.challenge.reason, 'busted', 'Stopped Roadster still gets busted promptly');

  // Showmanship targets: all 4 vehicles x 2 cities x 2 modes; Silver ALWAYS exceeds max smash-only bonus!
  const maxSmash = { downtown: 550, industrial: 400 };
  for (const env of GETAWAY_MISSIONS[0].environments) {
    for (const vid of VEHICLE_IDS) {
      for (const hid of HANDLING_IDS) {
        const t = urbanTargets(env, hid, vid);
        assert.ok(t, `urbanTargets ${vid}/${env.variant}/${hid}`);
        assert.equal(t.bronze, 0);
        assert.ok(t.silver > maxSmash[env.variant], `${vid}/${env.variant}/${hid} silver (${t.silver}) > max smash (${maxSmash[env.variant]})`);
        assert.ok(t.gold > t.silver, `${vid}/${env.variant}/${hid} gold > silver`);
        assert.equal(getawayMedal(env, hid, 0, vid), 'bronze');
        assert.equal(getawayMedal(env, hid, t.silver - 1, vid), 'bronze');
        assert.equal(getawayMedal(env, hid, t.silver, vid), 'silver');
        assert.equal(getawayMedal(env, hid, t.gold, vid), 'gold');
      }
    }
    for (const bad of ['', 'unknown', 'roadster-c', null]) {
      assert.equal(urbanTargets(env, 'classic', bad), null);
      assert.equal(getawayMedal(env, 'classic', 5000, bad), null);
    }
  }

  // Pre-R4 raw Getaway Showmanship bests automatically derive R4 medals without modifying storage
  const dtEnv = GETAWAY_MISSIONS[0].environments[0];
  const preR4Getaway = JSON.stringify({
    version: 1,
    vehicles: {
      roadster: {
        missions: {
          'get-the-footage': {
            downtown: { revised: { [recordRules(dtEnv)]: { best: 1350 } } },
          },
        },
      },
    },
  });
  const gStore = memoryStorage({
    [GETAWAY_RECORDS_KEY]: GOLDEN_V010.keys[GETAWAY_RECORDS_KEY],
    [VEHICLE_GETAWAY_RECORDS_KEY]: preR4Getaway,
  });
  const gBefore = gStore.snapshot();
  const gRec = createGetawayRecords(() => gStore);
  const savedBest = gRec.bestFor(dtEnv.id, 'revised', 'roadster');
  assert.equal(savedBest, 1350);
  assert.equal(getawayMedal(dtEnv, 'revised', savedBest, 'roadster'), 'gold');
  assert.equal(getawayMedal(dtEnv, 'revised', savedBest, 'muscle'), 'silver');
  assert.deepEqual(gStore.snapshot(), gBefore, 'Zero writes when reading pre-R4 Getaway bests');
});

// =============================================================================
// 6. Session Config, Tutorial Boundary & UI Notice Cleanup
// =============================================================================
test('R4 unlocks Circuit Tour & calibrated medals for all 4 vehicles, keeps Tutorial Muscle+Classic, and removes obsolete notices', () => {
  assert.deepEqual(MUSCLE_ONLY_MODES, ['tutorial']);
  for (const vid of VEHICLE_IDS) {
    assert.equal(isTourUnlockedForVehicle(vid), true);
    assert.equal(isMedalCalibratedForVehicle(vid), true);
    const tourCfg = resolveSessionConfig({ mode: 'tour', handlingId: 'revised', vehicleId: vid });
    assert.equal(tourCfg.vehicleId, vid);
    assert.equal(tourCfg.lockedToMuscle, false);
    const tutCfg = resolveSessionConfig({ mode: 'tutorial', handlingId: 'revised', vehicleId: vid });
    assert.equal(tutCfg.vehicleId, 'muscle');
    assert.equal(tutCfg.handlingId, 'classic');
    assert.equal(tutCfg.lockedToMuscle, true);
  }
  for (const bad of [...RETIRED_RESEARCH_VEHICLE_IDS, 'unknown', '']) {
    assert.equal(isTourUnlockedForVehicle(bad), false);
    assert.equal(isMedalCalibratedForVehicle(bad), false);
  }

  for (const rel of ['../src/gymkhana-ui.js', '../src/garage-ui.js', '../src/tour-ui.js', '../src/main.js']) {
    const src = readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /future balance update/i, `${rel} removes obsolete uncalibrated medal notice`);
    assert.doesNotMatch(src, /Circuit Tour runs Muscle/i, `${rel} removes obsolete Muscle-only Tour notice`);
  }
});
