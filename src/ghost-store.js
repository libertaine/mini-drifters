// The saved reference ghost: one recorded flying lap per vehicle, circuit and handling mode,
// kept in the browser between visits. This file is the encoding, the validator and the storage.
// Which laps are offered, and when, is reference-ghost.js. Nothing in the simulation reads either.
//
// A saved lap is a picture of a lap, like the previous-lap ghost (ghost.js): poses, not inputs.
// It proves nothing about how the lap was driven, and the checksum below only catches accidental
// damage. Anyone can write a valid-looking entry by hand.
//
// Storage (Approach A — per-vehicle partitioned keys, v0.11.0 R3):
//   - Muscle ('muscle'): GHOST_STORE_KEY = 'mini-drifters-ghosts-v1', BYTE-FOR-BYTE UNCHANGED
//     from v0.10.0 (store version 1, ENTRY_FORMAT 1, GHOST_COMPATIBILITY 1 / v0.6.0 baseline):
//       { version: 1, ghosts: { <trackId>: { <handlingId>: <v1 entry> } } }
//   - Roadster, Street, Sport ('roadster' | 'street' | 'sport'): dedicated per-vehicle keys
//     'mini-drifters-ghosts-<vehicleId>-v1' (store version 1, VEHICLE_ENTRY_FORMAT 2,
//     VEHICLE_GHOST_COMPATIBILITY 1 / v0.11.0 baseline):
//       { version: 1, ghosts: { <trackId>: { <handlingId>: <v2 entry> } } }
//
// Partitioning by vehicle key keeps each key bounded to 14 slots (identical to v0.10.0), avoids
// rewriting unrelated vehicles on every flying lap, eliminates cross-vehicle multi-tab contention,
// preserves 100% of existing valid Muscle ghosts without invalidation, and isolates quota or
// corruption failures to the single affected vehicle key.
//
// Rules: nothing is written on load or on reading; a write happens only when a better flying lap
// is offered, after re-reading that vehicle's key, and keeps every other track, mode and field it
// finds; a write is only reported as saved when setItem returned; a later store version (version
// above 1) is never written; and an entry from a later compatibility version is never replaced.
// Unknown or retired vehicle IDs never read from or overwrite Muscle ghosts.
import { createGhost, GHOST_FORMAT, SAMPLE_EVERY } from './ghost.js';
import { TRACKS, trackById } from './track.js';
import { handlingById } from './handling.js';
import { TUNING } from './tuning.js';
import { DEFAULT_VEHICLE_ID, isValidVehicleId, resolveVehicleTuning, vehicleById } from './vehicles.js';

export const GHOST_STORE_KEY = 'mini-drifters-ghosts-v1';
export const VEHICLE_GHOST_STORE_KEYS = Object.freeze({
  muscle: GHOST_STORE_KEY,
  roadster: 'mini-drifters-ghosts-roadster-v1',
  street: 'mini-drifters-ghosts-street-v1',
  sport: 'mini-drifters-ghosts-sport-v1',
});
export const GHOST_STORE_VERSION = 1;
export const ENTRY_FORMAT = 1;
export const VEHICLE_ENTRY_FORMAT = 2;

// Partitioned compatibility versions:
//   1. Legacy Muscle contract (GHOST_COMPATIBILITY = 1, baseline v0.6.0): unchanged across
//      v0.6.0-v0.11.0 because Muscle physics, circle collision, tuning, circuits and lap timing
//      remain bit-for-bit identical. Preserves all valid existing Muscle ghosts without global
//      invalidation. Pinned by test/ghost-store.test.mjs.
//   2. Vehicle-aware contract (VEHICLE_GHOST_COMPATIBILITY = 1, baseline v0.11.0): covers
//      Roadster, Street and Sport vehicle definitions, capsule collision physics, handling modes,
//      accepted Sport Power S2 spinout policy, circuits and lap timing. Pinned independently in
//      test/support/ghost-compatibility.mjs & test/persistence-r3.test.mjs.
export const GHOST_COMPATIBILITY = 1;
export const GHOST_COMPATIBILITY_BASELINE = 'v0.6.0';
export const VEHICLE_GHOST_COMPATIBILITY = 1;
export const VEHICLE_GHOST_COMPATIBILITY_BASELINE = 'v0.11.0';
export const STANDARD_SPINOUT_POLICY = 'standard';

export function ghostStoreKeyFor(vehicleId = DEFAULT_VEHICLE_ID) {
  if (vehicleId === undefined) return GHOST_STORE_KEY;
  return typeof vehicleId === 'string' && Object.hasOwn(VEHICLE_GHOST_STORE_KEYS, vehicleId)
    ? VEHICLE_GHOST_STORE_KEYS[vehicleId]
    : null;
}

const TICK_RATE = Math.round(1 / TUNING.simStep);
// Laps over five minutes aren't saved (they still play as the previous-lap ghost). Keeping one
// key per vehicle holds each key to at most 14 slots (~1.7M chars worst case, ~210k typical).
export const MAX_SAVED_TICKS = 5 * 60 * TICK_RATE;
export const MAX_SAMPLES = Math.floor((MAX_SAVED_TICKS - 1) / SAMPLE_EVERY) + 2;
export const MAX_ENTRY_CHARS = 160_000;   // one serialised entry
export const MAX_STORE_CHARS = 2_500_000; // one vehicle key, before it is even parsed
const POS_Q = 100;   // centimetres
const HEAD_Q = 1000; // milliradians
const WORLD = 5000;  // metres from the origin; every circuit sits well inside 1 km
const MAX_HEADING = 10_000; // radians: headings keep counting through every turn of a run
const MAX_SPEED = 120; // m/s between samples, about three times the car's top speed

const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// FNV-1a, 32 bits: cheap and deterministic, for catching damage. Not a signature.
function fnv1a(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

const CHECKED_V1 = ['format', 'compatibility', 'trackId', 'handlingId', 'track', 'rules', 'tickRate', 'sampleEvery',
  'durationTicks', 'lapTime', 'kind', 'n'];
const CHECKED_V2 = ['format', 'compatibility', 'vehicleId', 'spinoutPolicy', 'trackId', 'handlingId', 'track', 'rules',
  'tickRate', 'sampleEvery', 'durationTicks', 'lapTime', 'kind', 'n'];

export function entryChecksum(entry) {
  const checked = entry?.format === VEHICLE_ENTRY_FORMAT ? CHECKED_V2 : CHECKED_V1;
  return fnv1a(`${checked.map((k) => String(entry[k])).join('|')}|${entry.dx.join(',')}|${entry.dy.join(',')}|${entry.dh.join(',')}`);
}

function resolveVehicleIdStrict(vehicleId) {
  if (vehicleId === undefined) return DEFAULT_VEHICLE_ID;
  return typeof vehicleId === 'string' && isValidVehicleId(vehicleId) ? vehicleId : null;
}

// What a running game expects of a saved lap on this circuit, mode and vehicle, or null for an
// unknown circuit, mode or vehicle.
export function expectedIdentity(trackId, handlingId, vehicleId = DEFAULT_VEHICLE_ID) {
  const vid = resolveVehicleIdStrict(vehicleId);
  const handling = handlingById(handlingId);
  const vehicle = vid ? vehicleById(vid) : null;
  if (!vid || !vehicle || !TRACKS.some((t) => t.id === trackId) || !handling) return null;
  const tuning = vid === DEFAULT_VEHICLE_ID ? handling.tuning : resolveVehicleTuning(vehicle, handlingId);
  const { track: trackPrint, rules } = createGhost(trackById(trackId), tuning, vid);
  const isMuscle = vid === DEFAULT_VEHICLE_ID;
  const spinoutPolicy = vehicle.spinoutPolicy?.[handlingId]?.id ?? STANDARD_SPINOUT_POLICY;
  return {
    format: isMuscle ? ENTRY_FORMAT : VEHICLE_ENTRY_FORMAT,
    compatibility: isMuscle ? GHOST_COMPATIBILITY : VEHICLE_GHOST_COMPATIBILITY,
    vehicleId: vid,
    spinoutPolicy,
    trackId,
    handlingId,
    track: trackPrint,
    rules,
    tickRate: TICK_RATE,
    sampleEvery: SAMPLE_EVERY,
  };
}

const delta = (values, q) => {
  let last = 0;
  return values.map((v) => { const n = Math.round(v * q); const d = n - last; last = n; return d; });
};
const undelta = (deltas, q) => {
  let acc = 0;
  return deltas.map((d) => (acc += d) / q);
};

// A ghost.js recording as a saved entry. `kind` is 'best' or 'reference'.
// Muscle produces exact ENTRY_FORMAT 1 (v0.10.0 byte-compatible); Roadster/Street/Sport produce
// VEHICLE_ENTRY_FORMAT 2 with explicit vehicleId and spinoutPolicy covered by the checksum.
export function encodeEntry(recording, identity, lapTime, kind) {
  const isV2 = (identity.format ?? ENTRY_FORMAT) === VEHICLE_ENTRY_FORMAT
    || (identity.vehicleId && identity.vehicleId !== DEFAULT_VEHICLE_ID);
  const entry = isV2
    ? {
      format: VEHICLE_ENTRY_FORMAT,
      compatibility: identity.compatibility,
      vehicleId: identity.vehicleId,
      spinoutPolicy: identity.spinoutPolicy ?? STANDARD_SPINOUT_POLICY,
      trackId: identity.trackId,
      handlingId: identity.handlingId,
      track: recording.track,
      rules: recording.rules,
      tickRate: recording.tickRate,
      sampleEvery: recording.sampleEvery,
      durationTicks: recording.durationTicks,
      lapTime,
      kind,
      n: recording.x.length,
      dx: delta(recording.x, POS_Q),
      dy: delta(recording.y, POS_Q),
      dh: delta(recording.heading, HEAD_Q),
    }
    : {
      format: ENTRY_FORMAT,
      compatibility: identity.compatibility,
      trackId: identity.trackId,
      handlingId: identity.handlingId,
      track: recording.track,
      rules: recording.rules,
      tickRate: recording.tickRate,
      sampleEvery: recording.sampleEvery,
      durationTicks: recording.durationTicks,
      lapTime,
      kind,
      n: recording.x.length,
      dx: delta(recording.x, POS_Q),
      dy: delta(recording.y, POS_Q),
      dh: delta(recording.heading, HEAD_Q),
    };
  entry.checksum = entryChecksum(entry);
  return entry;
}

const fail = (status, reason) => ({ ok: false, status, reason });

// The strict check before a saved lap is ever drawn. Never throws. Returns { ok: true, recording,
// lapTime, kind } with a ghost.js recording, or { ok: false, status, reason } where status is
//   'newer'         saved by a later version: kept, never shown here and never replaced
//   'incompatible'  another vehicle, policy, compatibility version, circuit, mode or clock
//   'corrupt'       damaged or not an entry at all: replaced by the next lap
export function decodeEntry(entry, expect) {
  try {
    return decode(entry, expect);
  } catch {
    return fail('corrupt', 'unreadable');
  }
}

function decode(entry, expect) {
  if (!object(entry)) return fail('corrupt', 'not an entry');
  const expectVehicle = expect.vehicleId ?? DEFAULT_VEHICLE_ID;
  const expectFormat = expect.format ?? (expectVehicle === DEFAULT_VEHICLE_ID ? ENTRY_FORMAT : VEHICLE_ENTRY_FORMAT);

  // Explicit cross-vehicle rejection before newer-format checks so a non-Muscle v2 entry
  // misplaced in Muscle's v1 slot is classified as 'incompatible' rather than 'newer'.
  if (entry.vehicleId !== undefined) {
    if (typeof entry.vehicleId !== 'string') return fail('corrupt', 'vehicleId');
    if (entry.vehicleId !== expectVehicle) return fail('incompatible', 'vehicleId');
  }

  if (!Number.isSafeInteger(entry.format)) return fail('corrupt', 'format');
  if (entry.format > expectFormat) return fail('newer', 'format');
  if (entry.format !== expectFormat) return fail('incompatible', 'format');
  if (!Number.isSafeInteger(entry.compatibility)) return fail('corrupt', 'compatibility');
  if (entry.compatibility > expect.compatibility) return fail('newer', 'compatibility');
  if (entry.compatibility !== expect.compatibility) return fail('incompatible', 'compatibility');

  if (expectFormat === VEHICLE_ENTRY_FORMAT) {
    if (typeof entry.vehicleId !== 'string') return fail('corrupt', 'vehicleId');
    if (!isValidVehicleId(entry.vehicleId) || entry.vehicleId !== expectVehicle) return fail('incompatible', 'vehicleId');
    if (typeof entry.spinoutPolicy !== 'string') return fail('corrupt', 'spinoutPolicy');
    if (entry.spinoutPolicy !== (expect.spinoutPolicy ?? STANDARD_SPINOUT_POLICY)) return fail('incompatible', 'spinoutPolicy');
  }

  for (const key of ['trackId', 'handlingId', 'track', 'rules']) {
    if (typeof entry[key] !== 'string') return fail('corrupt', key);
    if (entry[key] !== expect[key]) return fail('incompatible', key);
  }
  if (entry.tickRate !== expect.tickRate || entry.sampleEvery !== expect.sampleEvery) return fail('incompatible', 'clock');
  if (entry.kind !== 'best' && entry.kind !== 'reference') return fail('corrupt', 'kind');
  const { durationTicks: duration, n, sampleEvery } = entry;
  if (!Number.isSafeInteger(duration) || duration < 1 || duration > MAX_SAVED_TICKS) return fail('corrupt', 'duration');
  if (!Number.isSafeInteger(n) || n < 2 || n > MAX_SAMPLES) return fail('corrupt', 'sample count');
  // ghost.js samples tick 0, every sampleEvery ticks before the line, and the line crossing.
  if (n !== Math.floor((duration - 1) / sampleEvery) + 2) return fail('corrupt', 'samples vs duration');
  if (typeof entry.lapTime !== 'number' || !Number.isFinite(entry.lapTime)
    || Math.abs(entry.lapTime - duration / entry.tickRate) > 1e-6) return fail('corrupt', 'lap time vs duration');
  for (const key of ['dx', 'dy', 'dh']) {
    const column = entry[key];
    if (!Array.isArray(column) || column.length !== n) return fail('corrupt', `${key} length`);
    for (let i = 0; i < n; i += 1) if (!Number.isSafeInteger(column[i])) return fail('corrupt', `${key} values`);
  }
  if (typeof entry.checksum !== 'string' || entry.checksum !== entryChecksum(entry)) return fail('corrupt', 'checksum');

  const ticks = Array.from({ length: n }, (_, i) => (i === n - 1 ? duration : i * sampleEvery));
  const x = undelta(entry.dx, POS_Q);
  const y = undelta(entry.dy, POS_Q);
  const heading = undelta(entry.dh, HEAD_Q);
  for (let i = 0; i < n; i += 1) {
    if (Math.abs(x[i]) > WORLD || Math.abs(y[i]) > WORLD) return fail('corrupt', 'out of world');
    if (Math.abs(heading[i]) > MAX_HEADING) return fail('corrupt', 'heading');
    if (i > 0) {
      const dt = (ticks[i] - ticks[i - 1]) / entry.tickRate;
      if (Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]) / dt > MAX_SPEED) return fail('corrupt', 'teleport');
    }
  }
  const recording = { format: GHOST_FORMAT, track: entry.track, rules: entry.rules, tickRate: entry.tickRate,
    sampleEvery, durationTicks: duration, ticks, x, y, heading };
  if (expectVehicle !== DEFAULT_VEHICLE_ID) recording.vehicleId = expectVehicle;
  return { ok: true, recording, lapTime: entry.lapTime, kind: entry.kind };
}

// One vehicle key: 'empty' | 'ok' | 'corrupt' (replaced by the next write) | 'unsupported' (a
// later store version: never written).
export function readGhostStore(raw) {
  if (raw === null || raw === undefined) return { status: 'empty', saved: null };
  if (typeof raw !== 'string' || raw.length > MAX_STORE_CHARS) return { status: 'corrupt', saved: null };
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return { status: 'corrupt', saved: null }; }
  if (!object(parsed)) return { status: 'corrupt', saved: null };
  if (parsed.version === GHOST_STORE_VERSION) return { status: 'ok', saved: parsed };
  if (Number.isSafeInteger(parsed.version) && parsed.version > GHOST_STORE_VERSION) return { status: 'unsupported', saved: null };
  return { status: 'corrupt', saved: null };
}

const savedEntry = (store, trackId, handlingId) => {
  const ghosts = object(store.saved?.ghosts) ? store.saved.ghosts : {};
  const modes = object(ghosts[trackId]) ? ghosts[trackId] : {};
  return modes[handlingId];
};

// What a slot holds, for one circuit, mode and vehicle.
export function slotFrom(store, trackId, handlingId, vehicleId = DEFAULT_VEHICLE_ID) {
  if (store.status === 'unsupported') return { status: 'unsupported' };
  const expect = expectedIdentity(trackId, handlingId, vehicleId);
  if (!expect) return { status: 'none' };
  const entry = savedEntry(store, trackId, handlingId);
  if (entry === undefined || entry === null) return { status: 'none' };
  const decoded = decodeEntry(entry, expect);
  return decoded.ok ? { status: 'ok', ...decoded } : { status: decoded.status, reason: decoded.reason };
}

// The replacement rule, given what the slot holds now and a qualifying flying lap's time:
// anything that can't be shown is replaced, a later version's lap never is, and a lap that can be
// shown only by a strictly faster one. A tie keeps what is there.
export function replaces(slot, lapTime) {
  if (slot.status === 'newer' || slot.status === 'unsupported' || slot.status === 'unavailable') return false;
  if (slot.status !== 'ok') return true;
  return lapTime < slot.lapTime;
}

export function createGhostStore(storageProvider = () => globalThis.localStorage) {
  let storage = null;
  try {
    storage = storageProvider();
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') storage = null;
  } catch { storage = null; }

  const readKey = (key) => readGhostStore(storage.getItem(key));

  return {
    get available() { return storage !== null; },
    // Reads the vehicle's key afresh, so a lap another tab saved is picked up at the next run.
    slot(trackId, handlingId, vehicleId = DEFAULT_VEHICLE_ID) {
      if (!storage) return { status: 'unavailable' };
      const key = ghostStoreKeyFor(vehicleId);
      if (!key) return { status: 'none' };
      try { return slotFrom(readKey(key), trackId, handlingId, vehicleId); } catch { return { status: 'unavailable' }; }
    },
    // Offers a qualifying flying lap. Strict vehicle validation: unknown/retired vehicle IDs are
    // rejected as 'unknown slot' and never write to Muscle's key.
    offer(params) {
      const { trackId, handlingId, recording, lapTime, kind } = params ?? {};
      const vehicleId = Object.hasOwn(params ?? {}, 'vehicleId') ? params.vehicleId : DEFAULT_VEHICLE_ID;
      if (!storage) return { saved: false, reason: 'unavailable', slot: { status: 'unavailable' } };
      const key = ghostStoreKeyFor(vehicleId);
      const expect = key ? expectedIdentity(trackId, handlingId, vehicleId) : null;
      if (!key || !expect) return { saved: false, reason: 'unknown slot', slot: { status: 'none' } };
      let store;
      try { store = readKey(key); } catch { return { saved: false, reason: 'unavailable', slot: { status: 'unavailable' } }; }
      const slot = slotFrom(store, trackId, handlingId, vehicleId);
      if (store.status === 'unsupported') return { saved: false, reason: 'unsupported', slot };
      if (slot.status === 'newer') return { saved: false, reason: 'newer', slot };
      if (!recording || typeof recording !== 'object') return { saved: false, reason: 'invalid: recording', slot };
      const recVehicle = recording.vehicleId ?? DEFAULT_VEHICLE_ID;
      if (recVehicle !== vehicleId) return { saved: false, reason: 'invalid: vehicleId', slot };
      if (recording.durationTicks > MAX_SAVED_TICKS) return { saved: false, reason: 'too long', slot };
      if (!replaces(slot, lapTime)) return { saved: false, reason: 'not faster', slot };
      const entry = encodeEntry(recording, expect, lapTime, kind);
      // Never save what this version would refuse to show.
      const check = decodeEntry(entry, expect);
      if (!check.ok) return { saved: false, reason: `invalid: ${check.reason}`, slot };
      const out = store.status === 'ok' ? structuredClone(store.saved) : {};
      out.version = GHOST_STORE_VERSION;
      if (!object(out.ghosts)) out.ghosts = {};
      if (!object(out.ghosts[trackId])) out.ghosts[trackId] = {};
      out.ghosts[trackId][handlingId] = entry;
      const text = JSON.stringify(out);
      if (JSON.stringify(entry).length > MAX_ENTRY_CHARS || text.length > MAX_STORE_CHARS) return { saved: false, reason: 'too large', slot };
      try {
        storage.setItem(key, text);
      } catch {
        return { saved: false, reason: 'write failed', slot };
      }
      return { saved: true, slot: { status: 'ok', ...check } };
    },
  };
}
