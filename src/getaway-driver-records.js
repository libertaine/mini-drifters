// Browser-local completion counts for Getaway Driver: how many times this device has reached the
// safehouse each way (a Ghost run, Low profile, Lost them), per vehicle, environment and handling
// mode. Kept apart from all other records under dedicated keys.
//
// Storage (Approach A — backward-compatible extension, v0.11.0 R3):
//   - Muscle ('muscle'): DRIVER_RECORDS_KEY = 'mini-drifters-getaway-driver-v1', schema 1,
//     BYTE-FOR-BYTE UNCHANGED from v0.10.0:
//       { version: 1, environments: { <variant>: { <handlingId>: { <outcomeId>: count } } } }
//   - Roadster, Street, Sport: VEHICLE_DRIVER_RECORDS_KEY = 'mini-drifters-vehicle-getaway-driver-v1',
//     schema 1, read lazily on first non-Muscle query/write:
//       { version: 1, vehicles: { <vehicleId>: { environments: { <variant>: { <handlingId>: { <outcomeId>: count } } } } } }
import { HANDLING_IDS } from './handling.js';
import { DRIVER_OUTCOMES, GETAWAY_DRIVER } from './getaway-driver.js';
import { DEFAULT_VEHICLE_ID } from './vehicles.js';
import {
  resolveStorageReadVehicleId,
  resolveEventWriteVehicleId,
  matchesEventVehicleId,
} from './session-config.js';

export const DRIVER_RECORDS_KEY = 'mini-drifters-getaway-driver-v1';
export const DRIVER_SCHEMA_VERSION = 1;
export const VEHICLE_DRIVER_RECORDS_KEY = 'mini-drifters-vehicle-getaway-driver-v1';
export const VEHICLE_DRIVER_SCHEMA_VERSION = 1;
export const MAX_COUNT = 1_000_000_000;

const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const validCount = (v) => Number.isSafeInteger(v) && v >= 0 && v <= MAX_COUNT;
const OUTCOME_IDS = DRIVER_OUTCOMES.map((o) => o.id);
const idOf = (outcome) => DRIVER_OUTCOMES.find((o) => o.outcome === outcome)?.id ?? null;

// challengeId -> variant, for every environment of the mission.
export function driverIndex(mission = GETAWAY_DRIVER) {
  return new Map(mission.environments.map((def) => [def.id, def.variant]));
}

// Muscle store: 'empty' | 'ok' | 'corrupt' | 'unsupported'.
export function readDriverStore(raw) {
  if (raw === null || raw === undefined) return { status: 'empty', saved: null };
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return { status: 'corrupt', saved: null }; }
  if (!object(parsed)) return { status: 'corrupt', saved: null };
  if (parsed.version === DRIVER_SCHEMA_VERSION) return { status: 'ok', saved: parsed };
  if (Number.isSafeInteger(parsed.version) && parsed.version > DRIVER_SCHEMA_VERSION) return { status: 'unsupported', saved: null };
  return { status: 'corrupt', saved: null };
}

// Non-Muscle vehicle Getaway Driver store: 'empty' | 'ok' | 'corrupt' | 'unsupported'.
export function readVehicleDriverStore(raw) {
  if (raw === null || raw === undefined) return { status: 'empty', saved: null };
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return { status: 'corrupt', saved: null }; }
  if (!object(parsed)) return { status: 'corrupt', saved: null };
  if (parsed.version === VEHICLE_DRIVER_SCHEMA_VERSION) return { status: 'ok', saved: parsed };
  if (Number.isSafeInteger(parsed.version) && parsed.version > VEHICLE_DRIVER_SCHEMA_VERSION) return { status: 'unsupported', saved: null };
  return { status: 'corrupt', saved: null };
}

function countsFromNode(node) {
  return Object.fromEntries(OUTCOME_IDS.map((id) => [id, object(node) && validCount(node[id]) ? node[id] : 0]));
}

// Muscle counts for one environment and mode. Pure.
export function savedCounts(store, variant, handlingId) {
  return countsFromNode(store.saved?.environments?.[variant]?.[handlingId]);
}

// Non-Muscle counts for one vehicle, environment and mode. Pure.
export function savedVehicleCounts(store, vehicleId, variant, handlingId) {
  return countsFromNode(store.saved?.vehicles?.[vehicleId]?.environments?.[variant]?.[handlingId]);
}

// Muscle serializer: schema 1, byte-for-byte compatible with v0.10.0.
export function serializeDriver(store, variant, handlingId, outcomeId) {
  const out = store.status === 'ok' ? structuredClone(store.saved) : {};
  out.version = DRIVER_SCHEMA_VERSION;
  let node = out;
  for (const step of ['environments', variant, handlingId]) {
    if (!object(node[step])) node[step] = {};
    node = node[step];
  }
  node[outcomeId] = Math.min(MAX_COUNT, (validCount(node[outcomeId]) ? node[outcomeId] : 0) + 1);
  return out;
}

// Non-Muscle serializer: updates only the target vehicle/environment/mode/outcome count.
export function serializeVehicleDriver(store, vehicleId, variant, handlingId, outcomeId) {
  const out = store.status === 'ok' ? structuredClone(store.saved) : {};
  out.version = VEHICLE_DRIVER_SCHEMA_VERSION;
  let node = out;
  for (const step of ['vehicles', vehicleId, 'environments', variant, handlingId]) {
    if (!object(node[step])) node[step] = {};
    node = node[step];
  }
  node[outcomeId] = Math.min(MAX_COUNT, (validCount(node[outcomeId]) ? node[outcomeId] : 0) + 1);
  return out;
}

export function createDriverRecords(storageProvider = () => globalThis.localStorage, mission = GETAWAY_DRIVER) {
  const index = driverIndex(mission);
  let store = readDriverStore(null);
  let vehicleStore = readVehicleDriverStore(null);
  let vehicleLoaded = false;
  let storage = null;
  let available = true;
  let vehicleAvailable = true;
  let readOnly = false;
  let vehicleReadOnly = false;
  let session = null;
  let counted = null;

  function loadMuscle() {
    store = readDriverStore(storage.getItem(DRIVER_RECORDS_KEY));
    readOnly = store.status === 'unsupported';
    return store;
  }

  function loadVehicles() {
    if (!storage) {
      vehicleAvailable = false;
      return null;
    }
    try {
      vehicleStore = readVehicleDriverStore(storage.getItem(VEHICLE_DRIVER_RECORDS_KEY));
      vehicleReadOnly = vehicleStore.status === 'unsupported';
      vehicleLoaded = true;
      return vehicleStore;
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

  const known = (challengeId, handlingId) => index.has(challengeId) && HANDLING_IDS.includes(handlingId);

  function countMuscle(challengeId, handlingId, outcomeId) {
    if (!storage) return;
    try { loadMuscle(); } catch { available = false; return; }
    if (readOnly) return;
    const next = serializeDriver(store, index.get(challengeId), handlingId, outcomeId);
    try {
      storage.setItem(DRIVER_RECORDS_KEY, JSON.stringify(next));
      store = { status: 'ok', saved: next };
      available = true;
      counted = outcomeId;
    } catch { available = false; }
  }

  function countVehicle(vehicleId, challengeId, handlingId, outcomeId) {
    if (!storage) return;
    if (!loadVehicles() || vehicleReadOnly) return;
    const next = serializeVehicleDriver(vehicleStore, vehicleId, index.get(challengeId), handlingId, outcomeId);
    try {
      storage.setItem(VEHICLE_DRIVER_RECORDS_KEY, JSON.stringify(next));
      vehicleStore = { status: 'ok', saved: next };
      vehicleAvailable = true;
      counted = outcomeId;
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
    get counted() { return counted; },
    has(challengeId) { return index.has(challengeId); },
    // No personal bests: the shared challenge sheet asks every keeper for one.
    bestFor() { return null; },
    countsFor(challengeId, handlingId, vehicleId = DEFAULT_VEHICLE_ID) {
      const vid = resolveStorageReadVehicleId(vehicleId);
      if (!vid || !known(challengeId, handlingId)) return countsFromNode(null);
      if (vid === DEFAULT_VEHICLE_ID) {
        return !readOnly ? savedCounts(store, index.get(challengeId), handlingId) : countsFromNode(null);
      }
      ensureVehiclesLoaded();
      return !vehicleReadOnly ? savedVehicleCounts(vehicleStore, vid, index.get(challengeId), handlingId) : countsFromNode(null);
    },
    handle(event, outcome = null) {
      if (event.type === 'start') {
        const vehicleId = resolveEventWriteVehicleId(event);
        session = vehicleId && event.mode === 'gymkhana' && known(event.challengeId, event.handling)
          ? { vehicleId, challengeId: event.challengeId, handling: event.handling, runId: event.runId } : null;
        counted = null;
        return;
      }
      if (event.type === 'abandon') { session = null; counted = null; return; }
      if (event.type !== 'challenge' || !session) return;
      if (event.runId !== session.runId || event.challengeId !== session.challengeId
        || event.handling !== session.handling || !matchesEventVehicleId(event, session.vehicleId)) return;
      const id = idOf(outcome);
      if (event.completed === true && id) {
        if (session.vehicleId === DEFAULT_VEHICLE_ID) countMuscle(session.challengeId, session.handling, id);
        else countVehicle(session.vehicleId, session.challengeId, session.handling, id);
      }
      session = null;
    },
  };
}
