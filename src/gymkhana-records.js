// Browser-local personal bests for the gymkhana challenges. Kept apart from circuit records
// (records.js), Getaway records (getaway-records.js) and saved ghosts (ghost-store.js).
//
// A record's identity is vehicle + challenge + handling mode + rules:
//   time challenges   the best (lowest) total time in seconds, penalties included, filed under
//                     the challenge's own rules id (`rules` in gymkhana.js).
//   score challenges  the best (highest) score, filed under the challenge's rules id AND the
//                     scoring version it was earned under (SCORING_VERSION in scoring.js).
//
// Medals are NEVER stored here: they are derived on display from the raw saved best, so R4 can
// calibrate vehicle-specific medal thresholds without migrating or invalidating R3 raw records.
//
// Storage (Approach A — backward-compatible extension, v0.11.0 R3):
//   - Muscle ('muscle'): GYMKHANA_RECORDS_KEY = 'mini-drifters-gymkhana-v1', schema 1, BYTE-FOR-
//     BYTE UNCHANGED from v0.10.0:
//       { version: 1, challenges: { <challengeId>: { <handlingId>: { <rulesId>: { best } } } } }
//   - Roadster, Street, Sport: VEHICLE_GYMKHANA_RECORDS_KEY = 'mini-drifters-vehicle-gymkhana-v1',
//     schema 1, read lazily on first non-Muscle query/write:
//       { version: 1, vehicles: { <vehicleId>: { challenges: { <challengeId>: { <handlingId>: { <rulesId>: { best } } } } } } }
import { HANDLING_IDS } from './handling.js';
import { SCORING_VERSION } from './scoring.js';
import { GYMKHANA_CHALLENGES, challengeById } from './gymkhana.js';
import { DEFAULT_VEHICLE_ID } from './vehicles.js';
import {
  NON_MUSCLE_VEHICLE_IDS,
  resolveStorageReadVehicleId,
  resolveEventWriteVehicleId,
  matchesEventVehicleId,
} from './session-config.js';

export const GYMKHANA_RECORDS_KEY = 'mini-drifters-gymkhana-v1';
export const GYMKHANA_SCHEMA_VERSION = 1;
export const VEHICLE_GYMKHANA_RECORDS_KEY = 'mini-drifters-vehicle-gymkhana-v1';
export const VEHICLE_GYMKHANA_SCHEMA_VERSION = 1;

const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const seconds = (v) => Number.isFinite(v) && v > 0 && v <= Number.MAX_SAFE_INTEGER;
const points = (v) => Number.isSafeInteger(v) && v >= 0;
const valid = (def, v) => (def.kind === 'time' ? seconds(v) : points(v));
const improves = (def, value, old) => valid(def, value) && (old === null || (def.kind === 'time' ? value < old : value > old));

// The partition a challenge's current record is filed under.
export function recordRules(def) {
  return def.kind === 'score' ? `${def.rules}+${SCORING_VERSION}` : def.rules;
}

// Muscle store: 'empty' | 'ok' | 'corrupt' | 'unsupported'.
export function readGymkhanaStore(raw) {
  if (raw === null || raw === undefined) return { status: 'empty', saved: null };
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return { status: 'corrupt', saved: null }; }
  if (!object(parsed)) return { status: 'corrupt', saved: null };
  if (parsed.version === GYMKHANA_SCHEMA_VERSION) return { status: 'ok', saved: parsed };
  if (Number.isSafeInteger(parsed.version) && parsed.version > GYMKHANA_SCHEMA_VERSION) return { status: 'unsupported', saved: null };
  return { status: 'corrupt', saved: null };
}

// Non-Muscle vehicle Gymkhana store: 'empty' | 'ok' | 'corrupt' | 'unsupported'.
export function readVehicleGymkhanaStore(raw) {
  if (raw === null || raw === undefined) return { status: 'empty', saved: null };
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return { status: 'corrupt', saved: null }; }
  if (!object(parsed)) return { status: 'corrupt', saved: null };
  if (parsed.version === VEHICLE_GYMKHANA_SCHEMA_VERSION) return { status: 'ok', saved: parsed };
  if (Number.isSafeInteger(parsed.version) && parsed.version > VEHICLE_GYMKHANA_SCHEMA_VERSION) return { status: 'unsupported', saved: null };
  return { status: 'corrupt', saved: null };
}

function tableFromChallenges(savedChallenges) {
  const saved = object(savedChallenges) ? savedChallenges : {};
  const table = {};
  for (const def of GYMKHANA_CHALLENGES) {
    const modes = object(saved[def.id]) ? saved[def.id] : {};
    table[def.id] = {};
    for (const handlingId of HANDLING_IDS) {
      const best = object(modes[handlingId]) && object(modes[handlingId][recordRules(def)]) ? modes[handlingId][recordRules(def)].best : null;
      table[def.id][handlingId] = valid(def, best) ? best : null;
    }
  }
  return table;
}

// Muscle table[challengeId][handlingId] = the current best, or null. Pure.
export function gymkhanaTable(store) {
  return tableFromChallenges(store.saved?.challenges);
}

// Non-Muscle vehicle tables[vehicleId][challengeId][handlingId] = the current best, or null. Pure.
export function vehicleGymkhanaTables(store, vehicleIds = NON_MUSCLE_VEHICLE_IDS) {
  const vehicles = object(store.saved?.vehicles) ? store.saved.vehicles : {};
  const tables = {};
  for (const vid of vehicleIds) {
    tables[vid] = tableFromChallenges(object(vehicles[vid]) ? vehicles[vid].challenges : null);
  }
  return tables;
}

// Muscle serializer: schema 1, byte-for-byte compatible with v0.10.0.
export function serializeGymkhana(store, def, handlingId, best) {
  const out = store.status === 'ok' ? structuredClone(store.saved) : {};
  out.version = GYMKHANA_SCHEMA_VERSION;
  if (!object(out.challenges)) out.challenges = {};
  if (!object(out.challenges[def.id])) out.challenges[def.id] = {};
  const modes = out.challenges[def.id];
  if (!object(modes[handlingId])) modes[handlingId] = {};
  const rules = recordRules(def);
  modes[handlingId][rules] = { ...(object(modes[handlingId][rules]) ? modes[handlingId][rules] : {}), best };
  return out;
}

// Non-Muscle serializer: updates only the target vehicle/challenge/mode/rules entry.
export function serializeVehicleGymkhana(store, vehicleId, def, handlingId, best) {
  const out = store.status === 'ok' ? structuredClone(store.saved) : {};
  out.version = VEHICLE_GYMKHANA_SCHEMA_VERSION;
  if (!object(out.vehicles)) out.vehicles = {};
  if (!object(out.vehicles[vehicleId])) out.vehicles[vehicleId] = {};
  const bucket = out.vehicles[vehicleId];
  if (!object(bucket.challenges)) bucket.challenges = {};
  if (!object(bucket.challenges[def.id])) bucket.challenges[def.id] = {};
  const modes = bucket.challenges[def.id];
  if (!object(modes[handlingId])) modes[handlingId] = {};
  const rules = recordRules(def);
  modes[handlingId][rules] = { ...(object(modes[handlingId][rules]) ? modes[handlingId][rules] : {}), best };
  return out;
}

export function createGymkhanaRecords(storageProvider = () => globalThis.localStorage) {
  let table = gymkhanaTable(readGymkhanaStore(null));
  let vehicleTables = vehicleGymkhanaTables(readVehicleGymkhanaStore(null));
  let vehicleLoaded = false;
  let storage = null;
  let available = true;
  let vehicleAvailable = true;
  let readOnly = false;
  let vehicleReadOnly = false;
  let session = null;
  let newBest = false;
  let previousBest = null; // what a NEW BEST replaced: the saved best just before the write

  function loadMuscle() {
    const store = readGymkhanaStore(storage.getItem(GYMKHANA_RECORDS_KEY));
    table = gymkhanaTable(store);
    readOnly = store.status === 'unsupported';
    return store;
  }

  function loadVehicles() {
    if (!storage) {
      vehicleAvailable = false;
      return null;
    }
    try {
      const store = readVehicleGymkhanaStore(storage.getItem(VEHICLE_GYMKHANA_RECORDS_KEY));
      vehicleTables = vehicleGymkhanaTables(store);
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
    loadMuscle();
  } catch { storage = null; available = false; vehicleAvailable = false; }

  const known = (challengeId, handlingId) => !!challengeById(challengeId) && HANDLING_IDS.includes(handlingId);

  function improveMuscle(def, handlingId, value) {
    if (!storage) return;
    let store;
    try { store = loadMuscle(); } catch { available = false; return; }
    if (readOnly) return;
    const before = table[def.id][handlingId];
    if (!improves(def, value, before)) return;
    try {
      storage.setItem(GYMKHANA_RECORDS_KEY, JSON.stringify(serializeGymkhana(store, def, handlingId, value)));
      table = { ...table, [def.id]: { ...table[def.id], [handlingId]: value } };
      available = true;
      newBest = true;
      previousBest = before;
    } catch { available = false; }
  }

  function improveVehicle(vehicleId, def, handlingId, value) {
    if (!storage) return;
    const store = loadVehicles();
    if (!store || vehicleReadOnly) return;
    const vTable = vehicleTables[vehicleId];
    if (!vTable) return;
    const before = vTable[def.id][handlingId];
    if (!improves(def, value, before)) return;
    try {
      storage.setItem(VEHICLE_GYMKHANA_RECORDS_KEY, JSON.stringify(serializeVehicleGymkhana(store, vehicleId, def, handlingId, value)));
      vehicleTables = {
        ...vehicleTables,
        [vehicleId]: { ...vTable, [def.id]: { ...vTable[def.id], [handlingId]: value } },
      };
      vehicleAvailable = true;
      newBest = true;
      previousBest = before;
    } catch { vehicleAvailable = false; }
  }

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
    refresh(vehicleId = DEFAULT_VEHICLE_ID) {
      const vid = resolveStorageReadVehicleId(vehicleId);
      if (!storage || !vid) return;
      if (vid === DEFAULT_VEHICLE_ID) {
        try { loadMuscle(); } catch { available = false; }
      } else {
        loadVehicles();
      }
    },
    get newBest() { return newBest; },
    get previousBest() { return newBest ? previousBest : null; },
    bestFor(challengeId, handlingId, vehicleId = DEFAULT_VEHICLE_ID) {
      const vid = resolveStorageReadVehicleId(vehicleId);
      if (!vid || !known(challengeId, handlingId)) return null;
      if (vid === DEFAULT_VEHICLE_ID) return table[challengeId][handlingId];
      ensureVehiclesLoaded();
      return vehicleTables[vid]?.[challengeId]?.[handlingId] ?? null;
    },
    handle(event) {
      if (event.type === 'start') {
        const vehicleId = resolveEventWriteVehicleId(event);
        session = vehicleId && event.mode === 'gymkhana' && known(event.challengeId, event.handling)
          ? { vehicleId, challengeId: event.challengeId, handling: event.handling, runId: event.runId } : null;
        newBest = false;
        return;
      }
      if (event.type === 'abandon') { session = null; newBest = false; return; }
      if (event.type !== 'challenge' || !session) return;
      if (event.runId !== session.runId || event.challengeId !== session.challengeId
        || event.handling !== session.handling || !matchesEventVehicleId(event, session.vehicleId)) return;
      if (event.completed === true) {
        const def = challengeById(session.challengeId);
        if (session.vehicleId === DEFAULT_VEHICLE_ID) improveMuscle(def, session.handling, event.value);
        else improveVehicle(session.vehicleId, def, session.handling, event.value);
      }
      session = null;
    },
  };
}
