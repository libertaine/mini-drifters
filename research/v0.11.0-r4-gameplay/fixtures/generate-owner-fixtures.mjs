// Generates isolated, schema-valid optional owner-evaluation localStorage fixtures
// under research/v0.11.0-r4-gameplay/fixtures/owner-evaluation-fixtures.json.
// Never imported or served by production gameplay (server.mjs blocks research/).
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createTour, recordRound } from '../../../src/tour.js';
import { TOUR_STORE_KEY, VEHICLE_TOUR_STORE_KEYS, createTourStore, readTourStore } from '../../../src/tour-store.js';
import { LINKED_DRIFT, PRECISION_180 } from '../../../src/gymkhana.js';
import { recordRules } from '../../../src/gymkhana-records.js';
import { GETAWAY_MISSIONS } from '../../../src/getaway-missions.js';

function memStorage() {
  const map = new Map();
  return {
    map,
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    dump() { return Object.fromEntries([...map.entries()]); },
  };
}

// Fixture A: Multi-vehicle active championships (Sport Power at Round 4/4 double-points final,
// Roadster Classic at Round 3/4 with Joker available, Muscle Classic at Round 2/4 in legacy key).
const sA = memStorage();
const storeA = createTourStore(() => sA);

// 1. Sport Power Sprint National — driven through Rounds 1-3, entering decisive Round 4/4 Final!
let sp = { ...createTour({ seed: 20261104, length: 'sprint', field: 'national', handling: 'revised', vehicleId: 'sport' }), attempt: 'eval-sp-final' };
assert.equal(storeA.begin(sp, null).ok, true);
for (let r = 0; r < 3; r += 1) {
  const target = r === 1 ? sp.marks[r][0].score + 250 : sp.marks[r][1].score + 120;
  const nxt = recordRound(sp, { score: target, joker: r === 1 });
  assert.equal(storeA.update(sp, nxt).ok, true);
  sp = nxt;
}
assert.equal(sp.round, 3);

// 2. Roadster Classic Sprint Club — driven through Rounds 1-2, entering Round 3/4 (Joker last chance!)
let rd = { ...createTour({ seed: 20261103, length: 'sprint', field: 'club', handling: 'classic', vehicleId: 'roadster' }), attempt: 'eval-rd-r3' };
assert.equal(storeA.begin(rd, null).ok, true);
for (let r = 0; r < 2; r += 1) {
  const nxt = recordRound(rd, { score: rd.marks[r][1].score + 80 });
  assert.equal(storeA.update(rd, nxt).ok, true);
  rd = nxt;
}
assert.equal(rd.round, 2);

// 3. Muscle Classic Sprint Club — driven through Round 1, in legacy mini-drifters-tour-v1
let ms = { ...createTour({ seed: 20261101, length: 'sprint', field: 'club', handling: 'classic', vehicleId: 'muscle' }), attempt: 'eval-ms-r2' };
assert.equal(storeA.begin(ms, null).ok, true);
const msNext = recordRound(ms, { score: ms.marks[0][0].score + 100 });
assert.equal(storeA.update(ms, msNext).ok, true);

// Validate every generated Tour key
assert.equal(readTourStore(sA.getItem(TOUR_STORE_KEY), 'muscle').status, 'ok');
assert.equal(readTourStore(sA.getItem(VEHICLE_TOUR_STORE_KEYS.roadster), 'roadster').status, 'ok');
assert.equal(readTourStore(sA.getItem(VEHICLE_TOUR_STORE_KEYS.sport), 'sport').status, 'ok');

const fixtureA = {
  description: 'Simultaneous active Tours: Sport Power National at Round 4/4 (double-points final), Roadster Classic Club at Round 3/4 (Joker last chance), and Muscle Classic Club at Round 2/4.',
  storageKeys: {
    ...sA.dump(),
    'mini-drifters-vehicle': 'sport',
    'mini-drifters-handling': 'revised',
  },
};

// Fixture B: Pre-R4 raw Roadster Gymkhana & Getaway bests (immediately derive Gold medals in R4)
const dtEnv = GETAWAY_MISSIONS[0].environments[0];
const indEnv = GETAWAY_MISSIONS[0].environments[1];
const fixtureB = {
  description: 'Pre-R4 raw Roadster Gymkhana (Linked Drift Power 560, Precision 180 Classic 7.95s) and Getaway (Downtown Power 1,350, Industrial Classic 1,020) personal bests to verify automatic calibrated medal derivation.',
  storageKeys: {
    'mini-drifters-vehicle': 'roadster',
    'mini-drifters-handling': 'revised',
    'mini-drifters-vehicle-gymkhana-v1': JSON.stringify({
      version: 1,
      vehicles: {
        roadster: {
          challenges: {
            'linked-drift': { revised: { [recordRules(LINKED_DRIFT)]: { best: 560 } } },
            'precision-180': { classic: { [recordRules(PRECISION_180)]: { best: 7.95 } } },
          },
        },
      },
    }),
    'mini-drifters-vehicle-getaway-v1': JSON.stringify({
      version: 1,
      vehicles: {
        roadster: {
          missions: {
            'get-the-footage': {
              downtown: { revised: { [recordRules(dtEnv)]: { best: 1350 } } },
              industrial: { classic: { [recordRules(indEnv)]: { best: 1020 } } },
            },
          },
        },
      },
    }),
  },
};

mkdirSync(new URL('.', import.meta.url), { recursive: true });
writeFileSync(
  new URL('./owner-evaluation-fixtures.json', import.meta.url),
  `${JSON.stringify({ generatedAt: new Date().toISOString(), fixtures: { multiVehicleTours: fixtureA, preR4RawBests: fixtureB } }, null, 2)}\n`,
);
console.log('Generated schema-validated owner-evaluation-fixtures.json');
