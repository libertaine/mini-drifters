// Production shared A3-derived FM inline-4 engine audio synthesis for Mini Drifters v0.11.0 (R2B).
//
// Preserves Muscle's published Coyote V8 recordings (src/coyote.js, src/coyote-model.js,
// AUDIO_TUNING) completely unmodified. Powers the three owner-accepted inline-4 voices using
// zero external audio assets (pure Web Audio synthesis):
//   - i4-roadster : Smooth 7,700 RPM naturally aspirated 5-speed roadster voice
//   - i4-street   : Raw 8,400 RPM twin-cam 16V ITB NA voice + overrun exhaust burble
//   - i4-sport    : Muscular 7,400 RPM turbocharged I4 + restrained spool & cooldown-gated BOV
//
// Research-only experiments (A1 harmonic, A2 CC0 hybrid, R0 comparison preset) are excluded.
// Strict isolation: imports only audio-voices.js and audio-telemetry.js — never simulation.
import { smooth } from './audio-voices.js';
import { AUDIO_TUNING } from './audio-telemetry.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const clamp01 = (v) => clamp(Number.isFinite(v) ? v : 0, 0, 1);
const smoothstep = (lo, hi, v) => {
  const x = clamp01((v - lo) / (hi - lo));
  return x * x * (3 - 2 * x);
};

export const VEHICLE_AUDIO_PROFILES = Object.freeze({
  coyote: Object.freeze({
    id: 'coyote',
    name: 'Coyote V8',
    label: 'Engine: Coyote Hybrid (recorded)',
  }),
  'i4-roadster': Object.freeze({
    id: 'i4-roadster',
    name: 'Roadster Smooth NA I4',
    label: 'Engine: Roadster Smooth NA I4 (synthesized)',
  }),
  'i4-street': Object.freeze({
    id: 'i4-street',
    name: 'Street Raw 16V ITB I4',
    label: 'Engine: Street Raw 16V ITB I4 (synthesized)',
  }),
  'i4-sport': Object.freeze({
    id: 'i4-sport',
    name: 'Sport Turbo I4',
    label: 'Engine: Sport Turbo I4 (synthesized)',
  }),
});

const DEFAULT_PROFILE_FOR_VEHICLE = Object.freeze({
  muscle: 'coyote',
  roadster: 'i4-roadster',
  street: 'i4-street',
  sport: 'i4-sport',
});

export function vehicleDefaultAudioProfile(vehicleId = 'muscle') {
  return DEFAULT_PROFILE_FOR_VEHICLE[vehicleId] ?? 'coyote';
}

// --- Per-Vehicle 5-Speed Audio Telemetry & Gearbox Profiles (Frozen Accepted R1 Numbers) ------

const I4_BASE_AUDIO_TUNING = Object.freeze({
  ...AUDIO_TUNING,
  idleRpm: 920,
  maxRpm: 7800,
  referenceSpeed: 38.5,
  coastRpmAtReference: 5600,
  speedCurve: 0.90,
  launchFlare: 2450,
  topSpeedFlare: 1150,
  spinFlare: 1650,
  spinSlipOnset: 8,
  spinSlipFull: 30,
  wheelspinOnset: 0.22,
  wheelspinFull: 0.75,
  wheelspinFlare: 1150,
  wheelspinRiseTime: 0.055,
  wheelspinFallTime: 0.26,
  drivingMaxRpm: 7550,
  reverseSpeed: 9,
  reverseSpeedRpm: 1650,
  reverseThrottleRpm: 820,
  rpmRiseTime: 0.08,
  rpmFallTime: 0.25,
  rpmRiseLimit: 7400,
  rpmFallLimit: 4400,
  loadRiseTime: 0.045,
  loadFallTime: 0.16,
  gears: Object.freeze({
    ...AUDIO_TUNING.gears,
    topSpeeds: Object.freeze([10.2, 16.4, 22.8, 30.2, 38.5]),
    roadRpmAtTop: 6550,
    throttleRpm: 620,
    downshiftShare: 0.72,
    minShiftInterval: 0.52,
    stoppedSpeed: 1,
    shiftTime: 0.17,
    shiftFallTime: 0.048,
    shiftFallLimit: 18500,
    shiftRiseTime: 0.12,
    shiftLoadDip: 0.30,
    shiftGlide: 0.04,
    slideBlendOnset: 0.05,
    slideBlendFull: 0.42,
    slideHoldSlip: 12,
    slideHoldTime: 0.32,
  }),
});

// Roadster: smooth, linear 5-speed 7,700 RPM close-ratio NA gearbox tuned to 36.2 m/s top speed.
export const ROADSTER_AUDIO_TUNING = Object.freeze({
  ...I4_BASE_AUDIO_TUNING,
  idleRpm: 900,
  maxRpm: 7700,
  referenceSpeed: 36.4,
  coastRpmAtReference: 5400,
  launchFlare: 2300,
  spinFlare: 1500,
  wheelspinFlare: 950,
  drivingMaxRpm: 7450,
  rpmRiseTime: 0.085,
  rpmFallTime: 0.26,
  rpmRiseLimit: 7200,
  rpmFallLimit: 4200,
  gears: Object.freeze({
    ...I4_BASE_AUDIO_TUNING.gears,
    topSpeeds: Object.freeze([9.6, 15.2, 21.0, 28.0, 36.4]),
    roadRpmAtTop: 6500,
    throttleRpm: 580,
    shiftTime: 0.17,
  }),
});

// Street: zingy, high-revving 8,400 RPM light-flywheel twin-cam gearbox tuned to 38.4 m/s.
export const STREET_AUDIO_TUNING = Object.freeze({
  ...I4_BASE_AUDIO_TUNING,
  idleRpm: 980,
  maxRpm: 8400,
  referenceSpeed: 38.6,
  coastRpmAtReference: 6150,
  launchFlare: 2800,
  topSpeedFlare: 1250,
  spinFlare: 1900,
  wheelspinFlare: 1300,
  drivingMaxRpm: 8150,
  rpmRiseTime: 0.062,
  rpmFallTime: 0.21,
  rpmRiseLimit: 8800,
  rpmFallLimit: 5200,
  loadRiseTime: 0.036,
  loadFallTime: 0.14,
  gears: Object.freeze({
    ...I4_BASE_AUDIO_TUNING.gears,
    topSpeeds: Object.freeze([10.0, 16.0, 22.4, 29.8, 38.6]),
    roadRpmAtTop: 7200,
    throttleRpm: 680,
    downshiftShare: 0.74,
    minShiftInterval: 0.46,
    shiftTime: 0.145,
    shiftFallTime: 0.042,
    shiftFallLimit: 21000,
    shiftLoadDip: 0.34,
  }),
});

// Sport: muscular, slightly taller 7,400 RPM turbocharged 2.0L coupe gearbox tuned to 40.5 m/s.
export const SPORT_AUDIO_TUNING = Object.freeze({
  ...I4_BASE_AUDIO_TUNING,
  idleRpm: 880,
  maxRpm: 7400,
  referenceSpeed: 40.8,
  coastRpmAtReference: 5250,
  launchFlare: 2350,
  topSpeedFlare: 1100,
  spinFlare: 1650,
  wheelspinFlare: 1250,
  drivingMaxRpm: 7150,
  rpmRiseTime: 0.074,
  rpmFallTime: 0.26,
  rpmRiseLimit: 7200,
  rpmFallLimit: 4300,
  loadRiseTime: 0.042,
  loadFallTime: 0.17,
  gears: Object.freeze({
    ...I4_BASE_AUDIO_TUNING.gears,
    topSpeeds: Object.freeze([11.0, 17.8, 24.8, 32.8, 40.8]),
    roadRpmAtTop: 6200,
    throttleRpm: 620,
    downshiftShare: 0.70,
    minShiftInterval: 0.54,
    shiftTime: 0.18,
    shiftLoadDip: 0.28,
  }),
});

export function telemetryTuningForVehicle(vehicleId = 'muscle') {
  if (vehicleId === 'roadster') return ROADSTER_AUDIO_TUNING;
  if (vehicleId === 'street') return STREET_AUDIO_TUNING;
  if (vehicleId === 'sport') return SPORT_AUDIO_TUNING;
  return AUDIO_TUNING;
}

// --- Shared Data-Driven A3 FM I4 Voice Specifications (Accepted R1 Frozen) --------------------
export const FM_I4_SPECS = Object.freeze({
  'i4-roadster': Object.freeze({
    idleRpm: 900, redlineRpm: 7500, maxRpm: 7700,
    outputTrim: 0.96,
    comfortHz: 3000, comfortDb: -6.2,
    fmBase: 0.34, fmLoad: 1.12, fmRpm: 0.48, fmDecel: 0.26, fmBoost: 0,
    subModBase: 0.10, subModLoad: 0.13, subModDecel: 0.12,
    camStart: 0.42, camEnd: 0.96, camModBase: 0.24, camModLoad: 0.56, camGainBase: 0.04, camGainMax: 0.15,
    coreBase: 0.25, coreRpm: 0.09, coreLoad: 0.11,
    f1Hz: [215, 70], f1Q: 1.45, f1Gain: [0.34, 0.14, 0.10],
    f2Hz: [640, 270, 110], f2Q: 1.35, f2Gain: [0.30, 0.21],
    f3Hz: [1460, 640, 220], f3Q: 1.30, f3Gain: [0.08, 0.18],
    dryLp: [520, 1750, 1100], dryGain: [0.25, 0.09],
    intakeHz: [820, 1850, 180], intakeQ: 0.80, intakeGain: [0.005, 0.032, 0.040],
    decelHz: [265, 170], decelQ: 2.1, decelGain: [0.036, 0.042],
    burble: null,
    turbo: null,
  }),
  'i4-street': Object.freeze({
    idleRpm: 980, redlineRpm: 8200, maxRpm: 8400,
    outputTrim: 0.92,
    comfortHz: 3350, comfortDb: -5.5,
    fmBase: 0.56, fmLoad: 1.62, fmRpm: 0.64, fmDecel: 0.42, fmBoost: 0,
    subModBase: 0.20, subModLoad: 0.24, subModDecel: 0.22,
    camStart: 0.34, camEnd: 0.90, camModBase: 0.38, camModLoad: 0.88, camGainBase: 0.05, camGainMax: 0.22,
    coreBase: 0.24, coreRpm: 0.11, coreLoad: 0.13,
    f1Hz: [185, 65], f1Q: 1.75, f1Gain: [0.32, 0.16, 0.16],
    f2Hz: [700, 310, 175], f2Q: 1.85, f2Gain: [0.30, 0.28],
    f3Hz: [1420, 740, 340], f3Q: 1.60, f3Gain: [0.12, 0.26],
    dryLp: [500, 1900, 1380], dryGain: [0.20, 0.10],
    intakeHz: [940, 1820, 360], intakeQ: 1.15, intakeGain: [0.008, 0.068, 0.064],
    decelHz: [255, 200], decelQ: 2.6, decelGain: [0.058, 0.066],
    burble: Object.freeze({ hzBase: 17, hzRpm: 11, depthBase: 0.024, depthRpm: 0.032 }),
    turbo: null,
  }),
  'i4-sport': Object.freeze({
    idleRpm: 880, redlineRpm: 7200, maxRpm: 7400,
    outputTrim: 0.95,
    comfortHz: 3100, comfortDb: -5.8,
    fmBase: 0.44, fmLoad: 1.38, fmRpm: 0.48, fmDecel: 0.34, fmBoost: 0.48,
    subModBase: 0.17, subModLoad: 0.20, subModDecel: 0.16,
    camStart: 0.42, camEnd: 0.95, camModBase: 0.26, camModLoad: 0.65, camGainBase: 0.035, camGainMax: 0.14,
    coreBase: 0.26, coreRpm: 0.09, coreLoad: 0.12,
    f1Hz: [165, 58], f1Q: 1.70, f1Gain: [0.43, 0.18, 0.14],
    f2Hz: [495, 210, 135], f2Q: 1.55, f2Gain: [0.31, 0.24],
    f3Hz: [1180, 520, 260], f3Q: 1.35, f3Gain: [0.08, 0.18],
    dryLp: [420, 1450, 1120], dryGain: [0.24, 0.10],
    intakeHz: [760, 1550, 260], intakeQ: 0.90, intakeGain: [0.005, 0.032, 0.044],
    decelHz: [205, 145], decelQ: 2.3, decelGain: [0.048, 0.052],
    burble: null,
    turbo: Object.freeze({
      whineHzBase: 1820,
      whineHzSpan: 1580,
      whineGainMax: 0.022,  // restrained (~-20 dB below core)
      airHzBase: 1750,
      airHzSpan: 1450,
      airGainMax: 0.024,
      bovHz: 1320,
      bovQ: 2.6,
      bovFlutterHz: 14,
      bovGainMax: 0.055,    // cooldown-gated turbo lift exhale
    }),
  }),
});

export const BOV_COOLDOWN_SECONDS = 0.70;

function graph() {
  const nodes = [];
  const sources = [];
  return {
    node(n) { nodes.push(n); return n; },
    source(n) { nodes.push(n); sources.push(n); return n; },
    stop() {
      for (const source of sources) { try { source.stop(); } catch { /* already stopped */ } }
      for (const node of nodes) { try { node.disconnect(); } catch { /* already disconnected */ } }
    },
    start() { for (const source of sources) source.start(); },
    get count() { return sources.length; },
  };
}

function createNoiseBuffer(ctx) {
  const buffer = ctx.createBuffer(1, Math.max(1024, Math.floor(ctx.sampleRate * 2)), ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  let seed = 0x2c7e91;
  for (let i = 0; i < samples.length; i += 1) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    samples[i] = (((seed >>> 0) / 4294967296) * 2 - 1) * 0.6;
  }
  return buffer;
}

// Pure parameter mapper for all production A3-derived FM inline-4 personalities.
export function mapFmI4({ rpm, throttle, decel = 0, boost = 0, bov = 0 }, specOrId = 'i4-roadster') {
  const spec = typeof specOrId === 'string' ? (FM_I4_SPECS[specOrId] ?? FM_I4_SPECS['i4-roadster']) : specOrId;
  const r = clamp(rpm, 750, spec.maxRpm);
  const frac = clamp01((r - spec.idleRpm) / Math.max(1, spec.redlineRpm - spec.idleRpm));
  const load = clamp01(throttle);
  const d = clamp01(decel);
  const b = clamp01(boost);
  const bovEnv = clamp01(bov);
  const firingHz = r / 30; // 4-stroke inline-4 fires twice per revolution

  const fmIndex = spec.fmBase + spec.fmLoad * load + spec.fmRpm * frac + spec.fmDecel * d + (spec.fmBoost ?? 0) * b;
  const camBloom = smoothstep(spec.camStart, spec.camEnd, frac);

  return {
    firingHz,
    rpmFraction: frac,
    load,
    decel: d,
    boost: b,
    bov: bovEnv,
    outputTrim: spec.outputTrim,
    modDepthHz: firingHz * fmIndex,
    subModDepthHz: firingHz * (spec.subModBase + spec.subModLoad * load + spec.subModDecel * d),
    camCarrierHz: firingHz * 2,
    camModDepthHz: firingHz * 2 * (spec.camModBase + spec.camModLoad * load),
    coreGain: spec.coreBase + spec.coreRpm * frac + spec.coreLoad * load + (spec.turbo ? 0.04 * b : 0),
    camGain: spec.camGainBase + spec.camGainMax * camBloom * (0.40 + 0.60 * load),
    formant1Hz: spec.f1Hz[0] + spec.f1Hz[1] * frac,
    formant1Gain: spec.f1Gain[0] + spec.f1Gain[1] * load + spec.f1Gain[2] * d + (spec.turbo ? 0.06 * b : 0),
    formant2Hz: spec.f2Hz[0] + spec.f2Hz[1] * frac + spec.f2Hz[2] * load,
    formant2Gain: spec.f2Gain[0] + spec.f2Gain[1] * load,
    formant3Hz: spec.f3Hz[0] + spec.f3Hz[1] * frac + spec.f3Hz[2] * load,
    formant3Gain: spec.f3Gain[0] + spec.f3Gain[1] * load * (0.4 + 0.6 * frac),
    dryLowpassHz: spec.dryLp[0] + spec.dryLp[1] * frac + spec.dryLp[2] * load,
    dryGain: spec.dryGain[0] + spec.dryGain[1] * load,
    intakeHz: spec.intakeHz[0] + spec.intakeHz[1] * frac + (spec.intakeHz[2] ?? 0) * load,
    intakeGain: spec.intakeGain[0] + load * (spec.intakeGain[1] + spec.intakeGain[2] * frac),
    decelHz: spec.decelHz[0] + spec.decelHz[1] * frac,
    decelGain: d * (spec.decelGain[0] + spec.decelGain[1] * frac),
    burbleHz: spec.burble ? spec.burble.hzBase + spec.burble.hzRpm * frac : 18,
    burbleDepth: spec.burble ? d * (spec.burble.depthBase + spec.burble.depthRpm * frac) : 0,
    turboWhineHz: spec.turbo ? spec.turbo.whineHzBase + spec.turbo.whineHzSpan * b : 1850,
    turboWhineGain: spec.turbo ? spec.turbo.whineGainMax * smoothstep(0.18, 0.95, b) * (0.45 + 0.55 * load) : 0,
    turboAirHz: spec.turbo ? spec.turbo.airHzBase + spec.turbo.airHzSpan * b : 1800,
    turboAirGain: spec.turbo ? spec.turbo.airGainMax * smoothstep(0.15, 0.90, b) * (0.40 + 0.60 * load) : 0,
    bovGain: spec.turbo ? spec.turbo.bovGainMax * bovEnv : 0,
  };
}

export const mapI4Roadster = (values) => mapFmI4(values, 'i4-roadster');
export const mapI4Street = (values) => mapFmI4(values, 'i4-street');
export const mapI4Sport = (values) => mapFmI4(values, 'i4-sport');

// Shared Web Audio voice builder for Roadster, Street, and Sport.
export function createFmI4Voice(ctx, engineBus, specOrId = 'i4-roadster') {
  const spec = typeof specOrId === 'string' ? (FM_I4_SPECS[specOrId] ?? FM_I4_SPECS['i4-roadster']) : specOrId;
  const g = graph();
  const trim = g.node(ctx.createGain());
  trim.gain.value = spec.outputTrim ?? 1;
  trim.connect(engineBus);

  const comfort = g.node(ctx.createBiquadFilter());
  comfort.type = 'highshelf';
  comfort.frequency.value = spec.comfortHz ?? 3200;
  comfort.gain.value = spec.comfortDb ?? -5.5;
  comfort.connect(trim);

  const bus = g.node(ctx.createGain());
  bus.gain.value = 1;

  // Core FM combustion pulse pair
  const carrier = g.source(ctx.createOscillator());
  carrier.type = 'sine';
  const mod = g.source(ctx.createOscillator());
  mod.type = 'sine';
  const modDepth = g.node(ctx.createGain());
  modDepth.gain.value = 0;
  mod.connect(modDepth).connect(carrier.frequency);

  const subMod = g.source(ctx.createOscillator());
  subMod.type = 'triangle';
  const subModDepth = g.node(ctx.createGain());
  subModDepth.gain.value = 0;
  subMod.connect(subModDepth).connect(carrier.frequency);

  const coreGain = g.node(ctx.createGain());
  coreGain.gain.value = 0;
  carrier.connect(coreGain).connect(bus);

  // Upper twin-cam FM pair @ 2*f2
  const camCarrier = g.source(ctx.createOscillator());
  camCarrier.type = 'sine';
  const camMod = g.source(ctx.createOscillator());
  camMod.type = 'sine';
  const camModDepth = g.node(ctx.createGain());
  camModDepth.gain.value = 0;
  camMod.connect(camModDepth).connect(camCarrier.frequency);
  const camGain = g.node(ctx.createGain());
  camGain.gain.value = 0;
  camCarrier.connect(camGain).connect(bus);

  // 3-band parallel exhaust header formant resonator bank + warm dry path
  const makeFormant = (Q) => {
    const bp = g.node(ctx.createBiquadFilter());
    bp.type = 'bandpass';
    bp.Q.value = Q;
    const gain = g.node(ctx.createGain());
    gain.gain.value = 0;
    bus.connect(bp).connect(gain).connect(comfort);
    return { bp, gain };
  };
  const f1 = makeFormant(spec.f1Q);
  const f2 = makeFormant(spec.f2Q);
  const f3 = makeFormant(spec.f3Q);

  const dryLp = g.node(ctx.createBiquadFilter());
  dryLp.type = 'lowpass';
  dryLp.Q.value = 0.7;
  const dryGain = g.node(ctx.createGain());
  dryGain.gain.value = 0;
  bus.connect(dryLp).connect(dryGain).connect(comfort);

  // Shared noise loop for open-airbox / ITB intake (and optional Sport turbo air/BOV)
  const noiseBuf = createNoiseBuffer(ctx);
  const hiss = g.source(ctx.createBufferSource());
  hiss.buffer = noiseBuf;
  hiss.loop = true;
  const intakeBp = g.node(ctx.createBiquadFilter());
  intakeBp.type = 'bandpass';
  intakeBp.Q.value = spec.intakeQ ?? 0.85;
  const intakeGain = g.node(ctx.createGain());
  intakeGain.gain.value = 0;
  hiss.connect(intakeBp).connect(intakeGain).connect(comfort);

  // Off-throttle vacuum decel resonance
  const decelBp = g.node(ctx.createBiquadFilter());
  decelBp.type = 'bandpass';
  decelBp.Q.value = spec.decelQ ?? 2.4;
  const decelGain = g.node(ctx.createGain());
  decelGain.gain.value = 0;
  bus.connect(decelBp).connect(decelGain).connect(comfort);

  // Optional Street overrun exhaust burble modulation
  let burbleOsc = null;
  let burbleDepth = null;
  if (spec.burble) {
    burbleOsc = g.source(ctx.createOscillator());
    burbleOsc.type = 'sine';
    burbleOsc.frequency.value = spec.burble.hzBase;
    burbleDepth = g.node(ctx.createGain());
    burbleDepth.gain.value = 0;
    burbleOsc.connect(burbleDepth).connect(decelGain.gain);
  }

  // Optional Sport restrained turbo spool + lift-off BOV flutter
  let turboWhine = null;
  let turboWhineGain = null;
  let turboAirBp = null;
  let turboAirGain = null;
  let bovBp = null;
  let bovGain = null;
  let bovFlutter = null;
  let bovFlutterDepth = null;
  if (spec.turbo) {
    turboWhine = g.source(ctx.createOscillator());
    turboWhine.type = 'sine';
    turboWhine.frequency.value = spec.turbo.whineHzBase;
    turboWhineGain = g.node(ctx.createGain());
    turboWhineGain.gain.value = 0;
    turboWhine.connect(turboWhineGain).connect(comfort);

    turboAirBp = g.node(ctx.createBiquadFilter());
    turboAirBp.type = 'bandpass';
    turboAirBp.Q.value = 2.0;
    turboAirBp.frequency.value = spec.turbo.airHzBase;
    turboAirGain = g.node(ctx.createGain());
    turboAirGain.gain.value = 0;
    hiss.connect(turboAirBp).connect(turboAirGain).connect(comfort);

    bovBp = g.node(ctx.createBiquadFilter());
    bovBp.type = 'bandpass';
    bovBp.frequency.value = spec.turbo.bovHz;
    bovBp.Q.value = spec.turbo.bovQ;
    bovGain = g.node(ctx.createGain());
    bovGain.gain.value = 0;
    hiss.connect(bovBp).connect(bovGain).connect(comfort);

    bovFlutter = g.source(ctx.createOscillator());
    bovFlutter.type = 'sine';
    bovFlutter.frequency.value = spec.turbo.bovFlutterHz;
    bovFlutterDepth = g.node(ctx.createGain());
    bovFlutterDepth.gain.value = 0;
    bovFlutter.connect(bovFlutterDepth).connect(bovGain.gain);
  }

  g.start();
  return {
    stop: () => g.stop(),
    sourceCount: g.count,
    update(p) {
      const glide = p.pitchGlide ?? 0.11;
      smooth(carrier.frequency, p.firingHz, ctx, glide);
      smooth(mod.frequency, p.firingHz, ctx, glide);
      smooth(subMod.frequency, p.firingHz * 0.5, ctx, glide);
      smooth(modDepth.gain, p.modDepthHz, ctx, 0.08);
      smooth(subModDepth.gain, p.subModDepthHz, ctx, 0.08);
      smooth(coreGain.gain, p.coreGain, ctx, 0.08);
      smooth(camCarrier.frequency, p.camCarrierHz, ctx, glide);
      smooth(camMod.frequency, p.camCarrierHz, ctx, glide);
      smooth(camModDepth.gain, p.camModDepthHz, ctx, 0.08);
      smooth(camGain.gain, p.camGain, ctx, 0.08);
      smooth(f1.bp.frequency, p.formant1Hz, ctx, 0.10);
      smooth(f1.gain.gain, p.formant1Gain, ctx, 0.08);
      smooth(f2.bp.frequency, p.formant2Hz, ctx, 0.10);
      smooth(f2.gain.gain, p.formant2Gain, ctx, 0.08);
      smooth(f3.bp.frequency, p.formant3Hz, ctx, 0.10);
      smooth(f3.gain.gain, p.formant3Gain, ctx, 0.08);
      smooth(dryLp.frequency, p.dryLowpassHz, ctx, 0.09);
      smooth(dryGain.gain, p.dryGain, ctx, 0.08);
      smooth(intakeBp.frequency, p.intakeHz, ctx, 0.09);
      smooth(intakeGain.gain, p.intakeGain, ctx, 0.08);
      smooth(decelBp.frequency, p.decelHz, ctx, 0.10);
      smooth(decelGain.gain, p.decelGain, ctx, 0.08);
      if (burbleOsc && burbleDepth) {
        smooth(burbleOsc.frequency, p.burbleHz, ctx, 0.10);
        smooth(burbleDepth.gain, p.burbleDepth, ctx, 0.09);
      }
      if (turboWhine && turboWhineGain && turboAirBp && turboAirGain && bovGain && bovFlutterDepth) {
        smooth(turboWhine.frequency, p.turboWhineHz, ctx, 0.12);
        smooth(turboWhineGain.gain, p.turboWhineGain, ctx, 0.10);
        smooth(turboAirBp.frequency, p.turboAirHz, ctx, 0.12);
        smooth(turboAirGain.gain, p.turboAirGain, ctx, 0.10);
        smooth(bovGain.gain, p.bovGain, ctx, 0.03);
        smooth(bovFlutterDepth.gain, p.bovGain * 0.45, ctx, 0.03);
      }
    },
  };
}
