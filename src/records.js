// Browser-local personal bests. A record's identity is vehicle + track + handling mode + record
// type, and for the two record types that depend on what drifts pay (score and best combo) also
// the scoring version they were earned under (SCORING_VERSION in scoring.js). Lap times are in
// seconds.
//
//   score, bestCombo  per vehicle, track, handling mode AND scoring version. A run only ever
//                     competes with records from its own vehicle and scoring rules.
//   fastestLap        per vehicle, track and handling mode, shared by every scoring version:
//                     scoring changes leave the car, the circuits and lap validity alone.
//
// Storage (Approach A — backward-compatible extension, v0.11.0 R3):
//
//   1. Muscle ('muscle') continues using RECORDS_KEY, schema 3, BYTE-FOR-BYTE UNCHANGED from
//      v0.10.0, folding the read-only V2_RECORDS_KEY (schema 2) and LEGACY_RECORDS_KEY (v0.2.0):
//        { version: 3, tracks: { <trackId>: { <handlingId>: {
//            fastestLap,
//            scoring: { <scoringVersion>: { score, bestCombo } } } } } }
//      Zero migration, zero rewrite on load, 100% v0.10.0 downgrade and mixed-tab compatibility.
//
//   2. Roadster, Street, and Sport ('roadster' | 'street' | 'sport') use a dedicated vehicle-
//      partitioned key, VEHICLE_RECORDS_KEY, schema 1, read lazily on first non-Muscle query/write:
//        { version: 1, vehicles: { <vehicleId>: { tracks: { <trackId>: { <handlingId>: {
//            fastestLap,
//            scoring: { <scoringVersion>: { score, bestCombo } } } } } } } }
//      New vehicles start empty and never import Muscle's v0.2.0/v2/v3 legacy records.
//
// Rules, unchanged: only a successful write makes a record (and a NEW BEST), the target key is
// re-read at every record boundary so another tab's bests survive, nothing is written on load,
// and unparseable or shapeless data in a writable key is replaced by the next write. A key holding
// a later schema version is left strictly alone (isolated per key: a newer vehicle-records schema
// never blocks Muscle and vice-versa). Unknown vehicles, tracks, modes, scoring versions and
// fields are carried through every write untouched. Unknown/retired vehicle IDs never fall back
// to Muscle on write or read.
import { HANDLING_IDS } from './handling.js';
import { SCORING_VERSION, LEGACY_SCORING_VERSION } from './scoring.js';
import { TRACKS } from './track.js';
import { DEFAULT_VEHICLE_ID } from './vehicles.js';
import {
  NON_MUSCLE_VEHICLE_IDS,
  resolveStorageReadVehicleId,
  resolveEventWriteVehicleId,
  matchesEventVehicleId,
} from './session-config.js';

export const RECORDS_KEY = 'mini-drifters-records-v3';
export const V2_RECORDS_KEY = 'mini-drifters-records-v2';
export const LEGACY_RECORDS_KEY = 'mini-drifters-records';
export const SCHEMA_VERSION = 3;
export const VEHICLE_RECORDS_KEY = 'mini-drifters-vehicle-records-v1';
export const VEHICLE_SCHEMA_VERSION = 1;
export const LEGACY_HANDLING_ID = 'classic';
export const RECORD_TYPES = Object.freeze(['score', 'fastestLap', 'bestCombo']);
// The record types filed per scoring version. fastestLap is the only shared one.
export const SCORED_TYPES = Object.freeze(['score', 'bestCombo']);
// Every scoring version this version shows. Older keys hold only the legacy one.
export const SCORING_VERSIONS = Object.freeze([LEGACY_SCORING_VERSION, SCORING_VERSION]);
// Every circuit the title offers keeps records. Built from the circuit list itself, so a circuit
// can't be added there and silently save nothing here.
const TRACK_IDS = TRACKS.map((t) => t.id);

const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const points = (v) => Number.isSafeInteger(v) && v >= 0;
const lapTime = (v) => Number.isFinite(v) && v > 0 && v <= Number.MAX_SAFE_INTEGER;
const valid = (type, v) => (type === 'fastestLap' ? lapTime(v) : points(v));
const lower = (type) => type === 'fastestLap';
const emptyEntry = () => ({ score: null, fastestLap: null, bestCombo: null });
const emptyScored = () => ({ score: null, bestCombo: null });
const flags = () => ({ score: false, fastestLap: false, bestCombo: false });
// null is "no record"; 0 is a real score or combo and is kept.
const keep = (type, v) => (valid(type, v) ? v : null);
const sanitize = (entry) => (object(entry) ? Object.fromEntries(RECORD_TYPES.map((t) => [t, keep(t, entry[t])])) : emptyEntry());
const sanitizeScored = (entry) => (object(entry) ? Object.fromEntries(SCORED_TYPES.map((t) => [t, keep(t, entry[t])])) : emptyScored());
const better = (type, a, b) => (a === null ? b : b === null ? a : lower(type) ? Math.min(a, b) : Math.max(a, b));
const improves = (type, value, old) => valid(type, value) && (old === null || (lower(type) ? value < old : value > old));

// Muscle schema 3 key: 'empty' | 'ok' | 'corrupt' | 'unsupported' (later schema: never written).
export function readStore(raw) {
  if (raw === null || raw === undefined) return { status: 'empty', saved: null };
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return { status: 'corrupt', saved: null }; }
  if (!object(parsed)) return { status: 'corrupt', saved: null };
  if (parsed.version === SCHEMA_VERSION) return { status: 'ok', saved: parsed };
  if (Number.isSafeInteger(parsed.version) && parsed.version > SCHEMA_VERSION) return { status: 'unsupported', saved: null };
  return { status: 'corrupt', saved: null };
}

// Non-Muscle vehicle records key (schema 1): 'empty' | 'ok' | 'corrupt' | 'unsupported'.
export function readVehicleStore(raw) {
  if (raw === null || raw === undefined) return { status: 'empty', saved: null };
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return { status: 'corrupt', saved: null }; }
  if (!object(parsed)) return { status: 'corrupt', saved: null };
  if (parsed.version === VEHICLE_SCHEMA_VERSION) return { status: 'ok', saved: parsed };
  if (Number.isSafeInteger(parsed.version) && parsed.version > VEHICLE_SCHEMA_VERSION) return { status: 'unsupported', saved: null };
  return { status: 'corrupt', saved: null };
}

// The schema 2 key, read as the version that wrote it decodes it: 'empty' | 'ok' | 'ignored'.
// Only known tracks and modes are read. Anything else in it, such as the retired `tuned`, stays
// there untouched, since this key is never written.
export function readV2(raw, trackIds = TRACK_IDS, handlingIds = HANDLING_IDS) {
  if (raw === null || raw === undefined) return { status: 'empty', tracks: null };
  let saved;
  try { saved = JSON.parse(raw); } catch { return { status: 'ignored', tracks: null }; }
  if (!object(saved) || saved.version !== 2) return { status: 'ignored', tracks: null };
  const savedTracks = object(saved.tracks) ? saved.tracks : {};
  const tracks = {};
  for (const id of trackIds) {
    const modes = object(savedTracks[id]) ? savedTracks[id] : {};
    tracks[id] = Object.fromEntries(handlingIds.map((h) => [h, sanitize(modes[h])]));
  }
  return { status: 'ok', tracks };
}

// The v0.2.0 key, read exactly as v0.2.0 decodes it: 'empty' | 'ok' | 'ignored'.
export function readLegacy(raw) {
  if (raw === null || raw === undefined) return { status: 'empty', tracks: null };
  let saved;
  try { saved = JSON.parse(raw); } catch { return { status: 'ignored', tracks: null }; }
  if (!object(saved) || saved.version !== 1 || !object(saved.tracks)) return { status: 'ignored', tracks: null };
  const tracks = {};
  for (const id of TRACK_IDS) tracks[id] = sanitize(saved.tracks[id]);
  return { status: 'ok', tracks };
}

// Fold one older, scoring-1 entry ({ score, fastestLap, bestCombo }) into a table entry.
function foldLegacy(entry, old) {
  entry.fastestLap = better('fastestLap', entry.fastestLap, old.fastestLap);
  const legacy = entry.scoring[LEGACY_SCORING_VERSION];
  for (const type of SCORED_TYPES) legacy[type] = better(type, legacy[type], old[type]);
}

function tracksTableFrom(savedTracks, trackIds = TRACK_IDS, handlingIds = HANDLING_IDS) {
  const tracks = object(savedTracks) ? savedTracks : {};
  const table = {};
  for (const trackId of trackIds) {
    const modes = object(tracks[trackId]) ? tracks[trackId] : {};
    table[trackId] = {};
    for (const handlingId of handlingIds) {
      const saved = object(modes[handlingId]) ? modes[handlingId] : {};
      const scoring = object(saved.scoring) ? saved.scoring : {};
      table[trackId][handlingId] = {
        fastestLap: keep('fastestLap', saved.fastestLap),
        scoring: Object.fromEntries(SCORING_VERSIONS.map((id) => [id, sanitizeScored(scoring[id])])),
      };
    }
  }
  return table;
}

// Muscle migration. Pure: the same inputs give the same table, however many times it runs.
// table[trackId][handlingId] = { fastestLap, scoring: { <scoringVersion>: { score, bestCombo } } }
export function combine(store, v2, legacy, trackIds = TRACK_IDS, handlingIds = HANDLING_IDS) {
  const table = tracksTableFrom(store.saved?.tracks, trackIds, handlingIds);
  for (const trackId of trackIds) {
    for (const handlingId of handlingIds) {
      const entry = table[trackId][handlingId];
      const fromV2 = v2.tracks?.[trackId]?.[handlingId];
      if (fromV2) foldLegacy(entry, fromV2);
      const fromV020 = handlingId === LEGACY_HANDLING_ID ? legacy.tracks?.[trackId] : null;
      if (fromV020) foldLegacy(entry, fromV020);
    }
  }
  return table;
}

// Non-Muscle vehicle tables. Pure. Never folds Muscle v2 or v0.2.0 legacy keys.
export function combineVehicleTables(store, vehicleIds = NON_MUSCLE_VEHICLE_IDS, trackIds = TRACK_IDS, handlingIds = HANDLING_IDS) {
  const vehicles = object(store.saved?.vehicles) ? store.saved.vehicles : {};
  const tables = {};
  for (const vehicleId of vehicleIds) {
    const bucket = object(vehicles[vehicleId]) ? vehicles[vehicleId] : {};
    tables[vehicleId] = tracksTableFrom(bucket.tracks, trackIds, handlingIds);
  }
  return tables;
}

function mergeTracks(targetTracks, table) {
  for (const [trackId, modes] of Object.entries(table)) {
    if (!object(targetTracks[trackId])) targetTracks[trackId] = {};
    const savedModes = targetTracks[trackId];
    for (const [id, entry] of Object.entries(modes)) {
      const kept = object(savedModes[id]) ? savedModes[id] : {};
      const scoring = object(kept.scoring) ? { ...kept.scoring } : {};
      for (const [version, scored] of Object.entries(entry.scoring)) {
        scoring[version] = { ...(object(scoring[version]) ? scoring[version] : {}), ...scored };
      }
      savedModes[id] = { ...kept, fastestLap: entry.fastestLap, scoring };
    }
  }
}

// Muscle serializer: schema 3, byte-for-byte compatible with v0.10.0.
export function serialize(store, table) {
  const out = store.status === 'ok' ? structuredClone(store.saved) : {};
  out.version = SCHEMA_VERSION;
  if (!object(out.tracks)) out.tracks = {};
  mergeTracks(out.tracks, table);
  return out;
}

// Non-Muscle serializer: updates only the written vehicle's track/mode entry, carrying over
// every other vehicle, unknown vehicle, track, mode, scoring version and field untouched.
export function serializeVehicleRecord(store, vehicleId, trackId, handlingId, entry) {
  const out = store.status === 'ok' ? structuredClone(store.saved) : {};
  out.version = VEHICLE_SCHEMA_VERSION;
  if (!object(out.vehicles)) out.vehicles = {};
  if (!object(out.vehicles[vehicleId])) out.vehicles[vehicleId] = {};
  const vBucket = out.vehicles[vehicleId];
  if (!object(vBucket.tracks)) vBucket.tracks = {};
  if (!object(vBucket.tracks[trackId])) vBucket.tracks[trackId] = {};
  const kept = object(vBucket.tracks[trackId][handlingId]) ? vBucket.tracks[trackId][handlingId] : {};
  const scoring = object(kept.scoring) ? { ...kept.scoring } : {};
  for (const [version, scored] of Object.entries(entry.scoring)) {
    if (version === LEGACY_SCORING_VERSION && scored.score === null && scored.bestCombo === null && !object(scoring[version])) continue;
    scoring[version] = { ...(object(scoring[version]) ? scoring[version] : {}), ...scored };
  }
  vBucket.tracks[trackId][handlingId] = { ...kept, fastestLap: entry.fastestLap, scoring };
  return out;
}

export function createRecords(storageProvider = () => globalThis.localStorage) {
  let table = combine(readStore(null), readV2(null), readLegacy(null));
  let vehicleTables = combineVehicleTables(readVehicleStore(null));
  let vehicleLoaded = false;
  let storage = null;
  let available = true;
  let vehicleAvailable = true;
  let readOnly = false;
  let vehicleReadOnly = false;
  let session = null;
  let newBests = flags();

  const readMuscle = () => ({
    store: readStore(storage.getItem(RECORDS_KEY)),
    v2: readV2(storage.getItem(V2_RECORDS_KEY)),
    legacy: readLegacy(storage.getItem(LEGACY_RECORDS_KEY)),
  });
  function applyMuscle({ store, v2, legacy }) {
    table = combine(store, v2, legacy);
    readOnly = store.status === 'unsupported';
    return store;
  }

  function loadVehicles() {
    if (!storage) {
      vehicleAvailable = false;
      return null;
    }
    try {
      const store = readVehicleStore(storage.getItem(VEHICLE_RECORDS_KEY));
      vehicleTables = combineVehicleTables(store);
      vehicleReadOnly = store.status === 'unsupported';
      vehicleLoaded = true;
      return store;
    } catch {
      vehicleAvailable = false;
      return null;
    }
  }

  function ensureVehiclesLoaded() {
    if (!vehicleLoaded && storage) loadVehicles();
  }

  try {
    storage = storageProvider();
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') throw new Error('No storage');
    applyMuscle(readMuscle());
  } catch { storage = null; available = false; vehicleAvailable = false; }

  // The value a record type is compared with: the shared lap, or this scoring version's own.
  const current = (entry, type) => (type === 'fastestLap' ? entry.fastestLap : entry.scoring[SCORING_VERSION][type]);

  function improveMuscle(values) {
    if (!storage) return;
    let snapshot;
    try { snapshot = readMuscle(); } catch { available = false; return; }
    const store = applyMuscle(snapshot);
    if (readOnly) return;
    const { trackId, handling } = session;
    const old = table[trackId][handling];
    const next = { fastestLap: old.fastestLap, scoring: { ...old.scoring, [SCORING_VERSION]: { ...old.scoring[SCORING_VERSION] } } };
    const improved = flags();
    for (const [type, value] of Object.entries(values)) {
      if (!improves(type, value, current(old, type))) continue;
      if (type === 'fastestLap') next.fastestLap = value;
      else next.scoring[SCORING_VERSION][type] = value;
      improved[type] = true;
    }
    if (!Object.values(improved).some(Boolean)) return;
    const candidate = { ...table, [trackId]: { ...table[trackId], [handling]: next } };
    try {
      storage.setItem(RECORDS_KEY, JSON.stringify(serialize(store, candidate)));
      table = candidate;
      available = true;
      for (const type of RECORD_TYPES) newBests[type] ||= improved[type];
    } catch { available = false; }
  }

  function improveVehicle(values) {
    if (!storage) return;
    const store = loadVehicles();
    if (!store || vehicleReadOnly) return;
    const { vehicleId, trackId, handling } = session;
    const vTable = vehicleTables[vehicleId];
    if (!vTable) return;
    const old = vTable[trackId][handling];
    const next = { fastestLap: old.fastestLap, scoring: { ...old.scoring, [SCORING_VERSION]: { ...old.scoring[SCORING_VERSION] } } };
    const improved = flags();
    for (const [type, value] of Object.entries(values)) {
      if (!improves(type, value, current(old, type))) continue;
      if (type === 'fastestLap') next.fastestLap = value;
      else next.scoring[SCORING_VERSION][type] = value;
      improved[type] = true;
    }
    if (!Object.values(improved).some(Boolean)) return;
    try {
      storage.setItem(VEHICLE_RECORDS_KEY, JSON.stringify(serializeVehicleRecord(store, vehicleId, trackId, handling, next)));
      vehicleTables = {
        ...vehicleTables,
        [vehicleId]: { ...vTable, [trackId]: { ...vTable[trackId], [handling]: next } },
      };
      vehicleAvailable = true;
      for (const type of RECORD_TYPES) newBests[type] ||= improved[type];
    } catch { vehicleAvailable = false; }
  }

  function improve(values) {
    if (session.vehicleId === DEFAULT_VEHICLE_ID) improveMuscle(values);
    else improveVehicle(values);
  }

  const known = (trackId, handlingId) => TRACK_IDS.includes(trackId) && HANDLING_IDS.includes(handlingId);

  return {
    get available() { return available; },
    get readOnly() { return readOnly; },
    availableFor(vehicleId = DEFAULT_VEHICLE_ID) {
      const vid = resolveStorageReadVehicleId(vehicleId);
      if (!vid) return false;
      if (vid === DEFAULT_VEHICLE_ID) return available;
      ensureVehiclesLoaded();
      return !!storage && vehicleAvailable;
    },
    readOnlyFor(vehicleId = DEFAULT_VEHICLE_ID) {
      const vid = resolveStorageReadVehicleId(vehicleId);
      if (!vid) return false;
      if (vid === DEFAULT_VEHICLE_ID) return readOnly;
      ensureVehiclesLoaded();
      return vehicleReadOnly;
    },
    // Re-read storage on demand (e.g. menu refresh when switching tracks/vehicles) without writing.
    refresh(vehicleId = DEFAULT_VEHICLE_ID) {
      const vid = resolveStorageReadVehicleId(vehicleId);
      if (!storage || !vid) return;
      if (vid === DEFAULT_VEHICLE_ID) {
        try { applyMuscle(readMuscle()); } catch { available = false; }
      } else {
        loadVehicles();
      }
    },
    // NEW BEST flags for the run just driven: score and combo against the current scoring
    // version's records only, the lap against the shared fastest lap.
    get newBests() { return { ...newBests }; },
    // The records a run competes with: the current scoring version's score and combo, and the
    // shared fastest lap, scoped to vehicleId (defaults to Muscle when omitted; unknown IDs return empty).
    forTrack(trackId, handlingId, vehicleId = DEFAULT_VEHICLE_ID) {
      const vid = resolveStorageReadVehicleId(vehicleId);
      if (!vid || !known(trackId, handlingId)) return emptyEntry();
      let entry;
      if (vid === DEFAULT_VEHICLE_ID) {
        entry = table[trackId][handlingId];
      } else {
        ensureVehiclesLoaded();
        entry = vehicleTables[vid]?.[trackId]?.[handlingId];
      }
      if (!entry) return emptyEntry();
      return { score: current(entry, 'score'), fastestLap: entry.fastestLap, bestCombo: current(entry, 'bestCombo') };
    },
    // The score and combo records kept from the earlier scoring rules (Muscle only). Read-only
    // history: no run can set or beat them, and new vehicles never inherit Muscle legacy records.
    legacyForTrack(trackId, handlingId, vehicleId = DEFAULT_VEHICLE_ID) {
      const vid = resolveStorageReadVehicleId(vehicleId);
      if (vid !== DEFAULT_VEHICLE_ID || !known(trackId, handlingId)) return emptyScored();
      return { ...table[trackId][handlingId].scoring[LEGACY_SCORING_VERSION] };
    },
    // Only a normal run on a known circuit in a known handling mode and valid vehicle can set a
    // record. The lesson and the practice pad never can. Unknown or retired vehicle IDs are
    // strictly rejected and never overwrite Muscle records.
    handle(event) {
      if (event.type === 'start') {
        const vehicleId = resolveEventWriteVehicleId(event);
        session = vehicleId && event.mode === 'normal' && known(event.trackId, event.handling)
          ? { vehicleId, trackId: event.trackId, handling: event.handling, runId: event.runId } : null;
        newBests = flags();
        return;
      }
      if (event.type === 'abandon') { session = null; newBests = flags(); return; }
      if (!session || event.runId !== session.runId || event.trackId !== session.trackId
        || event.handling !== session.handling || !matchesEventVehicleId(event, session.vehicleId)) return;
      if (event.type === 'lap' && event.valid === true) improve({ fastestLap: event.time });
      if (event.type === 'finish') {
        if (event.completed === 3) improve({ score: event.score, bestCombo: event.bestCombo });
        session = null; // finish is settled only once
      }
    },
  };
}
