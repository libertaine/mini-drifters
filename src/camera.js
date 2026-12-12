// Gameplay camera modes (v0.13.0 CTRL-R2).
//
// Pure, read-only camera projection: no DOM, storage or simulation writes. It never
// touches car physics, collision, track geometry, scoring, rivals or timing; it only moves
// the renderer's presentation camera (cam.x, cam.y, cam.zoom) and its own smoothing state.
//
// The projection arithmetic below `const DEG` is the accepted CTRL-R0A research code
// (runtime 79307c4, src/ctrl-camera.js) copied verbatim, with only the mode ids renamed:
//   classic = Z0 (exact v0.12.0 camera), moderate = Z1, close = Z2, dynamic = Z3,
//   look-ahead = Z4. Z3 and Z4 are not retuned. See research/v0.13.0-ctrl-r2/CAMERA_INTEGRATION.md.

export const BASELINE_VIEW = Object.freeze({
  zoomSlow: 11.5,         // pixels per metre near a standstill
  zoomFast: 8.2,          // pixels per metre at top speed
  zoomRate: 1.2,          // how quickly zoom follows speed, per second
  lookAhead: 0.75,        // seconds of velocity the camera leads the car by
  lookAheadMax: 28,       // metres
  followRate: 5,          // how tightly the camera follows, per second
  referenceHeight: 760,   // larger windows zoom in proportionally
});

// Player-facing names only. `researchId` ties each mode to the CTRL-R0A evidence and is
// never shown in a menu.
export const CAMERA_MODES = Object.freeze([
  Object.freeze({ id: 'classic', researchId: 'Z0', label: 'Classic', note: 'The original camera: widest view, speed zoom and a short lead.' }),
  Object.freeze({ id: 'moderate', researchId: 'Z1', label: 'Moderate', note: 'About 15% closer at every speed, with a HUD-safe lead.' }),
  Object.freeze({ id: 'close', researchId: 'Z2', label: 'Close', note: 'About 30% closer at every speed, for a bigger car on small screens.' }),
  Object.freeze({ id: 'dynamic', researchId: 'Z3', label: 'Dynamic', note: 'Close in corners and slow sections, wider as speed builds.' }),
  Object.freeze({ id: 'look-ahead', researchId: 'Z4', label: 'Look-Ahead', note: 'About 22% closer, framing where the car is travelling and the next bend.' }),
]);

export const CAMERA_IDS = Object.freeze(CAMERA_MODES.map((c) => c.id));
// What the renderer uses until it is told otherwise: the exact v0.12.0 camera.
export const DEFAULT_CAMERA_ID = 'classic';

export function cameraById(id) {
  return CAMERA_MODES.find((c) => c.id === id) ?? CAMERA_MODES[0];
}

export function isValidCameraId(id) {
  return typeof id === 'string' && CAMERA_IDS.includes(id);
}

const DEG = Math.PI / 180;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (t) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};

// Elliptical screen-space clamp so look-ahead uses horizontal 16:10/16:9 headroom
// while keeping the car strictly clear of top (#combo) and bottom (#gauges/#bust) HUD panels.
function clampEllipse(x, y, maxX, maxY) {
  if (maxX <= 0 || maxY <= 0) return { x: 0, y: 0 };
  const rx = x / maxX;
  const ry = y / maxY;
  const mag = Math.hypot(rx, ry);
  if (mag <= 1) return { x, y };
  return { x: x / mag, y: y / mag };
}

export function createCameraState(initialZoom = BASELINE_VIEW.zoomSlow) {
  return {
    smoothSpeedRatio: 0,
    smoothLx: 0,
    smoothLy: 0,
    targetZoom: initialZoom,
    targetLx: 0,
    targetLy: 0,
    lastMode: DEFAULT_CAMERA_ID,
  };
}

export function resetCameraState(state, zoom = BASELINE_VIEW.zoomSlow) {
  if (!state) return;
  state.smoothSpeedRatio = 0;
  state.smoothLx = 0;
  state.smoothLy = 0;
  state.targetZoom = zoom;
  state.targetLx = 0;
  state.targetLy = 0;
}

// Pure reference helper: steady-state pixels-per-metre zoom for a camera mode,
// normalized speed ratio [0..1], and viewport height.
export function effectiveZoomFor(cameraId, speedRatio, height, reducedMotion = false) {
  const ratio = clamp(speedRatio, 0, 1);
  const scale = Math.max(0.75, height / BASELINE_VIEW.referenceHeight);
  if (cameraId === 'moderate') {
    return (BASELINE_VIEW.zoomSlow * 1.15 + (BASELINE_VIEW.zoomFast * 1.15 - BASELINE_VIEW.zoomSlow * 1.15) * ratio) * scale;
  }
  if (cameraId === 'close') {
    return (BASELINE_VIEW.zoomSlow * 1.30 + (BASELINE_VIEW.zoomFast * 1.30 - BASELINE_VIEW.zoomSlow * 1.30) * ratio) * scale;
  }
  if (cameraId === 'dynamic') {
    const zSlow = reducedMotion ? 13.8 : 15.2;
    const zFast = reducedMotion ? 9.4 : 8.8;
    const ease = smoothstep((ratio - 0.10) / 0.85);
    return (zSlow + (zFast - zSlow) * ease) * scale;
  }
  if (cameraId === 'look-ahead') {
    return (BASELINE_VIEW.zoomSlow * 1.22 + (BASELINE_VIEW.zoomFast * 1.22 - BASELINE_VIEW.zoomSlow * 1.22) * ratio) * scale;
  }
  return (BASELINE_VIEW.zoomSlow + (BASELINE_VIEW.zoomFast - BASELINE_VIEW.zoomSlow) * ratio) * scale;
}

// Pure helper: apparent vehicle bounding box in CSS pixels at a given zoom (px/m).
export function apparentVehiclePixels(vehicle, zoom) {
  const drawScale = vehicle?.render?.drawScale ?? 1.2;
  const lengthM = (vehicle?.render?.length ?? 4.9) * drawScale;
  const widthM = (vehicle?.render?.width ?? 2.3) * drawScale;
  return {
    lengthPx: lengthM * zoom,
    widthPx: widthM * zoom,
  };
}

// Samples the upcoming circuit centreline in O(1) using game.trackS and uniform track.step.
// Returns a unit vector from pose toward the upcoming track point, or null when off-circuit,
// reversing, wrong-way, or on an open pad/urban layout.
function upcomingCircuitDirection(game, pose, car, vxUnit, vyUnit) {
  const track = game?.track;
  if (!track || track.pad || !Array.isArray(track.points) || track.points.length < 16 || !(track.step > 0)) {
    return null;
  }
  const info = game.trackInfo;
  if (!info || info.distance > (track.halfWidth ?? 10) + 14) return null;
  if (car.reversing || car.forwardSpeed < 6) return null;

  // Ensure the car is actually moving forward along the circuit (never pulls forward during wrong-way driving).
  const align = vxUnit * info.tx + vyUnit * info.ty;
  if (align <= 0.25) return null;

  const lookDist = clamp(car.speed * 0.95, 16, 42);
  const aheadS = ((game.trackS ?? info.s ?? 0) + lookDist) % track.length;
  const idx = ((Math.floor(aheadS / track.step) % track.points.length) + track.points.length) % track.points.length;
  const pt = track.points[idx];
  const dx = pt.x - pose.x;
  const dy = pt.y - pose.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) return null;

  const alignFactor = clamp((align - 0.25) / 0.55, 0, 1);
  return { x: dx / d, y: dy / d, alignFactor };
}

// Advances camera position & zoom in-place.
// Preserves the dt === 0 no-op contract required by scenery comparison harnesses.
export function stepCamera(cam, state, {
  cameraId = DEFAULT_CAMERA_ID,
  car,
  pose,
  dt,
  width,
  height,
  game,
  reducedMotion = false,
  topSpeed = 42,
}) {
  const mode = isValidCameraId(cameraId) ? cameraId : DEFAULT_CAMERA_ID;
  const ratio = Math.min(1, car.speed / topSpeed);
  const scale = Math.max(0.75, height / BASELINE_VIEW.referenceHeight);

  // --- Z0: Exact v0.12.0 Baseline arithmetic (preserved verbatim) ---
  if (mode === 'classic') {
    const targetZoom = (BASELINE_VIEW.zoomSlow + (BASELINE_VIEW.zoomFast - BASELINE_VIEW.zoomSlow) * ratio) * scale;
    cam.zoom += (targetZoom - cam.zoom) * Math.min(1, BASELINE_VIEW.zoomRate * dt);

    let lx = car.vx * BASELINE_VIEW.lookAhead;
    let ly = car.vy * BASELINE_VIEW.lookAhead;
    const len = Math.hypot(lx, ly);
    if (len > BASELINE_VIEW.lookAheadMax) {
      lx *= BASELINE_VIEW.lookAheadMax / len;
      ly *= BASELINE_VIEW.lookAheadMax / len;
    }
    const focus = game.mode === 'gymkhana' && game.state === 'ready' ? game.challengeDef?.focus : null;
    if (focus) {
      lx = (focus.x - pose.x) / 2;
      ly = (focus.y - pose.y) / 2;
    }
    const f = Math.min(1, BASELINE_VIEW.followRate * dt);
    cam.x += (pose.x + lx - cam.x) * f;
    cam.y += (pose.y + ly - cam.y) * f;

    if (state) {
      state.targetZoom = targetZoom;
      state.targetLx = lx;
      state.targetLy = ly;
      state.smoothLx = lx;
      state.smoothLy = ly;
      state.smoothSpeedRatio = ratio;
      state.lastMode = 'classic';
    }
    return;
  }

  // Keep dt === 0 strictly side-effect free on cam.x / cam.y / cam.zoom.
  if (dt <= 0) {
    if (state) {
      state.targetZoom = effectiveZoomFor(mode, ratio, height, reducedMotion);
      state.lastMode = mode;
    }
    return;
  }

  // If the player just switched camera mode, seed smoothed offset from current offset so transitions never jump.
  if (state && state.lastMode !== mode) {
    state.smoothLx = cam.x - pose.x;
    state.smoothLy = cam.y - pose.y;
    state.smoothSpeedRatio = ratio;
    state.lastMode = mode;
  }

  const focus = game.mode === 'gymkhana' && game.state === 'ready' ? game.challengeDef?.focus : null;

  // --- Z1 (Moderate +15%) & Z2 (Close +30%) ---
  if (mode === 'moderate' || mode === 'close') {
    const isClose = mode === 'close';
    const targetZoom = effectiveZoomFor(mode, ratio, height, reducedMotion);
    const zoomRate = isClose ? 1.5 : 1.4;
    cam.zoom += (targetZoom - cam.zoom) * Math.min(1, zoomRate * dt);

    const hw = width / (2 * Math.max(1, cam.zoom));
    const hh = height / (2 * Math.max(1, cam.zoom));

    let lx = 0;
    let ly = 0;
    if (focus) {
      const clamped = clampEllipse(
        (focus.x - pose.x) / 2,
        (focus.y - pose.y) / 2,
        hw * (isClose ? 0.58 : 0.60),
        hh * (isClose ? 0.54 : 0.56),
      );
      lx = clamped.x;
      ly = clamped.y;
    } else {
      const leadSec = isClose ? 0.68 : 0.72;
      const leadMax = isClose ? 21.5 : 24.5;
      lx = car.vx * leadSec;
      ly = car.vy * leadSec;
      const len = Math.hypot(lx, ly);
      if (len > leadMax) {
        lx *= leadMax / len;
        ly *= leadMax / len;
      }
      const safe = clampEllipse(lx, ly, hw * (isClose ? 0.40 : 0.42), hh * (isClose ? 0.36 : 0.40));
      lx = safe.x;
      ly = safe.y;
    }

    const followRate = isClose ? 5.8 : 5.4;
    const f = Math.min(1, followRate * dt);
    cam.x += (pose.x + lx - cam.x) * f;
    cam.y += (pose.y + ly - cam.y) * f;

    if (state) {
      state.targetZoom = targetZoom;
      state.targetLx = lx;
      state.targetLy = ly;
      state.smoothLx = lx;
      state.smoothLy = ly;
      state.smoothSpeedRatio = ratio;
    }
    return;
  }

  // --- Z3: Dynamic Speed-Dependent Zoom (close at low speed, wide at high speed, anti-pump) ---
  if (mode === 'dynamic') {
    const prevRatio = state ? state.smoothSpeedRatio : ratio;
    const speedRate = ratio > prevRatio ? 4.2 : 2.6;
    const smoothRatio = prevRatio + (ratio - prevRatio) * Math.min(1, speedRate * dt);
    const targetZoom = effectiveZoomFor('dynamic', smoothRatio, height, reducedMotion);

    // Asymmetric zoom damping & slew caps: zoom OUT promptly when accelerating for corner sightlines;
    // settle IN calmly when braking/drifting so speed ripples never pump the view.
    const zoomingOut = targetZoom < cam.zoom;
    const rate = zoomingOut ? (reducedMotion ? 1.35 : 1.85) : (reducedMotion ? 0.75 : 0.95);
    const maxVel = zoomingOut ? (reducedMotion ? 2.0 : 3.6) : (reducedMotion ? 1.2 : 1.9);
    const maxStep = maxVel * scale * dt;
    const desiredDelta = (targetZoom - cam.zoom) * Math.min(1, rate * dt);
    cam.zoom += clamp(desiredDelta, -maxStep, maxStep);

    const hw = width / (2 * Math.max(1, cam.zoom));
    const hh = height / (2 * Math.max(1, cam.zoom));

    let lx = 0;
    let ly = 0;
    if (focus) {
      const clamped = clampEllipse((focus.x - pose.x) / 2, (focus.y - pose.y) / 2, hw * 0.58, hh * 0.54);
      lx = clamped.x;
      ly = clamped.y;
    } else {
      lx = car.vx * 0.72;
      ly = car.vy * 0.72;
      const len = Math.hypot(lx, ly);
      if (len > 24) {
        lx *= 24 / len;
        ly *= 24 / len;
      }
      const safe = clampEllipse(lx, ly, hw * 0.42, hh * 0.38);
      lx = safe.x;
      ly = safe.y;
    }

    const f = Math.min(1, 5.2 * dt);
    cam.x += (pose.x + lx - cam.x) * f;
    cam.y += (pose.y + ly - cam.y) * f;

    if (state) {
      state.smoothSpeedRatio = smoothRatio;
      state.targetZoom = targetZoom;
      state.targetLx = lx;
      state.targetLy = ly;
      state.smoothLx = lx;
      state.smoothLy = ly;
    }
    return;
  }

  // --- Z4: Closer View (+22%) + Stabilized Travel-Direction & Corner Look-Ahead ---
  const targetZoom = effectiveZoomFor('look-ahead', ratio, height, reducedMotion);
  cam.zoom += (targetZoom - cam.zoom) * Math.min(1, 1.5 * dt);

  const hw = width / (2 * Math.max(1, cam.zoom));
  const hh = height / (2 * Math.max(1, cam.zoom));
  const maxSafeX = hw * (reducedMotion ? 0.36 : 0.52);
  const maxSafeY = hh * (reducedMotion ? 0.30 : 0.42);

  let targetLx = 0;
  let targetLy = 0;

  if (focus) {
    const clamped = clampEllipse((focus.x - pose.x) / 2, (focus.y - pose.y) / 2, hw * 0.58, hh * 0.54);
    targetLx = clamped.x;
    targetLy = clamped.y;
  } else {
    const speed = car.speed;
    const hx = Math.cos(pose.heading);
    const hy = Math.sin(pose.heading);
    const slipAbs = Math.abs(car.slipAngle ?? 0);
    const yawAbs = Math.abs(car.yawRate ?? 0);
    const reversing = Boolean(car.reversing || (car.forwardSpeed ?? 0) < -0.5);

    if (reversing) {
      // Calm, bounded reverse look-ahead along actual reverse velocity so backing off walls never swings wildly.
      const revMag = Math.min(reducedMotion ? 3.5 : 5.5, speed * 0.38);
      if (speed > 0.35) {
        targetLx = (car.vx / speed) * revMag;
        targetLy = (car.vy / speed) * revMag;
      } else {
        targetLx = -hx * 1.5;
        targetLy = -hy * 1.5;
      }
    } else if (speed < 1.2) {
      // Standing on grid / near-stop: gentle forward preview along nose so the opening straight reads immediately.
      const idleLead = reducedMotion ? 2.0 : 3.5;
      targetLx = hx * idleLead;
      targetLy = hy * idleLead;
    } else {
      const vxU = car.vx / speed;
      const vyU = car.vy / speed;

      // Blend a small heading cue ONLY at low slip (<24 deg). During active drifts (>=24 deg),
      // heading weight is strictly 0 so sideways nose angle NEVER steers the camera into the inside wall.
      const slipClear = 1 - clamp((slipAbs - 8 * DEG) / (16 * DEG), 0, 1);
      const speedBlend = clamp((speed - 1.2) / 4.8, 0, 1);
      const wHeading = (1 - speedBlend) * 0.65 + speedBlend * 0.14 * slipClear;
      let dx = vxU * (1 - wHeading) + hx * wHeading;
      let dy = vyU * (1 - wHeading) + hy * wHeading;
      let dLen = Math.hypot(dx, dy);
      if (dLen > 1e-4) { dx /= dLen; dy /= dLen; } else { dx = vxU; dy = vyU; }

      // Spin-out & violent yaw stability damper: pulls look-ahead back toward the car during spins/impacts
      // so the player keeps 360-degree recovery visibility instead of staring into a wall.
      const spinDamp = clamp(1 - (slipAbs - 55 * DEG) / (35 * DEG), 0.25, 1);
      const yawDamp = clamp(1 - (yawAbs - 3.2) / 3.0, 0.45, 1);
      const stability = spinDamp * yawDamp;

      // Subtle upcoming circuit geometry preview (O(1) read-only on track.points; circuits only).
      const trackAhead = upcomingCircuitDirection(game, pose, car, vxU, vyU);
      if (trackAhead && !reducedMotion) {
        const wTrack = 0.28 * clamp((speed - 6) / 14, 0, 1) * trackAhead.alignFactor * stability;
        dx = dx * (1 - wTrack) + trackAhead.x * wTrack;
        dy = dy * (1 - wTrack) + trackAhead.y * wTrack;
        dLen = Math.hypot(dx, dy);
        if (dLen > 1e-4) { dx /= dLen; dy /= dLen; }
      }

      // Travel-direction lead grows smoothly with speed and respects viewport HUD safety bounds.
      const baseLead = reducedMotion
        ? Math.min(19, speed * 0.62)
        : Math.min(34, 4.0 + speed * 0.92);
      const mag = baseLead * stability;
      const safe = clampEllipse(dx * mag, dy * mag, maxSafeX, maxSafeY);
      targetLx = safe.x;
      targetLy = safe.y;
    }
  }

  // Slew-limited, direction-reversal-aware gimbal smoothing prevents camera whip in chicanes & wall bounces.
  const prevLx = state ? state.smoothLx : targetLx;
  const prevLy = state ? state.smoothLy : targetLy;
  const prevMag = Math.hypot(prevLx, prevLy);
  const tgtMag = Math.hypot(targetLx, targetLy);
  let sharpTurn = false;
  if (prevMag > 3 && tgtMag > 3) {
    const dot = (prevLx * targetLx + prevLy * targetLy) / (prevMag * tgtMag);
    sharpTurn = dot < 0.5; // > 60 deg direction shift
  }
  const gimbalRate = sharpTurn ? (reducedMotion ? 1.6 : 2.2) : (reducedMotion ? 2.4 : 3.2);
  const alpha = Math.min(1, gimbalRate * dt);
  let stepX = (targetLx - prevLx) * alpha;
  let stepY = (targetLy - prevLy) * alpha;
  const maxStep = (reducedMotion ? 20 : 36) * dt;
  const stepDist = Math.hypot(stepX, stepY);
  if (stepDist > maxStep && stepDist > 1e-6) {
    stepX *= maxStep / stepDist;
    stepY *= maxStep / stepDist;
  }
  const smoothLx = prevLx + stepX;
  const smoothLy = prevLy + stepY;

  const f = Math.min(1, 6.2 * dt);
  cam.x += (pose.x + smoothLx - cam.x) * f;
  cam.y += (pose.y + smoothLy - cam.y) * f;

  if (state) {
    state.targetZoom = targetZoom;
    state.targetLx = targetLx;
    state.targetLy = targetLy;
    state.smoothLx = smoothLx;
    state.smoothLy = smoothLy;
    state.smoothSpeedRatio = ratio;
  }
}
