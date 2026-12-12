// v0.13.0 CTRL-R2: configurable controller presentation and gameplay camera.
// Pure-module checks: camera parity and research provenance, presentation profile precedence,
// preference persistence, input modality, prompt truthfulness, bounded guidance writes and the
// standalone DMI platform hint.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import {
  BASELINE_VIEW, CAMERA_IDS, CAMERA_MODES, DEFAULT_CAMERA_ID, apparentVehiclePixels, cameraById, createCameraState,
  effectiveZoomFor, isValidCameraId, resetCameraState, stepCamera,
} from '../src/camera.js';
import {
  FALLBACK_FORM_FACTOR, PROFILE_DEFAULTS, PROFILE_IDS, detectFormFactor, readPlatformHint, resolvePresentation, validatePlatformHint,
} from '../src/presentation-profile.js';
import {
  NO_PRESENTATION_CHOICES, PRESENTATION_PREFERENCE_KEY, readPresentationPreferences, writePresentationPreferences,
} from '../src/presentation-preferences.js';
import { createPresentation } from '../src/presentation.js';
import { InputDeviceTracker, isIntentionalKey, readExtendedPad } from '../src/input-modality.js';
import {
  CONTROLLER_REFERENCE_GROUPS, CONTROLLER_STYLES, CONTROLLER_STYLE_IDS, GLYPHS, RETIRED_CONTROLLER_STYLE, SCREEN_TITLES,
  controllerStyleById, resolveScreenActions,
} from '../src/controller-prompts.js';
import {
  GUIDANCE_CAPS, GUIDANCE_STORAGE_KEY, MASTERY_SKILLS, classifyComboRisk, createGuidanceObserver, createGuidanceStore, sanitizeGuidanceState,
} from '../src/controller-guidance.js';
import { profileNote, cameraNote, controllerStyleNote } from '../src/presentation-options-ui.js';
import { createGame, startRun, tick } from '../src/game.js';
import { trackById } from '../src/track.js';
import { VEHICLES, vehicleById } from '../src/vehicles.js';
import { handlingById } from '../src/handling.js';
import { PRECISION_180 } from '../src/gymkhana.js';
import { driftDriver } from './support/drivers.mjs';

const require = createRequire(import.meta.url);
const policy = require('../desktop/policy.cjs');

const makePad = (over = {}) => ({
  index: 0,
  id: 'Steam Virtual Gamepad',
  mapping: 'standard',
  connected: true,
  axes: [0, 0, 0, 0],
  buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
  ...over,
});

function memoryStorage(initial = {}, { failWrites = false, failReads = false } = {}) {
  const map = new Map(Object.entries(initial));
  const log = [];
  return {
    log,
    map,
    getItem(k) { if (failReads) throw new Error('denied'); return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { log.push(['set', k]); if (failWrites) throw new Error('QuotaExceededError'); map.set(k, String(v)); },
    removeItem(k) { log.push(['remove', k]); if (failWrites) throw new Error('denied'); map.delete(k); },
  };
}

// --- Camera -----------------------------------------------------------------------------------

test('camera modes: production ids and names, research ids only as metadata, Classic is the renderer default', () => {
  assert.deepEqual(CAMERA_IDS, ['classic', 'moderate', 'close', 'dynamic', 'look-ahead']);
  assert.deepEqual(CAMERA_MODES.map((c) => c.researchId), ['Z0', 'Z1', 'Z2', 'Z3', 'Z4']);
  assert.deepEqual(CAMERA_MODES.map((c) => c.label), ['Classic', 'Moderate', 'Close', 'Dynamic', 'Look-Ahead']);
  for (const c of CAMERA_MODES) {
    assert.doesNotMatch(`${c.label} ${c.note}`, /\bZ[0-4]\b|research|ctrl/i, `${c.id}: player text carries no research label`);
  }
  assert.equal(DEFAULT_CAMERA_ID, 'classic');
  assert.equal(cameraById('nope').id, 'classic');
  assert.equal(isValidCameraId('z4'), false, 'research ids are not production ids');
  assert.equal(isValidCameraId('look-ahead'), true);
});

test('camera projection is the accepted CTRL-R0A research code (79307c4) with only mode ids renamed', () => {
  // SHA-256 of src/ctrl-camera.js at 79307c4 is f99399ab…; its projection body (from `const DEG`)
  // with 'z0'..'z4' renamed hashes to the value below (RESEARCH_PROVENANCE.md shows the derivation).
  const text = readFileSync(new URL('../src/camera.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const body = text.slice(text.indexOf('const DEG = Math.PI / 180;'));
  assert.equal(createHash('sha256').update(body).digest('hex'), 'c8b5a1c5a6e653272718e676c1a9725f46c9b28032f1e5947916880339d15421');
  assert.deepEqual({ ...BASELINE_VIEW }, { zoomSlow: 11.5, zoomFast: 8.2, zoomRate: 1.2, lookAhead: 0.75, lookAheadMax: 28, followRate: 5, referenceHeight: 760 });
});

test('Classic reproduces the v0.12.0 camera arithmetic exactly, and dt=0 never moves any camera', () => {
  const game = createGame(trackById('original'), { handling: handlingById('revised'), vehicle: vehicleById('sport') });
  startRun(game);
  const driver = driftDriver();
  const cam = { x: game.car.x, y: game.car.y, zoom: BASELINE_VIEW.zoomSlow };
  const ref = { ...cam };
  const state = createCameraState(BASELINE_VIEW.zoomSlow);
  const dt = 1 / 60;
  for (let frame = 0; frame < 360; frame += 1) {
    tick(game, driver(game));
    tick(game, driver(game));
    const { car } = game;
    const pose = { x: car.x, y: car.y, heading: car.heading };
    // v0.12.0 src/render.js updateCamera(), verbatim.
    const topSpeed = game.vehicle.powertrain.topSpeed;
    const ratio = Math.min(1, car.speed / topSpeed);
    const scale = Math.max(0.75, 800 / 760);
    const targetZoom = (11.5 + (8.2 - 11.5) * ratio) * scale;
    ref.zoom += (targetZoom - ref.zoom) * Math.min(1, 1.2 * dt);
    let lx = car.vx * 0.75;
    let ly = car.vy * 0.75;
    const len = Math.hypot(lx, ly);
    if (len > 28) { lx *= 28 / len; ly *= 28 / len; }
    const f = Math.min(1, 5 * dt);
    ref.x += (pose.x + lx - ref.x) * f;
    ref.y += (pose.y + ly - ref.y) * f;
    stepCamera(cam, state, { cameraId: 'classic', car, pose, dt, width: 1280, height: 800, game, topSpeed });
    assert.equal(cam.zoom, ref.zoom, `zoom at frame ${frame}`);
    assert.equal(cam.x, ref.x, `x at frame ${frame}`);
    assert.equal(cam.y, ref.y, `y at frame ${frame}`);
  }
  for (const mode of CAMERA_IDS) {
    const still = { x: 42.5, y: -17.25, zoom: 10.75 };
    stepCamera(still, createCameraState(still.zoom), {
      cameraId: mode, car: game.car, pose: { x: game.car.x, y: game.car.y, heading: game.car.heading },
      dt: 0, width: 1280, height: 800, game, topSpeed: game.vehicle.powertrain.topSpeed,
    });
    assert.deepEqual(still, { x: 42.5, y: -17.25, zoom: 10.75 }, `${mode}: dt=0 leaves the camera alone`);
  }
});

test('camera modes keep their research framing: zoom ratios, Dynamic anti-pump, Look-Ahead drift/spin/reverse/slew, HUD band', () => {
  const z = (id, r) => effectiveZoomFor(id, r, 800);
  for (const r of [0, 0.5, 1]) {
    assert.ok(Math.abs(z('moderate', r) / z('classic', r) - 1.15) < 1e-9);
    assert.ok(Math.abs(z('close', r) / z('classic', r) - 1.30) < 1e-9);
    assert.ok(Math.abs(z('look-ahead', r) / z('classic', r) - 1.22) < 1e-9);
  }
  const scale = 800 / 760;
  assert.ok(Math.abs(z('dynamic', 0) - 15.2 * scale) < 1e-9, 'Dynamic 15.2 px/m at rest');
  assert.ok(Math.abs(z('dynamic', 1) - 8.8 * scale) < 1e-9, 'Dynamic 8.8 px/m at top speed');
  assert.ok(Math.abs(effectiveZoomFor('dynamic', 0, 800, true) - 13.8 * scale) < 1e-9, 'Dynamic reduced motion 13.8 px/m');
  assert.ok(Math.abs(effectiveZoomFor('dynamic', 1, 800, true) - 9.4 * scale) < 1e-9, 'Dynamic reduced motion 9.4 px/m');
  for (const v of VEHICLES) {
    const p0 = apparentVehiclePixels(v, z('classic', 1));
    const p2 = apparentVehiclePixels(v, z('close', 1));
    assert.ok(Math.abs(p2.lengthPx / p0.lengthPx - 1.3) < 1e-9, `${v.identity.id}: Close draws the car 30% larger`);
  }

  // Dynamic zooms out for speed faster than it zooms back in.
  const game = createGame(trackById('runway-27'), { handling: handlingById('revised'), vehicle: vehicleById('sport') });
  startRun(game);
  const out = { x: 0, y: 0, zoom: z('dynamic', 0) };
  const outState = createCameraState(out.zoom);
  outState.lastMode = 'dynamic';
  stepCamera(out, outState, { cameraId: 'dynamic', car: { ...game.car, speed: 38, forwardSpeed: 38, vx: 38, vy: 0, slipAngle: 0, yawRate: 0, reversing: false }, pose: { x: 0, y: 0, heading: 0 }, dt: 0.05, width: 1280, height: 800, game, topSpeed: 40.5 });
  const back = { x: 0, y: 0, zoom: z('dynamic', 1) };
  const backState = createCameraState(back.zoom);
  backState.lastMode = 'dynamic';
  backState.smoothSpeedRatio = 1;
  stepCamera(back, backState, { cameraId: 'dynamic', car: { ...game.car, speed: 5, forwardSpeed: 5, vx: 5, vy: 0, slipAngle: 0, yawRate: 0, reversing: false }, pose: { x: 0, y: 0, heading: 0 }, dt: 0.05, width: 1280, height: 800, game, topSpeed: 40.5 });
  assert.ok(z('dynamic', 0) - out.zoom > back.zoom - z('dynamic', 1));

  // Look-Ahead follows travel, not a sideways nose; pulls back in a spin; calm in reverse; slew-limited.
  const pad = { mode: 'practice', state: 'racing', track: { pad: true }, trackInfo: null };
  const drifting = { x: 0, y: 0, vx: 26, vy: 0, speed: 26, forwardSpeed: 18, heading: 50 * Math.PI / 180, slipAngle: -50 * Math.PI / 180, yawRate: 0.6, reversing: false };
  const before = structuredClone(drifting);
  const dCam = { x: 0, y: 0, zoom: z('look-ahead', 1) };
  const dState = createCameraState(dCam.zoom);
  for (let i = 0; i < 60; i += 1) stepCamera(dCam, dState, { cameraId: 'look-ahead', car: drifting, pose: { x: 0, y: 0, heading: drifting.heading }, dt: 1 / 60, width: 1280, height: 800, game: pad, topSpeed: 40.5 });
  assert.deepEqual(drifting, before, 'the camera never writes to the car');
  assert.ok(dCam.x > 18 && Math.abs(dCam.y) < 0.05);
  const sCam = { ...dCam };
  const sState = { ...dState };
  for (let i = 0; i < 60; i += 1) stepCamera(sCam, sState, { cameraId: 'look-ahead', car: { ...drifting, slipAngle: 80 * Math.PI / 180, yawRate: 5.2 }, pose: { x: 0, y: 0, heading: 1.4 }, dt: 1 / 60, width: 1280, height: 800, game: pad, topSpeed: 40.5 });
  assert.ok(Math.hypot(sCam.x, sCam.y) < Math.hypot(dCam.x, dCam.y) * 0.4);
  const rCam = { x: 0, y: 0, zoom: z('look-ahead', 0) };
  const rState = createCameraState(rCam.zoom);
  for (let i = 0; i < 90; i += 1) stepCamera(rCam, rState, { cameraId: 'look-ahead', car: { x: 0, y: 0, vx: -8, vy: 0, speed: 8, forwardSpeed: -8, heading: 0, slipAngle: 0, yawRate: 0, reversing: true }, pose: { x: 0, y: 0, heading: 0 }, dt: 1 / 60, width: 1280, height: 800, game: pad, topSpeed: 40.5 });
  assert.ok(rCam.x < -1.5 && Math.abs(rCam.x) <= 5.55);
  const fState = createCameraState(z('look-ahead', 1));
  fState.smoothLx = 24;
  fState.lastMode = 'look-ahead';
  stepCamera({ x: 24, y: 0, zoom: z('look-ahead', 1) }, fState, { cameraId: 'look-ahead', car: { x: 0, y: 0, vx: -28, vy: 0, speed: 28, forwardSpeed: 28, heading: Math.PI, slipAngle: 0, yawRate: 0, reversing: false }, pose: { x: 0, y: 0, heading: Math.PI }, dt: 1 / 60, width: 1280, height: 800, game: pad, topSpeed: 40.5 });
  assert.ok(Math.abs(fState.smoothLx - 24) <= 36 / 60 + 1e-9);
  for (const mode of ['moderate', 'close', 'dynamic', 'look-ahead']) {
    const cam = { x: 0, y: 0, zoom: z(mode, 1) };
    const st = createCameraState(cam.zoom);
    for (let i = 0; i < 180; i += 1) stepCamera(cam, st, { cameraId: mode, car: { x: 0, y: 0, vx: 0, vy: -42, speed: 42, forwardSpeed: 42, heading: -Math.PI / 2, slipAngle: 0, yawRate: 0, reversing: false }, pose: { x: 0, y: 0, heading: -Math.PI / 2 }, dt: 1 / 60, width: 1280, height: 800, game: pad, topSpeed: 42 });
    const y = 400 - cam.y * cam.zoom;
    assert.ok(y > 140 && y < 660, `${mode}: car stays inside the HUD-safe band (${y.toFixed(1)})`);
  }

  // Every mode keeps the Gymkhana ready-state focus.
  const gym = createGame(PRECISION_180.track, { handling: handlingById('classic'), vehicle: vehicleById('muscle') });
  startRun(gym, { mode: 'gymkhana', challenge: PRECISION_180 });
  for (const mode of CAMERA_IDS) {
    const cam = { x: gym.car.x, y: gym.car.y, zoom: z(mode, 0) };
    const st = createCameraState(cam.zoom);
    for (let i = 0; i < 120; i += 1) stepCamera(cam, st, { cameraId: mode, car: gym.car, pose: { x: gym.car.x, y: gym.car.y, heading: 0 }, dt: 1 / 60, width: 1280, height: 800, game: gym, topSpeed: 42 });
    const sx = 640 + (gym.car.x - cam.x) * cam.zoom;
    // Classic keeps v0.12.0's halfway framing exactly; the closer modes clamp it inside the HUD margins.
    const [lo, hi] = mode === 'classic' ? [60, 1220] : [180, 1100];
    assert.ok(sx > lo && sx < hi, `${mode}: Gymkhana focus keeps the car in view (${sx.toFixed(1)})`);
  }
  const st = createCameraState(5);
  st.smoothLx = 3;
  resetCameraState(st, 9);
  assert.equal(st.smoothLx, 0);
  assert.equal(st.targetZoom, 9);
});

test('switching camera mid-run changes only the view: the simulation is identical under every mode', () => {
  const run = (modeAt) => {
    const game = createGame(trackById('switchback'), { handling: handlingById('classic'), vehicle: vehicleById('muscle') });
    startRun(game);
    const driver = driftDriver();
    const cam = { x: game.car.x, y: game.car.y, zoom: 11.5 };
    const state = createCameraState(11.5);
    for (let i = 0; i < 2400; i += 1) {
      tick(game, driver(game));
      if (i % 2 === 0) {
        stepCamera(cam, state, { cameraId: modeAt(i), car: game.car, pose: { x: game.car.x, y: game.car.y, heading: game.car.heading }, dt: 1 / 60, width: 1280, height: 800, game, topSpeed: game.vehicle.powertrain.topSpeed });
      }
    }
    return JSON.stringify({ car: game.car, scoring: game.scoring, laps: game.laps, ticks: game.ticks, runTime: game.runTime });
  };
  const reference = run(() => 'classic');
  for (const mode of CAMERA_IDS) assert.equal(run(() => mode), reference, `${mode}: same simulation`);
  assert.equal(run((i) => CAMERA_IDS[Math.floor(i / 200) % CAMERA_IDS.length]), reference, 'switching every 200 ticks: same simulation');
});

// --- Presentation profile -----------------------------------------------------------------------

test('presentation defaults: Steam Deck Look-Ahead + Native Console, desktop Dynamic + Native Console, fallback Desktop', () => {
  assert.deepEqual(PROFILE_IDS, ['auto', 'desktop', 'handheld']);
  assert.deepEqual({ ...PROFILE_DEFAULTS.handheld }, { camera: 'look-ahead', controllerStyle: 'native-console' });
  assert.deepEqual({ ...PROFILE_DEFAULTS.desktop }, { camera: 'dynamic', controllerStyle: 'native-console' });
  assert.equal(FALLBACK_FORM_FACTOR, 'desktop');
  const none = detectFormFactor(null);
  assert.deepEqual({ ...none }, { formFactor: 'desktop', source: 'fallback', reliable: false, device: null });
  const r = resolvePresentation(NO_PRESENTATION_CHOICES, none);
  assert.equal(r.camera, 'dynamic');
  assert.equal(r.controllerStyle, 'native-console');
  assert.equal(r.profileSource, 'fallback');
  const deck = detectFormFactor(validatePlatformHint({ v: 1, basis: 'dmi', formFactor: 'handheld', device: 'steam-deck' }));
  const rd = resolvePresentation(NO_PRESENTATION_CHOICES, deck);
  assert.deepEqual([rd.formFactor, rd.profileSource, rd.camera, rd.controllerStyle, rd.device], ['handheld', 'detected', 'look-ahead', 'native-console', 'steam-deck']);
  const unknown = detectFormFactor(validatePlatformHint({ v: 1, basis: 'dmi', formFactor: 'unknown', device: null }));
  assert.equal(resolvePresentation(NO_PRESENTATION_CHOICES, unknown).camera, 'dynamic');
  assert.equal(unknown.source, 'standalone-unknown');
});

test('precedence: saved choice > manual profile > detected profile > fallback; a profile change keeps saved choices', () => {
  const deck = detectFormFactor({ formFactor: 'handheld', basis: 'dmi', device: 'steam-deck' });
  const none = detectFormFactor(null);
  const cases = [
    [{ profile: 'auto', camera: null, controllerStyle: null }, none, 'dynamic', 'native-console', 'fallback'],
    [{ profile: 'auto', camera: null, controllerStyle: null }, deck, 'look-ahead', 'native-console', 'detected'],
    [{ profile: 'desktop', camera: null, controllerStyle: null }, deck, 'dynamic', 'native-console', 'manual'],
    [{ profile: 'handheld', camera: null, controllerStyle: null }, none, 'look-ahead', 'native-console', 'manual'],
    [{ profile: 'handheld', camera: 'classic', controllerStyle: 'adaptive-arcade' }, none, 'classic', 'adaptive-arcade', 'manual'],
    [{ profile: 'desktop', camera: 'close', controllerStyle: 'minimalist' }, deck, 'close', 'minimalist', 'manual'],
    [{ profile: 'auto', camera: 'moderate', controllerStyle: null }, deck, 'moderate', 'native-console', 'detected'],
  ];
  for (const [prefs, detection, camera, style, source] of cases) {
    const r = resolvePresentation(prefs, detection);
    assert.equal(r.camera, camera, JSON.stringify(prefs));
    assert.equal(r.controllerStyle, style, JSON.stringify(prefs));
    assert.equal(r.profileSource, source, JSON.stringify(prefs));
    assert.equal(r.cameraSource, prefs.camera ? 'saved' : source);
  }
});

test('the platform hint is only the standalone app’s exact frozen shape on its own origin; nothing else is a signal', () => {
  const hint = Object.freeze({ v: 1, basis: 'dmi', formFactor: 'handheld', device: 'steam-deck' });
  const env = (protocol, host, extra = {}) => ({ location: { protocol, host }, __miniDriftersPlatform: hint, ...extra });
  assert.equal(readPlatformHint(env('app:', 'mini-drifters')).formFactor, 'handheld');
  assert.equal(readPlatformHint(env('app:', 'mini-drifters-ctrl-r2')).formFactor, 'handheld');
  assert.equal(readPlatformHint(env('app:', 'mini-drifters-ctrl-r2:80')), null);
  assert.equal(readPlatformHint(env('https:', 'libertaine.github.io')), null, 'a browser page never reads it');
  assert.equal(readPlatformHint(env('http:', '127.0.0.1:8080')), null);
  assert.equal(readPlatformHint(env('app:', 'mini-drifters-ctrl-r0')), null, 'the research package identity is not honoured');
  for (const bad of [null, 'handheld', { v: 2, basis: 'dmi', formFactor: 'handheld' }, { v: 1, basis: 'screen', formFactor: 'handheld' },
    { v: 1, basis: 'dmi', formFactor: 'tablet' }, { v: 1, formFactor: 'handheld' }]) {
    assert.equal(validatePlatformHint(bad), null, JSON.stringify(bad));
  }
  for (const [formFactor, device] of [['handheld', '<script>'], ['handheld', null], ['unknown', 'steam-deck'], ['desktop', null]]) {
    assert.equal(validatePlatformHint({ v: 1, basis: 'dmi', formFactor, device }), null);
  }
  // Screen size, touch, a controller or the user agent are not inputs at all: same result whatever they say.
  const fake = { location: { protocol: 'https:', host: 'x' }, innerWidth: 1280, innerHeight: 800, navigator: { userAgent: 'Steam Deck Linux', maxTouchPoints: 10, getGamepads: () => [makePad()] } };
  assert.equal(readPlatformHint(fake), null);
  assert.equal(resolvePresentation(NO_PRESENTATION_CHOICES, detectFormFactor(readPlatformHint(fake))).formFactor, 'desktop');
});

// --- Preferences ---------------------------------------------------------------------------------

test('preferences: production key and schema, nothing written by reading, invalid or unavailable storage reads as no choice', () => {
  assert.equal(PRESENTATION_PREFERENCE_KEY, 'mini-drifters-presentation-v1');
  assert.notEqual(PRESENTATION_PREFERENCE_KEY, 'mini-drifters-ctrl-r0-state-v1');
  const empty = memoryStorage();
  assert.deepEqual(readPresentationPreferences(empty), { prefs: NO_PRESENTATION_CHOICES, status: 'empty' });
  assert.deepEqual(empty.log, []);
  const research = memoryStorage({ 'mini-drifters-ctrl-r0-state-v1': JSON.stringify({ version: 1, treatment: 'treatment-c', camera: 'z2' }) });
  assert.equal(readPresentationPreferences(research).status, 'empty', 'the research key is never read');
  const good = memoryStorage({ [PRESENTATION_PREFERENCE_KEY]: JSON.stringify({ version: 1, profile: 'handheld', camera: 'close', controllerStyle: 'minimalist' }) });
  assert.deepEqual(readPresentationPreferences(good).prefs, { profile: 'handheld', camera: 'close', controllerStyle: 'minimalist' });
  for (const raw of ['{', '"x"', 'null', JSON.stringify({ version: 2, camera: 'close' }), JSON.stringify({ camera: 'close' })]) {
    const s = memoryStorage({ [PRESENTATION_PREFERENCE_KEY]: raw });
    assert.deepEqual(readPresentationPreferences(s), { prefs: NO_PRESENTATION_CHOICES, status: 'invalid' }, raw);
    assert.deepEqual(s.log, [], 'an invalid record is left alone until the player chooses');
  }
  const partial = memoryStorage({ [PRESENTATION_PREFERENCE_KEY]: JSON.stringify({ version: 1, profile: 'tablet', camera: 'z4', controllerStyle: 'treatment-b' }) });
  assert.deepEqual(readPresentationPreferences(partial).prefs, NO_PRESENTATION_CHOICES, 'unknown values read as no choice');
  assert.equal(readPresentationPreferences(null).status, 'unavailable');
  assert.equal(readPresentationPreferences(memoryStorage({}, { failReads: true })).status, 'unavailable');
});

test('preferences: writes only real choices, removes the key when nothing is chosen, and reports refused storage', () => {
  const s = memoryStorage({ 'mini-drifters-records-v1': 'keep', 'mini-drifters-radio': 'synth' });
  assert.equal(writePresentationPreferences(s, { profile: 'auto', camera: 'close', controllerStyle: null }), 'saved');
  assert.deepEqual(JSON.parse(s.map.get(PRESENTATION_PREFERENCE_KEY)), { version: 1, profile: 'auto', camera: 'close', controllerStyle: null });
  assert.equal(writePresentationPreferences(s, NO_PRESENTATION_CHOICES), 'cleared');
  assert.equal(s.map.has(PRESENTATION_PREFERENCE_KEY), false);
  assert.equal(s.map.get('mini-drifters-records-v1'), 'keep');
  assert.equal(s.map.get('mini-drifters-radio'), 'synth');
  assert.equal(writePresentationPreferences(memoryStorage({}, { failWrites: true }), { profile: 'handheld' }), 'unsaved');
  assert.equal(writePresentationPreferences(null, { profile: 'handheld' }), 'unsaved');
  assert.equal(writePresentationPreferences(s, { profile: 'auto', camera: 'z2' }), 'cleared', 'an invalid id is not a choice');
});

test('presentation coordinator: no startup write, hint arrival changes only Automatic, choices survive, restore clears only its key', () => {
  const listeners = new Map();
  const env = {
    location: { protocol: 'app:', host: 'mini-drifters' },
    addEventListener: (type, fn) => listeners.set(type, fn),
  };
  const storage = memoryStorage({ 'mini-drifters-ghost-mode': 'reference' });
  const changes = [];
  const p = createPresentation({ storage, env, onChange: (r) => changes.push(r) });
  assert.deepEqual(storage.log, [], 'startup writes nothing');
  assert.equal(p.resolved.camera, 'dynamic');
  env.__miniDriftersPlatform = Object.freeze({ v: 1, basis: 'dmi', formFactor: 'handheld', device: 'steam-deck' });
  listeners.get('mini-drifters:platform')();
  assert.equal(p.resolved.camera, 'look-ahead');
  assert.equal(p.resolved.profileSource, 'detected');
  assert.deepEqual(storage.log, [], 'detection writes nothing');
  p.setCamera('dynamic');
  assert.equal(p.resolved.cameraSource, 'saved');
  p.setProfile('desktop');
  assert.equal(p.resolved.camera, 'dynamic');
  p.setProfile('handheld');
  assert.equal(p.resolved.camera, 'dynamic', 'a saved camera survives profile changes');
  listeners.get('mini-drifters:platform')();
  assert.equal(p.resolved.camera, 'dynamic', 'redetection keeps saved choices');
  p.setControllerStyle('adaptive-arcade');
  const reload = createPresentation({ storage, env });
  assert.deepEqual([reload.resolved.profile, reload.resolved.camera, reload.resolved.controllerStyle], ['handheld', 'dynamic', 'adaptive-arcade']);
  p.restoreDefaults();
  assert.equal(storage.map.has(PRESENTATION_PREFERENCE_KEY), false);
  assert.equal(storage.map.get('mini-drifters-ghost-mode'), 'reference');
  assert.deepEqual([p.resolved.profile, p.resolved.camera, p.resolved.controllerStyle], ['auto', 'look-ahead', 'native-console']);
  assert.ok(changes.length >= 5);
  const refused = createPresentation({ storage: memoryStorage({}, { failWrites: true }), env: {} });
  refused.setCamera('close');
  assert.equal(refused.resolved.camera, 'close', 'a refused write still applies for this visit');
  assert.equal(refused.remembering, false);
});

// --- Input modality -------------------------------------------------------------------------------

test('input modality ignores idle controllers, drift and neutral triggers; switches on deliberate input with hysteresis', () => {
  const tracker = new InputDeviceTracker({ initialDevice: 'keyboard' });
  assert.equal(tracker.onGamepadFrame(readExtendedPad([makePad()]), { now: 1000, inMenu: true }).changed, false);
  for (const drift of [0.16, 0.22, -0.3, 0.37]) {
    const pad = readExtendedPad([makePad({ axes: [drift, 0.12, 0, 0] })]);
    for (let t = 1100; t <= 1600; t += 50) assert.equal(tracker.onGamepadFrame(pad, { now: t }).changed, false);
  }
  const trigger = makePad();
  trigger.buttons[7] = { value: 0.18, pressed: false };
  for (let t = 2000; t <= 2400; t += 50) assert.equal(tracker.onGamepadFrame(readExtendedPad([trigger]), { now: t }).changed, false);
  assert.equal(tracker.device, 'keyboard');
  assert.equal(isIntentionalKey('ShiftLeft'), false);
  assert.equal(isIntentionalKey('AudioVolumeUp'), false);
  assert.equal(isIntentionalKey('F11'), false);
  assert.equal(isIntentionalKey('ArrowDown'), true);
  const steer = readExtendedPad([makePad({ axes: [0.45, 0, 0, 0] })]);
  assert.equal(tracker.onGamepadFrame(steer, { now: 3000 }).changed, false);
  assert.equal(tracker.onGamepadFrame(steer, { now: 3060 }).device, 'controller');
  assert.equal(tracker.onPointerMove(100, 100, 3500).changed, false);
  assert.equal(tracker.onPointerMove(110, 106, 3550).changed, false);
  assert.equal(tracker.device, 'controller', 'a trackpad brush does not take over');
  assert.equal(tracker.onPointerMove(155, 130, 3650).device, 'mouse');
  assert.equal(tracker.onGamepadFrame(readExtendedPad([makePad({ axes: [0.7, 0, 0, 0] })]), { now: 3720 }).changed, false, 'no flicker inside hysteresis');
  assert.equal(tracker.coarseDevice(), 'keyboard');
});

test('input modality: the View button is ordinary controller input (no research toggle) and the menu stick is gated', () => {
  const tracker = new InputDeviceTracker({ initialDevice: 'keyboard' });
  const view = makePad();
  view.buttons[8] = { value: 1, pressed: true };
  const out = tracker.onGamepadFrame(readExtendedPad([view]), { now: 500, inMenu: true });
  assert.equal('viewPressed' in out, false);
  assert.equal(out.device, 'controller');
  const t = new InputDeviceTracker({ initialDevice: 'controller' });
  const held = readExtendedPad([makePad({ axes: [0, 0.9, 0, 0] })]);
  assert.equal(t.onGamepadFrame(held, { now: 100, inMenu: true }).menuNav.down, false, 'gated on connect');
  t.onGamepadFrame(readExtendedPad([makePad()]), { now: 150, inMenu: true });
  assert.equal(t.onGamepadFrame(held, { now: 200, inMenu: true }).menuNav.down, true);
  assert.equal(t.onGamepadFrame(held, { now: 350, inMenu: true }).menuNav.down, false);
  assert.equal(t.onGamepadFrame(held, { now: 650, inMenu: true }).menuNav.down, true);
  t.gateMenuStick();
  assert.equal(t.onGamepadFrame(held, { now: 900, inMenu: true }).menuNav.down, false);
  assert.equal(t.onGamepadFrame(null, { lost: true, now: 1000 }).disconnected, true);
  assert.equal(t.onGamepadFrame(readExtendedPad([makePad()]), { now: 1200 }).reconnected, true);
});

// --- Prompts --------------------------------------------------------------------------------------

test('controller presentations: three production styles, Legacy retired, research labels and research controls gone', () => {
  assert.deepEqual(CONTROLLER_STYLE_IDS, ['minimalist', 'native-console', 'adaptive-arcade']);
  assert.deepEqual(CONTROLLER_STYLES.map((s) => s.researchId), ['A', 'B', 'C']);
  assert.equal(CONTROLLER_STYLE_IDS.includes(RETIRED_CONTROLLER_STYLE), false);
  assert.equal(controllerStyleById('legacy').id, 'native-console');
  assert.equal('research-selector' in SCREEN_TITLES, false);
  assert.equal('view' in GLYPHS, false);
  assert.equal('keyF2' in GLYPHS, false);
  const everyText = JSON.stringify([CONTROLLER_STYLES, SCREEN_TITLES, CONTROLLER_REFERENCE_GROUPS]);
  assert.doesNotMatch(everyText, /CTRL-R0|Research|Treatment|F2|View button|Exit/);
});

test('the prompt inventory only advertises inputs the game handles, with known glyphs, on every screen and device', () => {
  const screens = Object.keys(SCREEN_TITLES);
  for (const style of CONTROLLER_STYLE_IDS) {
    for (const device of ['controller', 'keyboard', 'mouse']) {
      for (const screen of screens) {
        for (const focusKind of ['button', 'radio', 'range', 'vehicle-pill']) {
          const actions = resolveScreenActions({ screen, device, style, focusKind, focusActionLabel: 'Select', isGetaway: screen === 'driving-getaway' });
          assert.ok(actions.length > 0, `${screen}/${device}`);
          for (const a of actions) {
            assert.ok(GLYPHS[a.glyph], `${screen}/${device}: glyph ${a.glyph}`);
            assert.notEqual(a.id, 'exit-game');
            assert.ok(!(a.id === 'exit' && screen === 'menu'), 'no Exit on the title (CTRL-R3)');
          }
        }
      }
    }
  }
  const getaway = resolveScreenActions({ screen: 'driving-getaway', device: 'controller' }).map((a) => `${a.glyph}:${a.id}`);
  assert.ok(getaway.includes('x:retry') && getaway.includes('b:envs') && getaway.includes('menu:pause'));
  const circuit = resolveScreenActions({ screen: 'driving-normal', device: 'controller', ghostAvailable: false }).map((a) => a.id);
  assert.equal(circuit.includes('ghost'), false, 'no ghost prompt when ghosts are off');
  assert.equal(resolveScreenActions({ screen: 'driving-practice', device: 'controller' }).some((a) => a.id === 'ghost'), false);
  const minimal = resolveScreenActions({ screen: 'controls-ref', device: 'controller', style: 'minimalist' }).map((a) => a.id);
  assert.equal(minimal.includes('tab'), false, 'Minimalist reference has no tabs');
});

// --- Guidance -------------------------------------------------------------------------------------

test('guidance: production key, bounded writes over many runs, never touches the game', () => {
  assert.equal(GUIDANCE_STORAGE_KEY, 'mini-drifters-guidance-v1');
  const storage = memoryStorage();
  const store = createGuidanceStore(storage);
  const observer = createGuidanceObserver(store);
  let t = 1;
  for (let run = 0; run < 8; run += 1) {
    const game = createGame(trackById('original'), { handling: handlingById('classic'), vehicle: vehicleById('muscle') });
    startRun(game);
    game.runId = run + 1;
    const driver = driftDriver();
    for (let i = 0; i < 2400 && game.state !== 'finished'; i += 1) {
      tick(game, driver(game));
      if (i % 6 === 0) {
        t += 0.05;
        const before = JSON.stringify({ car: game.car, scoring: game.scoring, laps: game.laps, ticks: game.ticks });
        observer.evaluate(game, { style: ['minimalist', 'native-console', 'adaptive-arcade'][run % 3], device: 'controller', now: t });
        assert.equal(JSON.stringify({ car: game.car, scoring: game.scoring, laps: game.laps, ticks: game.ticks }), before);
      }
    }
  }
  const state = store.getState();
  assert.equal(state.runsStarted, GUIDANCE_CAPS.runsStarted);
  assert.ok(state.totalLostCombos <= GUIDANCE_CAPS.totalLostCombos);
  const writes = storage.log.filter(([, k]) => k === GUIDANCE_STORAGE_KEY).length;
  assert.ok(writes <= GUIDANCE_CAPS.runsStarted + GUIDANCE_CAPS.totalLostCombos + MASTERY_SKILLS.length, `bounded writes (${writes})`);
  assert.deepEqual([...storage.map.keys()], [GUIDANCE_STORAGE_KEY], 'guidance writes only its own key');
  assert.deepEqual(Object.keys(JSON.parse(storage.map.get(GUIDANCE_STORAGE_KEY))).sort(), ['runsStarted', 'skills', 'totalLostCombos', 'version']);
  assert.equal(sanitizeGuidanceState({ version: 1, runsStarted: 99, totalLostCombos: -1, skills: { drift: 'yes' } }).runsStarted, 4);
  assert.equal(sanitizeGuidanceState({ version: 1, runsStarted: 99, totalLostCombos: -1, skills: { drift: 'yes' } }).skills.drift, false);
  assert.equal(createGuidanceStore(memoryStorage({}, { failReads: true })).available, false);
});

test('guidance styles: Minimalist, Native Console and Adaptive Arcade cards; Arcade recedes once all skills are known', () => {
  const store = createGuidanceStore(memoryStorage());
  const observer = createGuidanceObserver(store);
  const game = createGame();
  startRun(game);
  assert.equal(observer.evaluate(game, { style: 'minimalist', device: 'controller', now: 1 }).gridReminder?.style, 'minimal');
  assert.equal(observer.evaluate(game, { style: 'native-console', device: 'controller', now: 1 }).gridReminder?.style, 'console');
  assert.equal(observer.evaluate(game, { style: 'adaptive-arcade', device: 'controller', now: 1 }).gridReminder?.style, 'arcade');
  for (const s of MASTERY_SKILLS) store.recordSkill(s.id);
  const fresh = createGame();
  startRun(fresh);
  fresh.runId = game.runId + 1;
  const fluent = observer.evaluate(fresh, { style: 'adaptive-arcade', device: 'controller', now: 5 });
  assert.equal(fluent.masteryStage, 'fluent');
  assert.equal(fluent.gridReminder, null);
  assert.equal(classifyComboRisk(fresh).status, 'idle');
});

test('Options notes say where each setting comes from, in player words', () => {
  const deck = resolvePresentation(NO_PRESENTATION_CHOICES, detectFormFactor({ formFactor: 'handheld', basis: 'dmi', device: 'steam-deck' }));
  assert.equal(profileNote(deck), 'Automatic: Steam Deck detected, so Handheld defaults.');
  assert.match(cameraNote(deck), /Handheld default\.$/);
  const none = resolvePresentation({ profile: 'auto', camera: 'close', controllerStyle: null }, detectFormFactor(null));
  assert.equal(profileNote(none), 'Automatic: no handheld detected, so Desktop defaults.');
  assert.match(cameraNote(none), /Your choice\.$/);
  assert.match(controllerStyleNote(none), /Desktop default\.$/);
  const manual = resolvePresentation({ profile: 'handheld', camera: null, controllerStyle: null }, detectFormFactor(null));
  assert.equal(profileNote(manual), 'Handheld defaults, as chosen here.');
});

// --- Standalone DMI platform hint ----------------------------------------------------------------

test('standalone platform hint: only a Valve Jupiter/Galileo DMI identity is a Steam Deck; scripts are constant', () => {
  const deck = { sys_vendor: 'Valve\n', product_name: 'Jupiter\n', board_vendor: 'Valve\n', board_name: 'Jupiter\n' };
  assert.deepEqual({ ...policy.classifyDmiIdentity(deck) }, { formFactor: 'handheld', device: 'steam-deck' });
  assert.equal(policy.classifyDmiIdentity({ ...deck, product_name: 'Galileo', board_name: 'Galileo' }).formFactor, 'handheld');
  assert.equal(policy.classifyDmiIdentity({ sys_vendor: ' \tvaLVE\r\n', product_name: ' gALILEO \n' }).formFactor, 'handheld');
  assert.equal(policy.classifyDmiIdentity({ board_vendor: 'Valve', board_name: 'Jupiter' }).formFactor, 'handheld');
  for (const other of [
    {}, { sys_vendor: 'LENOVO', product_name: '21A0' }, { sys_vendor: 'Valve', product_name: 'Index' },
    { sys_vendor: 'ASUSTeK COMPUTER INC.', product_name: 'ROG Ally RC71L' }, { sys_vendor: 'Jupiter', product_name: 'Valve' },
    { ...deck, sys_vendor: 'LENOVO' }, { ...deck, product_name: 'Galileo' },
    { board_vendor: 'Valve', product_name: 'Jupiter' }, { sys_vendor: 'Valve', board_name: 'Galileo' },
    { ...deck, sys_vendor: 'Va\0lve' }, { ...deck, sys_vendor: 'Valve' + ' '.repeat(64) + 'Inc' },
    { ...deck, product_name: 'Jupiter Plus' }, { ...deck, product_name: 1 },
    { ...deck, sys_vendor: { toString: () => 'Valve' } },
  ]) {
    assert.deepEqual({ ...policy.classifyDmiIdentity(other) }, { formFactor: 'unknown', device: null }, JSON.stringify(other));
  }
  assert.deepEqual([...policy.DMI_IDENTITY_FIELDS], ['sys_vendor', 'product_name', 'board_vendor', 'board_name']);
  const reads = [];
  const identity = policy.readDmiIdentity({ platform: 'linux', readFile: (f) => { reads.push(f); if (f.endsWith('board_vendor')) throw new Error('EACCES'); return 'Valve'; } });
  assert.deepEqual(reads, ['/sys/class/dmi/id/sys_vendor', '/sys/class/dmi/id/product_name', '/sys/class/dmi/id/board_vendor', '/sys/class/dmi/id/board_name']);
  assert.equal(identity.board_vendor, '');
  const unavailable = policy.readDmiIdentity({ platform: 'linux', readFile: () => { throw new Error('ENOENT'); } });
  assert.equal(policy.classifyDmiIdentity(unavailable).formFactor, 'unknown');
  const untrusted = policy.readDmiIdentity({ platform: 'linux', readFile: (file) => file.endsWith('_vendor') ? Buffer.from('Valve') : 'Jupiter' });
  assert.equal(policy.classifyDmiIdentity(untrusted).formFactor, 'unknown');
  assert.deepEqual(policy.readDmiIdentity({ platform: 'win32', readFile: () => { throw new Error('never called'); } }), { sys_vendor: '', product_name: '', board_vendor: '', board_name: '' });
  assert.equal(policy.platformHintScript(policy.classifyDmiIdentity(deck)), policy.PLATFORM_HINT_SCRIPTS.handheld);
  assert.equal(policy.platformHintScript({ formFactor: 'handheld', device: 'evil' }), policy.PLATFORM_HINT_SCRIPTS.unknown);
  for (const script of Object.values(policy.PLATFORM_HINT_SCRIPTS)) {
    assert.match(script, /^window\.__miniDriftersPlatform = Object\.freeze\(\{ v: 1, basis: 'dmi', formFactor: '(handheld|unknown)', device: (?:'steam-deck'|null) \}\); window\.dispatchEvent\(new Event\('mini-drifters:platform'\)\);$/);
  }
  // The presentation keys stay out of save transfer, so a v0.13.0 bundle still imports into v0.12.0.
  assert.equal(policy.SAVE_KEY_ALLOWLIST.includes('mini-drifters-presentation-v1'), false);
  assert.equal(policy.SAVE_KEY_ALLOWLIST.includes('mini-drifters-guidance-v1'), false);
  const main = readFileSync(new URL('../desktop/main.cjs', import.meta.url), 'utf8');
  assert.match(main, /executeJavaScript\(hintScript\)/);
  assert.match(main, /gameplay \? \{ preload: path\.join\(APP_ROOT, 'preload\.cjs'\)/);
});
