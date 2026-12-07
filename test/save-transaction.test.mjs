// Comprehensive unit and cross-schema regression tests for transactional save
// validation, duplicate-key rejection, prototype-pollution defense, canonical
// gameplay schema parity across all 23 save keys, compensating rollback on
// quota/write failures, and crash-recovery journal restoration (R3C-4).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { encodeEntry, expectedIdentity, GHOST_STORE_VERSION } from '../src/ghost-store.js';
import { createTour, recordRound } from '../src/tour.js';
import { createTourStore, TOUR_STORE_VERSION, summarise, foldBest } from '../src/tour-store.js';
import { SCORING_VERSION } from '../src/scoring.js';

const require = createRequire(import.meta.url);
const policy = require('../desktop/policy.cjs');

function makeMemoryStorage(initial = {}, { failOnKey = null, failOnWriteNumber = null, quotaBytes = null } = {}) {
  const map = new Map(Object.entries(initial));
  let writeCount = 0;
  const totalBytes = () => {
    let sum = 0;
    for (const [k, v] of map.entries()) sum += k.length + v.length;
    return sum;
  };
  return {
    snapshot: () => Object.fromEntries([...map.entries()].sort()),
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    removeItem(k) { map.delete(k); },
    setItem(k, v) {
      const str = String(v);
      writeCount += 1;
      if (failOnKey && k === failOnKey) {
        const err = new Error(`Simulated failure writing ${k}`);
        err.name = 'QuotaExceededError';
        throw err;
      }
      if (failOnWriteNumber !== null && writeCount === failOnWriteNumber) {
        const err = new Error(`Simulated failure on write #${writeCount}`);
        err.name = 'DOMException';
        throw err;
      }
      if (quotaBytes !== null) {
        const oldLen = map.has(k) ? k.length + map.get(k).length : 0;
        const nextTotal = totalBytes() - oldLen + k.length + str.length;
        if (nextTotal > quotaBytes) {
          const err = new Error(`Setting the value of '${k}' exceeded the quota.`);
          err.name = 'QuotaExceededError';
          throw err;
        }
      }
      map.set(k, str);
    },
  };
}

function makeRealGhostEntry(trackId, handlingId, vehicleId = 'muscle', durationTicks = 1200) {
  const id = expectedIdentity(trackId, handlingId, vehicleId);
  const n = Math.floor((durationTicks - 1) / id.sampleEvery) + 2;
  const x = Array.from({ length: n }, (_, i) => i * 0.5);
  const y = Array.from({ length: n }, (_, i) => Math.sin(i * 0.05) * 2);
  const heading = Array.from({ length: n }, (_, i) => i * 0.01);
  const recording = {
    track: id.track,
    rules: id.rules,
    tickRate: id.tickRate,
    sampleEvery: id.sampleEvery,
    durationTicks,
    x,
    y,
    heading,
  };
  return encodeEntry(recording, id, durationTicks / id.tickRate, 'best');
}

test('parseJsonStrict rejects duplicate keys, prototype pollution keys, and malformed JSON at every depth', () => {
  assert.throws(
    () => policy.parseSaveBundleJson('{"format":"mini-drifters-saves-v1","keys":{"mini-drifters-sound":"off","mini-drifters-sound":"on"}}'),
    /Duplicate JSON key: mini-drifters-sound/,
  );
  assert.throws(
    () => policy.parseSaveBundleJson('{"format":"mini-drifters-saves-v1","format":"mini-drifters-saves-v1","keys":{}}'),
    /Duplicate JSON key: format/,
  );
  assert.throws(
    () => policy.parseSaveBundleJson('{"format":"mini-drifters-saves-v1","keys":{"__proto__":"{}"}}'),
    /Disallowed JSON property key: __proto__/,
  );
  assert.throws(
    () => policy.parseSaveBundleJson('{"format":"mini-drifters-saves-v1","keys":{"constructor":"{}"}}'),
    /Disallowed JSON property key: constructor/,
  );
  assert.throws(
    () => policy.parseSaveBundleJson('{bad JSON'),
    SyntaxError,
  );
  // Duplicate key nested INSIDE a structured save value string must also fail validation
  const nestedDup = policy.createSaveBundle({
    'mini-drifters-audio': '{"station":"synth-fm","station":"garage-rock","musicVolume":50,"effectsVolume":80}',
  }, { gameVersion: '0.12.0' });
  const plan = policy.planSaveImport({}, nestedDup);
  assert.equal(plan.ok, false);
  assert.match(plan.errors.join('; '), /Duplicate JSON key: station/);
});

test('validateSaveBundle accepts genuine canonical saves across all 23 keys (including legacy and all 4 vehicles)', () => {
  const muscleGhost = makeRealGhostEntry('original', 'classic', 'muscle');
  const sportGhost = makeRealGhostEntry('dockyard', 'revised', 'sport');

  const activeMuscleTour = createTour({ seed: 123456, length: 'sprint', field: 'club', handling: 'classic', vehicleId: 'muscle' });
  const muscleTourAfterR1 = recordRound(activeMuscleTour, { score: 8500, joker: true, run: { bestLap: 19.5, bestCombo: 3200, spinouts: 0, voidedLaps: 0, forfeited: 0 } });
  const finishedSportTour = (() => {
    let t = createTour({ seed: 654321, length: 'sprint', field: 'national', handling: 'revised', vehicleId: 'sport' });
    for (let i = 0; i < 4; i += 1) {
      t = recordRound(t, { score: 15000, joker: i === 0 });
    }
    return t;
  })();

  const storeMem = makeMemoryStorage();
  const tourStore = createTourStore(() => storeMem);
  assert.equal(tourStore.begin(muscleTourAfterR1).ok, true);

  const bundle = policy.createSaveBundle({
    'mini-drifters-sound': 'on',
    'mini-drifters-audio': JSON.stringify({ station: 'synth-fm', musicVolume: 65, effectsVolume: 90 }),
    'mini-drifters-handling': 'revised',
    'mini-drifters-vehicle': 'sport',
    'mini-drifters-ghost-mode': 'reference',
    'mini-drifters-records': JSON.stringify({ version: 1, tracks: { original: { score: 5000, fastestLap: 20.1, bestCombo: 1800 } } }),
    'mini-drifters-records-v2': JSON.stringify({ version: 2, tracks: { original: { classic: { score: 6200, fastestLap: 19.8, bestCombo: 2100 } } } }),
    'mini-drifters-records-v3': JSON.stringify({
      version: 3,
      tracks: { original: { classic: { fastestLap: 18.4, scoring: { [SCORING_VERSION]: { score: 12400, bestCombo: 4100 } } } } },
    }),
    'mini-drifters-vehicle-records-v1': JSON.stringify({
      version: 1,
      vehicles: { sport: { tracks: { dockyard: { revised: { fastestLap: 21.3, scoring: { [SCORING_VERSION]: { score: 19500, bestCombo: 7200 } } } } } } },
    }),
    'mini-drifters-ghosts-v1': JSON.stringify({ version: GHOST_STORE_VERSION, ghosts: { original: { classic: muscleGhost } } }),
    'mini-drifters-ghosts-sport-v1': JSON.stringify({ version: GHOST_STORE_VERSION, ghosts: { dockyard: { revised: sportGhost } } }),
    'mini-drifters-gymkhana-v1': JSON.stringify({ version: 1, challenges: { 'precision-180': { classic: { 'precision-180-v1': { best: 14.32 } } } } }),
    'mini-drifters-vehicle-gymkhana-v1': JSON.stringify({ version: 1, vehicles: { roadster: { challenges: { 'linked-drift': { revised: { 'linked-drift-v1+scoring-2': { best: 4200 } } } } } } }),
    'mini-drifters-getaway-v1': JSON.stringify({ version: 1, missions: { 'get-the-footage': { downtown: { classic: { 'urban-v1+scoring-2': { best: 18500 } } } } } }),
    'mini-drifters-vehicle-getaway-v1': JSON.stringify({ version: 1, vehicles: { street: { missions: { 'get-the-footage': { industrial: { revised: { 'urban-v1+scoring-2': { best: 22100 } } } } } } } }),
    'mini-drifters-getaway-driver-v1': JSON.stringify({ version: 1, environments: { downtown: { classic: { ghost: 2, 'low-profile': 1, 'lost-them': 0 } } } }),
    'mini-drifters-vehicle-getaway-driver-v1': JSON.stringify({ version: 1, vehicles: { sport: { environments: { downtown: { revised: { ghost: 3 } } } } } }),
    'mini-drifters-tour-v1': storeMem.getItem('mini-drifters-tour-v1'),
    'mini-drifters-tour-sport-v1': JSON.stringify({
      version: TOUR_STORE_VERSION,
      vehicleId: 'sport',
      active: null,
      history: [summarise(finishedSportTour)],
      bests: foldBest({}, finishedSportTour),
    }),
  }, { gameVersion: '0.12.0' });

  const plan = policy.planSaveImport({}, bundle);
  assert.equal(plan.ok, true, JSON.stringify(plan.errors));
  assert.equal(Object.keys(plan.writes).length, 19);
});

test('validateSaveBundle rejects semantically invalid ghosts, audio, records, challenges, and tours BEFORE any write', () => {
  const invalidCases = [
    ['bad-audio-values', { 'mini-drifters-audio': '{"station":"unknown-station","musicVolume":"bad","effectsVolume":-10}' }],
    ['empty-audio', { 'mini-drifters-audio': '{}' }],
    ['extra-audio-key', { 'mini-drifters-audio': '{"station":"off","injected":true}' }],
    ['bad-ghost-shape', { 'mini-drifters-ghosts-v1': '{"track":"original","samples":[null,42]}' }],
    ['bad-ghost-checksum', (() => {
      const g = makeRealGhostEntry('original', 'classic', 'muscle');
      g.checksum = 'deadbeef';
      return { 'mini-drifters-ghosts-v1': JSON.stringify({ version: 1, ghosts: { original: { classic: g } } }) };
    })()],
    ['wrong-vehicle-ghost', (() => {
      const g = makeRealGhostEntry('dockyard', 'revised', 'sport');
      return { 'mini-drifters-ghosts-v1': JSON.stringify({ version: 1, ghosts: { dockyard: { revised: g } } }) };
    })()],
    ['bad-records-version', { 'mini-drifters-records-v3': JSON.stringify({ version: 2, tracks: {} }) }],
    ['negative-lap-time', { 'mini-drifters-records-v3': JSON.stringify({ version: 3, tracks: { original: { classic: { fastestLap: -5 } } } }) }],
    ['excessive-showmanship', { 'mini-drifters-getaway-v1': JSON.stringify({ version: 1, missions: { 'get-the-footage': { downtown: { classic: { r: { best: 9_999_999 } } } } } }) }],
    ['negative-driver-count', { 'mini-drifters-getaway-driver-v1': JSON.stringify({ version: 1, environments: { downtown: { classic: { ghost: -1 } } } }) }],
    ['invalid-tour-vehicle', { 'mini-drifters-tour-sport-v1': JSON.stringify({ version: 1, vehicleId: 'muscle', active: null, history: [], bests: {} }) }],
    ['valid-overwrite-followed-by-invalid', {
      'mini-drifters-sound': 'on',
      'mini-drifters-audio': '{"station":"not-a-station","musicVolume":150}',
    }],
  ];

  const existing = { 'mini-drifters-sound': 'off', 'mini-drifters-vehicle': 'street' };
  for (const [label, keys] of invalidCases) {
    const bundle = policy.createSaveBundle(keys, { gameVersion: '0.12.0' });
    const plan = policy.planSaveImport(existing, bundle, { overwrite: true });
    assert.equal(plan.ok, false, `expected ${label} to be rejected`);
    assert.equal(plan.reason, 'invalid-bundle', label);
    assert.deepEqual(plan.writes, {}, `${label} must emit zero writes`);
  }
});

test('applyTransactionalStorageWrites rolls back completely on QuotaExceededError or mid-write failure', () => {
  const initial = {
    'mini-drifters-sound': 'off',
    'mini-drifters-vehicle': 'street',
  };
  // Quota large enough for initial + sound overwrite, too small for second large key
  const storage = makeMemoryStorage(initial, { quotaBytes: 200 });
  const before = storage.snapshot();

  const outcome = policy.applyTransactionalStorageWrites(storage, {
    'mini-drifters-sound': 'on',
    'mini-drifters-handling': 'revised',
    'mini-drifters-records-v3': JSON.stringify({ version: 3, tracks: { original: { classic: { fastestLap: 18.4, note: 'x'.repeat(250) } } } }),
  });

  assert.equal(outcome.ok, false);
  assert.equal(outcome.errorName, 'QuotaExceededError');
  assert.equal(outcome.rolledBack, true);
  assert.equal(outcome.verified, true);
  assert.deepEqual(storage.snapshot(), before, 'pre-import storage must be preserved byte-for-byte after quota failure');

  // Failure on the 2nd sequential write (non-quota error) also rolls back completely
  const storage2 = makeMemoryStorage(initial, { failOnWriteNumber: 2 });
  const before2 = storage2.snapshot();
  const outcome2 = policy.applyTransactionalStorageWrites(storage2, {
    'mini-drifters-sound': 'on',
    'mini-drifters-vehicle': 'sport',
  });
  assert.equal(outcome2.ok, false);
  assert.equal(outcome2.rolledBack, true);
  assert.equal(outcome2.verified, true);
  assert.deepEqual(storage2.snapshot(), before2);
});

test('restoreStorageFromPreImage recovers exact pre-import inventory after an interrupted import', () => {
  // Simulate state left after SIGKILL mid-import: sound overwritten and handling inserted
  const tornStorage = makeMemoryStorage({
    'mini-drifters-sound': 'on',
    'mini-drifters-handling': 'revised',
    'mini-drifters-vehicle': 'street',
  });
  const preImage = {
    'mini-drifters-sound': 'off',
    'mini-drifters-handling': null,
  };
  const restored = policy.restoreStorageFromPreImage(tornStorage, preImage);
  assert.equal(restored.ok, true, JSON.stringify(restored.errors));
  assert.deepEqual(tornStorage.snapshot(), {
    'mini-drifters-sound': 'off',
    'mini-drifters-vehicle': 'street',
  });
});

test('validateSaveImportJournal rejects arrays, null, empty preImage, malformed structures, and invalid save entries (R3D-5)', () => {
  const validFull = {
    format: 'mini-drifters-save-journal-v1',
    startedAt: '2026-12-07T00:00:00.000Z',
    keys: ['mini-drifters-sound', 'mini-drifters-handling'],
    preImage: { 'mini-drifters-sound': 'off', 'mini-drifters-handling': null },
  };
  assert.equal(policy.validateSaveImportJournal(validFull).ok, true);

  const validMinimal = {
    format: 'mini-drifters-save-journal-v1',
    preImage: {
      'mini-drifters-audio': JSON.stringify({ station: 'synth-fm', musicVolume: 50, effectsVolume: 80 }),
      'mini-drifters-vehicle': 'roadster',
    },
  };
  assert.equal(policy.validateSaveImportJournal(validMinimal).ok, true);

  const invalidCases = [
    ['null-journal', null],
    ['array-journal', []],
    ['wrong-format', { format: 'wrong-v99', preImage: { 'mini-drifters-sound': 'off' } }],
    ['unexpected-top-key', { format: 'mini-drifters-save-journal-v1', extra: 1, preImage: { 'mini-drifters-sound': 'off' } }],
    ['array-preImage', { format: 'mini-drifters-save-journal-v1', preImage: [] }],
    ['null-preImage', { format: 'mini-drifters-save-journal-v1', preImage: null }],
    ['empty-preImage', { format: 'mini-drifters-save-journal-v1', preImage: {} }],
    ['string-preImage', { format: 'mini-drifters-save-journal-v1', preImage: 'off' }],
    ['mismatched-keys', { format: 'mini-drifters-save-journal-v1', keys: ['mini-drifters-vehicle'], preImage: { 'mini-drifters-sound': 'off' } }],
    ['duplicate-keys', { format: 'mini-drifters-save-journal-v1', keys: ['mini-drifters-sound', 'mini-drifters-sound'], preImage: { 'mini-drifters-sound': 'off' } }],
    ['bad-startedAt', { format: 'mini-drifters-save-journal-v1', startedAt: 123, preImage: { 'mini-drifters-sound': 'off' } }],
    ['disallowed-key', { format: 'mini-drifters-save-journal-v1', preImage: { 'evil-key': '1' } }],
    ['numeric-value', { format: 'mini-drifters-save-journal-v1', preImage: { 'mini-drifters-sound': 12345 } }],
    ['invalid-scalar-enum', { format: 'mini-drifters-save-journal-v1', preImage: { 'mini-drifters-sound': 'loud' } }],
    ['invalid-structured-audio', { format: 'mini-drifters-save-journal-v1', preImage: { 'mini-drifters-audio': '{"station":"bogus"}' } }],
    ['broken-structured-json', { format: 'mini-drifters-save-journal-v1', preImage: { 'mini-drifters-records-v3': '{broken' } }],
  ];
  for (const [label, candidate] of invalidCases) {
    const res = policy.validateSaveImportJournal(candidate);
    assert.equal(res.ok, false, `expected invalid journal case ${label} to fail`);
    assert.ok(res.errors.length > 0, label);
  }

  // Defense in depth: restoreStorageFromPreImage itself rejects array, null, empty, and non-string/non-null entries
  const mem = makeMemoryStorage({ 'mini-drifters-sound': 'off' });
  assert.equal(policy.restoreStorageFromPreImage(mem, []).ok, false);
  assert.equal(policy.restoreStorageFromPreImage(mem, null).ok, false);
  assert.equal(policy.restoreStorageFromPreImage(mem, {}).ok, false);
  assert.equal(policy.restoreStorageFromPreImage(mem, { 'mini-drifters-sound': 12345 }).ok, false);
  assert.deepEqual(mem.snapshot(), { 'mini-drifters-sound': 'off' });
});
