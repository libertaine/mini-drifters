// Measures realistic and worst-case ghost storage consumption across all 56 vehicle x track x
// handling slots (4 vehicles x 7 circuits x 2 handling modes), repeated replacements, non-ghost
// storage overhead, and simulated browser quota exhaustion.
//
// Usage:
//   node research/v0.11.0-r3-persistence/harness/measure-ghost-capacity.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createGame, startRun, tick } from '../../../src/game.js';
import { TRACKS, trackById } from '../../../src/track.js';
import { HANDLING_MODES } from '../../../src/handling.js';
import { VEHICLES } from '../../../src/vehicles.js';
import { GHOST_FORMAT, SAMPLE_EVERY } from '../../../src/ghost.js';
import {
  VEHICLE_GHOST_STORE_KEYS,
  MAX_SAVED_TICKS,
  MAX_SAMPLES,
  MAX_ENTRY_CHARS,
  MAX_STORE_CHARS,
  createGhostStore,
  encodeEntry,
  decodeEntry,
  expectedIdentity,
} from '../../../src/ghost-store.js';
import { TUNING } from '../../../src/tuning.js';
import { gripDriver } from '../../../test/support/drivers.mjs';

const TICK_RATE = Math.round(1 / TUNING.simStep);

function quotaStorage(maxUtf16Bytes = Infinity) {
  const map = new Map();
  const usedBytes = () => {
    let total = 0;
    for (const [k, v] of map.entries()) total += (k.length + v.length) * 2;
    return total;
  };
  return {
    map,
    usedBytes,
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) {
      const nextVal = String(v);
      const prev = map.has(k) ? (k.length + map.get(k).length) * 2 : 0;
      const next = (k.length + nextVal.length) * 2;
      if (usedBytes() - prev + next > maxUtf16Bytes) {
        throw Object.assign(new Error('QuotaExceededError'), { name: 'QuotaExceededError' });
      }
      map.set(k, nextVal);
    },
  };
}

// 1. Drive all 56 real vehicle x circuit x handling flying laps and store them in the real store.
const realisticStorage = quotaStorage(5 * 1024 * 1024);
const store = createGhostStore(() => realisticStorage);
const slotMeasurements = [];

for (const vehicle of VEHICLES) {
  const vid = vehicle.identity.id;
  for (const track of TRACKS) {
    for (const handling of HANDLING_MODES) {
      let flying = null;
      const game = createGame(trackById(track.id), {
        handling,
        vehicle,
        onRunEvent: (ev) => {
          if (ev.type === 'ghost' && ev.flying && !flying) flying = ev;
        },
      });
      startRun(game, { track: trackById(track.id), handling, vehicle });
      const drv = gripDriver();
      while (!flying && game.state !== 'finished' && game.ticks < 60000) tick(game, drv(game));
      if (!flying) throw new Error(`No flying lap for ${vid}/${track.id}/${handling.id}`);

      const expect = expectedIdentity(track.id, handling.id, vid);
      const entry = encodeEntry(flying.recording, expect, flying.time, 'best');
      const entryChars = JSON.stringify(entry).length;
      const offerRes = store.offer({
        vehicleId: vid,
        trackId: track.id,
        handlingId: handling.id,
        recording: flying.recording,
        lapTime: flying.time,
        kind: 'best',
      });
      if (!offerRes.saved) throw new Error(`Failed to store ${vid}/${track.id}/${handling.id}: ${offerRes.reason}`);

      slotMeasurements.push({
        vehicleId: vid,
        trackId: track.id,
        handlingId: handling.id,
        lapTimeSec: Number(flying.time.toFixed(3)),
        samples: flying.recording.x.length,
        entryChars,
        entryUtf16Bytes: entryChars * 2,
      });
    }
  }
}

const perVehicleKeyChars = {};
for (const [vid, key] of Object.entries(VEHICLE_GHOST_STORE_KEYS)) {
  const raw = realisticStorage.getItem(key) ?? '';
  perVehicleKeyChars[vid] = { key, chars: raw.length, utf16Bytes: raw.length * 2 };
}
const realisticTotalChars = Object.values(perVehicleKeyChars).reduce((s, x) => s + x.chars, 0);
const entryCharsList = slotMeasurements.map((m) => m.entryChars).sort((a, b) => a - b);

// 2. Measure synthetic worst-case 5-minute (MAX_SAVED_TICKS = 36,000) high-velocity laps.
const worstCase = {};
for (const vehicle of VEHICLES) {
  const vid = vehicle.identity.id;
  const expect = expectedIdentity('original', 'revised', vid);
  const n = MAX_SAMPLES;
  const ticks = Array.from({ length: n }, (_, i) => (i === n - 1 ? MAX_SAVED_TICKS : i * SAMPLE_EVERY));
  const synthetic = {
    format: GHOST_FORMAT,
    track: expect.track,
    rules: expect.rules,
    tickRate: TICK_RATE,
    sampleEvery: SAMPLE_EVERY,
    durationTicks: MAX_SAVED_TICKS,
    ticks,
    x: ticks.map((t) => 300 * Math.cos(t / 2000) - 123.456),
    y: ticks.map((t) => 300 * Math.sin(t / 2000) + 98.765),
    heading: ticks.map((t) => t / 2000 + Math.PI / 2 + 0.3 * Math.sin(t / 37)),
    ...(vid !== 'muscle' ? { vehicleId: vid } : {}),
  };
  const entry = encodeEntry(synthetic, expect, MAX_SAVED_TICKS / TICK_RATE, 'reference');
  const decoded = decodeEntry(entry, expect);
  if (!decoded.ok) throw new Error(`Worst-case entry failed decode for ${vid}: ${decoded.reason}`);
  const chars = JSON.stringify(entry).length;
  worstCase[vid] = {
    entryChars: chars,
    entryUtf16Bytes: chars * 2,
    fitsMaxEntryChars: chars <= MAX_ENTRY_CHARS,
    fourteenSlotsChars: chars * 14,
    fourteenSlotsUtf16MiB: Number(((chars * 14 * 2) / (1024 * 1024)).toFixed(3)),
    fitsMaxStoreChars: chars * 14 <= MAX_STORE_CHARS,
  };
}
const worstCase56Chars = Object.values(worstCase).reduce((s, w) => s + w.fourteenSlotsChars, 0);

// 3. Repeated replacement test (50 sequential replacements -> zero bloat).
const repStorage = quotaStorage(5 * 1024 * 1024);
const repStore = createGhostStore(() => repStorage);
const sportExpect = expectedIdentity('original', 'revised', 'sport');
const baseLap = slotMeasurements.find((m) => m.vehicleId === 'sport' && m.trackId === 'original' && m.handlingId === 'revised');
let sportGameLap = null;
{
  const g = createGame(trackById('original'), {
    handling: HANDLING_MODES[1],
    vehicle: VEHICLES[3],
    onRunEvent: (ev) => { if (ev.type === 'ghost' && ev.flying && !sportGameLap) sportGameLap = ev; },
  });
  startRun(g, { track: trackById('original'), handling: HANDLING_MODES[1], vehicle: VEHICLES[3] });
  const d = gripDriver();
  while (!sportGameLap && g.ticks < 60000) tick(g, d(g));
}
let sizeAfterFirst = 0;
let sizeAfterFifty = 0;
for (let i = 0; i < 50; i += 1) {
  const durationTicks = sportGameLap.recording.durationTicks;
  const lapTime = durationTicks / TICK_RATE;
  // Slightly faster synthetic lap each iteration by trimming 0 ticks? Instead replace corrupt/older or trim 4 ticks per step while keeping valid.
  const trim = i * SAMPLE_EVERY;
  const rec = {
    ...sportGameLap.recording,
    durationTicks: durationTicks - trim,
    ticks: sportGameLap.recording.ticks.slice(0, sportGameLap.recording.ticks.length - i),
    x: sportGameLap.recording.x.slice(0, sportGameLap.recording.x.length - i),
    y: sportGameLap.recording.y.slice(0, sportGameLap.recording.y.length - i),
    heading: sportGameLap.recording.heading.slice(0, sportGameLap.recording.heading.length - i),
  };
  rec.ticks[rec.ticks.length - 1] = rec.durationTicks;
  const res = repStore.offer({
    vehicleId: 'sport',
    trackId: 'original',
    handlingId: 'revised',
    recording: rec,
    lapTime: rec.durationTicks / TICK_RATE,
    kind: 'best',
  });
  if (!res.saved) throw new Error(`Replacement ${i} failed: ${res.reason}`);
  const len = repStorage.getItem(VEHICLE_GHOST_STORE_KEYS.sport).length;
  if (i === 0) sizeAfterFirst = len;
  sizeAfterFifty = len;
}

// 4. Quota exhaustion isolation test under tight 100 KiB UTF-16 budget.
const tightBudget = 100 * 1024; // 100 KiB UTF-16 (~50k chars)
const tightStorage = quotaStorage(tightBudget);
const tightStore = createGhostStore(() => tightStorage);
tightStorage.setItem('mini-drifters-records-v3', JSON.stringify({ version: 3, tracks: { original: { classic: { fastestLap: 45.0, scoring: { 'scoring-2': { score: 12000, bestCombo: 4000 } } } } } }));
const muscleBefore = tightStorage.getItem('mini-drifters-records-v3');
// Save one Muscle ghost first (succeeds)
let muscleFlying = null;
{
  const g = createGame(trackById('original'), { onRunEvent: (ev) => { if (ev.type === 'ghost' && ev.flying && !muscleFlying) muscleFlying = ev; } });
  startRun(g);
  const d = gripDriver();
  while (!muscleFlying && g.ticks < 60000) tick(g, d(g));
}
const mSave = tightStore.offer({ vehicleId: 'muscle', trackId: 'original', handlingId: 'classic', recording: muscleFlying.recording, lapTime: muscleFlying.time, kind: 'best' });
const muscleGhostBefore = tightStorage.getItem(VEHICLE_GHOST_STORE_KEYS.muscle);
// Fill Sport until QuotaExceededError triggers
let quotaHit = false;
let quotaReason = null;
for (const track of TRACKS) {
  let fly = null;
  const g = createGame(trackById(track.id), {
    handling: HANDLING_MODES[1],
    vehicle: VEHICLES[3],
    onRunEvent: (ev) => { if (ev.type === 'ghost' && ev.flying && !fly) fly = ev; },
  });
  startRun(g, { track: trackById(track.id), handling: HANDLING_MODES[1], vehicle: VEHICLES[3] });
  const d = gripDriver();
  while (!fly && g.ticks < 60000) tick(g, d(g));
  const res = tightStore.offer({ vehicleId: 'sport', trackId: track.id, handlingId: 'revised', recording: fly.recording, lapTime: fly.time, kind: 'best' });
  if (!res.saved) {
    quotaHit = true;
    quotaReason = res.reason;
    break;
  }
}

const report = {
  measuredAt: new Date().toISOString(),
  slotCount: slotMeasurements.length,
  expectedSlots: VEHICLES.length * TRACKS.length * HANDLING_MODES.length,
  caps: { MAX_SAVED_TICKS, MAX_SAMPLES, MAX_ENTRY_CHARS, MAX_STORE_CHARS },
  realistic: {
    minEntryChars: entryCharsList[0],
    medianEntryChars: entryCharsList[Math.floor(entryCharsList.length / 2)],
    meanEntryChars: Math.round(entryCharsList.reduce((a, b) => a + b, 0) / entryCharsList.length),
    maxEntryChars: entryCharsList[entryCharsList.length - 1],
    perVehicleKeys: perVehicleKeyChars,
    totalChars56Slots: realisticTotalChars,
    totalUtf16Bytes56Slots: realisticTotalChars * 2,
    totalUtf16MiB56Slots: Number(((realisticTotalChars * 2) / (1024 * 1024)).toFixed(3)),
    percentOf5MiBQuota: Number((((realisticTotalChars * 2) / (5 * 1024 * 1024)) * 100).toFixed(2)),
  },
  worstCase5Min: {
    perVehicle: worstCase,
    combined56SlotsChars: worstCase56Chars,
    combined56SlotsUtf16MiB: Number(((worstCase56Chars * 2) / (1024 * 1024)).toFixed(3)),
    exceeds5MiBOriginQuota: worstCase56Chars * 2 > 5 * 1024 * 1024,
  },
  repeatedReplacement: {
    iterations: 50,
    sizeAfterFirst,
    sizeAfterFifty,
    noBloat: sizeAfterFifty <= sizeAfterFirst,
  },
  quotaExhaustionIsolation: {
    tightBudgetBytes: tightBudget,
    muscleGhostSavedInitially: mSave.saved,
    quotaHit,
    quotaReason,
    muscleRecordsPreservedByteForByte: tightStorage.getItem('mini-drifters-records-v3') === muscleBefore,
    muscleGhostPreservedByteForByte: tightStorage.getItem(VEHICLE_GHOST_STORE_KEYS.muscle) === muscleGhostBefore,
  },
  slots: slotMeasurements,
};

mkdirSync(resolve('research/v0.11.0-r3-persistence'), { recursive: true });
const outFile = resolve('research/v0.11.0-r3-persistence/capacity-results.json');
writeFileSync(outFile, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({
  slotCount: report.slotCount,
  realistic: report.realistic,
  worstCase5Min: report.worstCase5Min,
  repeatedReplacement: report.repeatedReplacement,
  quotaExhaustionIsolation: report.quotaExhaustionIsolation,
}, null, 2));
