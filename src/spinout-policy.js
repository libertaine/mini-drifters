// Production spinout recovery policy for Mini Drifters v0.11.0 (R2B).
//
// Promotes the owner-accepted R2A Candidate S2 (Context-Sensitive Recovery) policy into
// production, strictly scoped to Sport in Power handling (`vehicleId === 'sport' && handlingId === 'revised'`).
//
// Invariants:
//   - Muscle, Roadster, Street, and Sport Classic resolve to `null` and execute unmodified
//     src/scoring.js `updateScoring()` verbatim.
//   - S2 never alters vehicle physics, never adds steering assist or automatic recovery, and
//     never awards drift points at |slip| >= 75 deg (delegated verbatim to src/scoring.js).
//   - All internal policy tracking lives in a separate sidecar state (`game.spinoutState`),
//     never adding keys to `game.scoring`.
//   - Research comparison policies (S1, R1 selector) are excluded from production.
//   - Known accepted R2A residual case: `dockyard / committed` (91.3 deg, 0.658 s >= 75 deg,
//     vf = -0.3 m/s) legitimately triggers `prolonged-recovery`; zero clean saves < 90 deg fail.
import { TUNING } from './tuning.js';
import { updateScoring, loseCombo, collisionReason } from './scoring.js';

const DEG = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// Scoring config with built-in naive spinout trigger suppressed so S2 evaluates its spinout
// condition first while delegating 100% of drift qualification, angleScore, speedScore,
// combo tiers, grace, stall, and off-track rules verbatim to src/scoring.js.
const NO_BUILTIN_SPIN_TUNING = Object.freeze({ ...TUNING, spinoutHoldTime: Infinity });

export const S2_SPINOUT_POLICY = Object.freeze({
  id: 's2-context',
  kind: 'context',
  holdTime: 0.14,                 // Uncontrolled / no-countersteer triggers in 0.14 s
  hardSlip: 92 * DEG,             // Past Sport Power's ~90 deg (vf <= 0) physical stability cliff
  backwardVf: -0.5,               // Moving backwards at speed -> immediate fast trigger
  hardRate: 1.75,                 // <= 0.08 s trigger once past 92 deg or sliding backwards
  handbrakeRate: 1.15,            // Holding handbrake >= 75 deg gets zero recovery grace (<= 0.12 s)
  runawaySlipRate: 120 * DEG,     // Runaway rotation speed (>120 deg/s) gets no grace
  runawayRate: 0.95,
  counterOffThrottleRate: 0.34,   // Active countersteer + throttle lifted (~0.41-0.49 s arrest window)
  counterOnThrottleRate: 0.54,    // Active countersteer while still on throttle (~0.26 s)
  tightSpeedMax: 17,              // Tight-corner speed band (m/s)
  fastSpeedMin: 24,               // High-speed sweeper band (m/s)
  tightRateScale: 0.84,           // Slightly wider tight-corner recovery arrest allowance
  shrinkingSlipRate: -5 * DEG,    // Slip actively decreasing (past peak, nose returning)
  shrinkingRate: 0.14,            // Slow crawl while recovering (non-zero so stalling cannot exploit)
  hardMaxTime: 0.54,              // Hard continuous cap >= 75 deg regardless of input (anti-hover guard)
  decayBelowSlip: 55 * DEG,       // Clean reset only once recovered below 55 deg
  decayRate: 0.18,                // Slow decay in 55-75 deg band (blocks 68<->82 deg oscillation exploits)
});

// Validates structural and numerical invariants of a spinout policy object (or null for default).
export function validateSpinoutPolicy(policy) {
  if (policy === null) return { ok: true, errors: [] };
  const errors = [];
  if (!policy || typeof policy !== 'object') return { ok: false, errors: ['spinoutPolicy must be null or an object'] };
  if (policy.kind !== 'context') errors.push(`unsupported spinoutPolicy kind: ${policy.kind}`);
  if (!(Number.isFinite(policy.holdTime) && policy.holdTime > 0 && policy.holdTime <= 1)) errors.push('invalid spinoutPolicy holdTime');
  if (!(Number.isFinite(policy.hardSlip) && policy.hardSlip > TUNING.spinoutSlip && policy.hardSlip <= Math.PI)) errors.push('invalid spinoutPolicy hardSlip');
  if (!(Number.isFinite(policy.backwardVf) && policy.backwardVf <= 0)) errors.push('invalid spinoutPolicy backwardVf');
  if (!(Number.isFinite(policy.hardRate) && policy.hardRate >= 1)) errors.push('invalid spinoutPolicy hardRate');
  if (!(Number.isFinite(policy.handbrakeRate) && policy.handbrakeRate >= 1)) errors.push('invalid spinoutPolicy handbrakeRate');
  if (!(Number.isFinite(policy.hardMaxTime) && policy.hardMaxTime >= policy.holdTime && policy.hardMaxTime <= 1.5)) errors.push('invalid spinoutPolicy hardMaxTime');
  if (!(Number.isFinite(policy.decayBelowSlip) && policy.decayBelowSlip >= 0 && policy.decayBelowSlip < TUNING.spinoutSlip)) errors.push('invalid spinoutPolicy decayBelowSlip');
  if (!(Number.isFinite(policy.decayRate) && policy.decayRate > 0 && policy.decayRate <= 2)) errors.push('invalid spinoutPolicy decayRate');
  return { ok: errors.length === 0, errors };
}

// Strict production policy resolution: S2 activates EXCLUSIVELY for Sport + Power ('revised').
// Muscle, Roadster, Street, and Sport Classic always resolve to null (verbatim src/scoring.js).
export function resolveSpinoutPolicy(vehicleOrId, handlingId) {
  const vehicleId = typeof vehicleOrId === 'string' ? vehicleOrId : vehicleOrId?.identity?.id;
  if (vehicleId !== 'sport' || handlingId !== 'revised') return null;
  return S2_SPINOUT_POLICY;
}

export function createSpinoutPolicyState() {
  return {
    prevSlipAbs: 0,
    policyTimer: 0,
    overRotateTime: 0,
    lastTriggerReason: null,
    activeModeTag: 'normal',
  };
}

// Steps scoring using the promoted S2 context-sensitive spinout recovery policy while delegating
// all drift qualification, angleScore, speedScore, combo tiers, grace, stall, and off-track logic
// verbatim to src/scoring.js. When `policy` is null, delegates straight to `updateScoring()`.
export function stepSpinoutPolicyScoring(scoring, state, sample, dt, T = TUNING, policy = null) {
  if (!policy) {
    updateScoring(scoring, sample, dt, T);
    return null;
  }

  const slipAbs = Math.abs(sample.slipAngle);
  const slipAbsDeg = slipAbs * RAD_TO_DEG;
  const slipRate = (slipAbs - state.prevSlipAbs) / Math.max(dt, 1e-6);
  state.prevSlipAbs = slipAbs;

  const slipSign = Math.sign(sample.slipAngle);
  const steer = sample.steer ?? 0;
  const steerCmd = sample.steerCmd ?? 0;
  const throttle = sample.throttle ?? 0;
  const countersteering = slipAbsDeg > 10 && (
    (steer * slipSign > 0.18)
    || (steerCmd * slipSign > 0 && steer * slipSign > -0.45)
  );

  const atSpeed = sample.speed >= T.spinoutMinSpeed;
  const over = slipAbs >= T.spinoutSlip && atSpeed;
  let triggerReason = null;
  let modeTag = 'normal';

  // 1. Hard barrier/obstacle impact ends active combo first (matches src/scoring.js line 145 exactly).
  if (sample.impact >= T.barrierSignificantImpact && scoring.combo) {
    loseCombo(scoring, collisionReason(sample.impactKind));
  }

  // 2. S2 context-sensitive spinout evaluation.
  const hardSlip = slipAbs >= policy.hardSlip;
  const backward = sample.forwardSpeed <= policy.backwardVf;
  const offThrottle = throttle < 0.30;
  const shrinking = slipRate < policy.shrinkingSlipRate;
  const runaway = slipRate > policy.runawaySlipRate;
  const speedSpan = Math.max(policy.fastSpeedMin - policy.tightSpeedMax, 0.001);
  const tightFrac = clamp01((policy.fastSpeedMin - sample.speed) / speedSpan);
  const tightScale = 1 - tightFrac * (1 - policy.tightRateScale);

  if (over) {
    state.overRotateTime += dt;
    let rate = 1.0;
    let candidateReason = 'uncontrolled-over-rotation';
    if (backward) {
      rate = policy.hardRate;
      candidateReason = 'backward-slide';
      modeTag = 'backward';
    } else if (hardSlip) {
      rate = policy.hardRate;
      candidateReason = 'extreme-angle';
      modeTag = 'extreme-angle';
    } else if (sample.handbrake) {
      rate = policy.handbrakeRate;
      candidateReason = 'handbrake-over-rotation';
      modeTag = 'handbrake-spin';
    } else if (!countersteering) {
      rate = 1.0;
      candidateReason = 'no-countersteer';
      modeTag = 'no-countersteer';
    } else if (runaway) {
      rate = policy.runawayRate;
      candidateReason = 'runaway-rotation';
      modeTag = 'runaway';
    } else if (shrinking) {
      rate = policy.shrinkingRate;
      candidateReason = 'prolonged-recovery';
      modeTag = 'recovering-shrinking';
    } else {
      rate = (offThrottle ? policy.counterOffThrottleRate : policy.counterOnThrottleRate) * tightScale;
      candidateReason = 'recovery-window-exceeded';
      modeTag = offThrottle ? 'recovering-countersteer' : 'recovering-on-throttle';
    }

    state.policyTimer += dt * rate;
    if (!scoring.spunOut && (state.policyTimer >= policy.holdTime || state.overRotateTime >= policy.hardMaxTime)) {
      scoring.spunOut = true;
      scoring.spinouts += 1;
      triggerReason = state.overRotateTime >= policy.hardMaxTime ? 'max-recovery-cap' : candidateReason;
      state.lastTriggerReason = triggerReason;
      if (scoring.combo) loseCombo(scoring, 'spun out');
    }
  } else if (slipAbs < policy.decayBelowSlip || !atSpeed) {
    state.policyTimer = 0;
    state.overRotateTime = 0;
  } else {
    state.policyTimer = Math.max(0, state.policyTimer - policy.decayRate * dt);
    state.overRotateTime = Math.max(0, state.overRotateTime - policy.decayRate * dt);
    modeTag = 'settling';
  }

  if (scoring.spunOut && (slipAbs < T.spinoutRecoverSlip || !atSpeed)) {
    scoring.spunOut = false;
  }
  if (scoring.spunOut) modeTag = 'spun-out';
  state.activeModeTag = modeTag;

  // 3. Delegate all remaining scoring logic verbatim to src/scoring.js (with built-in spin timer suppressed).
  scoring.spinTimer = state.policyTimer;
  updateScoring(scoring, { ...sample, impact: 0 }, dt, NO_BUILTIN_SPIN_TUNING);
  scoring.spinTimer = state.policyTimer;

  return triggerReason;
}
