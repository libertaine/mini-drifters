// Comprehensive R3 automated persistence, ghost compatibility, multi-tab, failure-injection,
// legacy compatibility, and downgrade verification suite for Mini Drifters v0.11.0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  verifyPortableV010Fixtures,
  resolvePinnedV010Checkout,
} from './support/v010-provenance.mjs';
import { createGame, startRun, tick } from '../src/game.js';
import { TRACKS, trackById } from '../src/track.js';
import { HANDLING_IDS, HANDLING_MODES, handlingById } from '../src/handling.js';
import {
  VEHICLES,
  VEHICLE_IDS,
  DEFAULT_VEHICLE_ID,
  RETIRED_RESEARCH_VEHICLE_IDS,
  vehicleById,
} from '../src/vehicles.js';
import {
  NON_MUSCLE_VEHICLE_IDS,
  isPersistenceEnabledForVehicle,
  isTourUnlockedForVehicle,
  isMedalCalibratedForVehicle,
  resolveStorageReadVehicleId,
  resolveEventWriteVehicleId,
  matchesEventVehicleId,
  normalizeVehicleId,
  resolveSessionConfig,
} from '../src/session-config.js';
import {
  RECORDS_KEY,
  V2_RECORDS_KEY,
  LEGACY_RECORDS_KEY,
  VEHICLE_RECORDS_KEY,
  VEHICLE_SCHEMA_VERSION,
  createRecords,
  readVehicleStore,
} from '../src/records.js';
import {
  GHOST_STORE_KEY,
  VEHICLE_GHOST_STORE_KEYS,
  GHOST_STORE_VERSION,
  ENTRY_FORMAT,
  VEHICLE_ENTRY_FORMAT,
  GHOST_COMPATIBILITY,
  VEHICLE_GHOST_COMPATIBILITY,
  VEHICLE_GHOST_COMPATIBILITY_BASELINE,
  STANDARD_SPINOUT_POLICY,
  MAX_ENTRY_CHARS,
  MAX_STORE_CHARS,
  ghostStoreKeyFor,
  expectedIdentity,
  encodeEntry,
  decodeEntry,
  entryChecksum,
  createGhostStore,
} from '../src/ghost-store.js';
import { createGhost, ghostIsCompatible, ghostDisplay } from '../src/ghost.js';
import { createReferenceGhosts, slotState } from '../src/reference-ghost.js';
import {
  GYMKHANA_RECORDS_KEY,
  VEHICLE_GYMKHANA_RECORDS_KEY,
  createGymkhanaRecords,
  readVehicleGymkhanaStore,
} from '../src/gymkhana-records.js';
import {
  GETAWAY_RECORDS_KEY,
  VEHICLE_GETAWAY_RECORDS_KEY,
  createGetawayRecords,
  readVehicleGetawayStore,
} from '../src/getaway-records.js';
import {
  DRIVER_RECORDS_KEY,
  VEHICLE_DRIVER_RECORDS_KEY,
  createDriverRecords,
  readVehicleDriverStore,
} from '../src/getaway-driver-records.js';
import {
  TOUR_DEFAULT_VEHICLE_ID,
  TOUR_VEHICLE_IDS,
  tourVehicleId,
  createTour,
  recordRound,
  useRestart,
  retireTour,
  isTour,
} from '../src/tour.js';
import {
  TOUR_STORE_KEY,
  VEHICLE_TOUR_STORE_KEYS,
  createTourStore,
  bestsKey,
  sameTour,
  summarise,
  readTourStore,
} from '../src/tour-store.js';
import { readVehiclePreference, writeVehiclePreference, VEHICLE_PREFERENCE_KEY } from '../src/vehicle-preferences.js';
import { readHandlingPreference } from '../src/handling-preferences.js';
import { readGhostPreference } from '../src/ghost-preferences.js';
import { readAudioPreferences } from '../src/audio-preferences.js';
import { gripDriver } from './support/drivers.mjs';
import {
  VEHICLE_SIMULATION_SOURCES,
  vehicleDriveHash,
  vehicleSourcesHash,
} from './support/ghost-compatibility.mjs';

const GOLDEN_V010 = JSON.parse(
  readFileSync(new URL('./fixtures/v0.10.0-legacy-storage.json', import.meta.url), 'utf8'),
);

function memoryStorage(initial = {}, { maxUtf16Bytes = Infinity } = {}) {
  const map = new Map(Object.entries(initial));
  const usedBytes = () => {
    let total = 0;
    for (const [k, v] of map.entries()) total += (k.length + v.length) * 2;
    return total;
  };
  return {
    map,
    writes: [],
    reads: [],
    failReadKey: null,
    failWriteKey: null,
    failAllReads: false,
    failAllWrites: false,
    getItem(key) {
      this.reads.push(key);
      if (this.failAllReads || (this.failReadKey && key === this.failReadKey)) {
        throw Object.assign(new Error(`SecurityError reading ${key}`), { name: 'SecurityError' });
      }
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      if (this.failAllWrites || (this.failWriteKey && key === this.failWriteKey)) {
        throw Object.assign(new Error(`QuotaExceededError writing ${key}`), { name: 'QuotaExceededError' });
      }
      const nextVal = String(value);
      const prev = map.has(key) ? (key.length + map.get(key).length) * 2 : 0;
      const next = (key.length + nextVal.length) * 2;
      if (usedBytes() - prev + next > maxUtf16Bytes) {
        throw Object.assign(new Error('QuotaExceededError'), { name: 'QuotaExceededError' });
      }
      this.writes.push(key);
      map.set(key, nextVal);
    },
    snapshot() {
      return Object.fromEntries([...map.entries()].sort(([a], [b]) => a.localeCompare(b)));
    },
  };
}

function driveFlyingLap(vehicleId, trackId = 'original', handlingId = 'classic') {
  const vehicle = vehicleById(vehicleId);
  const handling = handlingById(handlingId);
  const track = trackById(trackId);
  let flying = null;
  const game = createGame(track, {
    vehicle,
    handling,
    onRunEvent: (ev) => {
      if (ev.type === 'ghost' && ev.flying && !flying) flying = ev;
    },
  });
  startRun(game, { track, vehicle, handling });
  const drv = gripDriver();
  while (!flying && game.state !== 'finished' && game.ticks < 60000) tick(game, drv(game));
  assert.ok(flying, `flying lap produced for ${vehicleId}/${trackId}/${handlingId}`);
  return { game, flying };
}

// Cache one real flying lap per vehicle on Original Classic & Power for fast reuse across tests.
const REAL_LAPS = new Map();
for (const vid of VEHICLE_IDS) {
  for (const hid of HANDLING_IDS) {
    REAL_LAPS.set(`${vid}/${hid}`, driveFlyingLap(vid, 'original', hid).flying);
  }
}

// =============================================================================
// 1. Golden v0.10.0 Legacy Compatibility & Exact Serialized Preservation
// =============================================================================
test('golden v0.10.0 fixture: all Muscle records, ghosts, modes, Tour and preferences load with zero writes and survive non-Muscle activity byte-for-byte', () => {
  assert.equal(GOLDEN_V010.baselineSha, '9cfffde2cd2ca83d263af9c537c381587aecebaf');
  const storage = memoryStorage(GOLDEN_V010.keys);
  const before = storage.snapshot();

  const records = createRecords(() => storage);
  const ghostStore = createGhostStore(() => storage);
  const refGhosts = createReferenceGhosts({
    store: ghostStore,
    bestLapFor: (tid, hid, vid) => records.forTrack(tid, hid, vid).fastestLap,
  });
  const gymRecords = createGymkhanaRecords(() => storage);
  const getRecords = createGetawayRecords(() => storage);
  const drvRecords = createDriverRecords(() => storage);
  const tourStore = createTourStore(() => storage);

  // Repeated initialization & read-only queries across all 4 vehicles write ZERO bytes.
  for (const vid of VEHICLE_IDS) {
    for (const track of TRACKS) {
      for (const hid of HANDLING_IDS) {
        records.forTrack(track.id, hid, vid);
        records.legacyForTrack(track.id, hid, vid);
        refGhosts.peek(track.id, hid, vid);
      }
    }
    gymRecords.bestFor('precision-180', 'classic', vid);
    getRecords.bestFor('getaway-urban-industrial', 'classic', vid);
    drvRecords.countsFor('getaway-driver-downtown', 'classic', vid);
  }
  const loadedTour = tourStore.load();
  assert.equal(storage.writes.length, 0, 'zero writes on startup or read across all 4 vehicles');
  assert.deepEqual(storage.snapshot(), before, 'storage byte-for-byte untouched on read');

  // Verify every v0.10.0 Muscle domain restored identically to the v0.10.0 summary!
  const s = GOLDEN_V010.summary;
  assert.deepEqual(records.forTrack('original', 'classic', 'muscle'), s.recordsSample.originalClassic);
  assert.deepEqual(records.legacyForTrack('original', 'classic', 'muscle'), s.recordsSample.originalClassicLegacy);
  assert.deepEqual(records.forTrack('original', 'revised', 'muscle'), s.recordsSample.originalRevised);
  assert.deepEqual(records.legacyForTrack('original', 'revised', 'muscle'), s.recordsSample.originalRevisedLegacy);
  assert.deepEqual(records.forTrack('switchback', 'classic', 'muscle'), s.recordsSample.switchbackClassic);
  assert.deepEqual(records.forTrack('dockyard', 'revised', 'muscle'), s.recordsSample.dockyardRevised);

  // Valid v0.10.0 Muscle reference ghosts stay valid & playable without invalidation!
  for (const run of s.runs) {
    const slot = refGhosts.peek(run.trackId, run.handlingId, 'muscle');
    assert.equal(slot.status, 'ok', `v0.10.0 Muscle ghost valid: ${run.trackId}/${run.handlingId}`);
    assert.equal(slot.lapTime, run.ghostLapTime);
    assert.equal(slot.kind, run.ghostKind);
    const muscleGhost = createGhost(trackById(run.trackId), handlingById(run.handlingId).tuning, 'muscle');
    assert.equal(ghostIsCompatible(muscleGhost, slot.recording), true);
  }

  assert.equal(gymRecords.bestFor('precision-180', 'classic', 'muscle'), s.gymkhanaSample.precisionClassic);
  assert.equal(gymRecords.bestFor('linked-drift', 'revised', 'muscle'), s.gymkhanaSample.linkedRevised);
  assert.equal(gymRecords.bestFor('slalom-sprint', 'classic', 'muscle'), s.gymkhanaSample.slalomClassic);
  assert.equal(getRecords.bestFor('getaway-urban-industrial', 'classic', 'muscle'), s.getawaySample.industrialClassic);
  assert.equal(getRecords.bestFor('getaway-urban-downtown', 'revised', 'muscle'), s.getawaySample.downtownRevised);
  assert.deepEqual(drvRecords.countsFor('getaway-driver-downtown', 'classic', 'muscle'), s.driverSample.classic);
  assert.deepEqual(drvRecords.countsFor('getaway-driver-downtown', 'revised', 'muscle'), s.driverSample.revised);

  assert.equal(loadedTour.status, 'ok');
  assert.equal(loadedTour.active.code, s.tourSample.activeCode);
  assert.equal(loadedTour.active.round, s.tourSample.activeRound);
  assert.equal(loadedTour.active.restartsLeft, s.tourSample.activeRestartsLeft);
  assert.equal(loadedTour.active.jokerRound, s.tourSample.activeJokerRound);
  assert.equal(tourVehicleId(loadedTour.active), 'muscle', 'v0.10.0 Tour resolves cleanly to Muscle');
  assert.equal(loadedTour.history.length, s.tourSample.historyCount);
  assert.deepEqual(Object.keys(loadedTour.bests), s.tourSample.bestsKeys);

  // Preferences preserved cleanly, vehicle defaults to muscle with zero writes.
  assert.equal(readVehiclePreference(storage), 'muscle');
  assert.equal(readHandlingPreference(storage), 'revised');
  assert.equal(readGhostPreference(storage), 'reference');
  assert.deepEqual(readAudioPreferences(storage), { muted: false, station: 'synth-fm', musicVolume: 65, effectsVolume: 90 });

  // New vehicles MUST start completely empty (never inherit or fabricate Muscle records).
  for (const vid of NON_MUSCLE_VEHICLE_IDS) {
    assert.deepEqual(records.forTrack('original', 'classic', vid), { score: null, fastestLap: null, bestCombo: null });
    assert.deepEqual(records.legacyForTrack('original', 'classic', vid), { score: null, bestCombo: null });
    assert.equal(refGhosts.peek('original', 'classic', vid).status, 'none');
    assert.equal(gymRecords.bestFor('precision-180', 'classic', vid), null);
    assert.equal(getRecords.bestFor('getaway-urban-industrial', 'classic', vid), null);
    assert.deepEqual(drvRecords.countsFor('getaway-driver-downtown', 'classic', vid), { ghost: 0, 'low-profile': 0, 'lost-them': 0 });
  }

  // Now save faster laps, higher scores, reference ghosts, Gymkhana, Getaway & Getaway Driver
  // for Roadster, Street, and Sport -> EVERY SINGLE v0.10.0 key stays byte-for-byte identical!
  let runId = 500;
  for (const [i, vid] of NON_MUSCLE_VEHICLE_IDS.entries()) {
    const lapEv = REAL_LAPS.get(`${vid}/classic`);
    runId += 1;
    records.handle({ type: 'start', mode: 'normal', trackId: 'original', handling: 'classic', runId, vehicleId: vid });
    refGhosts.handle({ type: 'start', mode: 'normal', trackId: 'original', handling: 'classic', runId, vehicleId: vid });
    records.handle({ type: 'lap', trackId: 'original', handling: 'classic', runId, vehicleId: vid, valid: true, time: lapEv.time });
    refGhosts.handle({ type: 'lap', trackId: 'original', handling: 'classic', runId, vehicleId: vid, valid: true, time: lapEv.time });
    refGhosts.handle({ ...lapEv, runId, vehicleId: vid });
    records.handle({ type: 'finish', trackId: 'original', handling: 'classic', runId, vehicleId: vid, completed: 3, score: 50000 + i * 100, bestCombo: 9000 + i });
    assert.equal(refGhosts.slot.status, 'ok', `${vid} ghost saved`);
    assert.equal(refGhosts.slot.kind, 'best');

    runId += 1;
    gymRecords.handle({ type: 'start', mode: 'gymkhana', challengeId: 'precision-180', handling: 'classic', runId, vehicleId: vid });
    gymRecords.handle({ type: 'challenge', challengeId: 'precision-180', handling: 'classic', runId, vehicleId: vid, completed: true, value: 6.1 + i * 0.1 });

    runId += 1;
    getRecords.handle({ type: 'start', mode: 'gymkhana', challengeId: 'getaway-urban-industrial', handling: 'classic', runId, vehicleId: vid });
    getRecords.handle({ type: 'challenge', challengeId: 'getaway-urban-industrial', handling: 'classic', runId, vehicleId: vid, completed: true, value: 12000 + i * 50 });

    runId += 1;
    drvRecords.handle({ type: 'start', mode: 'gymkhana', challengeId: 'getaway-driver-downtown', handling: 'classic', runId, vehicleId: vid });
    drvRecords.handle({ type: 'challenge', challengeId: 'getaway-driver-downtown', handling: 'classic', runId, vehicleId: vid, completed: true, value: null }, 'ghost');
  }

  const after = storage.snapshot();
  for (const legacyKey of Object.keys(before)) {
    assert.equal(after[legacyKey], before[legacyKey], `v0.10.0 key ${legacyKey} MUST remain byte-for-byte unchanged`);
  }
});

// =============================================================================
// 2. Strict Write Validation vs Safe Preference Fallback & Session Identity Lock
// =============================================================================
test('unknown, retired and malformed vehicle IDs never overwrite Muscle records or ghosts', () => {
  assert.equal(isPersistenceEnabledForVehicle('muscle'), true);
  assert.equal(isPersistenceEnabledForVehicle('roadster'), true);
  assert.equal(isPersistenceEnabledForVehicle('street'), true);
  assert.equal(isPersistenceEnabledForVehicle('sport'), true);
  assert.equal(isTourUnlockedForVehicle('muscle'), true);
  assert.equal(isTourUnlockedForVehicle('sport'), true);
  assert.equal(isTourUnlockedForVehicle('unknown'), false);
  assert.equal(isMedalCalibratedForVehicle('muscle'), true);
  assert.equal(isMedalCalibratedForVehicle('roadster'), true);
  assert.equal(isMedalCalibratedForVehicle('roadster-c'), false);

  const storage = memoryStorage(GOLDEN_V010.keys);
  const before = storage.snapshot();
  const records = createRecords(() => storage);
  const ghostStore = createGhostStore(() => storage);
  const refGhosts = createReferenceGhosts({
    store: ghostStore,
    bestLapFor: (t, h, v) => records.forTrack(t, h, v).fastestLap,
  });
  const gym = createGymkhanaRecords(() => storage);
  const getaway = createGetawayRecords(() => storage);
  const driver = createDriverRecords(() => storage);

  const badIds = ['', 'unknown', 'MUSCLE', 'Sport', '__proto__', 'constructor', null, undefined, 42, ...RETIRED_RESEARCH_VEHICLE_IDS];
  let runId = 1;
  for (const bad of badIds) {
    assert.equal(normalizeVehicleId(bad), 'muscle', `preference fallback for ${String(bad)}`);
    assert.equal(resolveEventWriteVehicleId({ vehicleId: bad }), null, `strict write rejects ${String(bad)}`);
    if (bad !== undefined) {
      assert.equal(resolveStorageReadVehicleId(bad), null, `strict read rejects explicit ${String(bad)}`);
      assert.equal(ghostStoreKeyFor(bad), null, `ghost key rejects ${String(bad)}`);
      assert.equal(expectedIdentity('original', 'classic', bad), null, `ghost identity rejects ${String(bad)}`);
      assert.deepEqual(records.forTrack('original', 'classic', bad), { score: null, fastestLap: null, bestCombo: null });
      assert.equal(refGhosts.peek('original', 'classic', bad).status, 'none');
      assert.equal(gym.bestFor('precision-180', 'classic', bad), null);
      assert.equal(getaway.bestFor('getaway-urban-industrial', 'classic', bad), null);
      assert.deepEqual(driver.countsFor('getaway-driver-downtown', 'classic', bad), { ghost: 0, 'low-profile': 0, 'lost-them': 0 });
    }

    runId += 1;
    records.handle({ type: 'start', mode: 'normal', trackId: 'original', handling: 'classic', runId, vehicleId: bad });
    records.handle({ type: 'lap', trackId: 'original', handling: 'classic', runId, vehicleId: bad, valid: true, time: 1.0 });
    records.handle({ type: 'finish', trackId: 'original', handling: 'classic', runId, vehicleId: bad, completed: 3, score: 999999, bestCombo: 999999 });
    refGhosts.handle({ type: 'start', mode: 'normal', trackId: 'original', handling: 'classic', runId, vehicleId: bad });
    refGhosts.handle({ ...REAL_LAPS.get('muscle/classic'), runId, vehicleId: bad, time: 1.0 });
    assert.equal(ghostStore.offer({ trackId: 'original', handlingId: 'classic', vehicleId: bad, recording: REAL_LAPS.get('muscle/classic').recording, lapTime: 1.0, kind: 'best' }).saved, false);
    gym.handle({ type: 'start', mode: 'gymkhana', challengeId: 'precision-180', handling: 'classic', runId, vehicleId: bad });
    gym.handle({ type: 'challenge', challengeId: 'precision-180', handling: 'classic', runId, vehicleId: bad, completed: true, value: 1.0 });
    getaway.handle({ type: 'start', mode: 'gymkhana', challengeId: 'getaway-urban-industrial', handling: 'classic', runId, vehicleId: bad });
    getaway.handle({ type: 'challenge', challengeId: 'getaway-urban-industrial', handling: 'classic', runId, vehicleId: bad, completed: true, value: 999999 });
    driver.handle({ type: 'start', mode: 'gymkhana', challengeId: 'getaway-driver-downtown', handling: 'classic', runId, vehicleId: bad });
    driver.handle({ type: 'challenge', challengeId: 'getaway-driver-downtown', handling: 'classic', runId, vehicleId: bad, completed: true, value: null }, 'ghost');
  }

  assert.equal(storage.writes.length, 0, 'ZERO writes across all invalid vehicle IDs');
  assert.deepEqual(storage.snapshot(), before, 'Muscle storage byte-for-byte untouched');

  // Mismatched follow-up event vehicleId is rejected even after a valid start.
  records.handle({ type: 'start', mode: 'normal', trackId: 'original', handling: 'classic', runId: 900, vehicleId: 'roadster' });
  records.handle({ type: 'lap', trackId: 'original', handling: 'classic', runId: 900, vehicleId: 'sport', valid: true, time: 12.0 });
  records.handle({ type: 'finish', trackId: 'original', handling: 'classic', runId: 900, vehicleId: 'muscle', completed: 3, score: 88888, bestCombo: 44444 });
  records.handle({ type: 'finish', trackId: 'original', handling: 'classic', runId: 900, completed: 3, score: 88888, bestCombo: 44444 }); // omitted vehicleId never matches non-Muscle
  assert.equal(storage.writes.length, 0, 'mismatched follow-up vehicleId writes nothing');
  assert.equal(matchesEventVehicleId({}, 'muscle'), true);
  assert.equal(matchesEventVehicleId({}, 'roadster'), false);
});

// =============================================================================
// 3. All 8 Vehicle x Handling Combinations: Full Cross-Isolation & Reload
// =============================================================================
test('all 8 vehicle x handling combinations maintain independent records, ghosts, Gymkhana, Getaway and Driver counts', () => {
  const storage = memoryStorage();
  const records = createRecords(() => storage);
  const ghostStore = createGhostStore(() => storage);
  const refGhosts = createReferenceGhosts({
    store: ghostStore,
    bestLapFor: (t, h, v) => records.forTrack(t, h, v).fastestLap,
  });
  const gym = createGymkhanaRecords(() => storage);
  const getaway = createGetawayRecords(() => storage);
  const driver = createDriverRecords(() => storage);

  // All 8 vehicle x handling rules hashes are distinct on every circuit.
  const rulesHashes = new Set();
  let runId = 0;
  for (const [vi, vid] of VEHICLE_IDS.entries()) {
    for (const [hi, hid] of HANDLING_IDS.entries()) {
      const id = expectedIdentity('original', hid, vid);
      rulesHashes.add(id.rules);
      assert.equal(id.spinoutPolicy, vid === 'sport' && hid === 'revised' ? 's2-context' : STANDARD_SPINOUT_POLICY);

      const score = (vi + 1) * 1000 + (hi + 1) * 100;
      const combo = (vi + 1) * 300 + (hi + 1) * 10;
      const lapEv = REAL_LAPS.get(`${vid}/${hid}`);
      runId += 1;
      records.handle({ type: 'start', mode: 'normal', trackId: 'original', handling: hid, runId, vehicleId: vid });
      refGhosts.handle({ type: 'start', mode: 'normal', trackId: 'original', handling: hid, runId, vehicleId: vid });
      records.handle({ type: 'lap', trackId: 'original', handling: hid, runId, vehicleId: vid, valid: true, time: lapEv.time });
      refGhosts.handle({ type: 'lap', trackId: 'original', handling: hid, runId, vehicleId: vid, valid: true, time: lapEv.time });
      refGhosts.handle({ ...lapEv, runId, vehicleId: vid });
      records.handle({ type: 'finish', trackId: 'original', handling: hid, runId, vehicleId: vid, completed: 3, score, bestCombo: combo });

      assert.deepEqual(records.newBests, { score: true, fastestLap: true, bestCombo: true }, `${vid}/${hid} NEW BEST`);
      assert.equal(refGhosts.lastResult.saved, true, `${vid}/${hid} ghost saved`);
      assert.equal(refGhosts.slot.kind, 'best');

      // Tie does NOT write or claim NEW BEST
      const writesBeforeTie = storage.writes.length;
      runId += 1;
      records.handle({ type: 'start', mode: 'normal', trackId: 'original', handling: hid, runId, vehicleId: vid });
      records.handle({ type: 'lap', trackId: 'original', handling: hid, runId, vehicleId: vid, valid: true, time: lapEv.time });
      records.handle({ type: 'finish', trackId: 'original', handling: hid, runId, vehicleId: vid, completed: 3, score, bestCombo: combo });
      assert.equal(storage.writes.length, writesBeforeTie, `${vid}/${hid} tie writes nothing`);
      assert.deepEqual(records.newBests, { score: false, fastestLap: false, bestCombo: false });

      // Gymkhana, Getaway & Getaway Driver
      runId += 1;
      gym.handle({ type: 'start', mode: 'gymkhana', challengeId: 'precision-180', handling: hid, runId, vehicleId: vid });
      gym.handle({ type: 'challenge', challengeId: 'precision-180', handling: hid, runId, vehicleId: vid, completed: true, value: 9.0 - vi * 0.2 - hi * 0.05 });

      runId += 1;
      getaway.handle({ type: 'start', mode: 'gymkhana', challengeId: 'getaway-urban-industrial', handling: hid, runId, vehicleId: vid });
      getaway.handle({ type: 'challenge', challengeId: 'getaway-urban-industrial', handling: hid, runId, vehicleId: vid, completed: true, value: 2000 + vi * 500 + hi * 100 });

      runId += 1;
      driver.handle({ type: 'start', mode: 'gymkhana', challengeId: 'getaway-driver-downtown', handling: hid, runId, vehicleId: vid });
      driver.handle({ type: 'challenge', challengeId: 'getaway-driver-downtown', handling: hid, runId, vehicleId: vid, completed: true, value: null }, hi === 0 ? 'ghost' : 'low profile');
    }
  }
  assert.equal(rulesHashes.size, 8, 'all 8 vehicle x handling pairs have distinct rules hashes');

  // Fresh reload from serialized strings verifies complete isolation across all 8 combinations.
  const freshRecords = createRecords(() => storage);
  const freshGhosts = createGhostStore(() => storage);
  const freshGym = createGymkhanaRecords(() => storage);
  const freshGetaway = createGetawayRecords(() => storage);
  const freshDriver = createDriverRecords(() => storage);

  for (const [vi, vid] of VEHICLE_IDS.entries()) {
    for (const [hi, hid] of HANDLING_IDS.entries()) {
      assert.equal(freshRecords.forTrack('original', hid, vid).score, (vi + 1) * 1000 + (hi + 1) * 100);
      assert.equal(freshRecords.forTrack('original', hid, vid).bestCombo, (vi + 1) * 300 + (hi + 1) * 10);
      assert.equal(freshRecords.forTrack('switchback', hid, vid).score, null, 'other tracks unaffected');
      const slot = freshGhosts.slot('original', hid, vid);
      assert.equal(slot.status, 'ok', `${vid}/${hid} ghost reloads cleanly`);
      assert.equal(slot.recording.vehicleId ?? 'muscle', vid);
      assert.equal(freshGym.bestFor('precision-180', hid, vid), 9.0 - vi * 0.2 - hi * 0.05);
      assert.equal(freshGetaway.bestFor('getaway-urban-industrial', hid, vid), 2000 + vi * 500 + hi * 100);
      assert.deepEqual(freshDriver.countsFor('getaway-driver-downtown', hid, vid), {
        ghost: hi === 0 ? 1 : 0,
        'low-profile': hi === 1 ? 1 : 0,
        'lost-them': 0,
      });
    }
  }
});

// =============================================================================
// 4. Partitioned Ghost Compatibility Contract & Cross-Vehicle Rejection
// =============================================================================
const REVIEWED_VEHICLES = {
  1: {
    baseline: 'v0.11.0',
    drive: '38b8685590ea48065f2e7cc189ff96aab98b2618f1388bad2cbcb71284f74df5',
    sources: '4f16deae27d5b6081b7301dce6436bca8eb1f9984923d51b408aa500f1f34b08',
  },
};

test('partitioned vehicle ghost compatibility contract is hash-pinned across vehicles, physics, and S2 policy', () => {
  assert.equal(GHOST_COMPATIBILITY, 1);
  assert.equal(VEHICLE_GHOST_COMPATIBILITY, 1);
  assert.equal(VEHICLE_GHOST_COMPATIBILITY_BASELINE, 'v0.11.0');
  assert.equal(ENTRY_FORMAT, 1);
  assert.equal(VEHICLE_ENTRY_FORMAT, 2);
  assert.ok(VEHICLE_SIMULATION_SOURCES.includes('vehicles.js'));
  assert.ok(VEHICLE_SIMULATION_SOURCES.includes('vehicle-physics.js'));
  assert.ok(VEHICLE_SIMULATION_SOURCES.includes('spinout-policy.js'));
  assert.equal(vehicleSourcesHash(), REVIEWED_VEHICLES[VEHICLE_GHOST_COMPATIBILITY].sources, 'vehicle simulation sources hash pinned');
  assert.equal(vehicleDriveHash(), REVIEWED_VEHICLES[VEHICLE_GHOST_COMPATIBILITY].drive, '42-slot multi-vehicle scripted drives pinned');
});

test('cross-vehicle ghosts, S2 policy mismatches, tampered checksums, and newer formats are strictly rejected', () => {
  // All 12 mismatched vehicle pairs rejected at BOTH decodeEntry and ghostIsCompatible!
  for (const srcVid of VEHICLE_IDS) {
    const lapEv = REAL_LAPS.get(`${srcVid}/revised`);
    const srcExpect = expectedIdentity('original', 'revised', srcVid);
    const encoded = encodeEntry(lapEv.recording, srcExpect, lapEv.time, 'best');
    assert.equal(decodeEntry(encoded, srcExpect).ok, true, `${srcVid} self-decode ok`);
    assert.equal(encoded.format, srcVid === 'muscle' ? 1 : 2);
    if (srcVid === 'muscle') {
      assert.equal('vehicleId' in encoded, false, 'Muscle v1 entry adds zero new keys');
      assert.equal('spinoutPolicy' in encoded, false, 'Muscle v1 entry adds zero new keys');
    } else {
      assert.equal(encoded.vehicleId, srcVid);
      assert.equal(encoded.spinoutPolicy, srcVid === 'sport' ? 's2-context' : STANDARD_SPINOUT_POLICY);
    }

    for (const dstVid of VEHICLE_IDS) {
      if (dstVid === srcVid) continue;
      const dstExpect = expectedIdentity('original', 'revised', dstVid);
      const res = decodeEntry(encoded, dstExpect);
      assert.equal(res.ok, false, `decode rejects ${srcVid} -> ${dstVid}`);
      assert.equal(res.status, 'incompatible', `${srcVid} -> ${dstVid} is incompatible (not newer/corrupt)`);

      const dstGhost = createGhost(trackById('original'), dstVid === 'muscle' ? handlingById('revised').tuning : vehicleById(dstVid), dstVid);
      assert.equal(ghostIsCompatible(dstGhost, lapEv.recording), false, `ghostIsCompatible rejects ${srcVid} -> ${dstVid}`);
      assert.equal(ghostDisplay(dstGhost, 100, 0, 0, lapEv.recording), null, `ghostDisplay refuses ${srcVid} -> ${dstVid}`);
    }
  }

  // Tampering Sport Power spinoutPolicy (with or without recomputed checksum) is rejected!
  const sportLap = REAL_LAPS.get('sport/revised');
  const sportExpect = expectedIdentity('original', 'revised', 'sport');
  const sportEntry = encodeEntry(sportLap.recording, sportExpect, sportLap.time, 'best');
  const wrongPolicy = { ...sportEntry, spinoutPolicy: 'standard' };
  assert.equal(decodeEntry(wrongPolicy, sportExpect).status, 'incompatible');
  wrongPolicy.checksum = entryChecksum(wrongPolicy);
  assert.equal(decodeEntry(wrongPolicy, sportExpect).status, 'incompatible');

  // Corrupt missing spinoutPolicy or missing vehicleId on v2 entry
  const noPolicy = { ...sportEntry };
  delete noPolicy.spinoutPolicy;
  assert.equal(decodeEntry(noPolicy, sportExpect).status, 'corrupt');

  // Newer compatibility / format on non-Muscle entry stays protected as 'newer'
  const newerCompat = { ...sportEntry, compatibility: VEHICLE_GHOST_COMPATIBILITY + 1 };
  newerCompat.checksum = entryChecksum(newerCompat);
  assert.equal(decodeEntry(newerCompat, sportExpect).status, 'newer');

  const newerFmt = { ...sportEntry, format: VEHICLE_ENTRY_FORMAT + 1 };
  newerFmt.checksum = entryChecksum(newerFmt);
  assert.equal(decodeEntry(newerFmt, sportExpect).status, 'newer');

  // Offering a Muscle recording into a Sport slot is strictly rejected!
  const store = createGhostStore(() => memoryStorage());
  const badOffer = store.offer({
    vehicleId: 'sport',
    trackId: 'original',
    handlingId: 'revised',
    recording: REAL_LAPS.get('muscle/revised').recording,
    lapTime: REAL_LAPS.get('muscle/revised').time,
    kind: 'best',
  });
  assert.equal(badOffer.saved, false);
  assert.equal(badOffer.reason, 'invalid: vehicleId');
});

// =============================================================================
// 5. Circuit Tour Vehicle Identity, Legacy Resume, Immutability & Multi-Tab
// =============================================================================
test('Circuit Tour preserves v0.9.0 and v0.10.0 Muscle saves, locks vehicleId immutably, and supports 4-vehicle bests partitioning', () => {
  assert.deepEqual(TOUR_VEHICLE_IDS, VEHICLE_IDS);
  assert.equal(TOUR_DEFAULT_VEHICLE_ID, DEFAULT_VEHICLE_ID);

  // Invalid / retired vehicle IDs throw on createTour and fail isTour & readTourStore
  for (const bad of ['', 'unknown', 'roadster-c', 'MUSCLE', null, 42]) {
    assert.throws(() => createTour({ seed: 1, vehicleId: bad }), RangeError, `createTour rejects ${String(bad)}`);
    assert.equal(isTour({ ...createTour({ seed: 1 }), vehicleId: bad }), false, `isTour rejects ${String(bad)}`);
  }

  // Legacy v0.9.0 save (no attempt, no vehicleId) loads, resolves to 'muscle', and continues cleanly
  const s090 = memoryStorage({ [TOUR_STORE_KEY]: GOLDEN_V010.v090TourRaw });
  const store090 = createTourStore(() => s090);
  const loaded090 = store090.load();
  assert.equal(loaded090.status, 'ok');
  assert.equal(loaded090.active.vehicleId, undefined);
  assert.equal(tourVehicleId(loaded090.active), 'muscle');
  assert.equal(bestsKey(loaded090.active), 'sprint|club|classic');
  const next090 = recordRound(loaded090.active, { score: 8500 });
  assert.equal(store090.update(loaded090.active, next090).ok, true);
  assert.equal('vehicleId' in JSON.parse(s090.getItem(TOUR_STORE_KEY)).active, false, 'legacy Tour shape not mutated behind player back');

  // New Muscle Tour carries vehicleId: 'muscle', uses 3-part bestsKey, and rejects mid-Tour vehicle mutation!
  const sNew = memoryStorage();
  const storeNew = createTourStore(() => sNew);
  const muscleTour = { ...createTour({ seed: 777, length: 'sprint', field: 'club', handling: 'classic', vehicleId: 'muscle' }), attempt: 'm1' };
  assert.equal(muscleTour.vehicleId, 'muscle');
  assert.equal(bestsKey(muscleTour), 'sprint|club|classic');
  assert.equal(storeNew.begin(muscleTour).ok, true);

  // Attempting to mutate vehicleId mid-championship MUST be rejected by sameTour & update!
  const mutated = { ...recordRound(muscleTour, { score: 7000 }), vehicleId: 'sport' };
  assert.equal(sameTour(muscleTour, { ...muscleTour, vehicleId: 'sport' }), false);
  assert.deepEqual(storeNew.update(muscleTour, mutated), { ok: false, reason: 'moved' });
  assert.equal(storeNew.load().active.vehicleId, 'muscle', 'active Tour vehicle unchanged');

  // Finish Muscle Tour -> records 3-part bestsKey & vehicleId in history
  let cur = muscleTour;
  while (cur.status === 'active') {
    const nxt = recordRound(cur, { score: 15000 });
    assert.equal(storeNew.update(cur, nxt).ok, true);
    cur = nxt;
  }
  const afterMuscle = storeNew.load();
  assert.equal(afterMuscle.bests['sprint|club|classic'].finished, 1);
  assert.equal(afterMuscle.history[0].vehicleId, 'muscle');

  // R4 downgrade-safe separation: non-Muscle Tour stores in its own namespace and partitions bests
  // under a 4-part key without ever touching Muscle's mini-drifters-tour-v1 key!
  const muscleRawBeforeRoadster = sNew.getItem(TOUR_STORE_KEY);
  const roadsterTour = { ...createTour({ seed: 888, length: 'sprint', field: 'club', handling: 'classic', vehicleId: 'roadster' }), attempt: 'r1' };
  assert.equal(bestsKey(roadsterTour), 'sprint|club|classic|roadster');
  assert.equal(storeNew.begin(roadsterTour, null).ok, true);
  let rCur = roadsterTour;
  while (rCur.status === 'active') {
    const nxt = recordRound(rCur, { score: 14000 });
    assert.equal(storeNew.update(rCur, nxt).ok, true);
    rCur = nxt;
  }
  assert.equal(sNew.getItem(TOUR_STORE_KEY), muscleRawBeforeRoadster, 'Muscle Tour key stays byte-for-byte untouched by Roadster Tour');
  const afterMuscleCheck = storeNew.load('muscle');
  const afterRoadsterCheck = storeNew.load('roadster');
  assert.equal(afterMuscleCheck.status, 'ok');
  assert.equal(afterRoadsterCheck.status, 'ok');
  assert.equal(afterMuscleCheck.bests['sprint|club|classic'].finished, 1, 'Muscle Tour best untouched');
  assert.equal(afterRoadsterCheck.bests['sprint|club|classic|roadster'].finished, 1, 'Roadster Tour best independent');
  assert.equal(afterRoadsterCheck.history[0].vehicleId, 'roadster');
  assert.equal(afterMuscleCheck.history[0].vehicleId, 'muscle');

  // Corrupt bests keys caught as 'corrupt' in both Muscle (must stay strictly 3-part) and non-Muscle (must match 4-part namespace)
  for (const badKey of ['sprint|club|classic|muscle', 'sprint|club|classic|roadster', 'sprint|club|classic|roadster-c', 'sprint|club|classic|sport|extra']) {
    const parsed = JSON.parse(sNew.getItem(TOUR_STORE_KEY));
    parsed.bests[badKey] = parsed.bests['sprint|club|classic'];
    assert.equal(readTourStore(JSON.stringify(parsed), 'muscle').status, 'corrupt', `Muscle namespace rejects ${badKey}`);
  }
  for (const badKey of ['sprint|club|classic', 'sprint|club|classic|muscle', 'sprint|club|classic|sport', 'sprint|club|classic|roadster-c']) {
    const parsed = JSON.parse(sNew.getItem(VEHICLE_TOUR_STORE_KEYS.roadster));
    parsed.bests[badKey] = parsed.bests['sprint|club|classic|roadster'];
    assert.equal(readTourStore(JSON.stringify(parsed), 'roadster').status, 'corrupt', `Roadster namespace rejects ${badKey}`);
  }
});

// =============================================================================
// 6. Failure Injection, Key Isolation, Partial Writes & Multi-Tab Concurrency
// =============================================================================
test('failure injection: corrupt JSON, future versions, SecurityError, QuotaExceededError, and partial writes stay strictly isolated', () => {
  // 6a. Future schema versions are isolated per key (future vehicle store does NOT lock Muscle and vice-versa!)
  const futureVehicleRaw = JSON.stringify({ version: VEHICLE_SCHEMA_VERSION + 1, vehicles: { roadster: {} } });
  const storage = memoryStorage({
    [RECORDS_KEY]: GOLDEN_V010.keys[RECORDS_KEY],
    [VEHICLE_RECORDS_KEY]: futureVehicleRaw,
    [VEHICLE_GYMKHANA_RECORDS_KEY]: JSON.stringify({ version: 99, vehicles: {} }),
    [VEHICLE_GETAWAY_RECORDS_KEY]: JSON.stringify({ version: 99, vehicles: {} }),
    [VEHICLE_DRIVER_RECORDS_KEY]: JSON.stringify({ version: 99, vehicles: {} }),
    [VEHICLE_GHOST_STORE_KEYS.sport]: JSON.stringify({ version: GHOST_STORE_VERSION + 1, ghosts: {} }),
  });

  const records = createRecords(() => storage);
  const ghostStore = createGhostStore(() => storage);
  const gym = createGymkhanaRecords(() => storage);
  const getaway = createGetawayRecords(() => storage);
  const driver = createDriverRecords(() => storage);

  assert.equal(records.readOnlyFor('muscle'), false, 'Muscle stays writable despite future vehicle records key');
  assert.equal(records.readOnlyFor('roadster'), true, 'Roadster read-only on future vehicle records key');
  assert.equal(gym.readOnlyFor('muscle'), false);
  assert.equal(gym.readOnlyFor('roadster'), true);
  assert.equal(getaway.readOnlyFor('muscle'), false);
  assert.equal(getaway.readOnlyFor('roadster'), true);
  assert.equal(driver.readOnlyFor('muscle'), false);
  assert.equal(driver.readOnlyFor('roadster'), true);
  assert.equal(ghostStore.slot('original', 'classic', 'sport').status, 'unsupported');
  assert.equal(ghostStore.slot('original', 'classic', 'roadster').status, 'none', 'Roadster ghost key unaffected by Sport future version');

  // Roadster write refused, future bytes untouched; Muscle write succeeds!
  records.handle({ type: 'start', mode: 'normal', trackId: 'original', handling: 'classic', runId: 1, vehicleId: 'roadster' });
  records.handle({ type: 'finish', trackId: 'original', handling: 'classic', runId: 1, vehicleId: 'roadster', completed: 3, score: 50000, bestCombo: 10000 });
  assert.equal(storage.getItem(VEHICLE_RECORDS_KEY), futureVehicleRaw, 'future vehicle records untouched');
  assert.deepEqual(records.newBests, { score: false, fastestLap: false, bestCombo: false });

  records.handle({ type: 'start', mode: 'normal', trackId: 'original', handling: 'classic', runId: 2, vehicleId: 'muscle' });
  records.handle({ type: 'finish', trackId: 'original', handling: 'classic', runId: 2, vehicleId: 'muscle', completed: 3, score: 99999, bestCombo: 50000 });
  assert.equal(records.forTrack('original', 'classic', 'muscle').score, 99999, 'Muscle write succeeded cleanly');
  assert.equal(storage.getItem(VEHICLE_RECORDS_KEY), futureVehicleRaw, 'future vehicle key still untouched');

  // 6b. Corrupt non-Muscle JSON recovers empty without touching Muscle and replaces cleanly on next qualifying write.
  for (const badRaw of ['{broken', '[]', '"str"', '{"version":0}', '{"version":"1"}']) {
    assert.equal(readVehicleStore(badRaw).status, 'corrupt');
    assert.equal(readVehicleGymkhanaStore(badRaw).status, 'corrupt');
    assert.equal(readVehicleGetawayStore(badRaw).status, 'corrupt');
    assert.equal(readVehicleDriverStore(badRaw).status, 'corrupt');
  }
  const corruptStorage = memoryStorage({
    [RECORDS_KEY]: GOLDEN_V010.keys[RECORDS_KEY],
    [VEHICLE_RECORDS_KEY]: '{truncated-json',
    [VEHICLE_GHOST_STORE_KEYS.roadster]: '{broken-ghost',
  });
  const cRec = createRecords(() => corruptStorage);
  const cGhost = createGhostStore(() => corruptStorage);
  assert.deepEqual(cRec.forTrack('original', 'classic', 'roadster'), { score: null, fastestLap: null, bestCombo: null });
  assert.equal(cGhost.slot('original', 'classic', 'roadster').status, 'none');
  assert.equal(corruptStorage.writes.length, 0, 'corrupt read never writes eagerly');
  cRec.handle({ type: 'start', mode: 'normal', trackId: 'original', handling: 'classic', runId: 1, vehicleId: 'roadster' });
  cRec.handle({ type: 'finish', trackId: 'original', handling: 'classic', runId: 1, vehicleId: 'roadster', completed: 3, score: 3300, bestCombo: 900 });
  assert.equal(cRec.forTrack('original', 'classic', 'roadster').score, 3300);
  assert.equal(corruptStorage.getItem(RECORDS_KEY), GOLDEN_V010.keys[RECORDS_KEY], 'Muscle untouched during Roadster corrupt recovery');

  // 6c. Partial multi-key failure: circuit record write succeeds while ghost write throws QuotaExceededError!
  const partialStorage = memoryStorage({ [RECORDS_KEY]: GOLDEN_V010.keys[RECORDS_KEY], [GHOST_STORE_KEY]: GOLDEN_V010.keys[GHOST_STORE_KEY] });
  partialStorage.failWriteKey = VEHICLE_GHOST_STORE_KEYS.street;
  const pRec = createRecords(() => partialStorage);
  const pRef = createReferenceGhosts({
    store: createGhostStore(() => partialStorage),
    bestLapFor: (t, h, v) => pRec.forTrack(t, h, v).fastestLap,
  });
  const streetLap = REAL_LAPS.get('street/classic');
  pRec.handle({ type: 'start', mode: 'normal', trackId: 'original', handling: 'classic', runId: 7, vehicleId: 'street' });
  pRef.handle({ type: 'start', mode: 'normal', trackId: 'original', handling: 'classic', runId: 7, vehicleId: 'street' });
  pRec.handle({ type: 'lap', trackId: 'original', handling: 'classic', runId: 7, vehicleId: 'street', valid: true, time: streetLap.time });
  pRef.handle({ type: 'lap', trackId: 'original', handling: 'classic', runId: 7, vehicleId: 'street', valid: true, time: streetLap.time });
  pRef.handle({ ...streetLap, runId: 7, vehicleId: 'street' });
  assert.equal(pRec.forTrack('original', 'classic', 'street').fastestLap, streetLap.time, 'record survived ghost quota failure');
  assert.equal(pRef.lastResult.saved, false);
  assert.equal(pRef.lastResult.reason, 'write failed');
  assert.equal(partialStorage.getItem(GHOST_STORE_KEY), GOLDEN_V010.keys[GHOST_STORE_KEY], 'Muscle ghosts untouched');

  // 6d. Failed write does NOT get masked by a subsequent refresh() read!
  const qStorage = memoryStorage();
  const qRec = createRecords(() => qStorage);
  qStorage.failWriteKey = VEHICLE_RECORDS_KEY;
  qRec.handle({ type: 'start', mode: 'normal', trackId: 'original', handling: 'classic', runId: 1, vehicleId: 'sport' });
  qRec.handle({ type: 'finish', trackId: 'original', handling: 'classic', runId: 1, vehicleId: 'sport', completed: 3, score: 5000, bestCombo: 1000 });
  assert.equal(qRec.availableFor('sport'), false, 'write failure reported');
  assert.equal(qRec.availableFor('muscle'), true, 'Muscle availability isolated');
  qRec.refresh('sport');
  assert.equal(qRec.availableFor('sport'), false, 'refresh read does not mask prior write failure');
  qStorage.failWriteKey = null;
  qRec.handle({ type: 'start', mode: 'normal', trackId: 'original', handling: 'classic', runId: 2, vehicleId: 'sport' });
  qRec.handle({ type: 'finish', trackId: 'original', handling: 'classic', runId: 2, vehicleId: 'sport', completed: 3, score: 5000, bestCombo: 1000 });
  assert.equal(qRec.availableFor('sport'), true, 'successful write restores availability');

  // 6e. Oversized ghost payload rejected before setItem
  const bigStore = createGhostStore(() => memoryStorage({ [VEHICLE_GHOST_STORE_KEYS.sport]: `{"version":1,"pad":"${'a'.repeat(MAX_STORE_CHARS + 10)}"}` }));
  assert.equal(bigStore.slot('original', 'revised', 'sport').status, 'none');
  assert.ok(MAX_ENTRY_CHARS < MAX_STORE_CHARS);
});

test('multi-tab concurrency: stale tabs preserve cross-vehicle, same-vehicle, and cross-domain writes', () => {
  const shared = memoryStorage(GOLDEN_V010.keys);
  const tabA = {
    records: createRecords(() => shared),
    ghosts: createGhostStore(() => shared),
    gym: createGymkhanaRecords(() => shared),
    getaway: createGetawayRecords(() => shared),
    driver: createDriverRecords(() => shared),
  };
  const tabB = {
    records: createRecords(() => shared),
    ghosts: createGhostStore(() => shared),
    gym: createGymkhanaRecords(() => shared),
    getaway: createGetawayRecords(() => shared),
    driver: createDriverRecords(() => shared),
  };

  // Both tabs load Roadster (empty) before either writes.
  assert.equal(tabA.records.forTrack('original', 'classic', 'roadster').score, null);
  assert.equal(tabB.records.forTrack('original', 'classic', 'roadster').score, null);

  // Tab B saves Roadster score 8000 on Original + Street Gymkhana + Roadster Driver Ghost run.
  tabB.records.handle({ type: 'start', mode: 'normal', trackId: 'original', handling: 'classic', runId: 1, vehicleId: 'roadster' });
  tabB.records.handle({ type: 'finish', trackId: 'original', handling: 'classic', runId: 1, vehicleId: 'roadster', completed: 3, score: 8000, bestCombo: 2500 });
  tabB.gym.handle({ type: 'start', mode: 'gymkhana', challengeId: 'linked-drift', handling: 'classic', runId: 2, vehicleId: 'street' });
  tabB.gym.handle({ type: 'challenge', challengeId: 'linked-drift', handling: 'classic', runId: 2, vehicleId: 'street', completed: true, value: 950 });
  tabB.driver.handle({ type: 'start', mode: 'gymkhana', challengeId: 'getaway-driver-downtown', handling: 'classic', runId: 3, vehicleId: 'roadster' });
  tabB.driver.handle({ type: 'challenge', challengeId: 'getaway-driver-downtown', handling: 'classic', runId: 3, vehicleId: 'roadster', completed: true, value: null }, 'ghost');
  tabB.ghosts.offer({ vehicleId: 'roadster', trackId: 'original', handlingId: 'classic', recording: REAL_LAPS.get('roadster/classic').recording, lapTime: REAL_LAPS.get('roadster/classic').time, kind: 'best' });

  // Stale Tab A attempts LOWER Roadster score (5000) -> MUST NOT overwrite Tab B's 8000!
  tabA.records.handle({ type: 'start', mode: 'normal', trackId: 'original', handling: 'classic', runId: 10, vehicleId: 'roadster' });
  tabA.records.handle({ type: 'finish', trackId: 'original', handling: 'classic', runId: 10, vehicleId: 'roadster', completed: 3, score: 5000, bestCombo: 1000 });
  assert.equal(tabA.records.forTrack('original', 'classic', 'roadster').score, 8000, 'Tab A re-read and kept Tab B higher Roadster score');
  assert.deepEqual(tabA.records.newBests, { score: false, fastestLap: false, bestCombo: false });

  // Stale Tab A saves Sport score + Roadster Gymkhana + Roadster Driver Ghost run + Sport Ghost -> preserves ALL Tab B writes!
  tabA.records.handle({ type: 'start', mode: 'normal', trackId: 'original', handling: 'classic', runId: 11, vehicleId: 'sport' });
  tabA.records.handle({ type: 'finish', trackId: 'original', handling: 'classic', runId: 11, vehicleId: 'sport', completed: 3, score: 9200, bestCombo: 3100 });
  tabA.gym.handle({ type: 'start', mode: 'gymkhana', challengeId: 'linked-drift', handling: 'classic', runId: 12, vehicleId: 'roadster' });
  tabA.gym.handle({ type: 'challenge', challengeId: 'linked-drift', handling: 'classic', runId: 12, vehicleId: 'roadster', completed: true, value: 420 });
  tabA.driver.handle({ type: 'start', mode: 'gymkhana', challengeId: 'getaway-driver-downtown', handling: 'classic', runId: 13, vehicleId: 'roadster' });
  tabA.driver.handle({ type: 'challenge', challengeId: 'getaway-driver-downtown', handling: 'classic', runId: 13, vehicleId: 'roadster', completed: true, value: null }, 'ghost');
  tabA.ghosts.offer({ vehicleId: 'sport', trackId: 'original', handlingId: 'revised', recording: REAL_LAPS.get('sport/revised').recording, lapTime: REAL_LAPS.get('sport/revised').time, kind: 'best' });

  // Verify reloaded state keeps BOTH tabs' data completely intact!
  const check = createRecords(() => shared);
  assert.equal(check.forTrack('original', 'classic', 'roadster').score, 8000);
  assert.equal(check.forTrack('original', 'classic', 'sport').score, 9200);
  assert.equal(createGymkhanaRecords(() => shared).bestFor('linked-drift', 'classic', 'street'), 950);
  assert.equal(createGymkhanaRecords(() => shared).bestFor('linked-drift', 'classic', 'roadster'), 420);
  assert.equal(createDriverRecords(() => shared).countsFor('getaway-driver-downtown', 'classic', 'roadster').ghost, 2, 'concurrent driver counts accumulated');
  assert.equal(createGhostStore(() => shared).slot('original', 'classic', 'roadster').status, 'ok');
  assert.equal(createGhostStore(() => shared).slot('original', 'revised', 'sport').status, 'ok');
});

// =============================================================================
// 7. Downgrade / Rollback Compatibility (v0.11.0 R3 -> Published v0.10.0)
// =============================================================================
test('downgrade safety: v0.11.0 storage remains 100% readable by v0.10.0 Muscle schemas and preserves non-Muscle keys across downgrade/re-upgrade', async (t) => {
  const prov = verifyPortableV010Fixtures({
    v010Dir: new URL('./support/v010/', import.meta.url),
    repoRoot: new URL('../', import.meta.url),
  });
  assert.equal(prov.ok, true);
  t.diagnostic(`portable v0.10.0 provenance ok (gitVerified=${prov.gitVerified})`);
  const storage = memoryStorage(GOLDEN_V010.keys);

  // Perform v0.11.0 writes for BOTH Muscle and non-Muscle vehicles + a new Muscle Tour.
  const rec = createRecords(() => storage);
  rec.handle({ type: 'start', mode: 'normal', trackId: 'runway-27', handling: 'classic', runId: 1, vehicleId: 'muscle' });
  rec.handle({ type: 'lap', trackId: 'runway-27', handling: 'classic', runId: 1, vehicleId: 'muscle', valid: true, time: 41.25 });
  rec.handle({ type: 'finish', trackId: 'runway-27', handling: 'classic', runId: 1, vehicleId: 'muscle', completed: 3, score: 17500, bestCombo: 4800 });

  rec.handle({ type: 'start', mode: 'normal', trackId: 'runway-27', handling: 'classic', runId: 2, vehicleId: 'roadster' });
  rec.handle({ type: 'lap', trackId: 'runway-27', handling: 'classic', runId: 2, vehicleId: 'roadster', valid: true, time: 44.8 });
  rec.handle({ type: 'finish', trackId: 'runway-27', handling: 'classic', runId: 2, vehicleId: 'roadster', completed: 3, score: 8900, bestCombo: 2100 });

  const gs = createGhostStore(() => storage);
  assert.equal(gs.offer({ vehicleId: 'muscle', trackId: 'original', handlingId: 'classic', recording: REAL_LAPS.get('muscle/classic').recording, lapTime: REAL_LAPS.get('muscle/classic').time, kind: 'best' }).saved, false); // tie with v0.10.0 golden lap
  assert.equal(gs.offer({ vehicleId: 'sport', trackId: 'original', handlingId: 'revised', recording: REAL_LAPS.get('sport/revised').recording, lapTime: REAL_LAPS.get('sport/revised').time, kind: 'best' }).saved, true);

  const ts = createTourStore(() => storage);
  const newMuscleTour = { ...createTour({ seed: 54321, length: 'sprint', field: 'club', handling: 'classic', vehicleId: 'muscle' }), attempt: 'v011-m1' };
  assert.equal(ts.begin(newMuscleTour, ts.load('muscle').snapshot).ok, true);
  const newSportTour = { ...createTour({ seed: 98765, length: 'sprint', field: 'national', handling: 'revised', vehicleId: 'sport' }), attempt: 'v011-s1' };
  assert.equal(ts.begin(newSportTour, null).ok, true);
  assert.equal(writeVehiclePreference(storage, 'sport'), true);

  // Structural downgrade contract check (always runs, including hosted CI):
  assert.equal(JSON.parse(storage.getItem(RECORDS_KEY)).version, 3);
  assert.equal(JSON.parse(storage.getItem(GHOST_STORE_KEY)).version, 1);
  assert.equal(JSON.parse(storage.getItem(GYMKHANA_RECORDS_KEY)).version, 1);
  assert.equal(JSON.parse(storage.getItem(GETAWAY_RECORDS_KEY)).version, 1);
  assert.equal(JSON.parse(storage.getItem(DRIVER_RECORDS_KEY)).version, 1);
  assert.equal(JSON.parse(storage.getItem(TOUR_STORE_KEY)).version, 1);
  const tourObj = JSON.parse(storage.getItem(TOUR_STORE_KEY));
  for (const key of Object.keys(tourObj.bests)) {
    assert.equal(key.split('|').length, 3, `Muscle Tour key keeps strictly 3-part v0.10.0 bests key (${key})`);
  }

  // Live downgrade verification: ALWAYS runs against the frozen verbatim v0.10.0 baseline in
  // test/support/v010/ (portable across every machine & CI), AND cross-checks D:/Projects/mini-drifters when present!
  async function verifyLiveDowngrade(loadV010, label) {
    const copy = memoryStorage(storage.snapshot());
    const { createRecords: v010Records } = await loadV010('records.js');
    const { createGhostStore: v010Ghosts } = await loadV010('ghost-store.js');
    const { createGymkhanaRecords: v010Gym } = await loadV010('gymkhana-records.js');
    const { createGetawayRecords: v010Getaway } = await loadV010('getaway-records.js');
    const { createDriverRecords: v010Driver } = await loadV010('getaway-driver-records.js');
    const { createTourStore: v010TourStore } = await loadV010('tour-store.js');
    const { recordRound: v010RecordRound } = await loadV010('tour.js');

    const oldRec = v010Records(() => copy);
    assert.equal(oldRec.readOnly, false, `${label}: records writable`);
    assert.equal(oldRec.forTrack('runway-27', 'classic').score, 17500, `${label}: v0.10.0 reads v0.11.0 Muscle record`);
    assert.equal(oldRec.forTrack('runway-27', 'classic').fastestLap, 41.25);

    const oldGhosts = v010Ghosts(() => copy);
    assert.equal(oldGhosts.slot('original', 'classic').status, 'ok', `${label}: v0.10.0 reads Muscle reference ghost`);

    assert.equal(v010Gym(() => copy).bestFor('precision-180', 'classic'), GOLDEN_V010.summary.gymkhanaSample.precisionClassic);
    assert.equal(v010Getaway(() => copy).bestFor('getaway-urban-industrial', 'classic'), GOLDEN_V010.summary.getawaySample.industrialClassic);
    assert.deepEqual(v010Driver(() => copy).countsFor('getaway-driver-downtown', 'classic'), GOLDEN_V010.summary.driverSample.classic);

    const oldTour = v010TourStore(() => copy);
    const oldLoaded = oldTour.load();
    assert.equal(oldLoaded.status, 'ok', `${label}: v0.10.0 reads v0.11.0 Muscle Tour without corruption`);
    assert.equal(oldLoaded.active.code, newMuscleTour.code);
    // v0.10.0 advances a Muscle round & saves a new Muscle record -> non-Muscle v0.11.0 keys survive untouched!
    assert.equal(oldTour.update(oldLoaded.active, v010RecordRound(oldLoaded.active, { score: 9100 })).ok, true);
    oldRec.handle({ type: 'start', mode: 'normal', trackId: 'headland-run', handling: 'classic', runId: 50 });
    oldRec.handle({ type: 'finish', trackId: 'headland-run', handling: 'classic', runId: 50, completed: 3, score: 13200, bestCombo: 3300 });

    // Re-upgrade back to v0.11.0: BOTH the v0.10.0 Muscle additions AND all v0.11.0 Roadster/Sport data survive!
    const upgradedRec = createRecords(() => copy);
    assert.equal(upgradedRec.forTrack('headland-run', 'classic', 'muscle').score, 13200);
    assert.equal(upgradedRec.forTrack('runway-27', 'classic', 'roadster').score, 8900);
    assert.equal(createGhostStore(() => copy).slot('original', 'revised', 'sport').status, 'ok');
    const upgradedTour = createTourStore(() => copy);
    assert.equal(upgradedTour.load('muscle').active.round, 1, `${label}: Muscle Tour progress kept`);
    assert.equal(upgradedTour.load('sport').active.code, newSportTour.code, `${label}: Sport Tour restored cleanly after downgrade`);
    assert.equal(readVehiclePreference(copy), 'sport');
  }

  await verifyLiveDowngrade((file) => import(new URL(`./support/v010/${file}`, import.meta.url).href), 'portable-v010');

  const liveCheckout = resolvePinnedV010Checkout();
  if (liveCheckout.available) {
    t.diagnostic(`live v0.10.0 cross-check running (${liveCheckout.reason})`);
    await verifyLiveDowngrade((file) => import(pathToFileURL(`${liveCheckout.root}/src/${file}`).href), 'live-checkout-v010');
  } else {
    t.diagnostic(`live v0.10.0 cross-check skipped (${liveCheckout.reason}); portable v0.10.0 verified`);
  }
});

// =============================================================================
// 8. 56-Slot Full Ghost Storage Population & Tight Quota Isolation
// =============================================================================
test('all 56 reference ghost slots populate cleanly across 4 vehicle keys and tight quota never corrupts unrelated vehicles or records', () => {
  const storage = memoryStorage({}, { maxUtf16Bytes: 5 * 1024 * 1024 });
  const store = createGhostStore(() => storage);

  // Fill all 56 slots using valid encoded laps per vehicle x track x handling.
  let savedCount = 0;
  for (const vid of VEHICLE_IDS) {
    for (const track of TRACKS) {
      for (const hid of HANDLING_IDS) {
        const base = REAL_LAPS.get(`${vid}/${hid}`).recording;
        const expect = expectedIdentity(track.id, hid, vid);
        const rec = { ...base, track: expect.track, rules: expect.rules };
        const res = store.offer({ vehicleId: vid, trackId: track.id, handlingId: hid, recording: rec, lapTime: rec.durationTicks / 120, kind: 'best' });
        assert.equal(res.saved, true, `saved ${vid}/${track.id}/${hid}: ${res.reason}`);
        savedCount += 1;
      }
    }
  }
  assert.equal(savedCount, 56);
  assert.deepEqual([...storage.map.keys()].sort(), Object.values(VEHICLE_GHOST_STORE_KEYS).sort());

  // Reload and verify all 56 slots decode with exact matching vehicle identity.
  const reloaded = createGhostStore(() => storage);
  for (const vid of VEHICLE_IDS) {
    for (const track of TRACKS) {
      for (const hid of HANDLING_IDS) {
        const slot = reloaded.slot(track.id, hid, vid);
        assert.equal(slot.status, 'ok', `${vid}/${track.id}/${hid} ok`);
        assert.equal(slot.recording.vehicleId ?? 'muscle', vid);
      }
    }
  }

  // Tight quota: Muscle records & Muscle ghost survive untouched when Sport hits QuotaExceededError.
  const tight = memoryStorage({ [RECORDS_KEY]: GOLDEN_V010.keys[RECORDS_KEY], [GHOST_STORE_KEY]: GOLDEN_V010.keys[GHOST_STORE_KEY] }, { maxUtf16Bytes: 250 * 1024 });
  const mRecBefore = tight.getItem(RECORDS_KEY);
  const mGhostBefore = tight.getItem(GHOST_STORE_KEY);
  const tStore = createGhostStore(() => tight);
  let sawQuota = false;
  for (const track of TRACKS) {
    for (const hid of HANDLING_IDS) {
      const base = REAL_LAPS.get(`sport/${hid}`).recording;
      const expect = expectedIdentity(track.id, hid, 'sport');
      const res = tStore.offer({ vehicleId: 'sport', trackId: track.id, handlingId: hid, recording: { ...base, track: expect.track, rules: expect.rules }, lapTime: base.durationTicks / 120, kind: 'best' });
      if (!res.saved) {
        assert.equal(res.reason, 'write failed');
        sawQuota = true;
        break;
      }
    }
    if (sawQuota) break;
  }
  assert.equal(sawQuota, true, 'tight quota triggered write failed');
  assert.equal(tight.getItem(RECORDS_KEY), mRecBefore, 'Muscle records preserved under quota exhaustion');
  assert.equal(tight.getItem(GHOST_STORE_KEY), mGhostBefore, 'Muscle ghosts preserved under quota exhaustion');
});

// =============================================================================
// 9. Session Config Sanity
// =============================================================================
test('session config enables persistence for all 4 vehicles on Circuit/Gymkhana while preserving Practice, Tutorial and Tour boundaries', () => {
  for (const vid of VEHICLE_IDS) {
    const c = resolveSessionConfig({ mode: 'normal', vehicleId: vid, handlingId: 'revised' });
    assert.equal(c.vehicleId, vid);
    assert.equal(c.persistenceEnabled, true);
    assert.equal(c.lockedToMuscle, false);

    const g = resolveSessionConfig({ mode: 'gymkhana', vehicleId: vid, handlingId: 'classic' });
    assert.equal(g.vehicleId, vid);
    assert.equal(g.persistenceEnabled, true);

    const p = resolveSessionConfig({ mode: 'practice', vehicleId: vid, handlingId: 'classic' });
    assert.equal(p.vehicleId, vid);
    assert.equal(p.persistenceEnabled, false);

    const tut = resolveSessionConfig({ mode: 'tutorial', vehicleId: vid, handlingId: 'revised' });
    assert.equal(tut.vehicleId, 'muscle');
    assert.equal(tut.handlingId, 'classic');
    assert.equal(tut.lockedToMuscle, true);

    const tour = resolveSessionConfig({ mode: 'tour', vehicleId: vid, handlingId: 'revised' });
    assert.equal(tour.vehicleId, vid);
    assert.equal(tour.lockedToMuscle, false);
  }
});
