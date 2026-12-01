// Shared data-driven vehicle physics and collision engine for Mini Drifters v0.11.0 (R2B).
//
// Preserves v0.10.0 Muscle Car bit-for-bit:
//   - Whenever a vehicle defines no progressive torqueCurve and no entry weightTransfer,
//     stepVehicleCar() delegates straight to untouched src/physics.js `stepCar()`.
//   - Whenever dimensions.collisionModel === 'circle', resolveVehicleBarrier() executes
//     exact v0.10.0 perimeter math and resolveVehicleObstacles() delegates straight to
//     untouched src/obstacles.js `resolveObstacles()`.
//   - Keeps all 16 SIMULATION_SOURCES unmodified so GHOST_COMPATIBILITY and v0.10.0
//     hashes remain bit-for-bit identical.
//
// Shared data-driven extensions (zero vehicle-ID conditionals):
//   - Progressive NA & optional turbocharged torque curve (car.boost, car.boostLift)
//   - Entry-window lift-off & flick weight transfer (fades cleanly once drifted)
//   - 5-point oriented capsule spine collision for Roadster, Street, and Sport footprints
import { TUNING } from './tuning.js';
import { drivingCommands } from './controls.js';
import { createCar, stepCar, slipAngleOf, steerLimit, surfaceFactors, tyreCurve, updateDerived } from './physics.js';
import { CONTACT, resolveObstacles } from './obstacles.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const approach = (v, target, maxDelta) =>
  v < target ? Math.min(target, v + maxDelta) : Math.max(target, v - maxDelta);

// Progressive torque curve multiplier (supports both naturally aspirated bell curves
// and optional turbocharged boost surge when `boost` > 0).
export function torqueCurveMultiplier(speedRatio, curve, boost = 0) {
  if (!curve) return 1;
  const peak = curve.peakRatio;
  const spread = curve.spread ?? 0.34;
  const dist = (speedRatio - peak) / spread;
  const bell = Math.exp(-0.5 * dist * dist);
  const base = curve.lowFactor + (curve.peakBoost - curve.lowFactor) * bell;
  const turboGain = curve.turbo ? (curve.turbo.boostGain ?? 0) * clamp(boost, 0, 1) : 0;
  return base + turboGain;
}

export function createVehicleCar(pose = {}, vehicle = null) {
  const car = createCar(pose);
  // Keep Muscle car state keys 100% identical to v0.10.0 createCar() for SHA-256 hash parity.
  if (vehicle?.drift?.weightTransfer) {
    car.weightTransfer = 0;  // 0..1 forward load shift from throttle lift / flick
    car.prevThrottle = 0;
    car.prevSteer = 0;
    car.flickEnergy = 0;
  }
  if (vehicle?.powertrain?.torqueCurve?.turbo) {
    car.boost = 0;           // 0..1 normalized turbocharger boost pressure
    car.boostLift = 0;       // 0..1 transient lift-off pressure pulse for one-way sound telemetry
  }
  return car;
}

export function stepVehicleCar(car, input, surface, dt, T = TUNING) {
  // Fast exact delegation for any configuration without progressive torque or entry weight transfer
  // (guarantees bit-for-bit equivalence for the baseline Muscle Car in both Classic and Power).
  if (!T.torqueCurve && !T.weightTransfer) {
    stepCar(car, input, surface, dt, T);
    return;
  }

  const surf = surfaceFactors(surface, T);
  car.surface = surface;
  car.traction = approach(car.traction, surf.traction, T.surfaceBlendRate * dt);
  car.engineScale = approach(car.engineScale, surf.engine, T.surfaceBlendRate * dt);

  const cos = Math.cos(car.heading);
  const sin = Math.sin(car.heading);
  const vf = car.vx * cos + car.vy * sin;
  const vl = -car.vx * sin + car.vy * cos;
  const speed = Math.hypot(vf, vl);
  const slip = slipAngleOf(vf, vl);
  const speedRatio = clamp(speed / T.topSpeed, 0, 1);

  const prevThrottle = car.prevThrottle ?? car.throttle;
  const prevSteer = car.prevSteer ?? car.steer;

  // --- Driver inputs ---
  const commands = drivingCommands(input);
  const steerTarget = commands.steer;
  const steerRate = T.steerResponse + (T.steerResponseHighSpeed - T.steerResponse) * speedRatio;
  const returning = steerTarget === 0 || steerTarget * car.steer < 0;
  car.steer = approach(car.steer, steerTarget, steerRate * (returning ? T.steerReturnBoost : 1) * dt);

  const up = commands.accelerator;
  const down = commands.brake;
  const wantsReverse = down > 0 && vf < T.reverseEngageSpeed && !up;
  const braking = (down > 0 && vf >= T.reverseEngageSpeed) || (up > 0 && !down && vf < -T.reverseEngageSpeed);
  const throttling = up > 0 && !down && vf >= -T.reverseEngageSpeed;
  car.reversing = wantsReverse;

  const pedal = throttling ? up : wantsReverse ? down : 0;
  car.throttle = approach(car.throttle, pedal, (pedal ? T.throttleRiseRate : T.throttleFallRate) * dt);
  car.brake = approach(car.brake, braking ? (down || up) : 0, (braking ? T.brakeRiseRate : T.brakeFallRate) * dt);

  car.handbrake = !!input.handbrake;
  const gripTarget = car.handbrake ? T.handbrakeLateralGrip : 1;
  car.rearGrip = approach(car.rearGrip, gripTarget,
    (car.rearGrip > gripTarget ? T.handbrakeEngageRate : T.driftRecovery) * dt);
  const handbrakeAmount = (1 - car.rearGrip) / (1 - T.handbrakeLateralGrip);
  const handbrakeHeld = car.handbrake ? handbrakeAmount : 0;

  // --- Optional Turbocharger Spool & Bleed Dynamics ---
  const turbo = T.torqueCurve?.turbo ?? null;
  let boost = 0;
  if (turbo) {
    const prevBoost = car.boost ?? 0;
    const minRatio = turbo.minSpeedRatio ?? 0.08;
    const revFlow = clamp((speedRatio + (car.wheelspin ?? 0) * 0.35 - minRatio) / Math.max(0.24, 0.36 - minRatio), 0.24, 1);
    const boostTarget = throttling && !car.handbrake
      ? clamp((car.throttle - 0.18) / 0.82, 0, 1) * revFlow
      : 0;
    const rate = boostTarget > prevBoost ? (turbo.spoolRate ?? 3.0) : (turbo.bleedRate ?? 2.4);
    boost = approach(prevBoost, boostTarget, rate * dt);
    if (boost < 1e-4 && boostTarget === 0) boost = 0;
    car.boost = boost;
    const lifting = !throttling && prevThrottle > 0.35 && prevBoost > 0.32;
    const liftTarget = lifting ? prevBoost : 0;
    const curLift = car.boostLift ?? 0;
    car.boostLift = liftTarget > curLift
      ? liftTarget
      : curLift * Math.exp(-6.5 * dt);
    if (car.boostLift < 1e-4) car.boostLift = 0;
  }

  // --- Dynamic momentum weight transfer (lift-off & Scandinavian flick initiation) ---
  let liftTransfer = 0;
  let flickYaw = 0;
  const wt = T.weightTransfer;
  if (wt) {
    const absSlip = Math.abs(slip);
    const entryWindow = clamp(1 - (absSlip - wt.entrySlipFadeStart) / Math.max(wt.entrySlipFadeEnd - wt.entrySlipFadeStart, 0.01), 0, 1);
    const speedGate = clamp((vf - 10) / 14, 0, 1);
    const throttleDrop = Math.max(0, prevThrottle - car.throttle) / Math.max(dt, 1e-4);
    const liftPulse = throttleDrop > 2.5 && Math.abs(car.steer) > 0.25 ? clamp((throttleDrop - 2.5) / 10, 0, 1) : 0;
    const coastCorner = car.throttle < 0.15 && Math.abs(car.steer) > 0.45 ? 0.55 : 0;

    const steerDelta = (car.steer - prevSteer) / Math.max(dt, 1e-4);
    const reversingSteer = car.steer * prevSteer <= 0 || Math.sign(steerDelta) === Math.sign(car.steer);
    const flickDrive = reversingSteer && Math.abs(steerDelta) > 4.5 ? clamp((Math.abs(steerDelta) - 4.5) / 7.0, 0, 1) : 0;
    const nextFlick = Math.max((car.flickEnergy ?? 0) * Math.exp(-wt.decayRate * 1.3 * dt), flickDrive * speedGate);
    car.flickEnergy = clamp(nextFlick, 0, 1);

    const targetTransfer = Math.min(1, (Math.max(liftPulse, coastCorner) + car.flickEnergy * wt.flickTransferGain * 3.5) * speedGate * entryWindow);
    const curTransfer = car.weightTransfer ?? 0;
    car.weightTransfer = targetTransfer > curTransfer
      ? approach(curTransfer, targetTransfer, 9.5 * dt)
      : curTransfer * Math.exp(-wt.decayRate * dt);
    if (car.weightTransfer < 1e-4) car.weightTransfer = 0;

    liftTransfer = car.weightTransfer * entryWindow;
    if (car.flickEnergy > 0.15 && Math.abs(car.steer) > 0.2 && entryWindow > 0) {
      flickYaw = Math.sign(car.steer) * car.flickEnergy * wt.flickYawBoost * entryWindow * speedGate;
    }
    car.prevThrottle = car.throttle;
    car.prevSteer = car.steer;
  }

  // --- Front wheel angle ---
  const slideAngle = vf > 0 ? slip : 0;
  const counterShare = Math.max(0, car.steer * Math.sign(slideAngle));
  const limit = steerLimit(Math.abs(vf), T) + counterShare * Math.abs(slideAngle) * T.counterSteerAuthority;
  const wheel = clamp(car.steer * limit + slideAngle * T.casterAssist, -T.maxCounterLock, T.maxCounterLock);
  car.wheelAngle = wheel;

  // --- Longitudinal forces & axle weight distribution ---
  const wheelbase = T.frontAxle + T.rearAxle;
  const grip = T.normalLateralGrip * car.traction;
  const frontLiftScale = wt ? (1 + liftTransfer * wt.liftFrontGripGain) : 1;
  const rearLiftScale = wt ? (1 - liftTransfer * wt.liftRearGripLoss) : 1;
  const frontCapacity = grip * T.frontGripBias * (T.rearAxle / wheelbase)
    * (1 + car.brake * T.brakeRearGripLoss * 0.5) * frontLiftScale;
  const rearCapacityFull = grip * T.rearGripBias * (T.frontAxle / wheelbase)
    * (1 - car.brake * T.brakeRearGripLoss) * rearLiftScale;

  let thrust = 0;
  if (wantsReverse) {
    thrust = -car.throttle * T.reverseAcceleration * clamp(1 - Math.abs(vf) / T.reverseTopSpeed, 0, 1);
  } else if (car.throttle > 0) {
    const fade = clamp(1 - (speed / T.topSpeed) ** 2, 0, 1);
    const band = torqueCurveMultiplier(speedRatio, T.torqueCurve, boost);
    thrust = car.throttle * T.acceleration * band * fade * (1 - T.handbrakeThrustCut * handbrakeHeld);
  }
  thrust *= car.engineScale;

  const resist = Math.abs(thrust) > 0 ? 0 : T.coastDrag;
  const friction = resist
    + car.brake * T.brakeStrength * car.traction
    + handbrakeHeld * T.handbrakeDrag * car.traction
    + surf.drag * Math.abs(vf);
  const frictionForce = -Math.sign(vf) * Math.min(friction, Math.abs(vf) / dt);

  // --- Lateral tyre forces ---
  const frontLat = vl + T.frontAxle * car.yawRate;
  const rearLat = vl - T.rearAxle * car.yawRate;

  const wheelCos = Math.cos(wheel);
  const wheelSin = Math.sin(wheel);
  const frontAlong = vf * wheelCos + frontLat * wheelSin;
  const frontAcross = -vf * wheelSin + frontLat * wheelCos;
  const frontSlip = Math.atan2(frontAcross, Math.max(Math.abs(frontAlong), T.lowSpeedFloor));
  const rearSlip = Math.atan2(rearLat, Math.max(Math.abs(vf), T.lowSpeedFloor));

  const boostOversteer = turbo ? boost * (turbo.powerOversteerBoost ?? 0) : 0;
  const thrustShare = clamp(Math.abs(thrust) / Math.max(rearCapacityFull, 0.001), 0, 0.95) * (T.powerOversteer + boostOversteer);
  let rearCapacity = rearCapacityFull * car.rearGrip * Math.sqrt(1 - thrustShare * thrustShare);

  const frontForce = -frontCapacity * tyreCurve(frontSlip, T.frontPeakSlip, T.frontSlideGrip, T.slideFalloff);
  const rearSlideGrip = T.rearSlideGrip + (T.rearPowerSlideGrip - T.rearSlideGrip) * car.throttle;
  const rearCurve = tyreCurve(rearSlip, T.rearPeakSlip, rearSlideGrip, T.slideFalloff);

  if (T.tractionModel === 'budget') {
    const spin = car.wheelspin ?? 0;
    const driveCapacity = Math.max(rearCapacityFull * T.driveGripRatio, 0.001);
    const lateralUse = Math.min(1, T.driveCorneringCost * Math.abs(rearCurve) * rearCapacity
      * (1 - T.wheelspinGripLoss * spin) / Math.max(rearCapacityFull, 0.001));
    const driveGrip = driveCapacity * Math.sqrt(1 - lateralUse * lateralUse);
    const demand = Math.abs(thrust);
    const excess = (demand - driveGrip) / driveCapacity;
    const gear = clamp((T.wheelspinFadeTo - speed) / Math.max(T.wheelspinFadeTo - T.wheelspinFadeFrom, 0.001), 0, 1);
    car.wheelspin = clamp(spin + (excess > 0 ? excess * gear * T.wheelspinRise : -T.wheelspinFall) * dt, 0, 1);
    rearCapacity *= 1 - T.wheelspinGripLoss * car.wheelspin;
    thrust = Math.sign(thrust) * (demand - T.wheelspinThrustLoss * car.wheelspin * Math.max(0, demand - driveGrip));
  }
  const rearForce = -rearCapacity * rearCurve;

  // --- Body-frame accelerations & yaw ---
  const af = thrust + frictionForce - frontForce * wheelSin;
  const al = frontForce * wheelCos + rearForce;

  let yawAccel = (T.frontAxle * frontForce * wheelCos - T.rearAxle * rearForce) / T.yawInertia
    - T.yawDamping * car.yawRate + flickYaw;

  const excess = Math.abs(slideAngle) - T.stabilityOnset;
  if (excess > 0) {
    const scale = car.handbrake ? T.stabilityHandbrakeScale : 1;
    yawAccel += Math.sign(slideAngle) * excess * T.stabilityAssist * scale;
  }

  // --- Semi-implicit Euler integration ---
  car.vx += (af * cos - al * sin) * dt;
  car.vy += (af * sin + al * cos) * dt;
  car.yawRate += yawAccel * dt;
  car.heading += car.yawRate * dt;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  if (Math.hypot(car.vx, car.vy) < 0.02 && !throttling && !wantsReverse) {
    car.vx = 0;
    car.vy = 0;
    if (Math.abs(car.yawRate) < 0.02) car.yawRate = 0;
  }

  car.frontSlip = frontSlip;
  car.rearSlip = rearSlip;
  updateDerived(car);
}

// --- Vehicle-accurate Collision Geometry ------------------------------------------------------
// Circle collision matches v0.10.0 bit-for-bit.
// Oriented capsule collision tests 5 evenly-spaced circles along the car's heading spine
// ([-h, -0.5h, 0, +0.5h, +h], radius = halfWidth), staying within < 4 cm of an analytical
// capsule across Roadster (4.02 m), Street (4.24 m), and Sport (4.52 m).
const SPINE_FRACTIONS = [-1, -0.5, 0, 0.5, 1];

function capsuleSpinePoints(x, y, heading, dims) {
  const cx = Math.cos(heading) * dims.capsuleHalfSpine;
  const cy = Math.sin(heading) * dims.capsuleHalfSpine;
  return SPINE_FRACTIONS.map((f) => ({
    x: x + cx * f,
    y: y + cy * f,
    lever: dims.capsuleHalfSpine * f,
  }));
}

// Perimeter barrier collision. Exact v0.10.0 behavior for circle collision model.
export function resolveVehicleBarrier(car, track, vehicle) {
  const T = TUNING;
  const dims = vehicle?.dimensions;
  const { minX, maxX, minY, maxY } = track.bounds;

  if (!dims || dims.collisionModel === 'circle') {
    const r = dims?.carRadius ?? T.carRadius;
    let impact = 0;
    const hit = (axis, normal, limit) => {
      const speedIn = -(axis === 'x' ? car.vx : car.vy) * normal;
      if (speedIn <= 0) return;
      impact = Math.max(impact, speedIn);
      if (axis === 'x') {
        car.x = limit;
        car.vx = normal * speedIn * T.barrierRestitution;
        car.vy *= T.barrierScrub;
      } else {
        car.y = limit;
        car.vy = normal * speedIn * T.barrierRestitution;
        car.vx *= T.barrierScrub;
      }
      car.yawRate *= 0.6;
    };
    if (car.x - r < minX) hit('x', 1, minX + r);
    if (car.x + r > maxX) hit('x', -1, maxX - r);
    if (car.y - r < minY) hit('y', 1, minY + r);
    if (car.y + r > maxY) hit('y', -1, maxY - r);
    return impact;
  }

  // Oriented capsule vs axis-aligned track perimeter.
  const r = dims.capsuleRadius;
  const cos = Math.cos(car.heading);
  const sin = Math.sin(car.heading);
  const extentX = Math.abs(cos) * dims.capsuleHalfSpine + r;
  const extentY = Math.abs(sin) * dims.capsuleHalfSpine + r;
  let impact = 0;
  const hitAxis = (axis, normal, limit) => {
    const speedIn = -(axis === 'x' ? car.vx : car.vy) * normal;
    if (axis === 'x') car.x = limit;
    else car.y = limit;
    if (speedIn <= 0) return;
    impact = Math.max(impact, speedIn);
    if (axis === 'x') {
      car.vx = normal * speedIn * T.barrierRestitution;
      car.vy *= T.barrierScrub;
    } else {
      car.vy = normal * speedIn * T.barrierRestitution;
      car.vx *= T.barrierScrub;
    }
    car.yawRate *= 0.62;
  };
  if (car.x - extentX < minX) hitAxis('x', 1, minX + extentX);
  if (car.x + extentX > maxX) hitAxis('x', -1, maxX - extentX);
  if (car.y - extentY < minY) hitAxis('y', 1, minY + extentY);
  if (car.y + extentY > maxY) hitAxis('y', -1, maxY - extentY);
  return impact;
}

function contactCapsuleShape(c, x, y, r) {
  const ex = c.bx - c.ax;
  const ey = c.by - c.ay;
  const len2 = ex * ex + ey * ey;
  let t = len2 > 0 ? ((x - c.ax) * ex + (y - c.ay) * ey) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = c.ax + ex * t;
  const qy = c.ay + ey * t;
  const dx = x - qx;
  const dy = y - qy;
  const d = Math.hypot(dx, dy);
  if (d >= c.radius + r) return null;
  const [nx, ny] = d > 1e-9 ? [dx / d, dy / d] : len2 > 0 ? [-ey / Math.sqrt(len2), ex / Math.sqrt(len2)] : [1, 0];
  return { nx, ny, px: qx + nx * c.radius, py: qy + ny * c.radius, depth: c.radius + r - d };
}

function contactPolygonShape(c, x, y, r) {
  const pts = c.points;
  let inside = true;
  let best = Infinity;
  let hit = null;
  for (let i = 0; i < pts.length; i += 1) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % pts.length];
    const ex = bx - ax;
    const ey = by - ay;
    const len = Math.hypot(ex, ey);
    const ox = ey / len;
    const oy = -ex / len;
    const side = (x - ax) * ox + (y - ay) * oy;
    if (side > 0) inside = false;
    let t = ((x - ax) * ex + (y - ay) * ey) / (len * len);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = ax + ex * t;
    const qy = ay + ey * t;
    const d = Math.hypot(x - qx, y - qy);
    if (d < best) { best = d; hit = { qx, qy, ox, oy }; }
  }
  if (inside) return { nx: hit.ox, ny: hit.oy, px: hit.qx, py: hit.qy, depth: r + best };
  if (best >= r) return null;
  return { nx: (x - hit.qx) / best, ny: (y - hit.qy) / best, px: hit.qx, py: hit.qy, depth: r - best };
}

function contactCircleWithObstacle(b, x, y, r) {
  if (b.shape === 'capsule') return contactCapsuleShape(b, x, y, r);
  if (b.shape === 'poly') return contactPolygonShape(b, x, y, r);
  const cx = x < b.minX ? b.minX : x > b.maxX ? b.maxX : x;
  const cy = y < b.minY ? b.minY : y > b.maxY ? b.maxY : y;
  const dx = x - cx;
  const dy = y - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 > 0) {
    if (d2 >= r * r) return null;
    const d = Math.sqrt(d2);
    return { nx: dx / d, ny: dy / d, px: cx, py: cy, depth: r - d };
  }
  const sides = [
    [x - b.minX, -1, 0, b.minX, y], [b.maxX - x, 1, 0, b.maxX, y],
    [y - b.minY, 0, -1, x, b.minY], [b.maxY - y, 0, 1, x, b.maxY],
  ];
  sides.sort((p, q) => p[0] - q[0]);
  const [inside, nx, ny, px, py] = sides[0];
  return { nx, ny, px, py, depth: r + inside };
}

function deepestCapsuleContact(b, x, y, heading, dims) {
  const r = dims.capsuleRadius;
  let deepest = null;
  for (const pt of capsuleSpinePoints(x, y, heading, dims)) {
    const c = contactCircleWithObstacle(b, pt.x, pt.y, r);
    if (c && (!deepest || c.depth > deepest.depth)) deepest = { ...c, lever: pt.lever };
  }
  return deepest;
}

function capsuleTouching(boxes, x, y, heading, dims) {
  const br = dims.boundingRadius;
  for (const b of boxes) {
    if (x + br <= b.minX || x - br >= b.maxX || y + br <= b.minY || y - br >= b.maxY) continue;
    if (deepestCapsuleContact(b, x, y, heading, dims)) return true;
  }
  return false;
}

// Solid scenery obstacle resolution. Exact v0.10.0 delegation for circle collision model.
export function resolveVehicleObstacles(car, boxes, ax, ay, vehicle, T = TUNING, C = CONTACT) {
  if (!boxes.length) return null;
  const dims = vehicle?.dimensions;
  if (!dims || dims.collisionModel === 'circle') {
    const tuningForRadius = dims && dims.carRadius !== T.carRadius ? { ...T, carRadius: dims.carRadius } : T;
    return resolveObstacles(car, boxes, ax, ay, tuningForRadius, C);
  }

  const mx = car.x - ax;
  const my = car.y - ay;
  const pieces = Math.ceil(Math.hypot(mx, my) / C.sweepStep);
  if (pieces > 1) {
    for (let k = 1; k < pieces; k += 1) {
      const x = ax + (mx * k) / pieces;
      const y = ay + (my * k) / pieces;
      if (capsuleTouching(boxes, x, y, car.heading, dims)) {
        car.x = x;
        car.y = y;
        break;
      }
    }
  }

  const br = dims.boundingRadius;
  let hit = null;
  for (let pass = 0; pass < C.passes; pass += 1) {
    let moved = false;
    for (const b of boxes) {
      if (car.x + br <= b.minX || car.x - br >= b.maxX || car.y + br <= b.minY || car.y - br >= b.maxY) continue;
      const c = deepestCapsuleContact(b, car.x, car.y, car.heading, dims);
      if (!c) continue;
      moved = true;
      car.x += c.nx * (c.depth + 1e-6);
      car.y += c.ny * (c.depth + 1e-6);
      const vn = car.vx * c.nx + car.vy * c.ny;
      if (vn >= 0) continue;
      const into = -vn;
      const tx = -c.ny;
      const ty = c.nx;
      const vt = car.vx * tx + car.vy * ty;
      const rub = Math.min(Math.abs(vt), C.friction * (1 + C.restitution) * into);
      const keptT = vt - Math.sign(vt) * rub;
      const outN = into * C.restitution;
      car.vx = c.nx * outN + tx * keptT;
      car.vy = c.ny * outN + ty * keptT;
      car.yawRate *= 1 - C.yawLoss * Math.min(1, into / T.barrierSignificantImpact);
      if (!hit || into > hit.impact) hit = { impact: into, kind: b.kind, x: c.px, y: c.py, nx: c.nx, ny: c.ny };
    }
    if (!moved) break;
  }
  return hit;
}
