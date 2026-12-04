// Production vehicle registry for Mini Drifters v0.11.0 (R2B).
//
// Four human-accepted, deeply frozen vehicle definitions using permanent lowercase IDs:
//   1. muscle   — Published v0.10.0 Mustang-inspired V8 baseline (bit-for-bit preserved)
//   2. roadster — Accepted R1 Miata-inspired compact open-top convertible (high grip, momentum)
//   3. street   — Accepted R1 AE86-inspired compact JDM liftback (snappy flicks, linked slides)
//   4. sport    — Accepted R1 Silvia-inspired turbo coupe (R1 Classic + R1 physics / R2A S2 Power)
//
// Strict contracts:
//   - Immutable deeply frozen vehicle specifications validated at module initialization.
//   - Muscle Classic and Power tuning resolve by strict reference identity to TUNING / REVISED.
//   - Unknown, invalid, or retired research vehicle IDs fail safely.
//   - Pure declarative registry: zero DOM, storage, or Web Audio runtime dependencies.
import { TUNING } from './tuning.js';
import { handlingById } from './handling.js';
import { S2_SPINOUT_POLICY, validateSpinoutPolicy } from './spinout-policy.js';

const DEG = Math.PI / 180;
const CLASSIC_TUNING = handlingById('classic').tuning;
const POWER_TUNING = handlingById('revised').tuning;

const PRODUCTION_AUDIO_PROFILES = Object.freeze(['coyote', 'i4-roadster', 'i4-street', 'i4-sport']);
const RENDER_STYLES = Object.freeze(['muscle', 'roadster', 'street', 'sport']);
const COLLISION_MODELS = Object.freeze(['circle', 'capsule']);
const EXHAUST_LAYOUTS = Object.freeze(['dual', 'single-right', 'single-left', 'dual-sport']);

function deepFreeze(obj) {
  if (obj === null || typeof obj !== 'object') return obj;
  Object.freeze(obj);
  for (const value of Object.values(obj)) deepFreeze(value);
  return obj;
}

const finiteIn = (v, lo, hi, inclusiveLo = false) =>
  typeof v === 'number' && Number.isFinite(v) && (inclusiveLo ? v >= lo : v > lo) && v <= hi;

const MUSCLE_POWER_OVERLAY = Object.freeze({
  tractionModel: POWER_TUNING.tractionModel,
  driveGripRatio: POWER_TUNING.driveGripRatio,
  driveCorneringCost: POWER_TUNING.driveCorneringCost,
  wheelspinRise: POWER_TUNING.wheelspinRise,
  wheelspinFall: POWER_TUNING.wheelspinFall,
  wheelspinGripLoss: POWER_TUNING.wheelspinGripLoss,
  wheelspinThrustLoss: POWER_TUNING.wheelspinThrustLoss,
  wheelspinFadeFrom: POWER_TUNING.wheelspinFadeFrom,
  wheelspinFadeTo: POWER_TUNING.wheelspinFadeTo,
});

function makeCapsuleDimensions(length, width) {
  const halfLength = Number((length / 2).toFixed(4));
  const halfWidth = Number((width / 2).toFixed(4));
  const capsuleHalfSpine = Number((halfLength - halfWidth).toFixed(4));
  const carRadius = Number((Math.hypot(halfLength, halfWidth) * 0.78).toFixed(2));
  return Object.freeze({
    length,
    width,
    halfLength,
    halfWidth,
    collisionModel: 'capsule',
    carRadius,
    capsuleHalfSpine,
    capsuleRadius: halfWidth,
    boundingRadius: halfLength,
  });
}

const GHOST_BASE_PALETTE = Object.freeze({
  body: '#46d6ff',
  bodyShade: '#1c9ccb',
  highlight: '#8ae8ff',
  accent: '#155d7a',
  stripe: '#effcff',
  outline: '#f2fdff',
  trim: '#e6fbff',
  cabin: '#0c3a4f',
  seat: '#166180',
  seatBolster: '#0f4760',
  tonneau: '#0b3547',
  roof: '#0b3a4e',
  glass: '#0e4a63',
  glassGlint: 'rgba(235, 252, 255, 0.45)',
  rollbar: '#effcff',
  wing: '#146282',
  tyre: '#0a2d3c',
  headlight: '#fff8d4',
  taillight: '#ff281c',
  exhaust: '#9de9ff',
});

// --- Vehicle 1: Muscle (Published v0.10.0 Baseline — Frozen) ----------------------------------
export const MUSCLE_VEHICLE = deepFreeze({
  identity: {
    id: 'muscle',
    family: 'muscle',
    variant: 'V8',
    name: 'Muscle',
    shortName: 'Muscle',
    badge: 'V8 · BASELINE',
    tagline: 'Heavy V8 torque, long wheelbase, strong straights and wide torque-driven slides.',
    personality: 'Torque-driven and deliberate',
    summary: 'Published v0.10.0 baseline. Exact Mustang-inspired geometry, physics and Coyote V8 sound preserved.',
    specsSummary: '1,680 kg · 4.90 m · 94 mph · V8',
  },
  powertrain: {
    acceleration: TUNING.acceleration,
    topSpeed: TUNING.topSpeed,
    reverseAcceleration: TUNING.reverseAcceleration,
    reverseTopSpeed: TUNING.reverseTopSpeed,
    reverseEngageSpeed: TUNING.reverseEngageSpeed,
    brakeStrength: TUNING.brakeStrength,
    coastDrag: TUNING.coastDrag,
    throttleRiseRate: TUNING.throttleRiseRate,
    throttleFallRate: TUNING.throttleFallRate,
    brakeRiseRate: TUNING.brakeRiseRate,
    brakeFallRate: TUNING.brakeFallRate,
    torqueCurve: null,
  },
  chassis: {
    massKg: 1680,
    frontAxle: TUNING.frontAxle,
    rearAxle: TUNING.rearAxle,
    yawInertia: TUNING.yawInertia,
    yawDamping: TUNING.yawDamping,
    lowSpeedFloor: TUNING.lowSpeedFloor,
  },
  steering: {
    steerResponse: TUNING.steerResponse,
    steerResponseHighSpeed: TUNING.steerResponseHighSpeed,
    steerReturnBoost: TUNING.steerReturnBoost,
    maxWheelAngle: TUNING.maxWheelAngle,
    steerGripMargin: TUNING.steerGripMargin,
    counterSteerAuthority: TUNING.counterSteerAuthority,
    casterAssist: TUNING.casterAssist,
    maxCounterLock: TUNING.maxCounterLock,
  },
  tyres: {
    normalLateralGrip: TUNING.normalLateralGrip,
    frontGripBias: TUNING.frontGripBias,
    rearGripBias: TUNING.rearGripBias,
    frontPeakSlip: TUNING.frontPeakSlip,
    rearPeakSlip: TUNING.rearPeakSlip,
    frontSlideGrip: TUNING.frontSlideGrip,
    rearSlideGrip: TUNING.rearSlideGrip,
    rearPowerSlideGrip: TUNING.rearPowerSlideGrip,
    slideFalloff: TUNING.slideFalloff,
    surfaceBlendRate: TUNING.surfaceBlendRate,
    offTrackTraction: TUNING.offTrackTraction,
    offTrackEngine: TUNING.offTrackEngine,
    offTrackDrag: TUNING.offTrackDrag,
    curbTraction: TUNING.curbTraction,
    curbEngine: TUNING.curbEngine,
  },
  drift: {
    handbrakeLateralGrip: TUNING.handbrakeLateralGrip,
    handbrakeEngageRate: TUNING.handbrakeEngageRate,
    driftRecovery: TUNING.driftRecovery,
    handbrakeDrag: TUNING.handbrakeDrag,
    handbrakeThrustCut: TUNING.handbrakeThrustCut,
    powerOversteer: TUNING.powerOversteer,
    brakeRearGripLoss: TUNING.brakeRearGripLoss,
    stabilityOnset: TUNING.stabilityOnset,
    stabilityAssist: TUNING.stabilityAssist,
    stabilityHandbrakeScale: TUNING.stabilityHandbrakeScale,
    weightTransfer: null,
  },
  powerMode: MUSCLE_POWER_OVERLAY,
  spinoutPolicy: {
    classic: null,
    revised: null,
  },
  dimensions: {
    length: 4.9,
    width: 2.3,
    halfLength: 2.45,
    halfWidth: 1.15,
    collisionModel: 'circle',
    carRadius: TUNING.carRadius,
    capsuleHalfSpine: 0,
    capsuleRadius: TUNING.carRadius,
    boundingRadius: TUNING.carRadius,
  },
  render: {
    style: 'muscle',
    drawScale: 1.2,
    length: 4.9,
    width: 2.3,
    frontAxle: 1.45,
    rearAxle: 1.48,
    frontTrack: 1.0,
    rearTrack: 1.0,
    skidWidth: 0.58,
    headlightOrigin: 2.4,
    headlightRange: 17,
    headlightWidth: 5.2,
    exhaustLayout: 'dual',
    bodyRollGain: 0,
    bodyPitchGain: 0,
    palette: {
      body: '#ef4d23',
      bodyShade: '#bd3413',
      stripe: '#fff5df',
      glass: '#1d2c3b',
      roof: '#2a1b18',
      tyre: '#131316',
      headlight: '#fff6c9',
      taillight: '#ff2316',
    },
    ghostPalette: GHOST_BASE_PALETTE,
    minimapColor: '#ef4d23',
  },
  audio: {
    defaultProfile: 'coyote',
    telemetryProfile: 'muscle-v8',
    redlineRpm: 7000,
    gears: 4,
  },
});

// --- Vehicle 2: Roadster (Accepted R1 Open-Top Convertible — Frozen) --------------------------
export const ROADSTER_VEHICLE = deepFreeze({
  identity: {
    id: 'roadster',
    family: 'roadster',
    variant: 'NA 1.8',
    name: 'Roadster',
    shortName: 'Roadster',
    badge: 'OPEN-TOP · GRIP',
    tagline: 'Featherweight open-top with high mechanical grip, tight turning and smooth recovery.',
    personality: 'Composed, grippy, momentum-focused',
    summary: 'Modest linear power paired with standout cornering grip and braking. Rewards tidy lines and carrying speed through apexes.',
    specsSummary: '960 kg · 4.02 m · 81 mph · NA I4',
  },
  powertrain: {
    acceleration: 8.1,
    topSpeed: 36.2,
    reverseAcceleration: 5.2,
    reverseTopSpeed: 8.8,
    reverseEngageSpeed: 0.8,
    brakeStrength: 29.0,
    coastDrag: 1.15,
    throttleRiseRate: 8.6,
    throttleFallRate: 13.5,
    brakeRiseRate: 11.2,
    brakeFallRate: 15.5,
    torqueCurve: {
      lowFactor: 0.88,
      peakRatio: 0.50,
      peakBoost: 1.12,
      spread: 0.36,
    },
  },
  chassis: {
    massKg: 960,
    frontAxle: 1.06,
    rearAxle: 1.06,
    yawInertia: 1.04,
    yawDamping: 1.32,
    lowSpeedFloor: 1.8,
  },
  steering: {
    steerResponse: 8.6,
    steerResponseHighSpeed: 3.9,
    steerReturnBoost: 1.78,
    maxWheelAngle: 36 * DEG,
    steerGripMargin: 0.96,
    counterSteerAuthority: 1.00,
    casterAssist: 0.56,
    maxCounterLock: 58 * DEG,
  },
  tyres: {
    normalLateralGrip: 18.8,
    frontGripBias: 1.01,
    rearGripBias: 1.14,
    frontPeakSlip: 10.0 * DEG,
    rearPeakSlip: 9.2 * DEG,
    frontSlideGrip: 0.94,
    rearSlideGrip: 0.88,
    rearPowerSlideGrip: 0.81,
    slideFalloff: 0.35,
    surfaceBlendRate: 8.0,
    offTrackTraction: 0.68,
    offTrackEngine: 0.68,
    offTrackDrag: 0.34,
    curbTraction: 0.97,
    curbEngine: 0.99,
  },
  drift: {
    handbrakeLateralGrip: 0.30,
    handbrakeEngageRate: 7.0,
    driftRecovery: 4.0,
    handbrakeDrag: 5.4,
    handbrakeThrustCut: 0.80,
    powerOversteer: 0.22,
    brakeRearGripLoss: 0.19,
    stabilityOnset: 44 * DEG,
    stabilityAssist: 7.1,
    stabilityHandbrakeScale: 0,
    weightTransfer: {
      liftRearGripLoss: 0.15,
      liftFrontGripGain: 0.08,
      flickTransferGain: 0.12,
      flickYawBoost: 0.48,
      entrySlipFadeStart: 10 * DEG,
      entrySlipFadeEnd: 24 * DEG,
      decayRate: 3.3,
    },
  },
  powerMode: {
    tractionModel: 'budget',
    driveGripRatio: 1.22,
    driveCorneringCost: 1.34,
    wheelspinRise: 4.8,
    wheelspinFall: 6.0,
    wheelspinGripLoss: 0.38,
    wheelspinThrustLoss: 0.44,
    wheelspinFadeFrom: 18.5,
    wheelspinFadeTo: 27.0,
  },
  spinoutPolicy: {
    classic: null,
    revised: null,
  },
  dimensions: makeCapsuleDimensions(4.02, 1.94),
  render: {
    style: 'roadster',
    drawScale: 1.2,
    length: 4.02,
    width: 1.94,
    frontAxle: 1.16,
    rearAxle: 1.18,
    frontTrack: 0.84,
    rearTrack: 0.85,
    skidWidth: 0.42,
    headlightOrigin: 1.94,
    headlightRange: 15.2,
    headlightWidth: 4.5,
    exhaustLayout: 'single-right',
    bodyRollGain: 0.14,
    bodyPitchGain: 0.09,
    palette: {
      body: '#1f7a52',
      bodyShade: '#135337',
      highlight: '#359c6f',
      outline: '#0d291c',
      trim: '#d9e0dc',
      cabin: '#222422',
      seat: '#b9834c',
      seatBolster: '#8f5f31',
      tonneau: '#2a2b28',
      glass: '#1c3242',
      glassGlint: 'rgba(218, 240, 255, 0.35)',
      rollbar: '#dce2df',
      tyre: '#131316',
      headlight: '#fff8d4',
      taillight: '#ff281c',
      exhaust: '#bfc6cc',
    },
    ghostPalette: GHOST_BASE_PALETTE,
    minimapColor: '#27a16a',
  },
  audio: {
    defaultProfile: 'i4-roadster',
    telemetryProfile: 'roadster-i4',
    redlineRpm: 7700,
    gears: 5,
  },
});

// --- Vehicle 3: Street (Accepted R1 Compact JDM Liftback — Frozen) ----------------------------
export const STREET_VEHICLE = deepFreeze({
  identity: {
    id: 'street',
    family: 'street',
    variant: '16V NA',
    name: 'Street',
    shortName: 'Street',
    badge: 'HATCH · DRIFT',
    tagline: 'Nimble compact liftback built for snappy flicks, wide lock and linking corners.',
    personality: 'Light-footed, flickable, transition-ready',
    summary: 'Lower lateral grip, low rotational inertia and rapid steering return. Breaks loose willingly and snaps cleanly across chicanes.',
    specsSummary: '1,020 kg · 4.24 m · 86 mph · Twin-Cam I4',
  },
  powertrain: {
    acceleration: 9.1,
    topSpeed: 38.4,
    reverseAcceleration: 5.4,
    reverseTopSpeed: 9.0,
    reverseEngageSpeed: 0.8,
    brakeStrength: 26.8,
    coastDrag: 1.48,
    throttleRiseRate: 10.6,
    throttleFallRate: 15.5,
    brakeRiseRate: 10.5,
    brakeFallRate: 15.0,
    torqueCurve: {
      lowFactor: 0.78,
      peakRatio: 0.56,
      peakBoost: 1.22,
      spread: 0.30,
    },
  },
  chassis: {
    massKg: 1020,
    frontAxle: 1.12,
    rearAxle: 1.12,
    yawInertia: 0.85,
    yawDamping: 1.06,
    lowSpeedFloor: 1.8,
  },
  steering: {
    steerResponse: 10.4,
    steerResponseHighSpeed: 4.8,
    steerReturnBoost: 2.15,
    maxWheelAngle: 39 * DEG,
    steerGripMargin: 0.94,
    counterSteerAuthority: 1.12,
    casterAssist: 0.53,
    maxCounterLock: 66 * DEG,
  },
  tyres: {
    normalLateralGrip: 15.8,
    frontGripBias: 1.01,
    rearGripBias: 1.13,
    frontPeakSlip: 8.4 * DEG,
    rearPeakSlip: 7.8 * DEG,
    frontSlideGrip: 0.90,
    rearSlideGrip: 0.84,
    rearPowerSlideGrip: 0.75,
    slideFalloff: 0.44,
    surfaceBlendRate: 7.5,
    offTrackTraction: 0.58,
    offTrackEngine: 0.62,
    offTrackDrag: 0.39,
    curbTraction: 0.95,
    curbEngine: 0.98,
  },
  drift: {
    handbrakeLateralGrip: 0.28,
    handbrakeEngageRate: 8.8,
    driftRecovery: 3.5,
    handbrakeDrag: 4.3,
    handbrakeThrustCut: 0.74,
    powerOversteer: 0.32,
    brakeRearGripLoss: 0.24,
    stabilityOnset: 45 * DEG,
    stabilityAssist: 7.0,
    stabilityHandbrakeScale: 0,
    weightTransfer: {
      liftRearGripLoss: 0.20,
      liftFrontGripGain: 0.11,
      flickTransferGain: 0.22,
      flickYawBoost: 0.76,
      entrySlipFadeStart: 15 * DEG,
      entrySlipFadeEnd: 33 * DEG,
      decayRate: 2.8,
    },
  },
  powerMode: {
    tractionModel: 'budget',
    driveGripRatio: 1.20,
    driveCorneringCost: 1.38,
    wheelspinRise: 5.2,
    wheelspinFall: 5.8,
    wheelspinGripLoss: 0.41,
    wheelspinThrustLoss: 0.47,
    wheelspinFadeFrom: 19.5,
    wheelspinFadeTo: 29.0,
  },
  spinoutPolicy: {
    classic: null,
    revised: null,
  },
  dimensions: makeCapsuleDimensions(4.24, 1.98),
  render: {
    style: 'street',
    drawScale: 1.2,
    length: 4.24,
    width: 1.98,
    frontAxle: 1.24,
    rearAxle: 1.26,
    frontTrack: 0.88,
    rearTrack: 0.88,
    skidWidth: 0.48,
    headlightOrigin: 2.06,
    headlightRange: 16.0,
    headlightWidth: 4.8,
    exhaustLayout: 'single-left',
    bodyRollGain: 0.11,
    bodyPitchGain: 0.08,
    palette: {
      body: '#eceee7',
      bodyShade: '#c2c7be',
      highlight: '#ffffff',
      accent: '#23262d',
      stripe: '#23262d',
      outline: '#16181d',
      trim: '#2c3038',
      roof: '#e4e7df',
      glass: '#1a2736',
      glassGlint: 'rgba(225, 242, 255, 0.36)',
      wing: '#1e2128',
      tyre: '#131316',
      headlight: '#fff6c9',
      taillight: '#ff2318',
      exhaust: '#cfd6de',
    },
    ghostPalette: GHOST_BASE_PALETTE,
    minimapColor: '#e4e7df',
  },
  audio: {
    defaultProfile: 'i4-street',
    telemetryProfile: 'street-i4',
    redlineRpm: 8400,
    gears: 5,
  },
});

// --- Vehicle 4: Sport (Accepted R1 Turbo Coupe + Accepted R2A S2 Power Policy — Frozen) -------
export const SPORT_VEHICLE = deepFreeze({
  identity: {
    id: 'sport',
    family: 'sport',
    variant: 'TURBO',
    name: 'Sport',
    shortName: 'Sport',
    badge: 'COUPE · TURBO',
    tagline: 'Turbocharged sports coupe with boost surge, deep drift angles and throttle bite.',
    personality: 'Punchy, sharp, boost-modulated',
    summary: 'Stronger acceleration and turbo surge. Rewards throttle modulation and committed angle control.',
    specsSummary: '1,240 kg · 4.52 m · 91 mph · Turbo I4',
  },
  powertrain: {
    acceleration: 9.25,
    topSpeed: 40.5,
    reverseAcceleration: 5.6,
    reverseTopSpeed: 9.2,
    reverseEngageSpeed: 0.8,
    brakeStrength: 28.0,
    coastDrag: 1.62,
    throttleRiseRate: 9.8,
    throttleFallRate: 14.5,
    brakeRiseRate: 11.0,
    brakeFallRate: 15.5,
    torqueCurve: {
      lowFactor: 0.70,
      peakRatio: 0.56,
      peakBoost: 1.10,
      spread: 0.34,
      turbo: {
        spoolRate: 2.9,
        bleedRate: 2.5,
        boostGain: 0.24,
        minSpeedRatio: 0.12,
        powerOversteerBoost: 0.11,
      },
    },
  },
  chassis: {
    massKg: 1240,
    frontAxle: 1.21,
    rearAxle: 1.21,
    yawInertia: 1.12,
    yawDamping: 1.08,
    lowSpeedFloor: 1.8,
  },
  steering: {
    steerResponse: 9.5,
    steerResponseHighSpeed: 4.5,
    steerReturnBoost: 1.66,
    maxWheelAngle: 35 * DEG,
    steerGripMargin: 0.96,
    counterSteerAuthority: 1.02,
    casterAssist: 0.42,
    maxCounterLock: 64 * DEG,
  },
  tyres: {
    normalLateralGrip: 16.8,
    frontGripBias: 1.02,
    rearGripBias: 1.16,
    frontPeakSlip: 8.4 * DEG,
    rearPeakSlip: 7.8 * DEG,
    frontSlideGrip: 0.89,
    rearSlideGrip: 0.81,
    rearPowerSlideGrip: 0.69,
    slideFalloff: 0.54,
    surfaceBlendRate: 8.0,
    offTrackTraction: 0.54,
    offTrackEngine: 0.58,
    offTrackDrag: 0.43,
    curbTraction: 0.94,
    curbEngine: 0.97,
  },
  drift: {
    handbrakeLateralGrip: 0.28,
    handbrakeEngageRate: 7.8,
    driftRecovery: 3.08,
    handbrakeDrag: 5.5,
    handbrakeThrustCut: 0.80,
    powerOversteer: 0.37,
    brakeRearGripLoss: 0.28,
    stabilityOnset: 49 * DEG,
    stabilityAssist: 5.85,
    stabilityHandbrakeScale: 0,
    weightTransfer: {
      liftRearGripLoss: 0.24,
      liftFrontGripGain: 0.12,
      flickTransferGain: 0.20,
      flickYawBoost: 0.78,
      entrySlipFadeStart: 13 * DEG,
      entrySlipFadeEnd: 30 * DEG,
      decayRate: 2.6,
    },
  },
  powerMode: {
    tractionModel: 'budget',
    driveGripRatio: 1.20,
    driveCorneringCost: 1.43,
    wheelspinRise: 5.9,
    wheelspinFall: 5.2,
    wheelspinGripLoss: 0.49,
    wheelspinThrustLoss: 0.50,
    wheelspinFadeFrom: 21.5,
    wheelspinFadeTo: 31.5,
  },
  spinoutPolicy: {
    classic: null,
    revised: S2_SPINOUT_POLICY,
  },
  dimensions: makeCapsuleDimensions(4.52, 2.10),
  render: {
    style: 'sport',
    drawScale: 1.2,
    length: 4.52,
    width: 2.10,
    frontAxle: 1.34,
    rearAxle: 1.36,
    frontTrack: 0.94,
    rearTrack: 0.94,
    skidWidth: 0.54,
    headlightOrigin: 2.18,
    headlightRange: 17.5,
    headlightWidth: 5.1,
    exhaustLayout: 'dual-sport',
    bodyRollGain: 0.07,
    bodyPitchGain: 0.06,
    palette: {
      body: '#2175e6',
      bodyShade: '#134ea3',
      highlight: '#5ea9ff',
      accent: '#181c24',
      outline: '#0c2040',
      trim: '#262b36',
      roof: '#1b5fc0',
      glass: '#142438',
      glassGlint: 'rgba(220, 240, 255, 0.38)',
      wing: '#161920',
      tyre: '#131316',
      headlight: '#f3f8ff',
      taillight: '#ff2316',
      exhaust: '#c9d2dc',
    },
    ghostPalette: GHOST_BASE_PALETTE,
    minimapColor: '#358cff',
  },
  audio: {
    defaultProfile: 'i4-sport',
    telemetryProfile: 'sport-turbo-i4',
    redlineRpm: 7400,
    gears: 5,
  },
});

export const VEHICLES = Object.freeze([MUSCLE_VEHICLE, ROADSTER_VEHICLE, STREET_VEHICLE, SPORT_VEHICLE]);
export const VEHICLE_IDS = Object.freeze(VEHICLES.map((v) => v.identity.id));
export const DEFAULT_VEHICLE_ID = 'muscle';
export const DEFAULT_VEHICLE = MUSCLE_VEHICLE;

// Retired research-only presets: reserved so they can never collide with production IDs.
export const RETIRED_RESEARCH_VEHICLE_IDS = Object.freeze(['roadster-a', 'roadster-b', 'roadster-c']);

const VEHICLE_MAP = new Map(VEHICLES.map((v) => [v.identity.id, v]));

// Safe registry lookup: returns the frozen vehicle for a valid production ID, or null otherwise.
export function vehicleById(id) {
  if (typeof id !== 'string') return null;
  return VEHICLE_MAP.get(id) ?? null;
}

export function isValidVehicleId(id) {
  return vehicleById(id) !== null;
}

// Validates structural completeness and numerical ranges of any vehicle definition.
export function validateVehicleDefinition(vehicle) {
  const errors = [];
  if (!vehicle || typeof vehicle !== 'object') return { ok: false, errors: ['vehicle must be an object'] };
  const requiredSections = [
    'identity', 'powertrain', 'chassis', 'steering', 'tyres',
    'drift', 'powerMode', 'spinoutPolicy', 'dimensions', 'render', 'audio',
  ];
  for (const sec of requiredSections) {
    if (!vehicle[sec] || typeof vehicle[sec] !== 'object') errors.push(`missing section: ${sec}`);
  }
  if (errors.length) return { ok: false, errors };

  const {
    identity, powertrain, chassis, steering, tyres,
    drift, powerMode, spinoutPolicy, dimensions, render, audio,
  } = vehicle;

  // Identity
  if (typeof identity.id !== 'string' || !/^[a-z0-9-]+$/.test(identity.id)) {
    errors.push('identity.id must be a stable lowercase slug');
  }
  if (typeof identity.name !== 'string' || !identity.name.trim()) errors.push('identity.name must be non-empty');
  if (typeof identity.shortName !== 'string' || !identity.shortName.trim()) errors.push('identity.shortName must be non-empty');

  // Powertrain
  if (!finiteIn(powertrain.acceleration, 0, 40)) errors.push('invalid powertrain.acceleration');
  if (!finiteIn(powertrain.topSpeed, 15, 80)) errors.push('invalid powertrain.topSpeed');
  if (!finiteIn(powertrain.reverseAcceleration, 0, 20)) errors.push('invalid powertrain.reverseAcceleration');
  if (!finiteIn(powertrain.reverseTopSpeed, 1, 25)) errors.push('invalid powertrain.reverseTopSpeed');
  if (!finiteIn(powertrain.reverseEngageSpeed, 0, 5)) errors.push('invalid powertrain.reverseEngageSpeed');
  if (!finiteIn(powertrain.brakeStrength, 5, 60)) errors.push('invalid powertrain.brakeStrength');
  if (!finiteIn(powertrain.coastDrag, 0, 10, true)) errors.push('invalid powertrain.coastDrag');
  if (!finiteIn(powertrain.throttleRiseRate, 0, 40) || !finiteIn(powertrain.throttleFallRate, 0, 40)) {
    errors.push('invalid powertrain throttle rates');
  }
  if (!finiteIn(powertrain.brakeRiseRate, 0, 40) || !finiteIn(powertrain.brakeFallRate, 0, 40)) {
    errors.push('invalid powertrain brake rates');
  }
  if (powertrain.torqueCurve !== null) {
    const tc = powertrain.torqueCurve;
    if (!tc || typeof tc !== 'object') {
      errors.push('invalid powertrain.torqueCurve');
    } else {
      if (!finiteIn(tc.lowFactor, 0.2, 2) || !finiteIn(tc.peakRatio, 0.05, 1) || !finiteIn(tc.peakBoost, 0.5, 2.5) || !finiteIn(tc.spread, 0.05, 2)) {
        errors.push('invalid powertrain.torqueCurve parameters');
      }
      if (tc.turbo !== undefined && tc.turbo !== null) {
        const tb = tc.turbo;
        if (!finiteIn(tb.spoolRate, 0, 20) || !finiteIn(tb.bleedRate, 0, 20)
          || !finiteIn(tb.boostGain, 0, 0.6, true) || !finiteIn(tb.minSpeedRatio, 0, 0.6, true)
          || !finiteIn(tb.powerOversteerBoost, 0, 0.5, true)) {
          errors.push('invalid turbo configuration');
        }
      }
    }
  }

  // Chassis
  if (!finiteIn(chassis.massKg, 400, 4000)) errors.push('invalid chassis.massKg');
  if (!finiteIn(chassis.frontAxle, 0.5, 3) || !finiteIn(chassis.rearAxle, 0.5, 3)) errors.push('invalid chassis axle distances');
  if (!finiteIn(chassis.yawInertia, 0.3, 5)) errors.push('invalid chassis.yawInertia');
  if (!finiteIn(chassis.yawDamping, 0, 10, true)) errors.push('invalid chassis.yawDamping');
  if (!finiteIn(chassis.lowSpeedFloor, 0.2, 10)) errors.push('invalid chassis.lowSpeedFloor');

  // Steering
  if (!finiteIn(steering.steerResponse, 1, 30) || !finiteIn(steering.steerResponseHighSpeed, 0.5, 20)) {
    errors.push('invalid steering response rates');
  }
  if (!finiteIn(steering.steerReturnBoost, 0.5, 5)) errors.push('invalid steering.steerReturnBoost');
  if (!finiteIn(steering.maxWheelAngle, 0.2, 1.2) || !finiteIn(steering.maxCounterLock, steering.maxWheelAngle, 1.4, true)) {
    errors.push('invalid steering lock limits');
  }
  if (!finiteIn(steering.steerGripMargin, 0.5, 1.5)) errors.push('invalid steering.steerGripMargin');
  if (!finiteIn(steering.counterSteerAuthority, 0, 2, true)) errors.push('invalid steering.counterSteerAuthority');
  if (!finiteIn(steering.casterAssist, 0, 1.5, true)) errors.push('invalid steering.casterAssist');

  // Tyres
  if (!finiteIn(tyres.normalLateralGrip, 8, 35)) errors.push('invalid tyres.normalLateralGrip');
  if (!finiteIn(tyres.frontGripBias, 0.5, 2) || !finiteIn(tyres.rearGripBias, 0.5, 2)) errors.push('invalid tyre grip biases');
  if (!finiteIn(tyres.frontPeakSlip, 0.05, 0.5) || !finiteIn(tyres.rearPeakSlip, 0.05, 0.5)) errors.push('invalid tyre peak slip');
  if (!finiteIn(tyres.frontSlideGrip, 0.3, 1.2) || !finiteIn(tyres.rearSlideGrip, 0.3, 1.2) || !finiteIn(tyres.rearPowerSlideGrip, 0.3, 1.2)) {
    errors.push('invalid tyre slide grips');
  }
  if (!finiteIn(tyres.slideFalloff, 0.05, 3)) errors.push('invalid tyres.slideFalloff');
  if (!finiteIn(tyres.surfaceBlendRate, 0.5, 30)) errors.push('invalid tyres.surfaceBlendRate');
  if (!finiteIn(tyres.offTrackTraction, 0.1, 1) || !finiteIn(tyres.offTrackEngine, 0.1, 1) || !finiteIn(tyres.offTrackDrag, 0, 2, true)) {
    errors.push('invalid off-track tyre parameters');
  }
  if (!finiteIn(tyres.curbTraction, 0.5, 1.2) || !finiteIn(tyres.curbEngine, 0.5, 1.2)) errors.push('invalid curb parameters');

  // Drift & recovery
  if (!finiteIn(drift.handbrakeLateralGrip, 0.05, 0.95) || !finiteIn(drift.handbrakeEngageRate, 0.5, 30) || !finiteIn(drift.driftRecovery, 0.5, 20)) {
    errors.push('invalid drift/handbrake parameters');
  }
  if (!finiteIn(drift.handbrakeDrag, 0, 20, true) || !finiteIn(drift.handbrakeThrustCut, 0, 1, true)) {
    errors.push('invalid handbrake drag/thrust parameters');
  }
  if (!finiteIn(drift.powerOversteer, 0, 1, true) || !finiteIn(drift.brakeRearGripLoss, 0, 0.9, true)) {
    errors.push('invalid powerOversteer/brakeRearGripLoss');
  }
  if (!finiteIn(drift.stabilityOnset, 0.1, 1.5) || !finiteIn(drift.stabilityAssist, 0, 20, true) || !finiteIn(drift.stabilityHandbrakeScale, 0, 1, true)) {
    errors.push('invalid stability assist parameters');
  }
  if (drift.weightTransfer !== null) {
    const wt = drift.weightTransfer;
    if (!wt || typeof wt !== 'object'
      || !finiteIn(wt.liftRearGripLoss, 0, 0.6, true) || !finiteIn(wt.liftFrontGripGain, 0, 0.5, true)
      || !finiteIn(wt.flickTransferGain, 0, 0.6, true) || !finiteIn(wt.flickYawBoost, 0, 2, true)
      || !finiteIn(wt.entrySlipFadeStart, 0, 1, true) || !finiteIn(wt.entrySlipFadeEnd, wt.entrySlipFadeStart, 1.5)
      || !finiteIn(wt.decayRate, 0.1, 20)) {
      errors.push('invalid drift.weightTransfer parameters');
    }
  }

  // Power mode
  if (powerMode.tractionModel !== 'budget'
    || !finiteIn(powerMode.driveGripRatio, 0.5, 3) || !finiteIn(powerMode.driveCorneringCost, 0.5, 3)
    || !finiteIn(powerMode.wheelspinRise, 0.5, 20) || !finiteIn(powerMode.wheelspinFall, 0.5, 20)
    || !finiteIn(powerMode.wheelspinGripLoss, 0, 0.95, true) || !finiteIn(powerMode.wheelspinThrustLoss, 0, 0.95, true)
    || !finiteIn(powerMode.wheelspinFadeFrom, 5, 50) || !finiteIn(powerMode.wheelspinFadeTo, powerMode.wheelspinFadeFrom, 60)) {
    errors.push('invalid powerMode budget configuration');
  }

  // Spinout policy per mode
  for (const modeId of ['classic', 'revised']) {
    const check = validateSpinoutPolicy(spinoutPolicy[modeId] ?? null);
    if (!check.ok) errors.push(...check.errors.map((e) => `spinoutPolicy.${modeId}: ${e}`));
  }

  // Dimensions & collision geometry
  if (!finiteIn(dimensions.length, 2, 8) || !finiteIn(dimensions.width, 1, 4)
    || Math.abs(dimensions.halfLength * 2 - dimensions.length) >= 1e-6
    || Math.abs(dimensions.halfWidth * 2 - dimensions.width) >= 1e-6) {
    errors.push('invalid dimensions half-extents');
  }
  if (!COLLISION_MODELS.includes(dimensions.collisionModel)) {
    errors.push(`unsupported collisionModel: ${dimensions.collisionModel}`);
  }
  if (!finiteIn(dimensions.carRadius, 0.5, 5) || !finiteIn(dimensions.boundingRadius, 0.5, 6)) {
    errors.push('invalid dimensions radii');
  }
  if (dimensions.collisionModel === 'capsule') {
    const capsuleLength = 2 * (dimensions.capsuleHalfSpine + dimensions.capsuleRadius);
    if (dimensions.capsuleHalfSpine < 0 || Math.abs(capsuleLength - dimensions.length) > 0.05
      || Math.abs(dimensions.capsuleRadius - dimensions.halfWidth) > 0.05) {
      errors.push('capsule collision dimensions must match vehicle length and width');
    }
  }

  // Rendering
  if (!finiteIn(render.drawScale, 0.5, 3) || !finiteIn(render.frontAxle, 0.5, 3) || !finiteIn(render.rearAxle, 0.5, 3)
    || !finiteIn(render.frontTrack, 0.4, 2) || !finiteIn(render.rearTrack, 0.4, 2) || !finiteIn(render.skidWidth, 0.1, 1.5)) {
    errors.push('invalid render geometry');
  }
  if (!RENDER_STYLES.includes(render.style)) errors.push(`unsupported render.style: ${render.style}`);
  if (!EXHAUST_LAYOUTS.includes(render.exhaustLayout)) errors.push(`unsupported render.exhaustLayout: ${render.exhaustLayout}`);
  if (!finiteIn(render.bodyRollGain, 0, 0.5, true) || !finiteIn(render.bodyPitchGain, 0, 0.5, true)) {
    errors.push('invalid render body motion gains');
  }
  if (!render.palette || typeof render.palette !== 'object' || !render.ghostPalette || typeof render.ghostPalette !== 'object') {
    errors.push('missing render palette');
  }

  // Engine audio metadata
  if (!PRODUCTION_AUDIO_PROFILES.includes(audio.defaultProfile)) {
    errors.push(`unsupported audio.defaultProfile: ${audio.defaultProfile}`);
  }
  if (!finiteIn(audio.redlineRpm, 4000, 12000) || !(Number.isInteger(audio.gears) && audio.gears >= 3 && audio.gears <= 8)) {
    errors.push('invalid audio redline/gears');
  }

  return { ok: errors.length === 0, errors };
}

// Fail fast if any shipped production vehicle violates schema or range invariants.
for (const vehicle of VEHICLES) {
  const check = validateVehicleDefinition(vehicle);
  if (!check.ok) {
    throw new Error(`Invalid production vehicle definition (${vehicle?.identity?.id}): ${check.errors.join('; ')}`);
  }
}

// Resolves a vehicle argument for session APIs:
//   - undefined / null -> DEFAULT_VEHICLE (Muscle) for backward compatibility
//   - valid vehicle ID string -> registered frozen vehicle
//   - valid vehicle definition object -> validated vehicle
//   - unknown ID or invalid object -> throws RangeError (fail-safe; never silently drives wrong car)
export function resolveVehicle(vehicleOrId) {
  if (vehicleOrId === undefined || vehicleOrId === null) return DEFAULT_VEHICLE;
  if (typeof vehicleOrId === 'string') {
    const found = vehicleById(vehicleOrId);
    if (!found) throw new RangeError(`Unknown vehicle identifier: ${vehicleOrId}`);
    return found;
  }
  if (VEHICLES.includes(vehicleOrId)) return vehicleOrId;
  const check = validateVehicleDefinition(vehicleOrId);
  if (!check.ok) throw new RangeError(`Invalid vehicle definition: ${check.errors.join('; ')}`);
  return vehicleOrId;
}

// Cache resolved tuning objects so WeakMap caches (such as ghost rulesIdentity) hit reliably.
const resolvedCache = new Map();

// Build the flat frozen physics tuning object consumed by stepVehicleCar().
// For Muscle, returns the exact frozen TUNING / REVISED object references from src/tuning.js
// and src/handling.js so identity checks and floating-point execution match v0.10.0 verbatim.
export function resolveVehicleTuning(vehicleOrId, handlingId = 'classic') {
  const v = resolveVehicle(vehicleOrId);
  if (!handlingById(handlingId)) {
    throw new RangeError(`Unknown handling mode identifier: ${handlingId}`);
  }
  const modeId = handlingId === 'revised' ? 'revised' : 'classic';
  if (v.identity.id === 'muscle') {
    return modeId === 'revised' ? POWER_TUNING : CLASSIC_TUNING;
  }
  const key = `${v.identity.id}:${modeId}`;
  if (resolvedCache.has(key)) return resolvedCache.get(key);
  const base = {
    ...TUNING,
    ...v.powertrain,
    ...v.chassis,
    ...v.steering,
    ...v.tyres,
    ...v.drift,
    carRadius: v.dimensions.carRadius,
    vehicleId: v.identity.id,
  };
  const resolved = deepFreeze(modeId === 'revised' ? { ...base, ...v.powerMode } : base);
  resolvedCache.set(key, resolved);
  return resolved;
}
