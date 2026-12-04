// Generates the golden v0.10.0 legacy storage fixture by executing the ACTUAL untouched
// published v0.10.0 code (commit 9cfffde2cd2ca83d263af9c537c381587aecebaf in D:\Projects\mini-drifters)
// rather than hand-crafting approximate JSON.
//
// Usage:
//   node research/v0.11.0-r3-persistence/harness/generate-v010-fixture.mjs [v010Root]
import { execSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const V010_ROOT = resolve(process.argv[2] || 'D:/Projects/mini-drifters');
const v010Sha = execSync('git rev-parse HEAD', { cwd: V010_ROOT, encoding: 'utf8' }).trim();
const mod = (rel) => import(pathToFileURL(resolve(V010_ROOT, rel)).href);

const { createGame, startRun, tick } = await mod('src/game.js');
const { trackById } = await mod('src/track.js');
const { handlingById } = await mod('src/handling.js');
const { createRecords, LEGACY_RECORDS_KEY, V2_RECORDS_KEY, RECORDS_KEY } = await mod('src/records.js');
const { createGhostStore, GHOST_STORE_KEY } = await mod('src/ghost-store.js');
const { createReferenceGhosts } = await mod('src/reference-ghost.js');
const { createGymkhanaRecords, GYMKHANA_RECORDS_KEY } = await mod('src/gymkhana-records.js');
const { createGetawayRecords, GETAWAY_RECORDS_KEY } = await mod('src/getaway-records.js');
const { createDriverRecords, DRIVER_RECORDS_KEY } = await mod('src/getaway-driver-records.js');
const { createTour, recordRound, useRestart } = await mod('src/tour.js');
const { createTourStore, TOUR_STORE_KEY } = await mod('src/tour-store.js');
const { writeHandlingPreference, HANDLING_PREFERENCE_KEY } = await mod('src/handling-preferences.js');
const { writeGhostPreference, GHOST_PREFERENCE_KEY } = await mod('src/ghost-preferences.js');
const { writeMuted, writeAudioPreferences } = await mod('src/audio-preferences.js');
const { gripDriver, driftDriver } = await mod('test/support/drivers.mjs');

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    snapshot() { return Object.fromEntries([...map.entries()].sort(([a], [b]) => a.localeCompare(b))); },
  };
}

// Seed real v0.2.0 and v2 legacy keys before running v0.10.0 so the fixture exercises the full
// v0.2.0 -> v2 -> v3 legacy scoring & fastest-lap fold chain.
const storage = memoryStorage({
  [LEGACY_RECORDS_KEY]: JSON.stringify({
    version: 1,
    tracks: {
      original: { score: 15420, fastestLap: 47.31, bestCombo: 2100 },
      switchback: { score: 9120, fastestLap: 52.08, bestCombo: 880 },
    },
  }),
  [V2_RECORDS_KEY]: JSON.stringify({
    version: 2,
    tracks: {
      original: {
        classic: { score: 19800, fastestLap: 46.9, bestCombo: 2400 },
        revised: { score: 21000, fastestLap: 49.5, bestCombo: 6100 },
      },
      switchback: {
        classic: { score: 11200, fastestLap: 51.2, bestCombo: 1500 },
        revised: { score: 13400, fastestLap: 53.0, bestCombo: 2900 },
      },
    },
  }),
});

const records = createRecords(() => storage);
const ghostStore = createGhostStore(() => storage);
const refGhosts = createReferenceGhosts({
  store: ghostStore,
  bestLapFor: (trackId, handlingId) => records.forTrack(trackId, handlingId).fastestLap,
});
const gymRecords = createGymkhanaRecords(() => storage);
const getawayRecords = createGetawayRecords(() => storage);
const driverRecords = createDriverRecords(() => storage);
const tourStore = createTourStore(() => storage);

// 1. Drive real v0.10.0 circuit runs (Classic & Power on Original & Switchback) to produce real
//    v0.10.0 records AND real v0.10.0 saved reference ghosts (both 'best' and 'reference').
const runSummary = [];
for (const [trackId, handlingId, makeDriver] of [
  ['original', 'classic', gripDriver],
  ['original', 'revised', driftDriver],
  ['switchback', 'classic', gripDriver],
  ['dockyard', 'revised', driftDriver],
]) {
  const game = createGame(trackById(trackId), {
    handling: handlingById(handlingId),
    onRunEvent: (ev) => {
      records.handle(ev);
      refGhosts.handle(ev);
    },
  });
  startRun(game, { track: trackById(trackId), handling: handlingById(handlingId) });
  const drv = makeDriver();
  while (game.state !== 'finished' && game.ticks < 60000) tick(game, drv(game));
  if (game.state !== 'finished') throw new Error(`Run did not finish: ${trackId}/${handlingId}`);
  runSummary.push({
    trackId,
    handlingId,
    score: game.results.score,
    bestLap: game.results.bestLap,
    bestCombo: game.results.bestCombo,
    ghostSaved: refGhosts.slot?.status === 'ok',
    ghostKind: refGhosts.slot?.kind ?? null,
    ghostLapTime: refGhosts.slot?.lapTime ?? null,
  });
}

// 2. Real v0.10.0 Gymkhana records across timed & scored challenges in Classic & Power.
let runId = 100;
for (const [challengeId, handling, value] of [
  ['precision-180', 'classic', 7.42],
  ['precision-180', 'revised', 7.95],
  ['linked-drift', 'classic', 920],
  ['linked-drift', 'revised', 1140],
  ['one-drift', 'classic', 860],
  ['slalom-sprint', 'classic', 14.15],
  ['slalom-sprint', 'revised', 14.88],
]) {
  runId += 1;
  gymRecords.handle({ type: 'start', mode: 'gymkhana', challengeId, handling, runId });
  gymRecords.handle({ type: 'challenge', challengeId, handling, runId, completed: true, value });
}

// 3. Real v0.10.0 Getaway (Get the Footage) Showmanship records.
for (const [challengeId, handling, value] of [
  ['getaway-urban-industrial', 'classic', 6400],
  ['getaway-urban-industrial', 'revised', 8250],
  ['getaway-urban-downtown', 'classic', 5900],
  ['getaway-urban-downtown', 'revised', 7100],
]) {
  runId += 1;
  getawayRecords.handle({ type: 'start', mode: 'gymkhana', challengeId, handling, runId });
  getawayRecords.handle({ type: 'challenge', challengeId, handling, runId, completed: true, value });
}

// 4. Real v0.10.0 Getaway Driver outcome counts.
for (const [handling, outcome] of [
  ['classic', 'ghost'],
  ['classic', 'ghost'],
  ['classic', 'low profile'],
  ['revised', 'lost them'],
]) {
  runId += 1;
  driverRecords.handle({ type: 'start', mode: 'gymkhana', challengeId: 'getaway-driver-downtown', handling, runId });
  driverRecords.handle({ type: 'challenge', challengeId: 'getaway-driver-downtown', handling, runId, completed: true, value: null }, outcome);
}

// 5. Real v0.10.0 Circuit Tour history, bests, and active mid-championship save with Joker & restarts.
let completedTour = { ...createTour({ seed: 202601, length: 'sprint', field: 'club', handling: 'classic' }), attempt: 'v010-done-1' };
tourStore.begin(completedTour);
let prev = completedTour;
while (completedTour.status === 'active') {
  const next = recordRound(completedTour, { score: 14500, joker: completedTour.round === 1 });
  const res = tourStore.update(prev, next);
  if (!res.ok) throw new Error(`Tour finish update failed: ${res.reason}`);
  prev = next;
  completedTour = next;
}
let activeTour = { ...createTour({ seed: 202602, length: 'sprint', field: 'national', handling: 'revised' }), attempt: 'v010-active-1' };
const snap = tourStore.load().snapshot;
if (!tourStore.begin(activeTour, snap).ok) throw new Error('Tour begin active failed');
const afterR1 = recordRound(activeTour, { score: 11200, joker: true, run: { bestLap: 46.8, bestCombo: 2200, spinouts: 1, voidedLaps: 0, forfeited: 0 } });
if (!tourStore.update(activeTour, afterR1).ok) throw new Error('Tour round 1 failed');
const afterRestart = useRestart(afterR1);
if (!tourStore.update(afterR1, afterRestart).ok) throw new Error('Tour restart failed');

// 6. Real v0.10.0 Preferences.
writeHandlingPreference(storage, 'revised');
writeGhostPreference(storage, 'reference');
writeMuted(storage, false);
writeAudioPreferences(storage, { station: 'synth-fm', musicVolume: 65, effectsVolume: 90 });

// Also capture a separate v0.9.0-style Tour save (no `attempt`, no `vehicleId`) for legacy Tour testing.
const v090TourStorage = memoryStorage();
const v090TourStore = createTourStore(() => v090TourStorage);
const v090Tour0 = createTour({ seed: 9090, length: 'sprint', field: 'club', handling: 'classic' });
v090TourStore.begin(v090Tour0);
const v090Tour1 = recordRound(v090Tour0, { score: 9400 });
v090TourStore.update(v090Tour0, v090Tour1);

const fixture = {
  generator: 'generate-v010-fixture.mjs',
  baseline: 'v0.10.0',
  baselineSha: v010Sha,
  expectedBaselineSha: '9cfffde2cd2ca83d263af9c537c381587aecebaf',
  keys: storage.snapshot(),
  v090TourRaw: v090TourStorage.getItem(TOUR_STORE_KEY),
  summary: {
    keyNames: Object.keys(storage.snapshot()),
    keyByteSizes: Object.fromEntries(Object.entries(storage.snapshot()).map(([k, v]) => [k, v.length])),
    runs: runSummary,
    recordsSample: {
      originalClassic: records.forTrack('original', 'classic'),
      originalClassicLegacy: records.legacyForTrack('original', 'classic'),
      originalRevised: records.forTrack('original', 'revised'),
      originalRevisedLegacy: records.legacyForTrack('original', 'revised'),
      switchbackClassic: records.forTrack('switchback', 'classic'),
      dockyardRevised: records.forTrack('dockyard', 'revised'),
    },
    gymkhanaSample: {
      precisionClassic: gymRecords.bestFor('precision-180', 'classic'),
      linkedRevised: gymRecords.bestFor('linked-drift', 'revised'),
      slalomClassic: gymRecords.bestFor('slalom-sprint', 'classic'),
    },
    getawaySample: {
      industrialClassic: getawayRecords.bestFor('getaway-urban-industrial', 'classic'),
      downtownRevised: getawayRecords.bestFor('getaway-urban-downtown', 'revised'),
    },
    driverSample: {
      classic: driverRecords.countsFor('getaway-driver-downtown', 'classic'),
      revised: driverRecords.countsFor('getaway-driver-downtown', 'revised'),
    },
    tourSample: {
      activeCode: afterRestart.code,
      activeRound: afterRestart.round,
      activeRestartsLeft: afterRestart.restartsLeft,
      activeJokerRound: afterRestart.jokerRound,
      historyCount: tourStore.load().history.length,
      bestsKeys: Object.keys(tourStore.load().bests),
    },
  },
};

for (const outPath of [
  resolve('test/fixtures/v0.10.0-legacy-storage.json'),
  resolve('research/v0.11.0-r3-persistence/fixtures/v0.10.0-legacy-storage.json'),
]) {
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(fixture, null, 2)}\n`);
  console.log(`Wrote ${outPath} (${Object.keys(fixture.keys).length} keys, baseline ${v010Sha.slice(0, 7)})`);
}
