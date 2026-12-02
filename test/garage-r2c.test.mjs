// Automated unit qualification suite for Mini Drifters v0.11.0 R2C
// (Production Vehicle Selection, Persistent Preference & Garage UI).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  VEHICLE_PREFERENCE_KEY,
  readVehiclePreference,
  writeVehiclePreference,
} from '../src/vehicle-preferences.js';
import { vehicleRatings, vehicleShowcaseMeta } from '../src/garage-ui.js';
import {
  VEHICLES,
  VEHICLE_IDS,
  DEFAULT_VEHICLE_ID,
  RETIRED_RESEARCH_VEHICLE_IDS,
  MUSCLE_VEHICLE,
  ROADSTER_VEHICLE,
  STREET_VEHICLE,
  SPORT_VEHICLE,
} from '../src/vehicles.js';
import { HANDLING_MODES } from '../src/handling.js';
import { HANDLING_PREFERENCE_KEY } from '../src/handling-preferences.js';
import { GHOST_PREFERENCE_KEY } from '../src/ghost-preferences.js';
import { RECORDS_KEY } from '../src/records.js';
import { GYMKHANA_RECORDS_KEY } from '../src/gymkhana-records.js';
import { GETAWAY_RECORDS_KEY } from '../src/getaway-records.js';
import { DRIVER_RECORDS_KEY } from '../src/getaway-driver-records.js';
import { GHOST_STORE_KEY } from '../src/ghost-store.js';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  let writes = 0;
  return {
    get writes() { return writes; },
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { writes += 1; map.set(key, String(value)); },
  };
}

test('vehicle preference uses a dedicated storage key, defaults to Muscle, and never writes on read', () => {
  assert.equal(VEHICLE_PREFERENCE_KEY, 'mini-drifters-vehicle');
  const otherKeys = [
    HANDLING_PREFERENCE_KEY, GHOST_PREFERENCE_KEY, RECORDS_KEY,
    GYMKHANA_RECORDS_KEY, GETAWAY_RECORDS_KEY, DRIVER_RECORDS_KEY, GHOST_STORE_KEY,
    'mini-drifters-tour-v1', 'mini-drifters-audio-v1',
  ];
  assert.ok(!otherKeys.includes(VEHICLE_PREFERENCE_KEY), 'vehicle preference key is isolated from all existing keys');

  const store = memoryStorage();
  assert.equal(readVehiclePreference(store), DEFAULT_VEHICLE_ID);
  assert.equal(store.writes, 0, 'reading empty storage never writes');
  assert.equal(readVehiclePreference(null), DEFAULT_VEHICLE_ID);
  assert.equal(readVehiclePreference(undefined), DEFAULT_VEHICLE_ID);
  assert.equal(readVehiclePreference({ getItem() { throw new Error('blocked'); } }), DEFAULT_VEHICLE_ID);
});

test('vehicle preference round-trips all 4 valid IDs and safely rejects unknown, retired, or failing writes', () => {
  const store = memoryStorage();
  for (const id of VEHICLE_IDS) {
    assert.equal(writeVehiclePreference(store, id), true, id);
    assert.equal(readVehiclePreference(store), id, id);
  }
  const writesAfterValid = store.writes;

  for (const bad of ['', 'unknown', 'SPORT', 'Muscle', 'roadster-c', ...RETIRED_RESEARCH_VEHICLE_IDS, null, undefined, 42]) {
    assert.equal(writeVehiclePreference(store, bad), false, `reject write ${String(bad)}`);
    const corrupt = memoryStorage({ [VEHICLE_PREFERENCE_KEY]: String(bad) });
    assert.equal(readVehiclePreference(corrupt), DEFAULT_VEHICLE_ID, `fallback read ${String(bad)}`);
    assert.equal(corrupt.writes, 0, 'corrupt read never mutates storage');
  }
  assert.equal(store.writes, writesAfterValid, 'invalid writes leave storage untouched');

  const throwing = { setItem() { throw new Error('quota'); } };
  assert.equal(writeVehiclePreference(throwing, 'sport'), false);
  assert.equal(writeVehiclePreference(null, 'sport'), false);
});

test('garage showcase ratings & metadata reflect frozen registry traits and scope S2 exclusively to Sport Power', () => {
  for (const vehicle of VEHICLES) {
    for (const mode of HANDLING_MODES) {
      const ratings = vehicleRatings(vehicle, mode.id);
      assert.ok(Object.isFrozen(ratings));
      for (const [k, val] of Object.entries(ratings)) {
        assert.ok(Number.isInteger(val) && val >= 35 && val <= 98, `${vehicle.identity.id}/${mode.id}.${k}=${val}`);
      }

      const meta = vehicleShowcaseMeta(vehicle, mode.id);
      assert.ok(Object.isFrozen(meta));
      assert.equal(meta.id, vehicle.identity.id);
      assert.equal(meta.name, vehicle.identity.name);
      assert.equal(meta.shortName, vehicle.identity.shortName);
      assert.equal(meta.handlingId, mode.id);
      assert.equal(meta.s2Active, vehicle.identity.id === 'sport' && mode.id === 'revised');
      assert.equal(meta.protectedData, false);
      assert.equal(meta.tourLocked, vehicle.identity.id !== 'muscle');
      assert.ok(meta.footprint.includes('m') && meta.footprint.includes('kg'));
      assert.ok(meta.engineBadge.length > 5 && meta.description.length > 20);
      assert.ok(meta.statusNote.length > 20);
    }
  }

  // Distinct ratings across the 4 vehicles reflecting their real frozen specs
  const rMuscle = vehicleRatings(MUSCLE_VEHICLE, 'revised');
  const rRoadster = vehicleRatings(ROADSTER_VEHICLE, 'revised');
  const rStreet = vehicleRatings(STREET_VEHICLE, 'revised');
  const rSport = vehicleRatings(SPORT_VEHICLE, 'revised');
  assert.ok(rRoadster.agility > rMuscle.agility, 'Roadster shows higher agility than Muscle');
  assert.ok(rStreet.agility > rMuscle.agility, 'Street shows higher agility than Muscle');
  assert.ok(rMuscle.speed > rSport.speed && rSport.speed > rStreet.speed && rStreet.speed > rRoadster.speed,
    'Top speed ordering matches frozen registry (Muscle > Sport > Street > Roadster)');
  assert.ok(rSport.power > rRoadster.power && rMuscle.power > rRoadster.power, 'Sport & Muscle lead power');
});

test('R2C production hygiene: dev vehicle bar removed, refreshed slogan active, zero audio leaks in Garage UI', () => {
  assert.equal(existsSync(new URL('../dev/r2b-vehicle-bar.js', import.meta.url)), false, 'dev/r2b-vehicle-bar.js deleted');
  assert.equal(existsSync(new URL('../dev', import.meta.url)), false, 'dev/ directory removed');

  const serverText = readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(serverText, /DEV_VEHICLES|r2b-vehicle-bar/);

  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /FOUR DRIFT CARS\. ZERO GOOD IDEAS\./);
  assert.match(html, /id="garage-open"/);
  assert.match(html, /id="garage-menu"/);
  assert.match(html, /id="garage-s2-badge"[^>]*>Extended Recovery</);
  assert.doesNotMatch(html, /S2 Recovery/i);
  assert.doesNotMatch(html, /r2b-vehicle-bar/);

  for (const mod of ['../src/garage-ui.js', '../src/vehicle-preferences.js']) {
    const src = readFileSync(new URL(mod, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /audio|AudioContext/i, `${mod} contains no audio references`);
    assert.doesNotMatch(src, /roadster-lab|\/dev\//i, `${mod} has zero research/dev dependencies`);
  }
});
