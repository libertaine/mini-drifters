// Everything drawn on the canvas: the circuit, the car, skid marks, smoke and the
// minimap. Nothing here feeds back into the simulation.
import { TUNING } from './tuning.js';
import { selectImpactFeedback } from './game.js';
import { ghostDisplay } from './ghost.js';
import { drawPad, drawPadMap } from './practice-pad.js';
import { drawChallenge, drawChallengeMap } from './gymkhana-draw.js';
import { TYRE_FX, createTyreEffectState, resetTyreEffectState, tyreEmission } from './tyre-effects.js';
import { buildDockyardScenery } from './dockyard-scenery.js';
import { sceneryFor } from './scenery.js';
import { buildLandscape, drawLandscapeBelow, drawLandscapeAbove, drawDockyardGroundPolished, drawDockyardSceneryPolished } from './scenery-draw.js';
import { drawUrbanAbove, blockadeCars } from './getaway-urban-draw.js';
import { createVehicleRenderDelegate, drawVehicleBody } from './vehicle-render.js';
import { vehicleById } from './vehicles.js';
import { DEFAULT_CAMERA_ID, isValidCameraId, createCameraState, resetCameraState, stepCamera } from './camera.js';

const COLORS = {
  grass: '#3f9a47',
  grassStripe: '#46a64e',
  tuft: '#35873f',
  asphalt: '#2c2d31',
  line: '#f4f1e6',
  dash: '#ffc233',
  curbRed: '#e0352b',
  curbWhite: '#f6f3ea',
  wall: '#26272b',
  wallTop: '#e8e4d8',
  skid: '#111114',
  treeDark: '#1f6a35',
  treeLight: '#2d8644',
  body: '#ef4d23',
  bodyShade: '#bd3413',
  stripe: '#fff5df',
  glass: '#1d2c3b',
  roof: '#2a1b18',
  tyre: '#131316',
  headlight: '#fff6c9',
  taillight: '#ff2316',
};

// The same car in a cold colour, with an outline so it reads on asphalt and on grass.
const GHOST_COLORS = {
  ...COLORS,
  body: '#46d6ff',
  bodyShade: '#1c9ccb',
  stripe: '#effcff',
  glass: '#0e4a63',
  roof: '#0b3a4e',
  tyre: '#0a2d3c',
  outline: '#f2fdff',
};
const GHOST_WHEELS = { wheelAngle: 0, brake: 0, handbrake: false };
// Getaway Drift's police car: the same artwork in black and white.
const POLICE_COLORS = {
  ...COLORS,
  body: '#f2f2ee',
  bodyShade: '#1a1c22',
  stripe: '#15171c',
  glass: '#1d2c3b',
  roof: '#f2f2ee',
  outline: '#15171c',
};
const GHOST_SPRITE_SCALE = 44; // pixels per metre of the car's artwork

// The title screen's poster: the real hairpin and the real car on a night-time palette.
const TITLE_COLORS = {
  ...COLORS,
  asphalt: '#34353b',
  line: '#f6f1e4',
  dash: '#ffb627',
  curbRed: '#cf4a1b',
  curbWhite: '#f6f1e4',
};
const TITLE = {
  ground: '#17181b',
  groundBand: '#1c1d21',
  anchor: { x: -94, y: 128 },  // where on the hairpin the car is posed, nearest centreline point
  focus: { x: -92, y: 134 },   // the world point placed at the centre of the visible area
  panelShare: 0.48,            // the part of the window behind the title panel
  rotation: Math.PI,           // turns the hairpin to open toward the panel
  viewWidth: 47,               // metres that must fit across the visible area...
  viewHeight: 42,              // ...and down it
  carScale: 2.5,               // a poster's exaggeration, on top of the usual draw scale
  slip: 62 * (Math.PI / 180),  // well past what the road's own curve can hide
  outwardOffset: 1.5,          // metres toward the outside of the corner
  countersteer: -0.62,         // front wheels against the slide, in radians
  sway: 1.5 * (Math.PI / 180), // the slide breathing, so the frame isn't dead
  skidPoints: 52,              // centreline samples of rubber behind the car
  skidWidth: 1.4,              // metres, about the poster car's tyre where the mark starts
  smokePuffs: 64,
  smokeReach: 19,              // how many of those samples the smoke follows before it's gone
  smokeSprite: 96,             // pixels across the one soft puff that every puff is drawn from
};

const VIEW = {
  zoomSlow: 11.5,         // pixels per metre near a standstill
  zoomFast: 8.2,          // pixels per metre at top speed
  zoomRate: 1.2,          // how quickly zoom follows speed, per second
  lookAhead: 0.75,        // seconds of velocity the camera leads the car by
  lookAheadMax: 28,       // metres
  followRate: 5,          // how tightly the camera follows, per second
  referenceHeight: 760,   // larger windows zoom in proportionally
};

// When the tyres mark, smoke or throw dust is decided in tyre-effects.js. These are the limits
// on what is kept and how it is drawn.
const FX = {
  skidCapacity: 1800,
  skidChunk: 300,
  skidBaseAlpha: 0.48,
  smokeCapacity: 110,
  smokeLife: 0.85,
  spinSmokeDrift: 1.2,    // m/s a wheelspin puff is thrown back from the spinning tyre
  maxDt: 0.05,
};

const CAR = {
  drawScale: 1.2,         // drawn a little larger than its physics size, so slides read clearly
  length: 4.9,
  width: 2.3,
  axle: 1.48,             // wheel distance from the car's centre, for skid marks
  track: 1.0,
};

function buildRoadPath(track, shift = 0) {
  const path = new Path2D();
  track.points.forEach((p, i) => {
    const x = p.x - p.ty * shift;
    const y = p.y + p.tx * shift;
    if (i === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  });
  path.closePath();
  return path;
}

function buildCurbPath(track) {
  // Only corners get curbs. Short runs between corners are bridged so they read as one piece.
  const path = new Path2D();
  const { points } = track;
  const n = points.length;
  const curved = points.map((p) => Math.abs(p.curvature) > track.curbCurvature);
  const start = curved.indexOf(false);
  let drawing = false;
  for (let k = 0; k <= n; k += 1) {
    const i = (start + k) % n;
    const p = points[i];
    if (curved[i]) {
      if (drawing) path.lineTo(p.x, p.y);
      else path.moveTo(p.x, p.y);
      drawing = true;
    } else {
      drawing = false;
    }
  }
  return path;
}

// Small deterministic generator so the scenery is identical on every load.
function scatter(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function buildScenery(track) {
  const { bounds } = track;
  const rand = scatter(7);
  const trees = [];
  const margin = 70;
  const w = bounds.maxX - bounds.minX + margin * 2;
  const h = bounds.maxY - bounds.minY + margin * 2;
  for (let i = 0; i < 90; i += 1) {
    const x = bounds.minX - margin + rand() * w;
    const y = bounds.minY - margin + rand() * h;
    const outside = x < bounds.minX - 6 || x > bounds.maxX + 6 || y < bounds.minY - 6 || y > bounds.maxY + 6;
    if (outside) trees.push({ x, y, r: 4 + rand() * 4 });
  }
  const tufts = new Path2D();
  for (let i = 0; i < 520; i += 1) {
    const x = bounds.minX + rand() * (bounds.maxX - bounds.minX);
    const y = bounds.minY + rand() * (bounds.maxY - bounds.minY);
    const r = 0.5 + rand() * 1.1;
    tufts.moveTo(x + r, y);
    tufts.arc(x, y, r, 0, Math.PI * 2);
  }
  return { trees, tufts };
}

// Pre-baked subtle racing-line rubber grooves through corners and braking streaks on corner entry.
// Computed once per circuit, zero per-frame allocation, never affects simulation.
function buildRoadWear(track) {
  const rubber = new Path2D();
  const braking = new Path2D();
  const { points } = track;
  const n = points.length;
  if (track.pad || n < 12) return { rubber, braking };

  for (const wheelOff of [-1.05, 1.05]) {
    let inRubber = false;
    for (let i = 0; i <= n; i += 1) {
      const p = points[i % n];
      const k = Math.abs(p.curvature);
      if (k > 0.0045) {
        // Drift groove sweeps slightly toward the outside of each corner exit.
        const driftShift = -Math.sign(p.curvature) * Math.min(3.6, k * 145) + wheelOff;
        const x = p.x - p.ty * driftShift;
        const y = p.y + p.tx * driftShift;
        if (!inRubber) { rubber.moveTo(x, y); inRubber = true; }
        else rubber.lineTo(x, y);
      } else {
        inRubber = false;
      }
    }
    let inBrake = false;
    for (let i = 0; i <= n; i += 1) {
      const p = points[i % n];
      const ahead = points[(i + 9) % n];
      const entering = Math.abs(ahead.curvature) > 0.011 && Math.abs(p.curvature) < 0.009;
      if (entering) {
        const shift = -Math.sign(ahead.curvature) * 2.2 + wheelOff;
        const x = p.x - p.ty * shift;
        const y = p.y + p.tx * shift;
        if (!inBrake) { braking.moveTo(x, y); inBrake = true; }
        else braking.lineTo(x, y);
      } else {
        inBrake = false;
      }
    }
  }
  return { rubber, braking };
}

// Everything drawn for one circuit that only depends on its shape, worked out once.
function buildCourse(track) {
  const wear = buildRoadWear(track);
  return {
    track,
    road: buildRoadPath(track),
    curbs: buildCurbPath(track),
    rubber: wear.rubber,
    braking: wear.braking,
    scenery: buildScenery(track),
    dockyard: buildDockyardScenery(track),
    landscape: undefined, // Original's and Switchback's (scenery.js), built on first use: see landscapeOf
    startPoint: track.points[0],
  };
}

// The v0.6.0 R2 landscape for a circuit that has one, worked out the first time it is driven (the
// title poster's course never needs it).
function landscapeOf(course) {
  if (course.landscape === undefined) {
    const scenery = sceneryFor(course.track);
    course.landscape = scenery ? buildLandscape(course.track, scenery) : null;
  }
  return course.landscape;
}

// The poster always shows `titleTrack`, whichever circuit is being driven.
export function createRenderer(canvas, track, titleTrack = track, { vehicleRenderer = createVehicleRenderDelegate() } = {}) {
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ctx = canvas.getContext('2d', { alpha: false });
  const courses = new Map();
  const r = {
    ctx,
    canvas,
    courses,
    course: null,
    track: null,
    cam: { x: track.start.x, y: track.start.y, zoom: VIEW.zoomSlow },
    // The gameplay camera mode (src/camera.js) and its smoothing state. Presentation only.
    cameraMode: DEFAULT_CAMERA_ID,
    camState: createCameraState(VIEW.zoomSlow),
    skids: [],
    skidHead: 0,
    skidWidth: 0.58,
    lastWheels: null,
    markAnchor: null,
    tyreState: createTyreEffectState(),
    smoke: [],
    smokeCarry: 0,
    // R2 visual polish state: purely cosmetic, bounded, cleared on reset, frozen on pause.
    sparks: [],
    papers: [],
    policeSkids: [],
    policeSkidHead: 0,
    policeSmoke: [],
    policeVisuals: new WeakMap(),
    paperCooldown: new Map(),
    shake: { mag: 0, x: 0, y: 0, phase: 0 },
    exhaust: { pop: 0, prevThrottle: 0 },
    chassisMotion: { roll: 0, pitch: 0 },
    lastImpactGame: null,
    lastImpactRunId: -1,
    lastImpactSerial: 0,
    lastSmashCount: 0,
    lastChallengeRun: null,
    lastLapSerial: 0,
    lapFlash: null,
    launchFlash: 0,
    wasReady: false,
    celebrate: null,
    fxTime: 0,
    vehicleRenderer,
    ghostSprite: buildGhostSprite(),
    ghostSprites: new Map(),
    titleCourse: buildCourse(titleTrack),
    title: buildTitleScene(titleTrack),
    titleTime: 0,
    titleSmoke: buildSmokeSprite(),
    dustSprite: buildDustSprite(),
    glowRed: buildGlowSprite(255, 52, 48),
    glowBlue: buildGlowSprite(54, 128, 255),
    glowWarm: buildGlowSprite(255, 232, 168),
    titleStill: null, // explicit override for scenery comparison tools
    get reducedMotion() { return this.titleStill ?? motionPreference.matches; },
    width: 0,
    height: 0,
    dpr: 1,
  };
  useTrack(r, track);
  resize(r);
  return r;
}

// Switches the driving view to another circuit. drawFrame calls this whenever the session's
// track differs, so the picture and the simulation can never show different circuits.
export function useTrack(r, track) {
  if (r.track === track) return;
  if (!r.courses.has(track)) r.courses.set(track, buildCourse(track));
  r.course = r.courses.get(track);
  r.track = track;
  clearTyreMarks(r);
  r.cam.x = track.start.x;
  r.cam.y = track.start.y;
  resetCameraState(r.camState, r.cam.zoom);
}

// Changes the gameplay camera mode. Only the view moves: the simulation, its timing and its
// input never see this, and the new mode eases in from where the camera already is.
export function setCameraMode(r, modeId) {
  if (!isValidCameraId(modeId)) return false;
  r.cameraMode = modeId;
  return true;
}

// Read-only camera telemetry for diagnostics and the browser checks.
export function cameraSnapshot(r) {
  const z = Math.max(1, r.cam.zoom);
  return {
    mode: r.cameraMode,
    x: r.cam.x,
    y: r.cam.y,
    zoom: r.cam.zoom,
    targetZoom: r.camState?.targetZoom ?? r.cam.zoom,
    lookAheadX: r.camState?.smoothLx ?? 0,
    lookAheadY: r.camState?.smoothLy ?? 0,
    targetLookAheadX: r.camState?.targetLx ?? 0,
    targetLookAheadY: r.camState?.targetLy ?? 0,
    visibleWorldW: r.width / z,
    visibleWorldH: r.height / z,
    width: r.width,
    height: r.height,
  };
}

export function resize(r) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  r.canvas.width = Math.round(width * dpr);
  r.canvas.height = Math.round(height * dpr);
  r.width = width;
  r.height = height;
  r.dpr = dpr;
}

// Every mark, puff and piece of tyre memory goes together, so nothing survives into a new run.
function clearTyreMarks(r) {
  r.skids.length = 0;
  r.skidHead = 0;
  r.lastWheels = null;
  r.markAnchor = null;
  resetTyreEffectState(r.tyreState);
  r.smoke.length = 0;
  r.smokeCarry = 0;
  r.sparks.length = 0;
  r.papers.length = 0;
  r.policeSkids.length = 0;
  r.policeSkidHead = 0;
  r.policeSmoke.length = 0;
  r.policeVisuals = new WeakMap();
  r.paperCooldown.clear();
  r.shake.mag = 0;
  r.shake.x = 0;
  r.shake.y = 0;
  r.exhaust.pop = 0;
  r.exhaust.prevThrottle = 0;
  r.chassisMotion.roll = 0;
  r.chassisMotion.pitch = 0;
  r.lastSmashCount = 0;
  r.lastChallengeRun = null;
  r.lastLapSerial = 0;
  r.lapFlash = null;
  r.launchFlash = 0;
  r.wasReady = false;
  r.celebrate = null;
  r.fxTime = 0;
}

// A copy of what the effects hold, for the browser checks. Read-only.
export function effectsSnapshot(r) {
  const puffs = (test) => r.smoke.filter(test).length;
  return {
    skids: r.skids.length, skidCapacity: FX.skidCapacity, smoke: r.smoke.length, smokeCapacity: FX.smokeCapacity,
    spinPuffs: puffs((p) => p.spin), dust: puffs((p) => p.kind === 'dust'),
    oldestPuff: r.smoke.reduce((a, p) => Math.max(a, p.age), 0), spinMarking: r.tyreState.spinMarking,
    anchored: r.markAnchor !== null,
  };
}

export function resetEffects(r, car) {
  clearTyreMarks(r);
  r.cam.x = car.x;
  r.cam.y = car.y;
  resetCameraState(r.camState, r.cam.zoom);
}

function wheelPositions(x, y, heading, renderCfg = null) {
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  const axle = renderCfg?.rearAxle ?? CAR.axle;
  const track = renderCfg?.rearTrack ?? CAR.track;
  const bx = x - c * axle;
  const by = y - s * axle;
  return [
    { x: bx - s * track, y: by + c * track },
    { x: bx + s * track, y: by - c * track },
  ];
}

function pushSkid(r, a, b, alpha) {
  for (let i = 0; i < 2; i += 1) {
    const seg = { ax: a[i].x, ay: a[i].y, bx: b[i].x, by: b[i].y, alpha };
    if (r.skids.length < FX.skidCapacity) r.skids.push(seg);
    else r.skids[r.skidHead] = seg;
    r.skidHead = (r.skidHead + 1) % FX.skidCapacity;
  }
}

function updateEffects(r, game, pose, dt) {
  r.fxTime += dt;
  const { car } = game;
  const renderCfg = game.vehicle?.render ?? null;
  r.skidWidth = renderCfg?.skidWidth ?? 0.58;
  const emit = tyreEmission(car, r.tyreState);

  // Subtle cosmetic chassis lean & dive for vehicles that configure body movement (zero simulation effect).
  if (renderCfg?.bodyRollGain > 0 && !r.reducedMotion) {
    const latCue = Math.max(-1, Math.min(1, (-car.yawRate * Math.max(0, car.forwardSpeed) * 0.045) - (car.lateralSpeed * 0.03)));
    const pitchCue = Math.max(-1, Math.min(1, car.brake * 0.9 - car.throttle * 0.55));
    const rate = Math.min(1, 10 * dt);
    r.chassisMotion.roll += (latCue * renderCfg.bodyRollGain - r.chassisMotion.roll) * rate;
    r.chassisMotion.pitch += (pitchCue * (renderCfg.bodyPitchGain ?? 0) - r.chassisMotion.pitch) * rate;
  } else {
    r.chassisMotion.roll = 0;
    r.chassisMotion.pitch = 0;
  }

  // A slide's mark follows the tyres frame by frame, as it always has. Wheelspin alone lays its
  // rubber in pieces at least spinMarkMinLength long, joined end to end from where the last mark
  // stopped, so it is continuous, never a row of dots, and can't grow while the car stands still.
  const wheels = wheelPositions(pose.x, pose.y, pose.heading, renderCfg);
  if (emit.mark > 0 && !emit.spinMark) {
    const from = r.markAnchor ?? r.lastWheels; // the previous frame, or the end of a wheelspin mark
    if (from) pushSkid(r, from, wheels, emit.mark);
    r.markAnchor = wheels;
  } else if (emit.spinMark) {
    const anchor = r.markAnchor ?? r.lastWheels;
    const moved = anchor ? Math.hypot(wheels[0].x - anchor[0].x, wheels[0].y - anchor[0].y) : 0;
    if (!anchor || moved > TYRE_FX.spinMarkMaxJump) {
      r.markAnchor = wheels;
    } else if (moved >= TYRE_FX.spinMarkMinLength) {
      pushSkid(r, anchor, wheels, emit.mark);
      r.markAnchor = wheels;
    } else {
      r.markAnchor = anchor;
    }
  } else {
    r.markAnchor = null;
  }
  r.lastWheels = wheels;

  // Smoke on the road, dust on the grass; both are capped and short-lived. Wheelspin smoke is
  // thrown back off the spinning tyres and hangs where it was made, rather than following the car.
  const { smokeKind: kind, smokeStrength: strength, wheelspinSmoke } = emit;
  const carry = wheelspinSmoke ? 0.06 : 0.12;
  const back = wheelspinSmoke ? FX.spinSmokeDrift : 0;
  const hx = Math.cos(pose.heading);
  const hy = Math.sin(pose.heading);
  r.smokeCarry += emit.smokeRate * dt;
  while (r.smokeCarry >= 1) {
    r.smokeCarry -= 1;
    const w = wheels[Math.random() < 0.5 ? 0 : 1];
    const puff = {
      x: w.x,
      y: w.y,
      vx: car.vx * carry - hx * back + (Math.random() - 0.5) * 3,
      vy: car.vy * carry - hy * back + (Math.random() - 0.5) * 3,
      age: 0,
      kind,
      strength,
      spin: wheelspinSmoke,
      size: 0.95 + Math.random() * 0.85,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 1.8,
    };
    if (r.smoke.length >= FX.smokeCapacity) r.smoke.shift();
    r.smoke.push(puff);
  }
  for (let i = r.smoke.length - 1; i >= 0; i -= 1) {
    const p = r.smoke[i];
    p.age += dt;
    if (p.age >= FX.smokeLife) {
      r.smoke.splice(i, 1);
    } else {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += (p.vrot ?? 0) * dt;
    }
  }

  updatePolishEffects(r, game, pose, dt);
}

// Secondary cosmetic effects: impact sparks & shake, twin exhaust pops, urban slipstream
// flyers, and pursuing police skid marks / smoke. Strictly bounded and read-only on `game`.
const SOFT_IMPACT = new Set(['tree', 'pine', 'stand', 'tyrewall', 'tyres', 'planter']);
// Existing visual collision activation thresholds (> 3.5 m/s barriers, > 3 m/s scenery).
const VISUAL_IMPACT_THRESHOLDS = Object.freeze({ barrierMin: 3.5, obstacleMin: 3 });
function pushPoliceSkid(r, a, b, alpha) {
  for (let i = 0; i < 2; i += 1) {
    const seg = { ax: a[i].x, ay: a[i].y, bx: b[i].x, by: b[i].y, alpha };
    if (r.policeSkids.length < 320) r.policeSkids.push(seg);
    else r.policeSkids[r.policeSkidHead] = seg;
    r.policeSkidHead = (r.policeSkidHead + 1) % 320;
  }
}

function addShake(r, amount) {
  if (r.reducedMotion) return;
  r.shake.mag = Math.min(5.2, Math.max(r.shake.mag, amount));
}

function updateImpactSparks(r, game, pose, dt) {
  const { car } = game;
  // Cosmetic resets leave consumption intact. A new game or a new run
  // has a separate producer serial sequence.
  if (r.lastImpactGame !== game || r.lastImpactRunId !== game.runId) {
    r.lastImpactGame = game;
    r.lastImpactRunId = game.runId;
    r.lastImpactSerial = 0;
  }
  const selected = selectImpactFeedback(game, r.lastImpactSerial, VISUAL_IMPACT_THRESHOLDS);
  r.lastImpactSerial = selected.serial;
  if (selected.event) {
    const hit = selected.event;
    const isObstacle = hit.source === 'obstacle';
    const power = Math.min(1, hit.impact / 22);
    addShake(r, 1.4 + power * 3.6);
    const soft = isObstacle && SOFT_IMPACT.has(hit.kind);
    const sx = isObstacle ? hit.x : pose.x + Math.cos(pose.heading) * 1.8;
    const sy = isObstacle ? hit.y : pose.y + Math.sin(pose.heading) * 1.8;
    const nx = isObstacle ? hit.nx : -Math.cos(pose.heading);
    const ny = isObstacle ? hit.ny : -Math.sin(pose.heading);
    const baseAngle = Math.atan2(ny, nx);
    const count = Math.round(5 + power * 9);
    for (let i = 0; i < count; i += 1) {
      const spread = (Math.random() - 0.5) * 1.9;
      const spd = (6 + Math.random() * 14) * (0.5 + 0.7 * power);
      const a = baseAngle + spread;
      if (r.sparks.length >= 48) r.sparks.shift();
      r.sparks.push({
        x: sx + (Math.random() - 0.5) * 0.6,
        y: sy + (Math.random() - 0.5) * 0.6,
        vx: Math.cos(a) * spd + car.vx * 0.25,
        vy: Math.sin(a) * spd + car.vy * 0.25,
        age: 0,
        life: 0.14 + Math.random() * 0.14,
        soft,
      });
    }
  }

  // Advance sparks.
  for (let i = r.sparks.length - 1; i >= 0; i -= 1) {
    const sp = r.sparks[i];
    sp.age += dt;
    if (sp.age >= sp.life) {
      r.sparks.splice(i, 1);
    } else {
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vx *= Math.exp(-5 * dt);
      sp.vy *= Math.exp(-5 * dt);
    }
  }
}

function updatePolishEffects(r, game, pose, dt) {
  const { car } = game;

  // Twin exhaust backfire pop on sharp throttle lift from high speed/load.
  if (r.exhaust.prevThrottle > 0.65 && car.throttle < 0.2 && car.speed > 14) {
    r.exhaust.pop = 0.13;
  } else {
    r.exhaust.pop = Math.max(0, r.exhaust.pop - dt);
  }
  r.exhaust.prevThrottle = car.throttle;

  updateImpactSparks(r, game, pose, dt);

  // 3. Urban reactions: smash camera jolt, slipstream street flyers, and police pursuit skids/smoke.
  const urban = game.mode === 'gymkhana' && game.challengeDef?.layout === 'urban' && game.challenge;
  if (urban) {
    const run = game.challenge;
    const city = game.challengeDef.geometry.city;
    if (run !== r.lastChallengeRun) {
      r.lastChallengeRun = run;
      r.lastSmashCount = run.smashes ?? 0;
    }
    if ((run.smashes ?? 0) > r.lastSmashCount) {
      r.lastSmashCount = run.smashes;
      addShake(r, 2.8);
    }

    // Slipstream newspapers/flyers swirling up when speeding past newsstands, dumpsters or stalls.
    if (car.speed > 19) {
      const now = run.time;
      const hx = Math.cos(pose.heading);
      const hy = Math.sin(pose.heading);
      for (const prop of city.props) {
        if (prop.kind !== 'kiosk' && prop.kind !== 'dumpster') continue;
        const px = (prop.minX + prop.maxX) / 2;
        const py = (prop.minY + prop.maxY) / 2;
        if (Math.hypot(pose.x - px, pose.y - py) > 11) continue;
        const readyAt = r.paperCooldown.get(prop.source) ?? -Infinity;
        if (now < readyAt) continue;
        r.paperCooldown.set(prop.source, now + 2.6);
        const burst = Math.min(6, Math.round(3 + (car.speed - 19) * 0.2));
        for (let k = 0; k < burst; k += 1) {
          if (r.papers.length >= 28) r.papers.shift();
          const side = (Math.random() - 0.5) * 2;
          r.papers.push({
            x: px + (Math.random() - 0.5) * 2.2,
            y: py + (Math.random() - 0.5) * 2.2,
            vx: car.vx * (0.28 + Math.random() * 0.22) - hy * side * 3.5,
            vy: car.vy * (0.28 + Math.random() * 0.22) + hx * side * 3.5,
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 14,
            age: 0,
            life: 1.0 + Math.random() * 0.55,
            tint: k % 3 === 0 ? '#e4decb' : '#f6f1e4',
          });
        }
      }
    }

    // Police cruiser visual kinematics (front wheel steer, brake lights, pursuit skids & smoke).
    const units = run.police ?? (run.pursuer ? [run.pursuer] : []);
    for (const u of units) {
      const vis = r.policeVisuals.get(u) ?? {
        prevSpeed: u.speed ?? 0,
        prevHeading: u.heading ?? 0,
        wheelAngle: 0,
        braking: 0,
        lastWheels: null,
        smokeCarry: 0,
      };
      const stepDt = Math.max(dt, 1 / 120);
      const dh = Math.atan2(Math.sin(u.heading - vis.prevHeading), Math.cos(u.heading - vis.prevHeading));
      const yawRate = dh / stepDt;
      const targetWheel = Math.max(-0.55, Math.min(0.55, yawRate * 0.26));
      vis.wheelAngle += (targetWheel - vis.wheelAngle) * Math.min(1, 14 * dt);
      const decel = (vis.prevSpeed - (u.speed ?? 0)) / stepDt;
      const targetBrake = decel > 2.2 || u.state === 'reversing' ? 1 : 0;
      vis.braking += (targetBrake - vis.braking) * Math.min(1, 16 * dt);
      vis.prevSpeed = u.speed ?? 0;
      vis.prevHeading = u.heading;

      const chasing = u.lights || u.mode === 'pursue' || u.mode === 'respond' || (!run.police && run.time >= (game.challengeDef.pursuerTuning?.delay ?? 0));
      const latAccel = Math.abs(yawRate) * Math.abs(u.speed ?? 0);
      const hardSlide = chasing && Math.abs(u.speed ?? 0) > 8 && (latAccel > 7.2 || decel > 8.5);
      const pWheels = wheelPositions(u.x, u.y, u.heading);
      if (hardSlide && vis.lastWheels) {
        const jump = Math.hypot(pWheels[0].x - vis.lastWheels[0].x, pWheels[0].y - vis.lastWheels[0].y);
        if (jump < 6) pushPoliceSkid(r, vis.lastWheels, pWheels, Math.min(0.85, 0.35 + latAccel * 0.04));
        vis.smokeCarry += 16 * dt;
        while (vis.smokeCarry >= 1) {
          vis.smokeCarry -= 1;
          const w = pWheels[Math.random() < 0.5 ? 0 : 1];
          if (r.policeSmoke.length >= 36) r.policeSmoke.shift();
          r.policeSmoke.push({
            x: w.x, y: w.y,
            vx: (Math.random() - 0.5) * 2.4, vy: (Math.random() - 0.5) * 2.4,
            age: 0, size: 0.75 + Math.random() * 0.55,
          });
        }
      }
      vis.lastWheels = pWheels;
      r.policeVisuals.set(u, vis);
    }
  }

  for (let i = r.papers.length - 1; i >= 0; i -= 1) {
    const f = r.papers[i];
    f.age += dt;
    if (f.age >= f.life) {
      r.papers.splice(i, 1);
    } else {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vx *= Math.exp(-2.1 * dt);
      f.vy *= Math.exp(-2.1 * dt);
      f.rot += f.vrot * dt;
      f.vrot *= Math.exp(-1.8 * dt);
    }
  }
  for (let i = r.policeSmoke.length - 1; i >= 0; i -= 1) {
    const p = r.policeSmoke[i];
    p.age += dt;
    if (p.age >= 0.65) r.policeSmoke.splice(i, 1);
    else { p.x += p.vx * dt; p.y += p.vy * dt; }
  }

  updateShake(r, dt);
}

function updateShake(r, dt) {
  // Decay micro-camera shake smoothly.
  if (r.shake.mag > 0.05) {
    r.shake.phase += dt * 62;
    r.shake.mag *= Math.exp(-15 * dt);
    r.shake.x = Math.cos(r.shake.phase) * r.shake.mag;
    r.shake.y = Math.sin(r.shake.phase * 1.37) * r.shake.mag;
  } else {
    r.shake.mag = 0;
    r.shake.x = 0;
    r.shake.y = 0;
  }
}

// The camera modes live in src/camera.js. Classic is the v0.12.0 arithmetic that used to be
// here, unchanged; every mode keeps the Gymkhana ready-state focus (the view sits between the
// car and the challenge, so what is being asked can be read from the line).
function updateCamera(r, car, pose, dt, game) {
  stepCamera(r.cam, r.camState, {
    cameraId: r.cameraMode,
    car,
    pose,
    dt,
    width: r.width,
    height: r.height,
    game,
    reducedMotion: r.reducedMotion,
    topSpeed: game.vehicle?.powertrain?.topSpeed ?? TUNING.topSpeed,
  });
}

function drawGrass(r) {
  const { ctx, track, cam } = r;
  const { bounds } = track;
  ctx.fillStyle = COLORS.grass;
  const hw = r.width / 2 / cam.zoom;
  const hh = r.height / 2 / cam.zoom;
  ctx.fillRect(cam.x - hw - 1, cam.y - hh - 1, hw * 2 + 2, hh * 2 + 2);

  // Mown stripes and tufts make speed readable when the car is off the road.
  ctx.fillStyle = COLORS.grassStripe;
  const band = 24;
  const first = Math.floor((cam.x - hw) / band);
  const last = Math.ceil((cam.x + hw) / band);
  for (let i = first; i <= last; i += 1) {
    if (i % 2 === 0) ctx.fillRect(i * band, cam.y - hh - 1, band, hh * 2 + 2);
  }
  ctx.fillStyle = COLORS.tuft;
  ctx.fill(r.course.scenery.tufts);

  // Darken the world beyond the perimeter barrier.
  ctx.fillStyle = '#2f7f3a';
  ctx.fillRect(cam.x - hw - 1, cam.y - hh - 1, hw * 2 + 2, bounds.minY - (cam.y - hh - 1));
  ctx.fillRect(cam.x - hw - 1, bounds.maxY, hw * 2 + 2, Math.max(0, cam.y + hh + 1 - bounds.maxY));
  ctx.fillRect(cam.x - hw - 1, bounds.minY, bounds.minX - (cam.x - hw - 1), bounds.maxY - bounds.minY);
  ctx.fillRect(bounds.maxX, bounds.minY, Math.max(0, cam.x + hw + 1 - bounds.maxX), bounds.maxY - bounds.minY);
}

function drawRoad(ctx, course, colors = COLORS, isPoster = false, lapFlash = null) {
  const { track, road, curbs, rubber, braking, startPoint } = course;
  const width = track.halfWidth * 2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';

  // Subtle dark outer lip around apex curbs so rumble strips read with sculptural depth.
  if (!isPoster) {
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(16,18,20,0.45)';
    ctx.lineWidth = width + track.curbWidth * 2 + 0.7;
    ctx.stroke(curbs);
  }
  ctx.setLineDash([]);
  ctx.strokeStyle = colors.curbWhite;
  ctx.lineWidth = width + track.curbWidth * 2;
  ctx.stroke(curbs);
  ctx.setLineDash([3.5, 3.5]);
  ctx.strokeStyle = colors.curbRed;
  ctx.stroke(curbs);
  ctx.setLineDash([]);

  ctx.strokeStyle = colors.line;
  ctx.lineWidth = width + 0.9;
  ctx.stroke(road);
  ctx.strokeStyle = colors.asphalt;
  ctx.lineWidth = width - 0.9;
  ctx.stroke(road);

  // Subtle asphalt wear crown + smooth corner racing-line rubber grooves (circuits only).
  if (!isPoster) {
    ctx.strokeStyle = 'rgba(255,255,255,0.025)';
    ctx.lineWidth = width * 0.56;
    ctx.stroke(road);
    ctx.strokeStyle = 'rgba(14,15,18,0.22)';
    ctx.lineWidth = 0.78;
    ctx.lineCap = 'round';
    ctx.stroke(rubber);
    ctx.lineCap = 'butt';
  }

  ctx.setLineDash([5, 9]);
  ctx.strokeStyle = colors.dash;
  ctx.lineWidth = 0.42;
  ctx.stroke(road);
  ctx.setLineDash([]);

  // Chequered start/finish line + starting grid stall & gantry ground shadow on real circuits.
  ctx.save();
  ctx.translate(startPoint.x, startPoint.y);
  ctx.rotate(Math.atan2(startPoint.ty, startPoint.tx));
  if (!isPoster) {
    // Cast ground shadow from the overhead start/finish gantry set just behind the chequered line.
    ctx.fillStyle = 'rgba(10,12,15,0.26)';
    ctx.fillRect(-3.6, -width / 2 - 2.2, 2.4, width + 4.4);
    // Crisp white timing strips framing the chequered line.
    ctx.fillStyle = 'rgba(246,241,228,0.62)';
    ctx.fillRect(-1.55, -width / 2 + 0.4, 0.25, width - 0.8);
    ctx.fillRect(1.35, -width / 2 + 0.4, 0.25, width - 0.8);
    // P1 starting grid bracket right around track.start (~6 m ahead of the line).
    ctx.strokeStyle = 'rgba(246,241,228,0.58)';
    ctx.lineWidth = 0.34;
    ctx.beginPath();
    ctx.moveTo(9.4, -2.6); ctx.lineTo(9.4, 2.6);
    ctx.moveTo(9.4, -2.6); ctx.lineTo(3.2, -2.6);
    ctx.moveTo(9.4, 2.6); ctx.lineTo(3.2, 2.6);
    ctx.stroke();
    ctx.fillStyle = 'rgba(246,241,228,0.24)';
    ctx.font = 'bold 1.5px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P1', 4.6, 0);
  }
  const size = 1.25;
  const across = Math.round(width / size);
  for (let i = 0; i < across; i += 1) {
    for (let j = 0; j < 2; j += 1) {
      ctx.fillStyle = (i + j) % 2 ? '#f7f7f2' : '#121214';
      ctx.fillRect(-size + j * size, -width / 2 + i * (width / across), size, width / across);
    }
  }
  // Brief start/finish timing strip glow when completing a lap.
  if (!isPoster && lapFlash && lapFlash.age < 0.75) {
    const a = (1 - lapFlash.age / 0.75) * 0.65;
    ctx.fillStyle = lapFlash.color;
    ctx.globalAlpha = a;
    ctx.fillRect(-2.1, -width / 2, 4.2, width);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawSkids(r) {
  const { ctx, skids, policeSkids } = r;
  ctx.strokeStyle = COLORS.skid;
  ctx.lineCap = 'round';
  if (policeSkids.length) {
    ctx.lineWidth = 0.44;
    ctx.beginPath();
    for (const s of policeSkids) {
      ctx.moveTo(s.ax, s.ay);
      ctx.lineTo(s.bx, s.by);
    }
    ctx.globalAlpha = 0.34;
    ctx.stroke();
  }
  if (skids.length) {
    // Batching by chunk keeps this to a few stroke calls per frame.
    ctx.lineWidth = r.skidWidth ?? 0.58;
    for (let c = 0; c < skids.length; c += FX.skidChunk) {
      const end = Math.min(c + FX.skidChunk, skids.length);
      let alpha = 0;
      ctx.beginPath();
      for (let i = c; i < end; i += 1) {
        const s = skids[i];
        alpha += s.alpha;
        ctx.moveTo(s.ax, s.ay);
        ctx.lineTo(s.bx, s.by);
      }
      ctx.globalAlpha = FX.skidBaseAlpha * (alpha / (end - c));
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  ctx.lineCap = 'butt';
}

function drawWall(r) {
  const { ctx, track } = r;
  const { minX, maxX, minY, maxY } = track.bounds;
  ctx.setLineDash([]);
  ctx.strokeStyle = COLORS.wall;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(minX - 0.8, minY - 0.8, maxX - minX + 1.6, maxY - minY + 1.6);
  ctx.strokeStyle = COLORS.wallTop;
  ctx.lineWidth = 0.7;
  ctx.setLineDash([2.4, 2.4]);
  ctx.strokeRect(minX - 0.8, minY - 0.8, maxX - minX + 1.6, maxY - minY + 1.6);
  ctx.setLineDash([]);
}

function drawTrees(r) {
  const { ctx, cam } = r;
  const hw = r.width / 2 / cam.zoom + 10;
  const hh = r.height / 2 / cam.zoom + 10;
  for (const t of r.course.scenery.trees) {
    if (Math.abs(t.x - cam.x) > hw || Math.abs(t.y - cam.y) > hh) continue;
    ctx.fillStyle = COLORS.treeDark;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.treeLight;
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.62, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSmoke(r) {
  const { ctx, smoke, policeSmoke, titleSmoke, dustSprite } = r;
  for (const p of policeSmoke) {
    const life = p.age / 0.65;
    const radius = p.size * (0.75 + Math.sqrt(life) * 2.1);
    ctx.globalAlpha = 0.42 * (1 - life) ** 1.4;
    ctx.drawImage(titleSmoke, p.x - radius, p.y - radius, radius * 2, radius * 2);
  }
  for (const p of smoke) {
    const life = p.age / FX.smokeLife;
    const sprite = p.kind === 'dust' ? dustSprite : titleSmoke;
    const radius = p.size * (0.85 + Math.sqrt(life) * 2.65);
    const fadeIn = Math.min(1, life * 16);
    const base = p.kind === 'dust' ? 0.54 : 0.62;
    ctx.globalAlpha = base * fadeIn * (1 - life) ** 1.55 * p.strength;
    ctx.drawImage(sprite, p.x - radius, p.y - radius, radius * 2, radius * 2);
  }
  ctx.globalAlpha = 1;
}

function drawSparksAndPapers(r) {
  const { ctx, sparks, papers } = r;
  if (papers.length) {
    for (const f of papers) {
      const life = f.age / f.life;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (1 - life) * 1.4) * 0.88;
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.fillStyle = f.tint;
      const flutter = 0.45 + 0.55 * Math.abs(Math.cos(f.age * 11 + f.rot));
      ctx.fillRect(-0.42, -0.28 * flutter, 0.84, 0.56 * flutter);
      ctx.restore();
    }
  }
  if (sparks.length) {
    ctx.lineCap = 'round';
    for (const sp of sparks) {
      const life = sp.age / sp.life;
      const a = 1 - life;
      if (sp.soft) {
        ctx.globalAlpha = 0.72 * a;
        ctx.fillStyle = '#8b9e5a';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 0.24 + life * 0.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // White-hot steel-on-concrete spark streaks (clean high-contrast & distinct from debug orange).
        ctx.globalAlpha = 0.95 * a;
        ctx.strokeStyle = life < 0.45 ? '#fffef5' : '#dceeff';
        ctx.lineWidth = 0.22 * (1 - life * 0.4);
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.lineTo(sp.x - sp.vx * 0.032, sp.y - sp.vy * 0.032);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    ctx.lineCap = 'butt';
  }
}

function drawHeadlightCones(ctx, x, y, heading, range = 16, width = 5.2, alpha = 0.22, origin = 2.4) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  const grad = ctx.createLinearGradient(origin, 0, origin + range, 0);
  grad.addColorStop(0, `rgba(255, 240, 185, ${alpha})`);
  grad.addColorStop(0.55, `rgba(255, 232, 162, ${alpha * 0.42})`);
  grad.addColorStop(1, 'rgba(255, 232, 162, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(origin, -1.1);
  ctx.lineTo(origin + range, -width);
  ctx.lineTo(origin + range, width);
  ctx.lineTo(origin, 1.1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSpeedLines(r, car, topSpeed = 42) {
  const startSpeed = topSpeed * (32 / 42);
  if (r.reducedMotion || car.speed < startSpeed) return;
  const { ctx, width, height } = r;
  const strength = Math.min(1, (car.speed - startSpeed) / Math.max(1, topSpeed - startSpeed));
  const dir = Math.atan2(car.vy, car.vx);
  const cos = Math.cos(dir);
  const sin = Math.sin(dir);
  const now = r.fxTime;
  ctx.save();
  ctx.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
  ctx.strokeStyle = `rgba(246, 241, 228, ${(0.07 + 0.09 * strength).toFixed(3)})`;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  const count = 10;
  const cx = width / 2;
  const cy = height / 2;
  const rad = Math.hypot(cx, cy);
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2 + 0.31;
    // Only around the outer 28% perimeter so the centre road stays completely clear.
    const band = ((now * 2.6 + i * 0.37) % 1);
    const dist = rad * (0.68 + band * 0.28);
    const px = cx + Math.cos(a) * dist;
    const py = cy + Math.sin(a) * dist;
    const len = (24 + strength * 36) * (0.6 + 0.4 * band);
    ctx.beginPath();
    ctx.moveTo(px - cos * len * 0.5, py - sin * len * 0.5);
    ctx.lineTo(px + cos * len * 0.5, py + sin * len * 0.5);
    ctx.stroke();
  }
  ctx.restore();
}

function roundedRect(ctx, x, y, w, h, radius) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
}

function drawCar(ctx, car, pose, urban = false, exhaustPop = 0) {
  const L = CAR.length;
  const W = CAR.width;
  if (urban) drawHeadlightCones(ctx, pose.x, pose.y, pose.heading, 17, 5.2, 0.20);
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.scale(CAR.drawScale, CAR.drawScale);

  // The shadow keeps a fixed offset in world space, so it reads while rotating.
  ctx.save();
  ctx.translate(0.28, 0.38);
  ctx.rotate(pose.heading);
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  roundedRect(ctx, -L / 2, -W / 2, L, W, 0.55);
  ctx.fill();
  ctx.restore();

  ctx.rotate(pose.heading);
  // Subtle red brake-light pool spilled onto the asphalt behind the tail under braking.
  if (car.brake > 0.2 || car.handbrake) {
    ctx.fillStyle = urban ? 'rgba(255,48,36,0.28)' : 'rgba(255,48,36,0.16)';
    ctx.beginPath();
    ctx.ellipse(-L / 2 - 0.85, 0, 1.35, W * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Twin exhaust backfire flame flicker on sharp throttle lift from speed.
  if (exhaustPop > 0) {
    const t = exhaustPop / 0.13;
    const len = (0.65 + 0.55 * t);
    for (const py of [-0.42, 0.42]) {
      ctx.fillStyle = `rgba(185, 222, 255, ${(0.82 * t).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(-L / 2 + 0.05, py - 0.14);
      ctx.lineTo(-L / 2 - len, py);
      ctx.lineTo(-L / 2 + 0.05, py + 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = `rgba(255, 252, 232, ${(0.95 * t).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(-L / 2 + 0.05, py - 0.07);
      ctx.lineTo(-L / 2 - len * 0.55, py);
      ctx.lineTo(-L / 2 + 0.05, py + 0.07);
      ctx.closePath();
      ctx.fill();
    }
  }
  drawCarBody(ctx, car, COLORS);
  ctx.restore();
}

// Drawn nose-toward +x at the origin. Original artwork: a long-hooded, wide-hipped
// two-door shape, not based on any particular model.
function drawCarBody(ctx, car, colors) {
  const L = CAR.length;
  const W = CAR.width;

  // Tyres: the front pair turn with the steering, so input is visible.
  const tyre = (x, y, angle) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = colors.tyre;
    roundedRect(ctx, -0.5, -0.26, 1, 0.52, 0.12);
    ctx.fill();
    ctx.restore();
  };
  const wheelY = W / 2 - 0.1;
  tyre(1.45, -wheelY, car.wheelAngle);
  tyre(1.45, wheelY, car.wheelAngle);
  tyre(-1.48, -wheelY, 0);
  tyre(-1.48, wheelY, 0);

  // Body with haunches: narrower at the nose, widest over the rear wheels.
  ctx.fillStyle = colors.body;
  ctx.beginPath();
  ctx.moveTo(L / 2 - 0.12, -W * 0.34);
  ctx.quadraticCurveTo(L / 2, 0, L / 2 - 0.12, W * 0.34);
  ctx.quadraticCurveTo(L / 2 - 0.4, W * 0.45, 1.0, W * 0.46);
  ctx.lineTo(-0.7, W * 0.44);
  ctx.quadraticCurveTo(-1.4, W * 0.5, -L / 2 + 0.16, W * 0.45);
  ctx.quadraticCurveTo(-L / 2 - 0.02, 0, -L / 2 + 0.16, -W * 0.45);
  ctx.quadraticCurveTo(-1.4, -W * 0.5, -0.7, -W * 0.44);
  ctx.lineTo(1.0, -W * 0.46);
  ctx.quadraticCurveTo(L / 2 - 0.4, -W * 0.45, L / 2 - 0.12, -W * 0.34);
  ctx.closePath();
  ctx.fill();
  if (colors.outline) {
    ctx.strokeStyle = colors.outline;
    ctx.lineWidth = 0.16;
    ctx.stroke();
  }

  // Twin racing stripes, nose to tail.
  ctx.fillStyle = colors.stripe;
  ctx.fillRect(-L / 2 + 0.05, -0.34, L - 0.14, 0.24);
  ctx.fillRect(-L / 2 + 0.05, 0.1, L - 0.14, 0.24);

  // Greenhouse set well back: a long hood and a short rear deck.
  ctx.fillStyle = colors.glass;
  roundedRect(ctx, -1.35, -W * 0.36, 1.95, W * 0.72, 0.28);
  ctx.fill();
  ctx.fillStyle = colors.roof;
  roundedRect(ctx, -1.08, -W * 0.3, 1.1, W * 0.6, 0.16);
  ctx.fill();

  // Hood scoop.
  ctx.fillStyle = colors.bodyShade;
  roundedRect(ctx, 1.1, -0.18, 0.72, 0.36, 0.08);
  ctx.fill();

  // Bright lights at both ends, so front and rear can't be confused mid-spin.
  ctx.fillStyle = colors.headlight;
  roundedRect(ctx, L / 2 - 0.3, -W * 0.38, 0.26, 0.44, 0.1);
  ctx.fill();
  roundedRect(ctx, L / 2 - 0.3, W * 0.38 - 0.44, 0.26, 0.44, 0.1);
  ctx.fill();
  ctx.fillStyle = colors.taillight;
  ctx.fillRect(-L / 2 + 0.06, -W * 0.42, 0.2, 0.62);
  ctx.fillRect(-L / 2 + 0.06, W * 0.42 - 0.62, 0.2, 0.62);

  // The tail lights flare under braking or handbrake.
  if (car.brake > 0.2 || car.handbrake) {
    ctx.fillStyle = 'rgba(255,60,40,0.5)';
    ctx.beginPath();
    ctx.arc(-L / 2 + 0.1, -W * 0.3, 0.55, 0, Math.PI * 2);
    ctx.arc(-L / 2 + 0.1, W * 0.3, 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
}

// One image, drawn once. Translucent layers would otherwise show through each other,
// and a single drawImage costs less each frame than repainting the car's shapes.
function buildGhostSprite() {
  const sprite = document.createElement('canvas');
  sprite.width = Math.ceil((CAR.length + 1) * GHOST_SPRITE_SCALE);
  sprite.height = Math.ceil((CAR.width + 1) * GHOST_SPRITE_SCALE);
  const ctx = sprite.getContext('2d');
  ctx.translate(sprite.width / 2, sprite.height / 2);
  ctx.scale(GHOST_SPRITE_SCALE, GHOST_SPRITE_SCALE);
  drawCarBody(ctx, GHOST_WHEELS, GHOST_COLORS);
  return sprite;
}

function ghostSpriteFor(r, vehicle) {
  const key = vehicle?.render?.style ?? 'muscle';
  if (key === 'muscle' || !r.vehicleRenderer?.buildGhostSprite) return r.ghostSprite;
  if (!r.ghostSprites.has(key)) {
    const custom = r.vehicleRenderer.buildGhostSprite(vehicle);
    r.ghostSprites.set(key, custom ?? r.ghostSprite);
  }
  return r.ghostSprites.get(key);
}

function drawGhost(r, ghost, vehicle = null) {
  const { ctx } = r;
  const sprite = ghostSpriteFor(r, vehicle);
  const drawScale = vehicle?.render?.drawScale ?? CAR.drawScale;
  const scale = drawScale / GHOST_SPRITE_SCALE;
  ctx.save();
  ctx.translate(ghost.x, ghost.y);
  ctx.rotate(ghost.heading);
  ctx.scale(scale, scale);
  ctx.globalAlpha = ghost.opacity;
  ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
  ctx.restore();
}

function drawDebugWorld(r, game, pose) {
  const { ctx, track } = r;
  const { car, laps } = game;
  ctx.lineWidth = 0.5;
  track.gates.forEach((g, i) => {
    ctx.strokeStyle = i === laps.next ? '#34e0ff' : i < laps.next ? 'rgba(90,255,140,0.7)' : 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.moveTo(g.x1, g.y1);
    ctx.lineTo(g.x2, g.y2);
    ctx.stroke();
  });
  ctx.strokeStyle = '#34e0ff';
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  ctx.moveTo(pose.x, pose.y);
  ctx.lineTo(pose.x + car.vx * 0.4, pose.y + car.vy * 0.4);
  ctx.stroke();
  ctx.strokeStyle = '#ffe14d';
  ctx.beginPath();
  ctx.moveTo(pose.x, pose.y);
  ctx.lineTo(pose.x + Math.cos(pose.heading) * 7, pose.y + Math.sin(pose.heading) * 7);
  ctx.stroke();
  drawDebugContact(ctx, game, pose);
}

// Debug only: the solid scenery's collision boxes (filled gaps dashed), the car's contact shape,
// and the most recent hit, which fades over a second.
function drawDebugContact(ctx, game, pose) {
  const boxes = game.obstacles ?? [];
  if (!boxes.length && !game.vehicle) return;
  ctx.save();
  ctx.lineWidth = 0.3;
  for (const b of boxes) {
    ctx.strokeStyle = b.filled ? 'rgba(255,140,60,0.6)' : '#ff8c3c';
    ctx.setLineDash(b.filled ? [0.8, 0.6] : []);
    if (b.shape === 'capsule') {
      // The capsule's true outline: two sides and the round ends (a circle when it has no length).
      const a = Math.atan2(b.by - b.ay, b.bx - b.ax);
      ctx.beginPath();
      ctx.arc(b.bx, b.by, b.radius, a - Math.PI / 2, a + Math.PI / 2);
      ctx.arc(b.ax, b.ay, b.radius, a + Math.PI / 2, a + Math.PI * 1.5);
      ctx.closePath();
      ctx.stroke();
    } else if (b.shape === 'poly') {
      ctx.beginPath();
      b.points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.stroke();
    } else ctx.strokeRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
  }
  ctx.setLineDash([]);
  ctx.strokeStyle = game.onCourse ? 'rgba(90,255,140,0.8)' : 'rgba(255,90,90,0.9)';
  const dims = game.vehicle?.dimensions;
  if (dims?.collisionModel === 'capsule') {
    const rad = dims.halfWidth;
    const spine = Math.max(0, dims.halfLength - rad);
    const hx = Math.cos(pose.heading);
    const hy = Math.sin(pose.heading);
    const fx = pose.x + hx * spine;
    const fy = pose.y + hy * spine;
    const rx = pose.x - hx * spine;
    const ry = pose.y - hy * spine;
    ctx.beginPath();
    ctx.arc(fx, fy, rad, pose.heading - Math.PI / 2, pose.heading + Math.PI / 2);
    ctx.arc(rx, ry, rad, pose.heading + Math.PI / 2, pose.heading + Math.PI * 1.5);
    ctx.closePath();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(pose.x, pose.y, dims?.carRadius ?? TUNING.carRadius, 0, Math.PI * 2);
    ctx.stroke();
  }
  const hit = game.lastContact;
  const age = hit ? (game.ticks - hit.tick) * TUNING.simStep : Infinity;
  if (age < 1) {
    const hard = hit.impact >= TUNING.barrierSignificantImpact;
    ctx.globalAlpha = 1 - age;
    ctx.strokeStyle = hard ? '#ff3b3b' : '#ffe14d';
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    ctx.arc(hit.x, hit.y, 0.6 + Math.min(hit.impact, 30) * 0.08, 0, Math.PI * 2);
    ctx.moveTo(hit.x, hit.y);
    ctx.lineTo(hit.x + hit.nx * 4, hit.y + hit.ny * 4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMinimap(r, car, ghost, game) {
  const { ctx, track } = r;
  const { bounds } = track;
  // Getaway Drift in town: a larger map, with the HUD's navigation chip on it.
  const urban = game.mode === 'gymkhana' && game.challengeDef?.layout === 'urban';
  const maxW = urban ? 210 : 170;
  const scale = Math.min(maxW / (bounds.maxX - bounds.minX), (urban ? 150 : 130) / (bounds.maxY - bounds.minY));
  const w = (bounds.maxX - bounds.minX) * scale;
  const h = (bounds.maxY - bounds.minY) * scale;
  const ox = r.width - w - 16;
  const oy = r.height - h - 16;
  ctx.fillStyle = 'rgba(19,20,23,0.84)';
  ctx.beginPath();
  ctx.roundRect(ox - 6, oy - 6, w + 12, h + 12, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(246,241,228,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(ox - 6, oy - 6, w + 12, h + 12, 6);
  ctx.clip();
  ctx.translate(ox - bounds.minX * scale, oy - bounds.minY * scale);
  ctx.scale(scale, scale);
  ctx.strokeStyle = 'rgba(246,241,228,0.85)';
  ctx.lineWidth = 3.4 / scale;
  ctx.lineJoin = 'round';
  if (!track.pad) ctx.stroke(r.course.road);
  if (game.mode === 'gymkhana' && game.challenge) drawChallengeMap(ctx, game, 1 / scale, r.fxTime, r.reducedMotion);
  else if (game.mode === 'practice') drawPadMap(ctx, track, 1 / scale);
  if (ghost) {
    ctx.fillStyle = GHOST_COLORS.body;
    ctx.beginPath();
    ctx.arc(ghost.x, ghost.y, 3.2 / scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = game.vehicle?.render?.minimapColor ?? COLORS.body;
  ctx.beginPath();
  ctx.arc(car.x, car.y, 4 / scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Works out the posed slide once: the car, the rubber it has laid and its smoke.
export function buildTitleScene(track) {
  const { points } = track;
  const n = points.length;
  let at = 0;
  let nearest = Infinity;
  points.forEach((p, i) => {
    const d = Math.hypot(p.x - TITLE.anchor.x, p.y - TITLE.anchor.y);
    if (d < nearest) {
      nearest = d;
      at = i;
    }
  });
  // The hairpin turns right, so left of travel, (ty, -tx), is the outside of the corner.
  const poseAt = (i, slip, offset) => {
    const p = points[(i + n) % n];
    return { x: p.x + p.ty * offset, y: p.y - p.tx * offset, heading: Math.atan2(p.ty, p.tx) + slip };
  };
  // Where the poster car's rear tyres are at a pose, at the size the car is drawn.
  const size = TITLE.carScale * CAR.drawScale;
  const tyres = (pose) => wheelPositions(pose.x, pose.y, pose.heading).map((w) => ({
    x: pose.x + (w.x - pose.x) * size,
    y: pose.y + (w.y - pose.y) * size,
  }));
  const pose = poseAt(at, TITLE.slip, TITLE.outwardOffset);
  // Row 0 is under the tyres. Going back in time the slide eases out, so the marks swing in
  // from a straight entry the way a car's would, with no jump anywhere along them.
  const skids = Array.from({ length: TITLE.skidPoints }, (_, k) => {
    const ease = 1 - k / TITLE.skidPoints;
    const fade = ease * ease * (3 - 2 * ease);
    return tyres(poseAt(at - k, TITLE.slip * fade, TITLE.outwardOffset * fade));
  });
  const rand = scatter(11);
  const puffs = Array.from({ length: TITLE.smokePuffs }, (_, i) => ({
    phase: i / TITLE.smokePuffs,
    side: i % 2,
    across: rand() - 0.5,
    reach: 0.75 + rand() * 0.5,
    size: 0.8 + rand() * 0.5,
  }));
  return { pose, size, travel: Math.atan2(points[at].ty, points[at].tx), skids, puffs };
}

function buildSmokeSprite() {
  const size = TITLE.smokeSprite;
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const ctx = sprite.getContext('2d');
  const glow = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  // Nearly solid to most of its width, so puffs read as billows and not as a glow.
  glow.addColorStop(0, 'rgba(240,237,230,1)');
  glow.addColorStop(0.62, 'rgba(240,237,230,0.82)');
  glow.addColorStop(0.86, 'rgba(240,237,230,0.22)');
  glow.addColorStop(1, 'rgba(240,237,230,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
  return sprite;
}

function buildDustSprite() {
  const size = TITLE.smokeSprite;
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const ctx = sprite.getContext('2d');
  const glow = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  glow.addColorStop(0, 'rgba(202,181,134,1)');
  glow.addColorStop(0.58, 'rgba(194,171,122,0.78)');
  glow.addColorStop(0.85, 'rgba(182,158,108,0.22)');
  glow.addColorStop(1, 'rgba(182,158,108,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
  return sprite;
}

function buildGlowSprite(r, g, b) {
  const size = 96;
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const ctx = sprite.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, `rgba(${r},${g},${b},0.65)`);
  grad.addColorStop(0.35, `rgba(${r},${g},${b},0.32)`);
  grad.addColorStop(0.7, `rgba(${r},${g},${b},0.09)`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return sprite;
}

// Solid colours that fade into the asphalt: translucent segments would show their joins.
function drawTitleSkids(ctx, skids) {
  ctx.lineCap = 'round';
  for (let k = 1; k < skids.length; k += 1) {
    const left = 1 - k / skids.length;
    const rubber = 0.95 * Math.sqrt(left);
    const [r, g, b] = [[52, 8], [53, 8], [59, 10]].map(([road, mark]) => Math.round(road + (mark - road) * rubber));
    ctx.strokeStyle = `rgb(${r},${g},${b})`;
    ctx.lineWidth = TITLE.skidWidth * (0.55 + 0.45 * left);
    ctx.beginPath();
    for (const side of [0, 1]) {
      ctx.moveTo(skids[k - 1][side].x, skids[k - 1][side].y);
      ctx.lineTo(skids[k][side].x, skids[k][side].y);
    }
    ctx.stroke();
  }
}

// The puffs loop on a fixed cycle: each leaves a rear tyre small and dense, then follows
// its skid mark back along the road, swelling and thinning as it goes.
function drawTitleSmoke(ctx, scene, sprite, time) {
  const { skids, puffs } = scene;
  for (const puff of puffs) {
    const life = (puff.phase + time * 0.34) % 1;
    const along = Math.min(skids.length - 2, TITLE.smokeReach * puff.reach * life);
    const row = Math.floor(along);
    const a = skids[row][puff.side];
    const b = skids[row + 1][puff.side];
    const t = along - row;
    // The path's own sideways direction, so the spread stays across the trail around the bend.
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy) || 1;
    const spread = 4 * puff.across * life;
    const x = a.x + dx * t - (dy / length) * spread;
    const y = a.y + dy * t + (dx / length) * spread;
    const radius = puff.size * (1.4 + Math.sqrt(life) * 3.9);
    ctx.globalAlpha = 0.58 * (1 - life) ** 2.4 * Math.min(1, life * 24);
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  }
  ctx.globalAlpha = 1;
}

// The car's shadow goes under the smoke and its body over it, so the tyres stay crisp and
// the smoke comes out from beneath them. The shadow would dirty the smoke the other way up.
function drawTitleCar(ctx, scene, sprite, time, vehicle = null) {
  const { pose, size } = scene;
  const heading = pose.heading + Math.sin(time * 1.3) * TITLE.sway;
  const custom = vehicle && vehicle.render?.style && vehicle.render.style !== 'muscle';
  const L = custom ? vehicle.render.length : CAR.length;
  const W = custom ? vehicle.render.width : CAR.width;
  const posterScale = custom ? size * (CAR.length / L) * 0.94 : size;
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.scale(posterScale, posterScale);
  ctx.save();
  ctx.translate(-0.22, -0.3);
  ctx.rotate(heading);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  roundedRect(ctx, -L / 2, -W / 2, L, W, 0.55);
  ctx.fill();
  ctx.restore();
  ctx.restore();

  drawTitleSmoke(ctx, scene, sprite, time);

  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.scale(posterScale, posterScale);
  ctx.rotate(heading);
  if (custom) {
    drawVehicleBody(ctx, { wheelAngle: TITLE.countersteer, brake: 0, handbrake: false }, vehicle, { lightsUp: true, isGhost: false });
  } else {
    drawCarBody(ctx, { wheelAngle: TITLE.countersteer, brake: 0, handbrake: false }, COLORS);
  }
  ctx.restore();
}

export function setTitleVehicle(r, vehicle) {
  r.titleVehicle = vehicle ?? null;
}

function drawTitleScene(r, step) {
  const { ctx, title: scene, width, height } = r;
  if (!r.reducedMotion) r.titleTime += step;
  const time = r.titleTime;
  const visibleWidth = width * (1 - TITLE.panelShare);
  const zoom = Math.min(visibleWidth / TITLE.viewWidth, height / TITLE.viewHeight);

  ctx.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
  ctx.fillStyle = TITLE.ground;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = TITLE.groundBand;
  const band = Math.max(width, height) / 12;
  for (let i = -6; i < 16; i += 2) {
    ctx.beginPath();
    ctx.moveTo(i * band, height);
    ctx.lineTo((i + 1) * band, height);
    ctx.lineTo((i + 1) * band + height * 0.5, 0);
    ctx.lineTo(i * band + height * 0.5, 0);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(width * TITLE.panelShare + visibleWidth / 2, height / 2);
  ctx.scale(zoom, zoom);
  ctx.rotate(TITLE.rotation);
  ctx.translate(-TITLE.focus.x, -TITLE.focus.y);
  drawRoad(ctx, r.titleCourse, TITLE_COLORS, true);
  drawTitleSkids(ctx, scene.skids);
  drawTitleCar(ctx, scene, r.titleSmoke, time, r.titleVehicle);
  ctx.restore();
}

// Distinctive retro black-and-white interceptor police cruiser: black hood/trunk, white doors
// and roof, front steel push-bumper, turning front wheels, brake lights, headlight cones, and
// alternating red/blue strobe wash cast onto the street when lights are active.
function drawPoliceBody(ctx, wheelAngle, braking, live, flash, unitNum = null) {
  const L = CAR.length;
  const W = CAR.width;

  const tyre = (x, y, angle) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = '#121316';
    roundedRect(ctx, -0.5, -0.26, 1, 0.52, 0.12);
    ctx.fill();
    ctx.restore();
  };
  const wheelY = W / 2 - 0.08;
  tyre(1.45, -wheelY, wheelAngle);
  tyre(1.45, wheelY, wheelAngle);
  tyre(-1.48, -wheelY, 0);
  tyre(-1.48, wheelY, 0);

  // Classic cruiser sedan body: charcoal-black base with crisp cream-white cabin & doors.
  ctx.fillStyle = '#181a20';
  roundedRect(ctx, -L / 2, -W * 0.45, L, W * 0.9, 0.42);
  ctx.fill();
  ctx.fillStyle = '#f2f1eb';
  ctx.fillRect(-1.25, -W * 0.45, 2.35, W * 0.9);
  ctx.strokeStyle = '#0d0e12';
  ctx.lineWidth = 0.15;
  roundedRect(ctx, -L / 2, -W * 0.45, L, W * 0.9, 0.42);
  ctx.stroke();

  // Steel push-bumper across the nose.
  ctx.fillStyle = '#31343d';
  ctx.fillRect(L / 2 - 0.05, -W * 0.34, 0.28, W * 0.68);
  ctx.fillStyle = '#535866';
  ctx.fillRect(L / 2 + 0.02, -W * 0.24, 0.16, 0.14);
  ctx.fillRect(L / 2 + 0.02, W * 0.24 - 0.14, 0.16, 0.14);

  // Greenhouse & white roof.
  ctx.fillStyle = '#1b2b3a';
  roundedRect(ctx, -1.32, -W * 0.36, 2.1, W * 0.72, 0.24);
  ctx.fill();
  ctx.fillStyle = '#f2f1eb';
  roundedRect(ctx, -0.98, -W * 0.31, 1.32, W * 0.62, 0.14);
  ctx.fill();

  // Subtle roof unit number behind the lightbar.
  if (unitNum !== null) {
    ctx.save();
    ctx.rotate(-Math.PI / 2);
    ctx.font = 'bold 0.56px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#242730';
    ctx.fillText(String(unitNum), 0, -0.62);
    ctx.restore();
  }

  // Headlights (subtle wig-wag flare when lights are active).
  const wigLeft = live && flash;
  const wigRight = live && !flash;
  ctx.fillStyle = wigLeft ? '#ffffff' : '#fff4c4';
  roundedRect(ctx, L / 2 - 0.32, -W * 0.38, 0.26, 0.42, 0.09);
  ctx.fill();
  ctx.fillStyle = wigRight ? '#ffffff' : '#fff4c4';
  roundedRect(ctx, L / 2 - 0.32, W * 0.38 - 0.42, 0.26, 0.42, 0.09);
  ctx.fill();

  // Tail lights + brake light flare when hard braking or reversing.
  ctx.fillStyle = '#ff281c';
  ctx.fillRect(-L / 2 + 0.06, -W * 0.40, 0.2, 0.56);
  ctx.fillRect(-L / 2 + 0.06, W * 0.40 - 0.56, 0.2, 0.56);
  if (braking > 0.25) {
    ctx.fillStyle = `rgba(255, 52, 38, ${(0.55 * braking).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(-L / 2 + 0.08, -W * 0.28, 0.52, 0, Math.PI * 2);
    ctx.arc(-L / 2 + 0.08, W * 0.28, 0.52, 0, Math.PI * 2);
    ctx.fill();
  }

  // Roof lightbar housing with vibrant red/blue strobes & center chrome strip.
  ctx.fillStyle = '#15171c';
  roundedRect(ctx, -0.44, -W * 0.35, 0.46, W * 0.7, 0.08);
  ctx.fill();
  ctx.fillStyle = live && flash ? '#ff3a30' : '#631919';
  ctx.fillRect(-0.38, -W * 0.32, 0.34, W * 0.27);
  ctx.fillStyle = live && !flash ? '#3882ff' : '#1b2f63';
  ctx.fillRect(-0.38, W * 0.05, 0.34, W * 0.27);
  ctx.fillStyle = live ? '#fff5df' : '#696c75';
  ctx.fillRect(-0.36, -0.05, 0.3, 0.1);
}

function drawPolice(r, p, alpha, live, unitNum = null) {
  const { ctx } = r;
  const x = p.prevX + (p.x - p.prevX) * alpha;
  const y = p.prevY + (p.y - p.prevY) * alpha;
  const heading = p.prevHeading + Math.atan2(Math.sin(p.heading - p.prevHeading), Math.cos(p.heading - p.prevHeading)) * alpha;
  const L = CAR.length;
  const W = CAR.width;
  const vis = r.policeVisuals.get(p);
  const wheelAngle = vis?.wheelAngle ?? 0;
  const braking = vis?.braking ?? 0;

  // Headlights on every cruiser so oncoming patrol cars read down dark avenues.
  drawHeadlightCones(ctx, x, y, heading, live ? 16 : 13, 4.6, live ? 0.21 : 0.15);

  // Alternating red/blue strobe light wash cast onto the street around lit cruisers!
  const phase = r.reducedMotion ? 0 : Math.floor((r.fxTime * 1000 + (unitNum ?? 0) * 85) / 145) % 2;
  const flash = live && phase === 0;
  if (live) {
    const cos = Math.cos(heading);
    const sin = Math.sin(heading);
    const off = 2.6;
    const rad = 11.5;
    if (r.reducedMotion) {
      ctx.globalAlpha = 0.42;
      ctx.drawImage(r.glowRed, x + sin * off - rad, y - cos * off - rad, rad * 2, rad * 2);
      ctx.drawImage(r.glowBlue, x - sin * off - rad, y + cos * off - rad, rad * 2, rad * 2);
      ctx.globalAlpha = 1;
    } else {
      const sprite = flash ? r.glowRed : r.glowBlue;
      const side = flash ? -1 : 1;
      const gx = x - sin * off * side;
      const gy = y + cos * off * side;
      ctx.globalAlpha = 0.72;
      ctx.drawImage(sprite, gx - rad, gy - rad, rad * 2, rad * 2);
      ctx.globalAlpha = 1;
    }
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(CAR.drawScale, CAR.drawScale);
  ctx.save();
  ctx.translate(0.28, 0.38);
  ctx.rotate(heading);
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  roundedRect(ctx, -L / 2, -W / 2, L, W, 0.42);
  ctx.fill();
  ctx.restore();
  ctx.rotate(heading);
  drawPoliceBody(ctx, wheelAngle, braking, live, flash, unitNum);
  ctx.restore();
}

// When the police car is off screen, a sleek directional badge at the edge of the view points at
// it with its distance, so a bust never comes out of nowhere.
function drawPoliceMarker(r, run, pose, bottom = 0) {
  if (run.phase !== 'running') return;
  const { ctx, cam } = r;
  const p = run.pursuer;
  const sx = r.width / 2 + (p.x - cam.x) * cam.zoom;
  const sy = r.height / 2 + (p.y - cam.y) * cam.zoom;
  const margin = 38;
  if (sx > margin && sx < r.width - margin && sy > margin && sy < r.height - margin - bottom) return;
  const cx = r.width / 2;
  const cy = (r.height - bottom) / 2;
  const a = Math.atan2(sy - cy, sx - cx);
  const k = Math.min(Math.abs((cx - margin) / Math.cos(a) || Infinity), Math.abs((cy - margin) / Math.sin(a) || Infinity));
  const ex = cx + Math.cos(a) * k;
  const ey = cy + Math.sin(a) * k;
  const gap = Math.hypot(p.x - pose.x, p.y - pose.y);
  const chasing = !run.police || p.mode === 'pursue';
  const strobe = !r.reducedMotion && Math.floor((r.fxTime * 1000) / 180) % 2 === 0;
  const accent = !chasing ? '#ffb627' : gap < 30 ? (strobe ? '#ff5a4f' : '#4a8cff') : 'rgba(255,90,79,0.88)';

  ctx.save();
  ctx.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
  ctx.translate(ex, ey);
  // Crisp directional arrow head.
  ctx.save();
  ctx.rotate(a);
  ctx.fillStyle = accent;
  ctx.strokeStyle = 'rgba(15,16,19,0.88)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.lineTo(-5, -9);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-5, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  // Clean pill tag behind the distance text so it stays readable over bright or dark streets.
  const lx = -Math.cos(a) * 34;
  const ly = -Math.sin(a) * 20;
  const text = `COP ${Math.round(gap)} m`;
  ctx.font = '700 11px "Trebuchet MS", "Segoe UI", sans-serif';
  const tw = ctx.measureText(text).width + 12;
  ctx.fillStyle = 'rgba(19,20,23,0.86)';
  ctx.beginPath();
  ctx.roundRect(lx - tw / 2, ly - 10, tw, 20, 4);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f6f1e4';
  ctx.fillText(text, lx, ly + 0.5);
  ctx.restore();
}

// The player's car is drawn one step behind the simulation, blending toward its
// latest position by `alpha`, so the ghost is sampled at that same moment.
// The selected ghost: the previous lap, the saved reference, or none. Both run on the same lap
// clock. The reference is a flying lap, timed from the line, so it waits for the first line
// crossing rather than racing a standing start from the grid.
function ghostForFrame(game, pose, alpha) {
  if (!game.ghost || !game.ghostVisible || game.state !== 'racing' || game.ghostSource === 'off') return null;
  const tick = game.ghost.lapTick - 1 + alpha;
  const replay = game.ghostSource === 'reference'
    ? (game.laps.completed + game.laps.voided === 0 ? null : game.ghostReference)
    : game.ghost.replay;
  const display = ghostDisplay(game.ghost, tick, pose.x, pose.y, replay);
  if (!display) return null;
  return { ...display, vehicleId: replay.vehicleId ?? 'muscle' };
}

// Overhead Start/Finish Gantry Arch drawn above the car so the player drives beneath it.
// Styled per circuit: club truss (Original), timber-steel alpine timing arch (Switchback),
// industrial port truss with yellow/charcoal hazard plates (Dockyard — safely clear of debug orange).
function drawStartGantry(r, game) {
  const { ctx, course, track } = r;
  if (track.pad) return;
  const { startPoint } = course;
  const span = track.halfWidth * 2 + 5.2;
  const half = span / 2;
  const id = track.id;

  ctx.save();
  ctx.translate(startPoint.x, startPoint.y);
  ctx.rotate(Math.atan2(startPoint.ty, startPoint.tx));
  // Sit just behind the chequered start/finish tape so both the tape and the gantry read clearly.
  ctx.translate(-3.1, 0);

  // Side support towers outside the white road lines.
  const custom = r.course.landscape?.gantry;
  const pillarFill = custom?.pillar ?? (id === 'switchback' ? '#5c4632' : id === 'dockyard' ? '#364142' : '#2a2d33');
  ctx.fillStyle = '#14161a';
  ctx.fillRect(-1.55, -half - 1.5, 3.1, 2.6);
  ctx.fillRect(-1.55, half - 1.1, 3.1, 2.6);
  ctx.fillStyle = pillarFill;
  ctx.fillRect(-1.3, -half - 1.25, 2.6, 2.1);
  ctx.fillRect(-1.3, half - 0.85, 2.6, 2.1);

  // Main overhead steel bridge truss.
  ctx.fillStyle = '#181a1f';
  ctx.fillRect(-1.25, -half, 2.5, span);
  ctx.fillStyle = custom?.bridge ?? (id === 'dockyard' ? '#2c3537' : id === 'switchback' ? '#323836' : '#23262c');
  ctx.fillRect(-1.0, -half + 0.3, 2.0, span - 0.6);

  // Circuit-signature gantry livery stripe.
  if (custom?.stripes) {
    for (const [col, sx, sw] of custom.stripes) {
      ctx.fillStyle = col;
      ctx.fillRect(sx, -half + 1.0, sw, span - 2.0);
    }
  } else if (id === 'dockyard') {
    ctx.fillStyle = '#e6c542';
    ctx.fillRect(-0.85, -half + 0.6, 1.7, 3.2);
    ctx.fillRect(-0.85, half - 3.8, 1.7, 3.2);
    ctx.fillStyle = '#1c2022';
    ctx.fillRect(-0.85, -half + 1.7, 1.7, 0.9);
    ctx.fillRect(-0.85, half - 2.6, 1.7, 0.9);
  } else if (id === 'switchback') {
    ctx.fillStyle = '#d4aa42';
    ctx.fillRect(-0.85, -half + 1.2, 0.35, span - 2.4);
    ctx.fillStyle = '#f2ede0';
    ctx.fillRect(0.5, -half + 1.2, 0.35, span - 2.4);
  } else {
    // Original club motorsport burnt-orange + amber + cream racing stripe.
    ctx.fillStyle = '#cf4a1b';
    ctx.fillRect(-0.85, -half + 1.2, 0.52, span - 2.4);
    ctx.fillStyle = '#ffb627';
    ctx.fillRect(-0.22, -half + 1.2, 0.32, span - 2.4);
    ctx.fillStyle = '#f6f1e4';
    ctx.fillRect(0.22, -half + 1.2, 0.28, span - 2.4);
  }

  // Subtle cross-truss bracing bars across the gantry bridge.
  ctx.strokeStyle = 'rgba(246,241,228,0.16)';
  ctx.lineWidth = 0.16;
  ctx.beginPath();
  for (let y = -half + 2.2; y < half - 2.2; y += 2.6) {
    ctx.moveTo(-0.9, y); ctx.lineTo(0.9, y + 1.3);
    ctx.moveTo(0.9, y + 1.3); ctx.lineTo(-0.9, y + 2.6);
  }
  ctx.stroke();

  // Five overhead race-light pods reacting to grid / launch / lap / finish state.
  let lightColor = '#3a3d44';
  let glowColor = null;
  if (game.state === 'ready') {
    lightColor = '#ff5a4f';
    glowColor = 'rgba(255,90,79,0.45)';
  } else if (r.lapFlash && r.lapFlash.age < 1.1) {
    lightColor = r.lapFlash.color;
    glowColor = r.lapFlash.color;
  } else if (r.launchFlash > 0) {
    lightColor = '#5fd38a';
    glowColor = 'rgba(95,211,138,0.45)';
  } else if (game.state === 'finished') {
    lightColor = '#f6f1e4';
    glowColor = 'rgba(246,241,228,0.42)';
  } else if (game.laps?.completed >= TUNING.runLaps - 1 && game.mode === 'normal') {
    lightColor = '#f6f1e4';
  }
  for (let i = -2; i <= 2; i += 1) {
    const ly = i * 2.4;
    ctx.fillStyle = '#101216';
    ctx.fillRect(0.55, ly - 0.58, 0.72, 1.16);
    ctx.fillStyle = lightColor;
    ctx.beginPath();
    ctx.arc(0.92, ly, 0.36, 0, Math.PI * 2);
    ctx.fill();
    if (glowColor) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = glowColor;
      ctx.beginPath();
      ctx.arc(0.92, ly, 0.95, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

// Living trackside atmospheric motion (purely visual, bounded, still under prefers-reduced-motion).
function drawTracksideLife(r, game, land, yard, view) {
  const { ctx, fxTime, reducedMotion: titleStill } = r;

  // 1. Original: animated fluttering marshal flags reflecting live race state.
  if (land?.marshals?.length) {
    const flagKind = game.state === 'finished' ? 'checkered'
      : game.wrongWayTime > 1.2 || !game.laps?.valid ? 'yellow'
        : game.laps?.completed >= TUNING.runLaps - 1 && game.mode === 'normal' ? 'white'
          : game.state === 'racing' ? 'green' : 'amber';
    for (let i = 0; i < land.marshals.length; i += 1) {
      const m = land.marshals[i];
      if (Math.abs(m.x - view.x) > view.hw + 8 || Math.abs(m.y - view.y) > view.hh + 8) continue;
      const wave = titleStill ? 0.15 : Math.sin(fxTime * 7.2 + i * 1.9) * 0.32;
      const tip = titleStill ? 0 : Math.cos(fxTime * 9.5 + i * 1.3) * 0.24;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(0.85, wave, 1.65, tip);
      ctx.lineTo(1.65, 1.0 + tip);
      ctx.quadraticCurveTo(0.85, 1.0 + wave, 0, 1.0);
      ctx.closePath();
      ctx.fillStyle = flagKind === 'green' ? '#49c977'
        : flagKind === 'yellow' ? '#f2cf3c'
          : flagKind === 'white' ? '#f6f1e4'
            : flagKind === 'checkered' ? '#f6f1e4' : '#ffb627';
      ctx.fill();
      if (flagKind === 'checkered') {
        ctx.fillStyle = '#181a1f';
        ctx.fillRect(0.15, 0.08, 0.45, 0.42);
        ctx.fillRect(0.65, 0.52, 0.45, 0.42);
        ctx.fillRect(1.12, 0.12 + tip * 0.5, 0.42, 0.4);
      }
      ctx.strokeStyle = 'rgba(20,24,22,0.45)';
      ctx.lineWidth = 0.12;
      ctx.stroke();
      ctx.restore();
    }
  }

  // 2. Switchback: gentle sunlit hillside breeze motes / autumn leaves drifting across the valley.
  if (land?.style === 'hillside' && !titleStill) {
    ctx.save();
    const spanX = view.hw * 2 + 16;
    const spanY = view.hh * 2 + 16;
    for (let i = 0; i < 14; i += 1) {
      const seed = i * 37.7;
      const wx = ((seed * 19 + fxTime * (3.2 + (i % 3) * 0.9)) % spanX + spanX) % spanX + view.x - view.hw - 8;
      const wy = ((seed * 13 + fxTime * (1.8 + (i % 2) * 0.7) + Math.sin(fxTime * 2.1 + i) * 1.4) % spanY + spanY) % spanY + view.y - view.hh - 8;
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(fxTime * 1.8 + seed);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(232,196,92,0.52)' : 'rgba(218,236,162,0.42)';
      ctx.fillRect(-0.34, -0.14, 0.68, 0.28);
      ctx.restore();
    }
    ctx.restore();
  }

  // 3. Dockyard: quiet harbor gull silhouettes gliding lazily over the open water outside the quay.
  if (yard && !titleStill) {
    const seaS = r.track.bounds.maxY + 14;
    if (view.y + view.hh > seaS - 6) {
      ctx.save();
      ctx.strokeStyle = 'rgba(232,238,242,0.48)';
      ctx.lineWidth = 0.24;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i += 1) {
        const gx = r.track.bounds.minX + (((i * 115 + fxTime * (7 + i * 1.4)) % 420) + 420) % 420;
        const gy = seaS + 8 + i * 12 + Math.sin(fxTime * 1.3 + i * 2.1) * 4;
        if (Math.abs(gx - view.x) > view.hw + 8 || Math.abs(gy - view.y) > view.hh + 8) continue;
        const flap = Math.sin(fxTime * 5.2 + i * 1.8) * 0.5;
        ctx.beginPath();
        ctx.moveTo(gx - 1.2, gy - flap);
        ctx.quadraticCurveTo(gx - 0.5, gy - 0.65, gx, gy);
        ctx.quadraticCurveTo(gx + 0.5, gy - 0.65, gx + 1.2, gy - flap);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 4. Airfield windsock streaming in the crosswind.
  if (land?.windsocks?.length) {
    for (let i = 0; i < land.windsocks.length; i += 1) {
      const w = land.windsocks[i];
      if (Math.abs(w.x - view.x) > view.hw + 12 || Math.abs(w.y - view.y) > view.hh + 12) continue;
      const sway = titleStill ? 0 : Math.sin(fxTime * 3.8 + i) * 0.16;
      ctx.save();
      ctx.translate(w.x, w.y);
      ctx.rotate(-0.45 + sway);
      const bands = ['#e24c26', '#f4f0e4', '#e24c26', '#f4f0e4', '#e24c26'];
      bands.forEach((col, bi) => {
        const x0 = 0.8 + bi * 1.05;
        const h0 = 1.05 - bi * 0.13;
        ctx.fillStyle = col;
        ctx.fillRect(x0, -h0 / 2, 1.05, h0);
      });
      ctx.restore();
    }
  }

  // 5. Desert mesa warm dust motes drifting across the proving ground.
  if (land?.style === 'mesa' && !titleStill) {
    ctx.save();
    const spanX = view.hw * 2 + 16;
    const spanY = view.hh * 2 + 16;
    for (let i = 0; i < 12; i += 1) {
      const seed = i * 43.3;
      const wx = ((seed * 17 + fxTime * (4.4 + (i % 3) * 1.1)) % spanX + spanX) % spanX + view.x - view.hw - 8;
      const wy = ((seed * 11 + fxTime * 1.3 + Math.sin(fxTime * 1.7 + i) * 1.8) % spanY + spanY) % spanY + view.y - view.hh - 8;
      ctx.fillStyle = 'rgba(235,204,158,0.34)';
      ctx.beginPath();
      ctx.arc(wx, wy, 0.32 + (i % 2) * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 6. Coastal headland lighthouse rotating beacon sweep & gliding seabirds.
  if (land?.lighthouses?.length) {
    for (const lh of land.lighthouses) {
      if (Math.abs(lh.x - view.x) > view.hw + 70 || Math.abs(lh.y - view.y) > view.hh + 70) continue;
      const angle = titleStill ? -0.65 : fxTime * 0.65;
      ctx.save();
      ctx.translate(lh.x, lh.y);
      ctx.rotate(angle);
      const grad = ctx.createLinearGradient(0, 0, 58, 0);
      grad.addColorStop(0, 'rgba(255,244,186,0.36)');
      grad.addColorStop(0.55, 'rgba(255,238,168,0.12)');
      grad.addColorStop(1, 'rgba(255,238,168,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -1.2);
      ctx.lineTo(58, -15);
      ctx.lineTo(58, 15);
      ctx.lineTo(0, 1.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    if (!titleStill) {
      const seaS = r.track.bounds.maxY + 14;
      if (view.y + view.hh > seaS - 10) {
        ctx.save();
        ctx.strokeStyle = 'rgba(246,250,252,0.58)';
        ctx.lineWidth = 0.25;
        ctx.lineCap = 'round';
        for (let i = 0; i < 4; i += 1) {
          const gx = r.track.bounds.minX + (((i * 128 + fxTime * (8.2 + i * 1.2)) % 520) + 520) % 520;
          const gy = seaS + 6 + i * 11 + Math.sin(fxTime * 1.4 + i * 2) * 4;
          if (Math.abs(gx - view.x) > view.hw + 8 || Math.abs(gy - view.y) > view.hh + 8) continue;
          const flap = Math.sin(fxTime * 5.6 + i * 1.7) * 0.48;
          ctx.beginPath();
          ctx.moveTo(gx - 1.2, gy - flap);
          ctx.quadraticCurveTo(gx - 0.5, gy - 0.65, gx, gy);
          ctx.quadraticCurveTo(gx + 0.5, gy - 0.65, gx + 1.2, gy - flap);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  // 7. Night viaduct pulsing red hazard beacons on high-mast towers.
  if (land?.beacons?.length) {
    const pulse = titleStill ? 0.7 : 0.35 + 0.65 * Math.max(0, Math.sin(fxTime * 2.8));
    for (const b of land.beacons) {
      if (Math.abs(b.x - view.x) > view.hw + 14 || Math.abs(b.y - view.y) > view.hh + 14) continue;
      ctx.save();
      ctx.globalAlpha = 0.52 * pulse;
      ctx.drawImage(r.glowRed, b.x - 6, b.y - 6, 12, 12);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#ff4b42';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

// Draw one frame. `alpha` blends between the last two physics steps.
export function drawFrame(r, game, alpha, dt, debug) {
  const { ctx } = r;
  const { car, prev } = game;
  const blend = alpha;
  const pose = {
    x: prev.x + (car.x - prev.x) * blend,
    y: prev.y + (car.y - prev.y) * blend,
    heading: prev.heading + (car.heading - prev.heading) * blend,
  };
  useTrack(r, game.track);
  const step = Math.min(dt, FX.maxDt);
  if (!game.paused && game.state !== 'finished' && game.state !== 'menu') updateEffects(r, game, pose, step);
  else if (!game.paused && game.state === 'finished') {
    updateImpactSparks(r, game, pose, step);
    updateShake(r, step);
  }
  if (game.state === 'ready') {
    r.wasReady = true;
    r.launchFlash = 0;
  } else if (game.state === 'racing') {
    if (r.wasReady) { r.wasReady = false; r.launchFlash = 1.6; }
    else if (!game.paused && r.launchFlash > 0) r.launchFlash = Math.max(0, r.launchFlash - step);
  }
  if (game.lapEventSerial !== r.lastLapSerial) {
    r.lastLapSerial = game.lapEventSerial;
    if (game.lapEvent === 'lap') {
      const isBest = game.laps.lastLap === game.laps.bestLap && game.laps.completed > 1;
      r.lapFlash = { age: 0, color: isBest ? '#ffb627' : '#5fd38a' };
    } else if (game.lapEvent === 'void') {
      r.lapFlash = { age: 0, color: '#ff5a4f' };
    }
  }
  if (r.lapFlash && !game.paused) {
    r.lapFlash.age += step;
    if (r.lapFlash.age > 1.2) r.lapFlash = null;
  }
  updateCamera(r, car, pose, step, game);
  if (game.state === 'menu') {
    drawTitleScene(r, step);
    return;
  }
  const ghost = ghostForFrame(game, pose, blend);

  ctx.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
  ctx.save();
  ctx.translate(r.width / 2 + r.shake.x, r.height / 2 + r.shake.y);
  ctx.scale(r.cam.zoom, r.cam.zoom);
  ctx.translate(-r.cam.x, -r.cam.y);
  const yard = r.course.dockyard;
  const land = yard ? null : landscapeOf(r.course);
  const view = { x: r.cam.x, y: r.cam.y, hw: r.width / 2 / r.cam.zoom, hh: r.height / 2 / r.cam.zoom };
  if (yard) {
    drawDockyardGroundPolished(ctx, view, r.track.bounds, r.fxTime, r.reducedMotion);
    drawDockyardSceneryPolished(ctx, yard, view);
  } else if (land) {
    if (land.style === 'grassroots') drawGrass(r);
    drawLandscapeBelow(ctx, r.track, land, view, r.fxTime, r.reducedMotion);
  } else drawGrass(r);
  if (r.track.pad) drawPad(ctx, r.track);
  else drawRoad(ctx, r.course, land?.roadColors ?? COLORS, false, r.lapFlash);
  // A gymkhana challenge paints its gates, zones and cones on its pad.
  if (game.mode === 'gymkhana' && game.challenge) drawChallenge(ctx, game, view, r.fxTime, r.reducedMotion);
  drawSkids(r);
  if (!land && !(game.mode === 'gymkhana' && game.challengeDef?.layout === 'urban')) drawWall(r); // a landscape draws its own perimeter, under its scenery
  if (ghost) drawGhost(r, ghost, vehicleById(ghost.vehicleId) ?? game.vehicle);
  // Getaway Drift in town: the parked police cars of a blockade, lights on.
  const urban = game.mode === 'gymkhana' && game.challengeDef?.layout === 'urban' && game.challenge ? game.challengeDef : null;
  const liveLights = game.state === 'racing' && !game.paused;
  if (urban) {
    blockadeCars(urban.geometry.city).forEach((c, idx) => drawPolice(
      r,
      { prevX: c.x, x: c.x, prevY: c.y, y: c.y, prevHeading: c.heading, heading: c.heading },
      1, true, idx + 8,
    ));
  }
  // Getaway Driver: every police car, lights only on those responding or chasing.
  if (game.challenge?.police) {
    game.challenge.police.forEach((u, idx) => drawPolice(r, u, blend, u.lights && liveLights, idx + 1));
  } else if (game.challenge?.pursuer) {
    drawPolice(r, game.challenge.pursuer, blend, liveLights, 1);
  }
  const customDrawn = r.vehicleRenderer?.drawCar?.(ctx, car, pose, {
    urban: !!urban || !!land?.night,
    exhaustPop: r.exhaust.pop,
    chassisMotion: r.chassisMotion,
    vehicle: game.vehicle,
    drawHeadlightCones,
  });
  if (!customDrawn) drawCar(ctx, car, pose, !!urban || !!land?.night, r.exhaust.pop);
  drawSmoke(r);
  drawSparksAndPapers(r);
  if (land?.night && land.lamps?.length) {
    ctx.save();
    for (const lamp of land.lamps) {
      const rad = lamp.glow;
      if (Math.abs(lamp.x - view.x) > view.hw + rad || Math.abs(lamp.y - view.y) > view.hh + rad) continue;
      ctx.globalAlpha = 0.42;
      ctx.drawImage(r.glowWarm, lamp.x - rad, lamp.y - rad, rad * 2, rad * 2);
    }
    ctx.restore();
  }
  if (!r.track.pad) drawStartGantry(r, game);
  if (urban) drawUrbanAbove(ctx, urban, game.challenge, view, r.reducedMotion ? 0 : r.fxTime);
  else if (land) drawLandscapeAbove(ctx, land, view);
  else if (!yard) drawTrees(r);
  if (!urban) drawTracksideLife(r, game, land, yard, view);
  // Satisfying arrival / finish light ring on mission, gymkhana or circuit completion (reduced-motion safe).
  const wonUrban = urban && game.challenge.phase === 'complete';
  const wonGymkhana = !urban && game.mode === 'gymkhana' && game.challenge?.phase === 'complete';
  const wonCircuit = game.mode === 'normal' && game.state === 'finished';
  if (wonUrban || wonGymkhana || wonCircuit) {
    const key = wonCircuit ? game.runId : game.challenge;
    if (!r.celebrate || r.celebrate.run !== key) {
      const outcome = wonUrban ? game.challenge.result?.outcome : null;
      const color = wonCircuit ? '#ffb627'
        : wonGymkhana ? '#5fd38a'
          : outcome === 'low profile' ? '#ffb627' : outcome === 'lost them' ? '#ff7a3d' : '#5fd38a';
      r.celebrate = { run: key, x: pose.x, y: pose.y, age: 0, color };
    } else if (!game.paused && !r.reducedMotion) {
      r.celebrate.age = Math.min(1.4, r.celebrate.age + step);
    }
    const c = r.celebrate;
    const t = r.reducedMotion ? 0.35 : c.age / 1.4;
    if (t < 1) {
      const ease = 1 - (1 - t) ** 3;
      const radius = 3.5 + ease * 24;
      ctx.save();
      ctx.globalAlpha = (1 - t) * 0.72;
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 0.65 * (1 - t * 0.6);
      ctx.beginPath();
      ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = (1 - t) * 0.24;
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 4 + ease * 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (r.celebrate) {
    r.celebrate = null;
  }
  if (debug) drawDebugWorld(r, game, pose);
  ctx.restore();
  if (game.state === 'racing' && !game.paused) drawSpeedLines(r, car, game.vehicle?.powertrain?.topSpeed ?? 42);
  if (game.challenge?.pursuer && (!game.challenge.police || game.challenge.pursuer.lights)) drawPoliceMarker(r, game.challenge, pose, urban ? 96 : 0);
  drawMinimap(r, car, ghost, game);
}
