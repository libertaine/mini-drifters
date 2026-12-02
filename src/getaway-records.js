// Browser-local personal bests for Getaway missions (Get the Footage). Kept apart from circuit
// records (records.js), Gymkhana records (gymkhana-records.js), Getaway Driver counts
// (getaway-driver-records.js) and saved reference ghosts (ghost-store.js).
//
// A record's identity is vehicle + mission + environment + handling mode + rules, all stable ids.
// Medals are never stored: they are derived dynamically from the saved best Showmanship score.
//
// Storage (Approach A — backward-compatible extension, v0.11.0 R3):
//   - Muscle ('muscle'): GETAWAY_RECORDS_KEY = 'mini-drifters-getaway-v1', schema 1, BYTE-FOR-BYTE
//     UNCHANGED from v0.10.0:
//       { version: 1, missions: { <missionId>: { <environmentId>: { <handlingId>: { <rulesId>: { best } } } } } }
//   - Roadster, Street, Sport: VEHICLE_GETAWAY_RECORDS_KEY = 'mini-drifters-vehicle-getaway-v1',
//     schema 1, read lazily on first non-Muscle query/write:
//       { version: 1, vehicles: { <vehicleId>: { missions: { <missionId>: { <environmentId>: { <handlingId>: { <rulesId>: { best } } } } } } } }
import { HANDLING_IDS } from './handling.js';
import { MEDALS } from './medals.js';
import { recordRules } from './gymkhana-records.js';
import { GETAWAY_MISSIONS } from './getaway-missions.js';
import { DEFAULT_VEHICLE_ID } from './vehicles.js';
import {
  NON_MUSCLE_VEHICLE_IDS,
  resolveStorageReadVehicleId,
  resolveEventWriteVehicleId,
  matchesEventVehicleId,
} from './session-config.js';

export const GETAWAY_RECORDS_KEY = 'mini-drifters-getaway-v1';
export const GETAWAY_SCHEMA_VERSION = 1;
export const VEHICLE_GETAWAY_RECORDS_KEY = 'mini-drifters-vehicle-getaway-v1';
export const VEHICLE_GETAWAY_SCHEMA_VERSION = 1;
// No run can score near this: 120 s of full-angle, full-speed drift at the top ×3 multiplier is
// about 50,400, and every breakable in a city adds at most 550 (unit test). Anything above it is
// damaged data, never a record.
export const MAX_SHOWMANSHIP = 1_000_000;

const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const validShowmanship = (v) => Number.isSafeInteger(v) && v >= 0 && v <= MAX_SHOWMANSHIP;

// The medal a Showmanship score earns in an environment, handling mode and vehicle, from the
// environment's accepted targets: 'gold' | 'silver' | 'bronze', or null for no score.
// Omitted vehicleId defaults to 'muscle'; unknown/retired IDs return null (never fall back to Muscle).
export function getawayMedal(def, handlingId, value, vehicleId = DEFAULT_VEHICLE_ID) {
  const vid = resolveStorageReadVehicleId(vehicleId);
  if (!vid) return null;
  const targets = vid === DEFAULT_VEHICLE_ID
    ? (def?.medalTargets?.[handlingId] ?? null)
    : (def?.vehicleMedalTargets?.[vid]?.[handlingId] ?? null);
  if (!targets || !Number.isFinite(value) || value < 0) return null;
  return MEDALS.find((medal) => Math.round(value) >= targets[medal]) ?? null;
}

// challengeId -> { missionId, environmentId, rules } for every environment of every mission.
export function getawayIndex(missions = GETAWAY_MISSIONS) {
  const index = new Map();
  const dupes = new Set();
  for (const mission of missions) {
    for (const def of mission.environments) {
      if (index.has(def.id)) dupes.add(def.id);
      index.set(def.id, Object.freeze({ missionId: mission.id, environmentId: def.variant, rules: recordRules(def), def }));
    }
  }
  for (const id of dupes) index.delete(id);
  return index;
}

// Muscle store: 'empty' | 'ok' | 'corrupt' | 'unsupported'.
export function readGetawayStore(raw) {
  if (raw === null || raw === undefined) return { status: 'empty', saved: null };
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return { status: 'corrupt', saved: null }; }
  if (!object(parsed)) return { status: 'corrupt', saved: null };
  if (parsed.version === GETAWAY_SCHEMA_VERSION) return { status: 'ok', saved: parsed };
  if (Number.isSafeInteger(parsed.version) && parsed.version > GETAWAY_SCHEMA_VERSION) return { status: 'unsupported', saved: null };
  return { status: 'corrupt', saved: null };
}

// Non-Muscle vehicle Getaway store: 'empty' | 'ok' | 'corrupt' | 'unsupported'.
export function readVehicleGetawayStore(raw) {
  if (raw === null || raw === undefined) return { status: 'empty', saved: null };
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return { status: 'corrupt', saved: null }; }
  if (!object(parsed)) return { status: 'corrupt', saved: null };
  if (parsed.version === VEHICLE_GETAWAY_SCHEMA_VERSION) return { status: 'ok', saved: parsed };
  if (Number.isSafeInteger(parsed.version) && parsed.version > VEHICLE_GETAWAY_SCHEMA_VERSION) return { status: 'unsupported', saved: null };
  return { status: 'corrupt', saved: null };
}

const tableKey = (challengeId, handlingId) => `${challengeId}|${handlingId}`;

function savedBestFromMissions(missionsNode, entry, handlingId) {
  let node = missionsNode;
  for (const step of [entry.missionId, entry.environmentId, handlingId, entry.rules]) {
    if (!object(node)) return null;
    node = node[step];
  }
  const best = object(node) ? node.best : null;
  return validShowmanship(best) ? best : null;
}

function tableFromMissions(missionsNode, index) {
  const table = new Map();
  for (const [challengeId, entry] of index) {
    for (const handlingId of HANDLING_IDS) table.set(tableKey(challengeId, handlingId), savedBestFromMissions(missionsNode, entry, handlingId));
  }
  return table;
}

// Muscle table['<challengeId>|<handlingId>'] = the current best, or null. Pure.
export function getawayTable(store, index = getawayIndex()) {
  return tableFromMissions(store.saved?.missions, index);
}

// Non-Muscle vehicle tables[vehicleId] -> Map('<challengeId>|<handlingId>', best|null). Pure.
export function vehicleGetawayTables(store, index = getawayIndex(), vehicleIds = NON_MUSCLE_VEHICLE_IDS) {
  const vehicles = object(store.saved?.vehicles) ? store.saved.vehicles : {};
  const tables = {};
  for (const vid of vehicleIds) {
    tables[vid] = tableFromMissions(object(vehicles[vid]) ? vehicles[vid].missions : null, index);
  }
  return tables;
}

// Muscle serializer: schema 1, byte-for-byte compatible with v0.10.0.
export function serializeGetaway(store, entry, handlingId, best) {
  const out = store.status === 'ok' ? structuredClone(store.saved) : {};
  out.version = GETAWAY_SCHEMA_VERSION;
  if (!object(out.missions)) out.missions = {};
  let node = out.missions;
  for (const step of [entry.missionId, entry.environmentId, handlingId]) {
    if (!object(node[step])) node[step] = {};
    node = node[step];
  }
  node[entry.rules] = { ...(object(node[entry.rules]) ? node[entry.rules] : {}), best };
  return out;
}

// Non-Muscle serializer: updates only the target vehicle/mission/environment/mode/rules entry.
export function serializeVehicleGetaway(store, vehicleId, entry, handlingId, best) {
  const out = store.status === 'ok' ? structuredClone(store.saved) : {};
  out.version = VEHICLE_GETAWAY_SCHEMA_VERSION;
  if (!object(out.vehicles)) out.vehicles = {};
  if (!object(out.vehicles[vehicleId])) out.vehicles[vehicleId] = {};
  const bucket = out.vehicles[vehicleId];
  if (!object(bucket.missions)) bucket.missions = {};
  let node = bucket.missions;
  for (const step of [entry.missionId, entry.environmentId, handlingId]) {
    if (!object(node[step])) node[step] = {};
    node = node[step];
  }
  node[entry.rules] = { ...(object(node[entry.rules]) ? node[entry.rules] : {}), best };
  return out;
}

export function createGetawayRecords(storageProvider = () => globalThis.localStorage, missions = GETAWAY_MISSIONS) {
  const index = getawayIndex(missions);
  let table = getawayTable(readGetawayStore(null), index);
  let vehicleTables = vehicleGetawayTables(readVehicleGetawayStore(null), index);
  let vehicleLoaded = false;
  let storage = null;
  let available = true;
  let vehicleAvailable = true;
  let readOnly = false;
  let vehicleReadOnly = false;
  let session = null;
  let newBest = false;
  let previousBest = null;

  function loadMuscle() {
    const store = readGetawayStore(storage.getItem(GETAWAY_RECORDS_KEY));
    table = getawayTable(store, index);
    readOnly = store.status === 'unsupported';
    return store;
  }

  function loadVehicles() {
    if (!storage) {
      vehicleAvailable = false;
      return null;
    }
    try {
      const store = readVehicleGetawayStore(storage.getItem(VEHICLE_GETAWAY_RECORDS_KEY));
      vehicleTables = vehicleGetawayTables(store, index);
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

  const known = (challengeId, handlingId) => index.has(challengeId) && HANDLING_IDS.includes(handlingId);

  function improveMuscle(challengeId, handlingId, value) {
    if (!storage || !validShowmanship(value)) return;
    let store;
    try { store = loadMuscle(); } catch { available = false; return; }
    if (readOnly) return;
    const key = tableKey(challengeId, handlingId);
    const before = table.get(key);
    if (before !== null && value <= before) return;
    try {
      storage.setItem(GETAWAY_RECORDS_KEY, JSON.stringify(serializeGetaway(store, index.get(challengeId), handlingId, value)));
      table = new Map(table).set(key, value);
      available = true;
      newBest = true;
      previousBest = before;
    } catch { available = false; }
  }

  function improveVehicle(vehicleId, challengeId, handlingId, value) {
    if (!storage || !validShowmanship(value)) return;
    const store = loadVehicles();
    if (!store || vehicleReadOnly) return;
    const vTable = vehicleTables[vehicleId];
    if (!vTable) return;
    const key = tableKey(challengeId, handlingId);
    const before = vTable.get(key);
    if (before !== null && value <= before) return;
    try {
      storage.setItem(VEHICLE_GETAWAY_RECORDS_KEY, JSON.stringify(serializeVehicleGetaway(store, vehicleId, index.get(challengeId), handlingId, value)));
      vehicleTables = { ...vehicleTables, [vehicleId]: new Map(vTable).set(key, value) };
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
    has(challengeId) { return index.has(challengeId); },
    bestFor(challengeId, handlingId, vehicleId = DEFAULT_VEHICLE_ID) {
      const vid = resolveStorageReadVehicleId(vehicleId);
      if (!vid || !known(challengeId, handlingId)) return null;
      if (vid === DEFAULT_VEHICLE_ID) return table.get(tableKey(challengeId, handlingId));
      ensureVehiclesLoaded();
      return vehicleTables[vid]?.get(tableKey(challengeId, handlingId)) ?? null;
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
        if (session.vehicleId === DEFAULT_VEHICLE_ID) improveMuscle(session.challengeId, session.handling, event.value);
        else improveVehicle(session.vehicleId, session.challengeId, session.handling, event.value);
      }
      session = null;
    },
  };
}
