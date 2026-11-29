// Circuit Tour persistence and data integrity (v0.10.0 R2A: MD-007, MD-016, MD-017, MD-018).
// The store against storage that fails to read, fails to write, holds damaged, legacy (v0.9.0) or
// later data, and is shared by two windows, one of which holds a stale Tour. The browser half of
// these checks, with the game's own sheets, is section 10 of test/tour-browser.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTour, recordRound, useRestart, retireTour, leaveRound } from '../src/tour.js';
import { createTourStore, summarise, foldBest, bestsKey, TOUR_STORE_KEY, HISTORY_LIMIT } from '../src/tour-store.js';

// A storage double whose reads and writes can be made to throw, as a browser's can.
function backend(raw = null, { failRead = false, failWrite = false } = {}) {
  return {
    raw, failRead, failWrite, writes: 0,
    getItem(key) {
      assert.equal(key, TOUR_STORE_KEY);
      if (this.failRead) throw new DOMException('read fault', 'SecurityError');
      return this.raw;
    },
    setItem(key, value) {
      assert.equal(key, TOUR_STORE_KEY);
      if (this.failWrite) throw new DOMException('full', 'QuotaExceededError');
      this.raw = String(value);
      this.writes += 1;
    },
  };
}
// A Tour as the game starts one: a draw from its seed, plus an attempt of its own.
const attempt = (seed, id, settings = {}) => ({ ...createTour({ seed, ...settings }), attempt: id });
const play = (t, score = 4000) => { let x = t; while (x.status === 'active') x = recordRound(x, { score }); return x; };
const stored = (b) => JSON.parse(b.raw);

// Exactly what v0.9.0 wrote: no attempt on the active Tour, history and bests from earlier Tours.
function legacyBytes() {
  const finished = play(createTour({ seed: 900 }), 999999);
  const active = recordRound(createTour({ seed: 4510 }), { score: 5000 });
  return JSON.stringify({
    version: 1,
    active: { ...active, driving: null },
    history: [summarise(finished)],
    bests: { [bestsKey(finished)]: { finished: 3, champion: 1, podium: 2, sweeps: 1, bestPlace: 1, bestTrophy: 'gold', bestPoints: 50 } },
  });
}

test('R2A store: a failed read is reported as such, never as empty or as another tab', async () => {
  const { readTourStore } = await import('../src/tour-store.js');
  assert.equal(readTourStore(null).status, 'empty');
  const prior = legacyBytes();
  const b = backend(prior, { failRead: true });
  const store = createTourStore(() => b);
  const loaded = store.load();
  assert.equal(loaded.status, 'unavailable', 'a read that throws is not "no saved Tour"');
  assert.equal(loaded.active, null);
  assert.equal(store.available, false);
  const t = JSON.parse(prior).active;
  assert.deepEqual(store.update(t, useRestart(t)), { ok: false, reason: 'unavailable' }, 'not "moved"');
  assert.equal(store.setDriving(t, t.round), false);
  assert.equal(b.raw, prior);
  assert.equal(b.writes, 0);
  // Reads recover: storage is available again, and nothing was lost.
  b.failRead = false;
  assert.equal(store.load().status, 'ok');
  assert.equal(store.available, true);
  assert.equal(store.load().active.code, t.code);
});

test('R2A store (MD-017): a failed read with a working write never replaces existing Tours, history or bests', () => {
  const prior = legacyBytes();
  const b = backend(prior, { failRead: true });
  const store = createTourStore(() => b);
  assert.equal(store.begin(attempt(4511, 'n1')).ok, false, 'begin refuses to write over data it could not read');
  assert.equal(b.raw, prior, 'the exact bytes survive');
  assert.equal(b.writes, 0);
  b.failRead = false;
  const after = store.load();
  assert.equal(after.active.code, JSON.parse(prior).active.code);
  assert.equal(after.history.length, 1);
  assert.equal(Object.values(after.bests)[0].finished, 3);
});

test('R2A store: quota and denied writes leave the existing valid bytes exactly as they were', () => {
  const prior = legacyBytes();
  const b = backend(prior, { failWrite: true });
  const store = createTourStore(() => b);
  const t = store.load().active;
  assert.deepEqual(store.update(t, useRestart(t)), { ok: false, reason: 'write failed' });
  assert.deepEqual(store.update(t, retireTour(t)), { ok: false, reason: 'write failed' });
  assert.equal(store.setDriving(t, t.round), false);
  assert.equal(store.begin(attempt(1, 'q'), store.load().snapshot).ok, false);
  assert.equal(b.raw, prior);
  assert.equal(store.available, false);
  // A read that succeeds does not hide a write that failed.
  assert.equal(store.load().status, 'ok');
  assert.equal(store.available, false);
  // Once writes work, the same transition succeeds against the same saved Tour.
  b.failWrite = false;
  assert.equal(store.update(t, useRestart(t)).ok, true);
  assert.equal(store.available, true);
  assert.equal(stored(b).active.restartsLeft, t.restartsLeft - 1);
});

test('R2A store: v0.9.0 saves resume unchanged, are never rewritten on load, and keep history and bests', () => {
  const prior = legacyBytes();
  const b = backend(prior);
  const store = createTourStore(() => b);
  const loaded = store.load();
  assert.equal(loaded.status, 'ok');
  assert.equal(loaded.active.attempt, undefined, 'a v0.9.0 Tour has no attempt, and needs none to resume');
  assert.equal(b.writes, 0, 'nothing is written on load');
  const t = loaded.active;
  const next = recordRound(t, { score: 6000 });
  assert.equal(store.update(t, next).ok, true);
  const after = stored(b);
  assert.equal(after.version, 1, 'the store version is unchanged');
  assert.equal('attempt' in after.active, false, 'a v0.9.0 Tour is not given an attempt behind the player\'s back');
  assert.deepEqual(after.history, JSON.parse(prior).history);
  assert.deepEqual(after.bests, JSON.parse(prior).bests);
  // Finished, it is folded into history and the bests exactly once.
  assert.equal(store.update(next, play(next)).ok, true);
  assert.deepEqual(store.update(next, play(next)), { ok: false, reason: 'moved' });
  const done = store.load();
  assert.equal(done.active, null);
  assert.equal(done.history.length, 2);
  assert.equal(done.history.filter((h) => h.code === t.code).length, 1);
  assert.equal(done.bests[bestsKey(t)].finished, 4);
});

test('R2A store: damaged data reads as corrupt (not empty), is never written on load, and only a new Tour replaces it', () => {
  for (const raw of ['{', '[]', '{"version":0}', '"text"']) {
    const b = backend(raw);
    const store = createTourStore(() => b);
    const loaded = store.load();
    assert.equal(loaded.status, 'corrupt', raw);
    assert.equal(loaded.active, null);
    assert.equal(b.raw, raw);
    assert.deepEqual(store.update(createTour({ seed: 1 }), useRestart(createTour({ seed: 1 }))), { ok: false, reason: 'damaged' });
    assert.equal(b.raw, raw, 'an update never replaces damaged data');
    assert.ok(store.begin(attempt(2, 'c'), loaded.snapshot, { replaceDamaged: true }).ok, 'a deliberate new Tour keeps the v0.9.0 recovery policy');
    assert.equal(stored(b).active.attempt, 'c');
  }
  // A later version is still never written, by begin or by update.
  const later = JSON.stringify({ version: 2, active: createTour({ seed: 3 }), history: [{ code: 'x' }], bests: {} });
  const b = backend(later);
  const store = createTourStore(() => b);
  assert.equal(store.load().status, 'unsupported');
  assert.equal(store.begin(attempt(4, 'u'), store.load().snapshot).ok, false);
  assert.equal(b.raw, later);
});

test('R2A store (MD-018): a stale window cannot change a same-seed replacement Tour', () => {
  const shared = backend();
  const a = createTourStore(() => shared);
  const b = createTourStore(() => shared);
  const first = attempt(4510, 'first');
  assert.ok(a.begin(first).ok);
  const stale = a.load().active;
  // The other window finishes the Tour, then plays a Rematch: the same seed and code.
  const fromB = b.load().active;
  const finished = play(fromB);
  assert.equal(b.update(fromB, finished).ok, true);
  const rematch = attempt(4510, 'rematch');
  assert.equal(rematch.code, first.code);
  assert.ok(b.begin(rematch, b.load().snapshot).ok);
  const replacement = shared.raw;
  // The stale window's restart, driving marker and retirement all match code, round and restarts.
  assert.deepEqual(a.update(stale, useRestart(stale)), { ok: false, reason: 'moved' });
  assert.deepEqual(a.update(stale, leaveRound(stale).tour), { ok: false, reason: 'moved' });
  assert.equal(a.setDriving(stale, stale.round), false);
  assert.deepEqual(a.update(stale, retireTour(stale)), { ok: false, reason: 'moved' });
  assert.deepEqual(a.update(stale, play(stale)), { ok: false, reason: 'moved' });
  assert.equal(shared.raw, replacement, 'the replacement is exactly as the other window left it');
  const now = a.load();
  assert.equal(now.active.attempt, 'rematch');
  assert.equal(now.active.restartsLeft, rematch.restartsLeft);
  assert.equal(now.active.driving, null);
  assert.equal(now.history.length, 1, 'one finished Tour, recorded once');
  assert.equal(now.bests[bestsKey(first)].finished, 1, 'and folded into the bests once');
  // The replacement's own window carries on normally.
  assert.ok(b.setDriving(rematch, 0));
  assert.equal(b.update(rematch, useRestart(rematch)).ok, true);
});

test('R2A store: within one Tour, a second window that fell behind is still refused, and the driving marker needs the same restarts', () => {
  const shared = backend();
  const a = createTourStore(() => shared);
  const b = createTourStore(() => shared);
  const t = attempt(77, 'one');
  a.begin(t);
  const behind = b.load().active;
  const t1 = useRestart(t);
  assert.equal(a.update(t, t1).ok, true);
  assert.equal(b.setDriving(behind, 0), false, 'a marker for a Tour state that is no longer saved is refused');
  assert.deepEqual(b.update(behind, useRestart(behind)), { ok: false, reason: 'moved' });
  assert.ok(a.setDriving(t1, 0));
  assert.equal(stored(shared).active.driving, 0);
});

test('R2A store: retirement is written once; a repeat or a retry after a failure never duplicates history', () => {
  const b = backend();
  const store = createTourStore(() => b);
  const t = attempt(5, 'r');
  store.begin(t);
  b.failWrite = true;
  assert.deepEqual(store.update(t, retireTour(t)), { ok: false, reason: 'write failed' });
  assert.equal(stored(b).active.attempt, 'r', 'the Tour is still saved, ready to continue or retire again');
  b.failWrite = false;
  assert.equal(store.update(t, retireTour(t)).ok, true);
  assert.deepEqual(store.update(t, retireTour(t)), { ok: false, reason: 'moved' });
  const after = store.load();
  assert.equal(after.active, null);
  assert.equal(after.history.length, 1);
  assert.equal(after.history[0].status, 'retired');
  assert.deepEqual(after.bests, {});
  // History stays capped.
  for (let i = 0; i < HISTORY_LIMIT + 2; i += 1) store.begin(attempt(10 + i, `h${i}`), store.load().snapshot);
  assert.equal(store.load().history.length, HISTORY_LIMIT);
});

test('R2A store: progress made while writes failed is saved in one step against the Tour that was saved', () => {
  const b = backend();
  const store = createTourStore(() => b);
  const saved = attempt(8, 'p');
  store.begin(saved);
  store.setDriving(saved, 0);
  b.failWrite = true;
  // A restart and a finished round, played in the window while nothing could be written.
  const local = recordRound(useRestart(saved), { score: 5000 });
  assert.deepEqual(store.update(saved, useRestart(saved)), { ok: false, reason: 'write failed' });
  assert.deepEqual(store.update(saved, local), { ok: false, reason: 'write failed' });
  assert.equal(stored(b).active.restartsLeft, saved.restartsLeft, 'a reload would resume from the last save');
  assert.equal(stored(b).active.driving, 0, '... and charge the round left while driving, once');
  b.failWrite = false;
  assert.equal(store.update(saved, local).ok, true);
  assert.equal(stored(b).active.round, 1);
  assert.equal(stored(b).active.restartsLeft, saved.restartsLeft - 1);
  assert.equal(stored(b).active.driving, null);
});

test('R2A window: which Tour a window keeps when it reads storage again (reconcileTour)', async () => {
  const { reconcileTour, sameTour } = await import('../src/tour-store.js');
  assert.equal(typeof reconcileTour, 'function');
  const saved = attempt(9, 'w');
  const ahead = useRestart(saved);
  const ok = (active, status = 'ok') => ({ status, active, history: [], bests: {}, setAside: false });
  assert.ok(sameTour(saved, { ...saved, driving: 0 }), 'the driving marker is not part of a Tour\'s identity');
  assert.ok(!sameTour(saved, ahead));
  assert.ok(!sameTour(saved, { ...saved, attempt: 'other' }));
  assert.ok(!sameTour(saved, null));
  // Nothing in the window: whatever is saved.
  assert.deepEqual(reconcileTour(null, null, ok(saved)), { tour: saved, saved, conflict: false });
  // In step with storage: storage wins, so another tab's progress shows.
  const moved = recordRound(saved, { score: 1 });
  assert.deepEqual(reconcileTour(saved, saved, ok(moved)), { tour: moved, saved: moved, conflict: false });
  // Progress that could not be saved is kept while storage still holds the Tour it came from (MD-016).
  assert.deepEqual(reconcileTour(ahead, saved, ok({ ...saved, driving: 0 })), { tour: ahead, saved, conflict: false });
  const finished = play(saved);
  assert.deepEqual(reconcileTour(finished, saved, ok(saved)), { tour: finished, saved, conflict: false });
  // ... and while storage cannot be read at all.
  assert.deepEqual(reconcileTour(ahead, saved, ok(null, 'unavailable')), { tour: ahead, saved, conflict: false });
  assert.deepEqual(reconcileTour(saved, saved, ok(null, 'unavailable')), { tour: saved, saved, conflict: false });
  // Another tab moved the saved Tour on, ended it or replaced it with the same seed: it wins.
  const rematch = attempt(9, 'w2');
  for (const winner of [moved, null, rematch]) {
    assert.deepEqual(reconcileTour(ahead, saved, ok(winner)), { tour: winner, saved: winner, conflict: true });
  }
  // A Tour that was never saved stays in its window, whatever storage holds.
  const local = attempt(10, 'local');
  assert.deepEqual(reconcileTour(local, null, ok(saved)), { tour: local, saved: null, conflict: false });
  // An unsaved finish stays recoverable. A durably saved finish gives way to storage.
  assert.deepEqual(reconcileTour(finished, null, ok(null)), { tour: finished, saved: null, conflict: false });
  assert.deepEqual(reconcileTour(finished, finished, ok(null)), { tour: null, saved: null, conflict: false });
});

test('R2A-C replacement requires the exact presented bytes', () => {
  for (const [presented, replacement] of [
    [null, '{first corruption'],
    ['{first corruption', '{second corruption'],
    ['{first corruption', '{"version":1,"active":null,"history":{},"bests":[]}'],
    [legacyBytes(), JSON.stringify({ ...JSON.parse(legacyBytes()), active: attempt(4510, 'other') })],
  ]) {
    const b = backend(presented);
    const store = createTourStore(() => b);
    const prior = store.load();
    b.raw = replacement;
    assert.deepEqual(store.begin(attempt(8, 'fresh'), prior.snapshot, { replaceDamaged: prior.status === 'corrupt' }), { ok: false, reason: 'moved' });
    assert.equal(b.raw, replacement);
    assert.equal(b.writes, 0);
    const updated = store.load();
    assert.deepEqual(store.begin(attempt(8, 'fresh'), updated.snapshot, { replaceDamaged: updated.status === 'corrupt' }), { ok: true, snapshot: b.raw });
    assert.equal(stored(b).active.attempt, 'fresh');
  }
});

test('R2A-C storage categories protect unreadable formats and preserve readable v1 history and bests', () => {
  const legacy = JSON.parse(legacyBytes());
  for (const [raw, status, issue] of [
    [null, 'empty', undefined],
    ['{bad', 'corrupt', 'malformed'],
    [JSON.stringify({ ...legacy, active: { rules: 'tour-1' } }), 'corrupt', 'structure'],
    [JSON.stringify({ ...legacy, history: {} }), 'corrupt', 'structure'],
    [JSON.stringify({ ...legacy, bests: { invalid: 42 } }), 'corrupt', 'structure'],
    [JSON.stringify({ ...legacy, version: 2 }), 'unsupported', 'version'],
    [JSON.stringify({ ...legacy, active: { ...legacy.active, rules: 'tour-2' } }), 'unsupported', 'rules'],
  ]) {
    const b = backend(raw);
    const store = createTourStore(() => b);
    const view = store.load();
    assert.deepEqual([view.status, view.issue], [status, issue]);
    assert.equal(view.snapshot, raw);
    assert.equal(b.writes, 0);
    if (status === 'unsupported') {
      assert.deepEqual(store.begin(attempt(8, 'fresh'), raw), { ok: false, reason: 'read-only' });
      assert.deepEqual(store.update(legacy.active, useRestart(legacy.active)), { ok: false, reason: 'read-only' });
      assert.equal(b.raw, raw);
    }
  }
  const b = backend(JSON.stringify({ ...legacy, active: { rules: 'tour-1' } }));
  const store = createTourStore(() => b);
  const view = store.load();
  assert.deepEqual(store.update(legacy.active, useRestart(legacy.active)), { ok: false, reason: 'damaged' });
  assert.equal(b.raw, view.snapshot);
  assert.ok(store.begin(attempt(8, 'fresh'), view.snapshot, { replaceDamaged: true }).ok);
  assert.deepEqual(stored(b).history, legacy.history);
  assert.deepEqual(stored(b).bests, legacy.bests);
});

test('R2A-C an inaccessible provider is not empty and recovery requires a readable view', () => {
  const b = backend(legacyBytes());
  let denied = true;
  const store = createTourStore(() => { if (denied) throw new Error('no access'); return b; });
  assert.equal(store.load().status, 'unavailable');
  assert.equal(store.load().snapshot, undefined);
  assert.deepEqual(store.begin(attempt(8, 'fresh')), { ok: false, reason: 'unavailable' });
  assert.equal(b.writes, 0);
  denied = false;
  assert.equal(store.load().status, 'ok');
  assert.equal(store.load().snapshot, b.raw);
  assert.deepEqual(store.begin(attempt(8, 'fresh')), { ok: false, reason: 'moved' });
  assert.equal(b.writes, 0);
});



test('R2A-C2 nested v1 damage blocks every ordinary writer and unauthorized replacement', () => {
  const key = 'sprint|club|classic';
  const mutations = [
    ...['finished', 'champion', 'podium', 'sweeps', 'bestPoints', 'bestPlace', 'bestTrophy']
      .map((field) => [`missing bests.${field}`, (store) => { delete store.bests[key][field]; }]),
    ['missing bests group', (store) => { delete store.bests[key]; }],
    ['null counter', (store) => { store.bests[key].finished = null; }],
    ['string counter', (store) => { store.bests[key].finished = '3'; }],
    ['unsafe counter', (store) => { store.bests[key].finished = Number.MAX_SAFE_INTEGER + 1; }],
    ['negative counter', (store) => { store.bests[key].champion = -1; }],
    ['inconsistent counters', (store) => { store.bests[key].podium = 4; }],
    ['missing history outcome', (store) => { delete store.history[0].outcome; }],
    ['inconsistent history outcome', (store) => { store.history[0].outcome.points -= 1; }],
    ['missing history round points', (store) => { delete store.history[0].rounds[0].points; }],
    ['invalid history metadata', (store) => { store.history[0].seed = '900'; }],
    ['invalid history round', (store) => { store.history[0].rounds[0] = {}; }],
    ['missing active result position', (store) => { delete store.active.results[0].position; }],
    ['invalid active run data', (store) => { store.active.results[0].run = {}; }],
    ['Boolean forfeited points', (store) => { store.active.results[0].run = { bestLap: 43.5, bestCombo: 820, spinouts: 1, voidedLaps: 1, forfeited: true }; }],
    ['duplicate rivals', (store) => { store.active.marks[0][0] = store.active.marks[0][1]; }],
    ['invalid driving marker', (store) => { store.active.driving = 3; }],
    ['inconsistent Joker', (store) => { store.active.jokerRound = 0; }],
  ];
  for (const [label, mutate] of mutations) {
    const data = JSON.parse(legacyBytes());
    const current = structuredClone(data.active);
    mutate(data);
    const bytes = JSON.stringify(data);
    const b = backend(bytes);
    const store = createTourStore(() => b);
    const view = store.load();
    assert.equal(view.status, 'corrupt', label);
    assert.equal(view.active, null, label);
    const refusal = { ok: false, reason: 'damaged' };
    assert.deepEqual(store.begin(attempt(123, 'new'), view.snapshot), refusal, label);
    assert.deepEqual(store.recover(attempt(123, 'local')), refusal, label);
    for (const next of [useRestart(current), recordRound(current, { score: 10 }), play(current), retireTour(current)]) {
      assert.deepEqual(store.update(current, next), refusal, label);
    }
    assert.equal(store.setDriving(current, current.round), false, label);
    assert.equal(b.raw, bytes, label);
    assert.equal(b.writes, 0, label);
  }
});

test('R2A-C2 deliberate recovery preserves sound groups and never rebuilds missing lifetime bests', () => {
  const t = play(createTour({ seed: 6, field: 'pro' }));
  const data = JSON.parse(legacyBytes());
  data.history.push(summarise(t));
  Object.assign(data.bests, foldBest({}, t));
  delete data.bests['sprint|club|classic'].finished;
  const b = backend(JSON.stringify(data));
  const store = createTourStore(() => b);
  const warned = store.load();
  b.raw += ' ';
  assert.deepEqual(store.begin(attempt(123, 'new'), warned.snapshot, { replaceDamaged: true }), { ok: false, reason: 'moved' });
  assert.equal(b.writes, 0);
  assert.ok(store.begin(attempt(123, 'new'), store.load().snapshot, { replaceDamaged: true }).ok);
  const saved = store.load();
  assert.equal(saved.status, 'ok');
  assert.deepEqual(saved.bests, foldBest({}, t));
  assert.deepEqual(saved.history.filter((h) => h.status === 'complete'), [summarise(t)]);
  assert.equal(saved.history[0].status, 'retired');
});

test('R2A-C2 missing checkpoint and a different active attempt cannot accept stale recovery', () => {
  const b = backend(legacyBytes());
  const store = createTourStore(() => b);
  const expect = store.load().active;
  const pending = recordRound(expect, { score: 10 });
  b.raw = null;
  assert.deepEqual(store.update(expect, pending), { ok: false, reason: 'missing' });
  assert.equal(b.writes, 0);
  const local = attempt(42, 'local');
  assert.ok(store.recover(local).ok);
  const before = b.raw;
  assert.deepEqual(store.recover(pending), { ok: false, reason: 'moved' });
  assert.deepEqual(store.update(local, pending), { ok: false, reason: 'moved' });
  assert.equal(b.raw, before);
});


test('R2A-C2 v0.9.0 run summaries keep numeric forfeited points and optional attempt metadata', () => {
  const data = JSON.parse(legacyBytes());
  delete data.active.driving;
  data.active.results[0].run = { bestLap: 43.5, bestCombo: 820, spinouts: 1, voidedLaps: 1, forfeited: 512 };
  const b = backend(JSON.stringify(data));
  const store = createTourStore(() => b);
  const loaded = store.load();
  assert.equal(loaded.status, 'ok');
  assert.equal(loaded.active.attempt, undefined);
  assert.equal(loaded.active.results[0].run.forfeited, 512);
  assert.ok(store.update(loaded.active, recordRound(loaded.active, { score: 123 })).ok);
  assert.deepEqual(store.load().active.results[0], data.active.results[0]);
});

test('R2A-C2 unsupported rules in historical results also protect the entire key', () => {
  const data = JSON.parse(legacyBytes());
  data.history[0].rules = 'tour-future';
  const bytes = JSON.stringify(data);
  const b = backend(bytes);
  const store = createTourStore(() => b);
  assert.equal(store.load().status, 'unsupported');
  assert.deepEqual(store.begin(attempt(42, 'fresh'), bytes, { replaceDamaged: true }), { ok: false, reason: 'read-only' });
  assert.equal(b.raw, bytes);
});
