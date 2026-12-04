// Production Garage UI & live paddock turntable preview for Mini Drifters v0.11.0 (R2C).
//
// Pure presentation module: reads frozen vehicle metadata from vehicles.js and shares the
// exact production car silhouettes in vehicle-render.js (zero duplicated vehicle art, zero
// simulation writes, zero browser storage access).
import { VEHICLES, MUSCLE_VEHICLE, vehicleById } from './vehicles.js';
import { HANDLING_MODES, handlingById } from './handling.js';
import { isPersistenceEnabledForVehicle, isTourUnlockedForVehicle } from './session-config.js';
import { drawVehicleBody } from './vehicle-render.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const ENGINE_METADATA = Object.freeze({
  muscle: Object.freeze({
    shortBadge: 'V8',
    engineBadge: 'Coyote V8 · 4-Speed',
    character: 'Heavy rear-drive torque with deep V8 punch and broad drift stability.',
  }),
  roadster: Object.freeze({
    shortBadge: 'NA I4',
    engineBadge: '7,700 RPM NA I4 · 5-Speed',
    character: 'Featherweight open-top balance that rotates cleanly on momentum and lift.',
  }),
  street: Object.freeze({
    shortBadge: '16V ITB',
    engineBadge: '8,400 RPM 16V ITB · 5-Speed',
    character: 'Crisp twin-cam throttle snap with lively Scandinavian-flick transitions.',
  }),
  sport: Object.freeze({
    shortBadge: 'Turbo I4',
    engineBadge: '7,400 RPM Turbo I4 · 5-Speed',
    character: 'Boosted mid-range surge built for fast, committed high-angle slides.',
  }),
});

// Deterministic arcade comparison bars (0..100) derived from frozen registry traits.
export function vehicleRatings(vehicle, handlingId = 'classic') {
  const v = vehicle ?? MUSCLE_VEHICLE;
  const isPower = handlingId === 'revised';
  const turboGain = v.powertrain.torqueCurve?.turbo?.boostGain ?? 0;
  const effectiveAccel = v.powertrain.acceleration * (1 + turboGain);
  const power = Math.round(clamp(((effectiveAccel - 5.2) / 6.6) * 100, 38, 96));
  const speed = Math.round(clamp(((v.powertrain.topSpeed - 28.0) / 14.6) * 100, 42, 96));
  const massTerm = (1820 - v.chassis.massKg) / 960;
  const inertiaTerm = (1.65 - v.chassis.yawInertia) / 0.88;
  const steerTerm = (v.steering.steerResponse - 5.5) / 5.4;
  const agility = Math.round(clamp((massTerm * 0.42 + inertiaTerm * 0.34 + steerTerm * 0.24) * 100, 38, 96));
  const edgeRaw = (v.drift.powerOversteer / 0.42) * 0.62
    + (turboGain > 0 ? 0.18 : v.drift.weightTransfer ? 0.08 : 0.06)
    + (isPower ? 0.14 : 0.04);
  const driftEdge = Math.round(clamp(edgeRaw * 100, 40, 96));
  return Object.freeze({ power, speed, agility, driftEdge });
}

// Structured display copy for the selected vehicle & handling pair.
export function vehicleShowcaseMeta(vehicle, handlingId = 'classic') {
  const v = vehicle ?? MUSCLE_VEHICLE;
  const id = v.identity.id;
  const mode = handlingById(handlingId) ?? HANDLING_MODES[0];
  const engine = ENGINE_METADATA[id] ?? ENGINE_METADATA.muscle;
  const s2Active = id === 'sport' && mode.id === 'revised';
  const protectedData = !isPersistenceEnabledForVehicle(id);
  const tourLocked = !isTourUnlockedForVehicle(id);
  const footprint = `${v.dimensions.length.toFixed(2)} m × ${v.dimensions.width.toFixed(2)} m · ${v.chassis.massKg.toLocaleString('en-US')} kg`;
  const handlingNote = s2Active
    ? 'Power handling · Extended tight-corner recovery active.'
    : mode.summary;
  const statusNote = id === 'muscle'
    ? 'Original baseline. Full records, reference ghosts, medals, Tutorial & Circuit Tour enabled.'
    : tourLocked
      ? 'Independent records & reference ghosts enabled. Circuit Tour & driving lesson run Muscle.'
      : 'Independent records, reference ghosts, calibrated medals & Circuit Tour enabled. Driving lesson runs Muscle Classic.';
  return Object.freeze({
    id,
    name: v.identity.name,
    shortName: v.identity.shortName,
    category: v.identity.badge,
    tagline: v.identity.tagline,
    description: engine.character,
    shortBadge: engine.shortBadge,
    engineBadge: engine.engineBadge,
    footprint,
    handlingName: mode.name,
    handlingId: mode.id,
    handlingNote,
    s2Active,
    protectedData,
    tourLocked,
    statusNote,
    accent: v.render.minimapColor,
    ratings: vehicleRatings(v, mode.id),
  });
}

// Draws a crisp miniature top-down silhouette onto a vehicle card thumbnail canvas.
export function drawVehicleThumb(canvas, vehicle) {
  if (!canvas || !vehicle) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Subtle dark bay floor + accent rail
  ctx.fillStyle = 'rgba(13, 15, 19, 0.72)';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(246, 241, 228, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();

  const scale = Math.min((w - 18) / 5.4, (h - 10) / 2.8);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(scale, scale);

  // Soft shadow
  ctx.save();
  ctx.translate(0.14, 0.22);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.roundRect(-vehicle.render.length / 2, -vehicle.render.width / 2, vehicle.render.length, vehicle.render.width, 0.42);
  ctx.fill();
  ctx.restore();

  drawVehicleBody(ctx, { wheelAngle: 0.16, brake: 0, handbrake: false }, vehicle, { lightsUp: false, isGhost: false });
  ctx.restore();
}

// Draws the live motorsport paddock showcase stage for the active Garage vehicle.
export function drawGarageStage(canvas, vehicle, { handlingId = 'classic', time = 0, reducedMotion = false } = {}) {
  if (!canvas || !vehicle) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const accent = vehicle.render.minimapColor;

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  // Deep paddock asphalt bay background
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#181a20');
  bg.addColorStop(0.55, '#20232b');
  bg.addColorStop(1, '#14161b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Diagonal motorsport bay bands
  ctx.fillStyle = 'rgba(255, 255, 255, 0.022)';
  const band = 36;
  for (let x = -h; x < w + h; x += band * 2) {
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + band, h);
    ctx.lineTo(x + band + h * 0.45, 0);
    ctx.lineTo(x + h * 0.45, 0);
    ctx.closePath();
    ctx.fill();
  }

  // Overhead bay spotlight tinted subtly by the car's accent colour
  const cx = w * 0.5;
  const cy = h * 0.52;
  const spotR = Math.max(w, h) * 0.52;
  const spot = ctx.createRadialGradient(cx, cy, 8, cx, cy, spotR);
  spot.addColorStop(0, `${accent}30`);
  spot.addColorStop(0.45, 'rgba(246, 241, 228, 0.07)');
  spot.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, w, h);

  // Painted pit-bay framing brackets & dashed centreline
  ctx.strokeStyle = 'rgba(246, 241, 228, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.moveTo(20, cy);
  ctx.lineTo(w - 20, cy);
  ctx.stroke();
  ctx.setLineDash([]);

  const padX = 18;
  const padY = 16;
  const arm = 18;
  ctx.strokeStyle = handlingId === 'revised' ? 'rgba(255, 182, 39, 0.55)' : 'rgba(246, 241, 228, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  // Top-left & top-right
  ctx.moveTo(padX, padY + arm); ctx.lineTo(padX, padY); ctx.lineTo(padX + arm, padY);
  ctx.moveTo(w - padX - arm, padY); ctx.lineTo(w - padX, padY); ctx.lineTo(w - padX, padY + arm);
  // Bottom-left & bottom-right
  ctx.moveTo(padX, h - padY - arm); ctx.lineTo(padX, h - padY); ctx.lineTo(padX + arm, h - padY);
  ctx.moveTo(w - padX - arm, h - padY); ctx.lineTo(w - padX, h - padY); ctx.lineTo(w - padX, h - padY - arm);
  ctx.stroke();

  // Gentle counter-steered stance with calm breathing sway (completely frozen in reduced-motion)
  const sway = reducedMotion ? 0 : Math.sin(time * 1.15) * 0.06;
  const heading = -0.24 + sway;
  const wheelAngle = reducedMotion ? -0.34 : -0.34 + Math.sin(time * 0.85) * 0.14;
  const scale = Math.min(w / 7.8, h / 4.2);

  // Subtle warm headlight wash in the bay
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(heading);
  ctx.scale(scale, scale);
  const coneOrigin = vehicle.render.length * 0.45;
  const beam = ctx.createLinearGradient(coneOrigin, 0, coneOrigin + 3.2, 0);
  beam.addColorStop(0, 'rgba(255, 242, 195, 0.22)');
  beam.addColorStop(1, 'rgba(255, 242, 195, 0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(coneOrigin, -vehicle.render.width * 0.32);
  ctx.lineTo(coneOrigin + 3.2, -vehicle.render.width * 0.95);
  ctx.lineTo(coneOrigin + 3.2, vehicle.render.width * 0.95);
  ctx.lineTo(coneOrigin, vehicle.render.width * 0.32);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Turntable ring beneath the car
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(246, 241, 228, 0.10)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(0, 0, scale * 2.95, scale * 1.72, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Ground shadow + car body rendered directly via vehicle-render.js
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  ctx.save();
  ctx.translate(0.18, 0.28);
  ctx.rotate(heading);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.50)';
  ctx.beginPath();
  ctx.roundRect(-vehicle.render.length / 2, -vehicle.render.width / 2, vehicle.render.length, vehicle.render.width, 0.48);
  ctx.fill();
  ctx.restore();

  ctx.rotate(heading);
  drawVehicleBody(ctx, { wheelAngle, brake: 0, handbrake: false }, vehicle, { lightsUp: true, isGhost: false });
  ctx.restore();
  ctx.restore();
}

export function createGarageUi({ $, onSelectVehicle, onSelectHandling }) {
  const listEl = $('garage-vehicles');
  const handlingEl = $('garage-handlings');
  const stageCanvas = $('garage-stage');
  let activeVehicle = MUSCLE_VEHICLE;
  let activeHandlingId = 'classic';

  const inputs = VEHICLES.map((vehicle) => {
    const meta = ENGINE_METADATA[vehicle.identity.id] ?? ENGINE_METADATA.muscle;
    const label = document.createElement('label');
    label.className = 'garage-card';
    label.dataset.vehicle = vehicle.identity.id;
    label.style.setProperty('--car-accent', vehicle.render.minimapColor);

    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'garage-vehicle';
    input.value = vehicle.identity.id;

    const card = document.createElement('span');
    card.className = 'garage-card-body';

    const head = document.createElement('span');
    head.className = 'garage-card-head';
    const name = document.createElement('strong');
    name.className = 'garage-card-name';
    name.textContent = vehicle.identity.shortName;
    const tag = document.createElement('span');
    tag.className = 'garage-card-tag';
    tag.textContent = meta.shortBadge;
    head.append(name, tag);

    const thumb = document.createElement('canvas');
    thumb.className = 'garage-thumb';
    thumb.width = 160;
    thumb.height = 76;
    thumb.setAttribute('aria-hidden', 'true');
    drawVehicleThumb(thumb, vehicle);

    card.append(head, thumb);
    label.append(input, card);
    listEl.append(label);
    input.addEventListener('change', () => onSelectVehicle(vehicle.identity.id));
    return input;
  });

  const handlingInputs = HANDLING_MODES.map((mode) => {
    const label = document.createElement('label');
    label.className = 'mode';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'garage-handling';
    input.value = mode.id;
    const text = document.createElement('span');
    text.textContent = mode.name;
    label.append(input, text);
    handlingEl.append(label);
    input.addEventListener('change', () => onSelectHandling(mode.id));
    return input;
  });

  function setText(id, value) {
    const el = $(id);
    if (el && el.textContent !== value) el.textContent = value;
  }

  function setBar(id, value) {
    const el = $(id);
    if (el) el.style.width = `${value}%`;
  }

  function render({ vehicleId, handlingId, returnTarget = null, time = 0, reducedMotion = false }) {
    const vehicle = vehicleById(vehicleId) ?? MUSCLE_VEHICLE;
    activeVehicle = vehicle;
    activeHandlingId = handlingId;
    const meta = vehicleShowcaseMeta(vehicle, handlingId);

    for (const input of inputs) input.checked = input.value === meta.id;
    for (const input of handlingInputs) input.checked = input.value === meta.handlingId;

    const sheet = $('garage-sheet');
    if (sheet) {
      sheet.style.setProperty('--car-accent', meta.accent);
      sheet.dataset.vehicle = meta.id;
      sheet.dataset.handling = meta.handlingId;
      sheet.dataset.s2 = String(meta.s2Active);
    }

    setText('garage-car-category', meta.category);
    setText('garage-car-engine', meta.engineBadge);
    setText('garage-car-footprint', meta.footprint);
    setText('garage-car-name', meta.name);
    setText('garage-car-tagline', meta.tagline);
    setText('garage-car-desc', meta.description);
    setText('garage-handling-note', meta.handlingNote);
    setText('garage-status-note', meta.statusNote);

    const statusEl = $('garage-status-note');
    if (statusEl) {
      statusEl.dataset.protected = String(meta.protectedData);
      statusEl.dataset.tourLocked = String(meta.tourLocked);
    }

    const s2Badge = $('garage-s2-badge');
    if (s2Badge) s2Badge.hidden = !meta.s2Active;

    setBar('garage-stat-power', meta.ratings.power);
    setBar('garage-stat-speed', meta.ratings.speed);
    setBar('garage-stat-agility', meta.ratings.agility);
    setBar('garage-stat-drift', meta.ratings.driftEdge);

    const driveBtn = $('garage-drive');
    if (driveBtn) {
      const primaryLabel = returnTarget === 'tracks' ? 'Back to Tracks '
        : returnTarget === 'challenges' ? 'Back to Gymkhana '
          : returnTarget === 'environments' || returnTarget === 'missions' ? 'Back to Getaway '
            : returnTarget === 'tour' ? 'Back to Circuit Tour '
              : 'Drive Tracks ';
      if (driveBtn.firstChild) driveBtn.firstChild.textContent = primaryLabel;
    }

    drawGarageStage(stageCanvas, vehicle, { handlingId: meta.handlingId, time, reducedMotion });
  }

  function animate(time, reducedMotion = false) {
    if (!stageCanvas) return;
    drawGarageStage(stageCanvas, activeVehicle, { handlingId: activeHandlingId, time, reducedMotion });
  }

  function stepVehicle(direction) {
    const i = VEHICLES.findIndex((v) => v.identity.id === activeVehicle.identity.id);
    const next = VEHICLES[(i + direction + VEHICLES.length) % VEHICLES.length];
    onSelectVehicle(next.identity.id);
    if (inputs.includes(document.activeElement)) {
      inputs.find((input) => input.checked)?.focus();
    }
  }

  return Object.freeze({
    inputs,
    handlingInputs,
    render,
    animate,
    stepVehicle,
  });
}
