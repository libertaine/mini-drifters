// Circuit Tour storage (v0.9.0, extended in v0.11.0 R4 with downgrade-safe per-vehicle keys):
//
//   Muscle ('muscle'):
//     TOUR_STORE_KEY = 'mini-drifters-tour-v1' (BYTE-FOR-BYTE v0.9.0 / v0.10.0 compatible)
//     { version: 1, active, history, bests }
//       bests keys are strictly 3-part "<length>|<field>|<handling>".
//       Non-Muscle championships are NEVER written to this key, preserving 100% downgrade
//       compatibility with published v0.10.0.
//
//   Roadster, Street, Sport (per-vehicle sibling keys, read & created lazily):
//     'mini-drifters-tour-roadster-v1'
//     'mini-drifters-tour-street-v1'
//     'mini-drifters-tour-sport-v1'
//     { version: 1, vehicleId: "<vid>", active, history, bests }
//       active / history entries must explicitly carry vehicleId === "<vid>".
//       bests keys are strictly 4-part "<length>|<field>|<handling>|<vid>".
//
// The v0.9.0 R2 research build kept its Tours under 'mini-drifters-r2-tour'. Production never
// reads, writes or migrates that key. Tour storage never reads or writes circuit records,
// ghosts, Gymkhana, Getaway or preferences.
//
// Reads never write. Replacement requires the exact bytes shown to the player. Progression
// checks the current attempt, immutable vehicleId and revision. localStorage has no
// cross-process compare-and-swap.
import { isTour, TOUR_RULES_ID, TOUR_DEFAULT_VEHICLE_ID, TOUR_VEHICLE_IDS, tourVehicleId,
  tourOutcome, tourCode, TOUR_LENGTHS, TOUR_FIELDS, PAR, RIVALS,
  SERIES_POINTS, JOKER_MULTIPLIER, FINAL_MULTIPLIER, roundMultiplier, roundResult } from './tour.js';

export const TOUR_STORE_KEY = 'mini-drifters-tour-v1';
export const VEHICLE_TOUR_STORE_KEYS = Object.freeze({
  muscle: TOUR_STORE_KEY,
  roadster: 'mini-drifters-tour-roadster-v1',
  street: 'mini-drifters-tour-street-v1',
  sport: 'mini-drifters-tour-sport-v1',
});
// The research build's key: named only so tests can prove production leaves it alone.
export const RESEARCH_TOUR_KEY = 'mini-drifters-r2-tour';
export const TOUR_STORE_VERSION = 1;
export const HISTORY_LIMIT = 12;

const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Resolves a vehicleId for Tour storage READS: omitted defaults to Muscle; explicit unknown fails safely.
export function resolveTourVehicleId(vehicleId) {
  if (vehicleId === undefined) return TOUR_DEFAULT_VEHICLE_ID;
  return typeof vehicleId === 'string' && TOUR_VEHICLE_IDS.includes(vehicleId) ? vehicleId : null;
}

// Strict vehicleId extraction for Tour WRITES: omitted property (legacy v0.9.0/v0.10.0 active objects)
// resolves to Muscle; any explicit invalid/unknown/retired value is rejected (never falls back to Muscle).
function strictTourWriteVehicleId(t) {
  if (!object(t)) return null;
  if (!Object.hasOwn(t, 'vehicleId')) return TOUR_DEFAULT_VEHICLE_ID;
  return typeof t.vehicleId === 'string' && TOUR_VEHICLE_IDS.includes(t.vehicleId) ? t.vehicleId : null;
}

export function tourStoreKeyFor(vehicleId = TOUR_DEFAULT_VEHICLE_ID) {
  const vid = resolveTourVehicleId(vehicleId);
  return vid ? VEHICLE_TOUR_STORE_KEYS[vid] : null;
}

const empty = (vehicleId = TOUR_DEFAULT_VEHICLE_ID) => (vehicleId === TOUR_DEFAULT_VEHICLE_ID
  ? { version: TOUR_STORE_VERSION, active: null, history: [], bests: {} }
  : { version: TOUR_STORE_VERSION, vehicleId, active: null, history: [], bests: {} });

// Muscle keeps the v0.9.0/v0.10.0 3-part key ('length|field|handling') for zero-migration and
// downgrade compatibility. Non-Muscle Tours use a 4th vehicleId segment inside their own key.
export const bestsKey = (t) => {
  const vid = tourVehicleId(t) ?? TOUR_DEFAULT_VEHICLE_ID;
  return vid === TOUR_DEFAULT_VEHICLE_ID
    ? `${t.length}|${t.field}|${t.handling}`
    : `${t.length}|${t.field}|${t.handling}|${vid}`;
};

// Validate the v1 fields written by createTour, roundResult and summarise.
const count = (n) => Number.isSafeInteger(n) && n >= 0;
const nonnegative = (n) => Number.isFinite(n) && n >= 0;
const place = (n) => count(n) && n >= 1 && n <= SERIES_POINTS.length;
const trophyFor = (n) => ['gold', 'silver', 'bronze'][n - 1] ?? null;
const known = (table, key) => typeof key === 'string' && Object.hasOwn(table, key);
const matchesNamespaceVehicle = (t, expectedVehicleId) => (expectedVehicleId === TOUR_DEFAULT_VEHICLE_ID
  ? tourVehicleId(t) === TOUR_DEFAULT_VEHICLE_ID
  : t.vehicleId === expectedVehicleId);
const validIdentity = (t, expectedVehicleId) => t.rules === TOUR_RULES_ID && count(t.seed) && t.seed <= 0xffffffff
  && t.code === tourCode(t.seed) && known(TOUR_LENGTHS, t.length) && known(TOUR_FIELDS, t.field)
  && ['classic', 'revised'].includes(t.handling) && matchesNamespaceVehicle(t, expectedVehicleId);
const validRound = (r) => object(r) && known(PAR, r.trackId) && count(r.score) && place(r.position) && count(r.points)
  && typeof r.joker === 'boolean' && typeof r.dnf === 'boolean'
  && (!r.dnf || (r.score === 0 && r.position === SERIES_POINTS.length && r.points === 0 && !r.joker));
const validRun = (r) => r === null || (object(r) && (r.bestLap === null || nonnegative(r.bestLap))
  && nonnegative(r.bestCombo) && count(r.spinouts) && count(r.voidedLaps) && count(r.forfeited));
const validMarks = (marks) => marks.length === RIVALS.length && new Set(marks.map((m) => m.id)).size === RIVALS.length
  && marks.every((m, i) => RIVALS.some((r) => r.id === m.id && r.name === m.name) && (!i || marks[i - 1].score >= m.score));

function validActive(t, expectedVehicleId = TOUR_DEFAULT_VEHICLE_ID) {
  if (!object(t) || !validIdentity(t, expectedVehicleId) || !isTour(t) || t.status !== 'active' || t.round >= t.lineup.length
      || (t.attempt !== undefined && (typeof t.attempt !== 'string' || !t.attempt.length))
      || (t.driving !== undefined && t.driving !== null && t.driving !== t.round)
      || !t.marks.every(validMarks)) return false;
  if (t.jokerRound !== null && (t.jokerRound < 0 || !t.results[t.jokerRound]?.joker)) return false;
  return t.results.every((r, i) => {
    if (!validRound(r) || !validRun(r.run) || (r.dnf && r.run !== null)
        || r.joker !== (t.jokerRound === i) || (r.joker && roundMultiplier(t, i) !== 1)) return false;
    const expected = roundResult(t, i, { score: r.dnf ? null : r.score, joker: r.joker });
    return r.position === expected.position && r.basePoints === expected.basePoints && r.points === expected.points;
  });
}

function validHistory(entry, expectedVehicleId = TOUR_DEFAULT_VEHICLE_ID) {
  if (!object(entry) || !validIdentity(entry, expectedVehicleId) || !Array.isArray(entry.rounds)) return false;
  const rounds = entry.rounds;
  const length = TOUR_LENGTHS[entry.length].rounds;
  const complete = entry.status === 'complete';
  if (complete ? rounds.length !== length : entry.status !== 'retired' || rounds.length >= length) return false;
  if (!rounds.every((r, i) => {
    if (!validRound(r)) return false;
    const expected = (r.dnf ? 0 : SERIES_POINTS[r.position - 1]) * (r.joker ? JOKER_MULTIPLIER : 1);
    // History drops finalDouble. A serialized final can have either of the existing multipliers.
    return r.points === expected || (i === length - 1 && !r.joker && r.points === expected * FINAL_MULTIPLIER);
  })) return false;
  if (new Set(rounds.map((r) => r.trackId)).size !== rounds.length || rounds.filter((r) => r.joker).length > 1) return false;
  if (!complete) return entry.outcome === null;
  const o = entry.outcome;
  return object(o) && place(o.place) && o.trophy === trophyFor(o.place) && o.champion === (o.place === 1)
    && o.sweep === rounds.every((r) => r.position === 1)
    && o.points === rounds.reduce((sum, r) => sum + r.points, 0);
}

function validBest(key, best, expectedVehicleId = TOUR_DEFAULT_VEHICLE_ID) {
  const parts = key.split('|');
  const expectedParts = expectedVehicleId === TOUR_DEFAULT_VEHICLE_ID ? 3 : 4;
  if (parts.length !== expectedParts) return false;
  const [length, field, handling, vehicleId] = parts;
  const vehicleOk = expectedVehicleId === TOUR_DEFAULT_VEHICLE_ID
    ? vehicleId === undefined
    : vehicleId === expectedVehicleId;
  return vehicleOk && known(TOUR_LENGTHS, length) && known(TOUR_FIELDS, field)
    && ['classic', 'revised'].includes(handling) && object(best)
    && count(best.finished) && best.finished > 0 && count(best.champion) && count(best.podium) && count(best.sweeps)
    && best.sweeps <= best.champion && best.champion <= best.podium && best.podium <= best.finished
    && place(best.bestPlace) && best.bestTrophy === trophyFor(best.bestPlace)
    && (best.champion > 0) === (best.bestPlace === 1) && (best.podium > 0) === (best.bestTrophy !== null)
    && count(best.bestPoints) && best.bestPoints <= SERIES_POINTS[0] * (TOUR_LENGTHS[length].rounds + 2);
}

// History is capped. It can establish lower bounds on bests, never rebuild a lifetime aggregate.
function coversHistory(best, entries) {
  return !!best && best.finished >= entries.length
    && best.champion >= entries.filter((entry) => entry.outcome.champion).length
    && best.podium >= entries.filter((entry) => entry.outcome.trophy).length
    && best.sweeps >= entries.filter((entry) => entry.outcome.sweep).length
    && entries.every(({ outcome }) => best.bestPlace <= outcome.place && best.bestPoints >= outcome.points);
}

function inspectV1(parsed, expectedVehicleId = TOUR_DEFAULT_VEHICLE_ID) {
  const isMuscle = expectedVehicleId === TOUR_DEFAULT_VEHICLE_ID;
  const topVehicleBad = isMuscle
    ? (parsed.vehicleId !== undefined && parsed.vehicleId !== TOUR_DEFAULT_VEHICLE_ID)
    : parsed.vehicleId !== expectedVehicleId;
  const active = validActive(parsed.active, expectedVehicleId) ? parsed.active : null;
  const history = Array.isArray(parsed.history)
    ? parsed.history.filter((entry) => validHistory(entry, expectedVehicleId)).slice(0, HISTORY_LIMIT)
    : [];
  const bests = object(parsed.bests)
    ? Object.fromEntries(Object.entries(parsed.bests).filter(([key, best]) => validBest(key, best, expectedVehicleId)))
    : {};
  const complete = history.filter((entry) => entry.status === 'complete');
  const damagedGroups = new Set();
  for (const key of new Set(complete.map(bestsKey))) {
    if (!coversHistory(bests[key], complete.filter((entry) => bestsKey(entry) === key))) {
      damagedGroups.add(key);
      delete bests[key];
    }
  }
  // An authorized replacement may keep intact groups without manufacturing a missing lifetime count.
  const base = { ...parsed };
  if (isMuscle) {
    if (topVehicleBad) delete base.vehicleId;
  } else {
    base.vehicleId = expectedVehicleId;
  }
  const data = {
    ...base,
    active,
    history: history.filter((entry) => entry.status === 'retired' || !damagedGroups.has(bestsKey(entry))),
    bests,
  };
  const damaged = topVehicleBad
    || (parsed.active !== null && !active)
    || !Array.isArray(parsed.history)
    || data.history.length !== parsed.history.length
    || !object(parsed.bests)
    || Object.keys(bests).length !== Object.keys(parsed.bests).length;
  return damaged ? { status: 'corrupt', issue: 'structure', data } : { status: 'ok', data };
}

export function readTourStore(raw, vehicleId = TOUR_DEFAULT_VEHICLE_ID) {
  const vid = resolveTourVehicleId(vehicleId);
  if (!vid) return { status: 'corrupt', issue: 'vehicle', data: empty() };
  if (raw == null) return { status: 'empty', data: empty(vid) };
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return { status: 'corrupt', issue: 'malformed', data: empty(vid) }; }
  if (!object(parsed)) return { status: 'corrupt', issue: 'structure', data: empty(vid) };
  if (Number.isSafeInteger(parsed.version) && parsed.version > TOUR_STORE_VERSION) {
    return { status: 'unsupported', issue: 'version', data: empty(vid) };
  }
  if (parsed.version !== TOUR_STORE_VERSION) return { status: 'corrupt', issue: 'structure', data: empty(vid) };
  const foreignRules = (entry) => object(entry) && typeof entry.rules === 'string' && entry.rules !== TOUR_RULES_ID;
  if (foreignRules(parsed.active) || (Array.isArray(parsed.history) && parsed.history.some(foreignRules))) {
    return { status: 'unsupported', issue: 'rules', data: empty(vid) };
  }
  return inspectV1(parsed, vid);
}

// A finished Tour as history keeps it. Preserves vehicleId when present (legacy Muscle saves stay omitted).
export function summarise(t) {
  return {
    code: t.code, seed: t.seed, rules: t.rules, length: t.length, field: t.field, handling: t.handling,
    ...(t.vehicleId !== undefined ? { vehicleId: t.vehicleId } : {}),
    status: t.status, outcome: t.status === 'complete' ? tourOutcome(t) : null,
    rounds: t.results.map((r) => ({ trackId: r.trackId, score: r.score, position: r.position, points: r.points, joker: r.joker, dnf: r.dnf })),
  };
}

// The bests after a Tour finishes. Pure. A retired Tour changes nothing.
export function foldBest(bests, t) {
  if (t.status !== 'complete') return bests;
  const key = bestsKey(t);
  const old = bests[key] ?? { finished: 0, champion: 0, podium: 0, sweeps: 0, bestPlace: null, bestTrophy: null, bestPoints: null };
  const o = tourOutcome(t);
  const place = o.place;
  const better = (a, b, lower) => (a === null || a === undefined ? b : b === null ? a : lower ? Math.min(a, b) : Math.max(a, b));
  return {
    ...bests,
    [key]: {
      finished: old.finished + 1,
      champion: old.champion + (o.champion ? 1 : 0),
      podium: old.podium + (o.trophy ? 1 : 0),
      sweeps: old.sweeps + (o.sweep ? 1 : 0),
      bestPlace: better(old.bestPlace ?? null, place, true),
      bestTrophy: rankTrophy(old.bestTrophy ?? null) >= rankTrophy(o.trophy) ? (old.bestTrophy ?? null) : o.trophy,
      bestPoints: better(old.bestPoints ?? null, o.points, false),
    },
  };
}
const rankTrophy = (t) => ({ gold: 3, silver: 2, bronze: 1 })[t] ?? 0;

// Is `a` the same saved Tour as `b`, at the same point? The attempt (absent on a v0.9.0 save),
// code, vehicleId (defaulting to Muscle on legacy saves), round and restarts left. The driving
// marker is not part of it. A championship's vehicle identity can never change mid-Tour.
const sameAttempt = (a, b) => object(a) && object(b) && a.attempt === b.attempt && a.code === b.code
  && tourVehicleId(a) !== null && tourVehicleId(a) === tourVehicleId(b);
export const sameTour = (a, b) => sameAttempt(a, b)
  && a.round === b.round && a.restartsLeft === b.restartsLeft;

// Reconcile a window after a read. Protected data cannot authorize dropping pending progress.
export function reconcileTour(local, saved, loaded) {
  if (loaded.status === 'unavailable') return { tour: local, saved, conflict: false };
  if (local && !saved) return { tour: local, saved: null, conflict: false };
  const pending = local && saved && (local.status !== saved.status || !sameTour(local, saved));
  if (pending) {
    if (loaded.status === 'unsupported' || loaded.status === 'corrupt' || loaded.status === 'empty') {
      return { tour: local, saved, conflict: false };
    }
    if (sameTour(loaded.active, saved)) return { tour: local, saved, conflict: false };
    return { tour: loaded.active, saved: loaded.active, conflict: true };
  }
  return { tour: loaded.active, saved: loaded.active, conflict: false };
}

export function createTourStore(storageProvider = () => globalThis.localStorage) {
  let storage = null;
  const statusByVehicle = Object.fromEntries(
    TOUR_VEHICLE_IDS.map((vid) => [vid, { readFailed: false, writeFailed: false, readOnly: false }]),
  );

  function connect() {
    try {
      const provider = storageProvider();
      if (typeof provider?.getItem === 'function' && typeof provider?.setItem === 'function') storage = provider;
    } catch { /* The next read can try the provider again. */ }
  }
  connect();

  function read(vid) {
    if (!storage) connect();
    if (!storage) return { status: 'unavailable' };
    const key = VEHICLE_TOUR_STORE_KEYS[vid];
    const st = statusByVehicle[vid];
    try {
      const snapshot = storage.getItem(key) ?? null;
      const store = readTourStore(snapshot, vid);
      st.readOnly = store.status === 'unsupported';
      st.readFailed = false;
      return { ...store, snapshot };
    } catch {
      st.readFailed = true;
      return { status: 'unavailable' };
    }
  }

  function write(vid, data) {
    if (inspectV1(data, vid).status !== 'ok') return { ok: false, reason: 'invalid result' };
    const key = VEHICLE_TOUR_STORE_KEYS[vid];
    const st = statusByVehicle[vid];
    const snapshot = JSON.stringify(data);
    try {
      storage.setItem(key, snapshot);
      st.writeFailed = false;
      return { ok: true, snapshot };
    } catch {
      st.writeFailed = true;
      return { ok: false, reason: 'write failed' };
    }
  }

  function updated(data, next, driving) {
    if (next.status === 'active') return { ...data, active: { ...next, driving } };
    return { ...data, active: null, history: [summarise(next), ...data.history].slice(0, HISTORY_LIMIT),
      bests: foldBest(data.bests, next) };
  }

  function blocked(status) {
    if (status === 'unavailable') return { ok: false, reason: 'unavailable' };
    if (status === 'unsupported') return { ok: false, reason: 'read-only' };
    if (status === 'corrupt') return { ok: false, reason: 'damaged' };
    return null;
  }

  function change(vid, expect, expected, transition) {
    const { status, data, snapshot } = read(vid);
    const failure = blocked(status);
    if (failure) return failure;
    if (status === 'empty') return { ok: false, reason: 'missing' };
    if (!sameTour(data.active, expect) || (expected !== undefined && snapshot !== expected)) {
      return { ok: false, reason: 'moved' };
    }
    return transition(data);
  }

  return {
    get available() {
      const st = statusByVehicle[TOUR_DEFAULT_VEHICLE_ID];
      return !!storage && !st.readFailed && !st.writeFailed;
    },
    get readOnly() { return statusByVehicle[TOUR_DEFAULT_VEHICLE_ID].readOnly; },
    availableFor(vehicleId = TOUR_DEFAULT_VEHICLE_ID) {
      const vid = resolveTourVehicleId(vehicleId);
      if (!vid) return false;
      const st = statusByVehicle[vid];
      return !!storage && !st.readFailed && !st.writeFailed;
    },
    readOnlyFor(vehicleId = TOUR_DEFAULT_VEHICLE_ID) {
      const vid = resolveTourVehicleId(vehicleId);
      if (!vid) return false;
      return statusByVehicle[vid].readOnly;
    },
    load(vehicleId = TOUR_DEFAULT_VEHICLE_ID) {
      const vid = resolveTourVehicleId(vehicleId);
      if (!vid) {
        return { status: 'unavailable', issue: 'vehicle', snapshot: undefined, active: null, history: [], bests: {}, setAside: false };
      }
      const { status, issue, data, snapshot } = read(vid);
      return { status, issue, snapshot, active: status === 'ok' ? data.active : null,
        history: data?.history ?? [], bests: data?.bests ?? {},
        setAside: issue === 'rules' || issue === 'structure' };
    },
    // Lightweight read-only scan across sibling vehicle namespaces (never writes, never mutates status).
    peekOtherActives(excludeVehicleId = TOUR_DEFAULT_VEHICLE_ID) {
      if (!storage) connect();
      if (!storage) return [];
      const others = [];
      for (const vid of TOUR_VEHICLE_IDS) {
        if (vid === excludeVehicleId) continue;
        try {
          const raw = storage.getItem(VEHICLE_TOUR_STORE_KEYS[vid]);
          if (raw == null) continue;
          const parsed = readTourStore(raw, vid);
          if (parsed.status === 'ok' && parsed.data.active) {
            others.push({ vehicleId: vid, active: parsed.data.active });
          }
        } catch { /* Isolated per key: ignore unreadable sibling namespaces. */ }
      }
      return others;
    },
    // Starting a new Tour can only replace damage shown in the current view.
    begin(tour, expected = null, { replaceDamaged = false } = {}) {
      const vid = strictTourWriteVehicleId(tour);
      if (!vid) return { ok: false, reason: 'invalid vehicle' };
      const { status, data, snapshot } = read(vid);
      if (status === 'unavailable') return blocked(status);
      if (snapshot !== expected) return { ok: false, reason: 'moved' };
      const failure = blocked(status);
      if (failure && !(status === 'corrupt' && replaceDamaged)) return failure;
      const history = data.active ? [summarise({ ...data.active, status: 'retired' }), ...data.history] : data.history;
      return write(vid, updated({ ...data, history: history.slice(0, HISTORY_LIMIT) }, tour, null));
    },
    recover(tour, { driving = null } = {}) {
      const vid = strictTourWriteVehicleId(tour);
      if (!vid) return { ok: false, reason: 'invalid vehicle' };
      const { status, data } = read(vid);
      const failure = blocked(status);
      if (failure) return failure;
      if (status !== 'empty') return { ok: false, reason: 'moved' };
      return write(vid, updated(data, tour, driving));
    },
    update(expect, next, { driving = null, snapshot: expected } = {}) {
      const vid = strictTourWriteVehicleId(expect);
      const nextVid = strictTourWriteVehicleId(next);
      if (!vid || !nextVid) return { ok: false, reason: 'invalid vehicle' };
      if (vid !== nextVid) return { ok: false, reason: 'moved' };
      return change(vid, expect, expected, (data) => {
        if (!sameAttempt(expect, next)) return { ok: false, reason: 'moved' };
        return write(vid, updated(data, next, driving));
      });
    },
    setDriving(expect, round) {
      const vid = strictTourWriteVehicleId(expect);
      if (!vid) return false;
      return change(vid, expect, undefined, (data) => data.active.round === round
        ? write(vid, updated(data, data.active, round))
        : { ok: false, reason: 'moved' }).ok;
    },
  };
}
