// Production multi-vehicle overhead renderer for Mini Drifters v0.11.0 (R2B).
//
// Preserves the accepted R1 visual silhouettes and proportions without redesign:
//   - roadster : 4.02 x 1.94 m rounded open-top convertible (pop-up lamps, twin bucket seats, roll bar)
//   - street   : 4.24 x 1.98 m angular JDM liftback (wedge nose, hatch louvers, ducktail, left cannon)
//   - sport    : 4.52 x 2.10 m turbocharged coupe (vented hood, flared haunches, GT aero wing, dual tips)
//   - muscle   : Delegated directly to unmodified src/render.js drawCar() during gameplay (exact v0.10.0)
//
// All vehicles are drawn nose-toward +x at the origin in world metres, support translucent
// per-vehicle ghost sprites, subtle cosmetic chassis lean (disabled under prefers-reduced-motion),
// and vehicle-specific exhaust flame positions.

const GHOST_SPRITE_SCALE = 44;
const GHOST_CAR_STATE = Object.freeze({ wheelAngle: 0, steer: 0, brake: 0, handbrake: false });

function roundedRect(ctx, x, y, w, h, radius) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
}

function drawTyre(ctx, x, y, w, h, r, angle, fill) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = fill;
  roundedRect(ctx, -w / 2, -h / 2, w, h, r);
  ctx.fill();
  ctx.restore();
}

// --- 1. Roadster Body (Compact Rounded Open-Top Convertible) ----------------------------------
export function drawRoadsterBody(
  ctx,
  car,
  palette,
  { length = 4.02, width = 1.94, lightsUp = false, isGhost = false, silhouetteOnly = false } = {},
) {
  const L = length;
  const W = width;
  const hl = L / 2;
  const hw = W / 2;
  const sil = silhouetteOnly ? '#111318' : null;

  const wheelY = hw - 0.08;
  drawTyre(ctx, 1.16, -wheelY, 0.84, 0.40, 0.11, car.wheelAngle ?? 0, sil ?? palette.tyre);
  drawTyre(ctx, 1.16, wheelY, 0.84, 0.40, 0.11, car.wheelAngle ?? 0, sil ?? palette.tyre);
  drawTyre(ctx, -1.18, -wheelY, 0.84, 0.40, 0.11, 0, sil ?? palette.tyre);
  drawTyre(ctx, -1.18, wheelY, 0.84, 0.40, 0.11, 0, sil ?? palette.tyre);

  // Compact rounded roadster body shell
  ctx.fillStyle = sil ?? palette.body;
  ctx.beginPath();
  ctx.moveTo(hl - 0.24, -W * 0.34);
  ctx.quadraticCurveTo(hl + 0.04, 0, hl - 0.24, W * 0.34);
  ctx.quadraticCurveTo(hl - 0.56, W * 0.48, 0.85, W * 0.48);
  ctx.quadraticCurveTo(0.05, W * 0.43, -0.68, W * 0.46);
  ctx.quadraticCurveTo(-1.42, W * 0.50, -hl + 0.22, W * 0.40);
  ctx.quadraticCurveTo(-hl - 0.03, 0, -hl + 0.22, -W * 0.40);
  ctx.quadraticCurveTo(-1.42, -W * 0.50, -0.68, -W * 0.46);
  ctx.quadraticCurveTo(0.05, -W * 0.43, 0.85, -W * 0.48);
  ctx.quadraticCurveTo(hl - 0.56, -W * 0.48, hl - 0.24, -W * 0.34);
  ctx.closePath();
  ctx.fill();

  // Side teardrop mirrors
  ctx.fillStyle = sil ?? palette.bodyShade;
  roundedRect(ctx, 0.22, -W * 0.52, 0.22, 0.14, 0.06);
  ctx.fill();
  roundedRect(ctx, 0.22, W * 0.52 - 0.14, 0.22, 0.14, 0.06);
  ctx.fill();

  if (silhouetteOnly) {
    ctx.fillStyle = '#2a2e38';
    roundedRect(ctx, -1.04, -W * 0.33, 1.44, W * 0.66, 0.22);
    ctx.fill();
    ctx.strokeStyle = '#111318';
    ctx.lineWidth = 0.08;
    ctx.beginPath();
    ctx.moveTo(-0.86, -W * 0.31);
    ctx.lineTo(-0.86, W * 0.31);
    ctx.stroke();
    return;
  }

  if (palette.outline) {
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = isGhost ? 0.15 : 0.11;
    ctx.stroke();
  }

  if (!isGhost && palette.highlight) {
    ctx.fillStyle = palette.highlight;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.ellipse(0.95, 0, 0.66, W * 0.20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-1.44, 0, 0.34, W * 0.27, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  if (!isGhost) {
    ctx.fillStyle = palette.bodyShade;
    roundedRect(ctx, hl - 0.16, -W * 0.21, 0.10, W * 0.42, 0.04);
    ctx.fill();
  }

  // Pop-up headlights (round lenses when popped at night, sleek doors by day)
  for (const side of [-1, 1]) {
    const py = side * (W * 0.26);
    if (lightsUp) {
      ctx.fillStyle = palette.bodyShade;
      roundedRect(ctx, hl - 0.65, py - 0.20, 0.39, 0.40, 0.08);
      ctx.fill();
      ctx.fillStyle = palette.headlight;
      ctx.beginPath();
      ctx.ellipse(hl - 0.33, py, 0.14, 0.17, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = palette.body;
      roundedRect(ctx, hl - 0.63, py - 0.18, 0.35, 0.36, 0.07);
      ctx.fill();
      ctx.strokeStyle = palette.bodyShade;
      ctx.lineWidth = 0.055;
      ctx.stroke();
      ctx.fillStyle = palette.headlight;
      roundedRect(ctx, hl - 0.26, py - 0.13, 0.16, 0.26, 0.06);
      ctx.fill();
    }
  }

  // Open-top convertible cockpit
  ctx.fillStyle = palette.cabin;
  roundedRect(ctx, -1.04, -W * 0.34, 1.46, W * 0.68, 0.22);
  ctx.fill();
  ctx.fillStyle = '#14161a';
  roundedRect(ctx, 0.04, -W * 0.31, 0.34, W * 0.62, 0.10);
  ctx.fill();
  ctx.fillStyle = '#25282f';
  ctx.fillRect(-0.80, -0.075, 0.88, 0.15);
  if (!isGhost) {
    ctx.fillStyle = palette.trim;
    ctx.beginPath();
    ctx.arc(-0.18, 0, 0.045, 0, Math.PI * 2);
    ctx.fill();
  }

  // Twin sculpted bucket seats
  for (const sy of [-0.30, 0.30]) {
    ctx.fillStyle = palette.seatBolster;
    roundedRect(ctx, -0.76, sy - 0.21, 0.62, 0.42, 0.11);
    ctx.fill();
    ctx.fillStyle = palette.seat;
    roundedRect(ctx, -0.68, sy - 0.14, 0.48, 0.28, 0.08);
    ctx.fill();
    ctx.fillStyle = palette.seatBolster;
    roundedRect(ctx, -0.80, sy - 0.11, 0.17, 0.22, 0.07);
    ctx.fill();
  }

  // Rotating 3-spoke steering wheel
  if (!isGhost) {
    ctx.save();
    ctx.translate(-0.03, -0.29);
    ctx.rotate((car.steer ?? 0) * 0.85);
    ctx.strokeStyle = '#d4d8de';
    ctx.lineWidth = 0.055;
    ctx.beginPath();
    ctx.arc(0, 0, 0.13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#9aa2ad';
    ctx.lineWidth = 0.035;
    ctx.beginPath();
    ctx.moveTo(0, -0.11);
    ctx.lineTo(0, 0.11);
    ctx.moveTo(0, 0);
    ctx.lineTo(-0.11, 0);
    ctx.stroke();
    ctx.restore();
  }

  // Twin-hoop roll bar + folded soft-top tonneau
  ctx.strokeStyle = palette.rollbar;
  ctx.lineWidth = 0.085;
  ctx.beginPath();
  ctx.moveTo(-0.86, -W * 0.31);
  ctx.lineTo(-0.86, W * 0.31);
  ctx.stroke();
  for (const sy of [-0.29, 0.29]) {
    ctx.beginPath();
    ctx.arc(-0.83, sy, 0.16, Math.PI * 0.55, Math.PI * 1.45);
    ctx.stroke();
  }

  ctx.fillStyle = palette.tonneau;
  roundedRect(ctx, -1.20, -W * 0.36, 0.31, W * 0.72, 0.11);
  ctx.fill();

  // Curved raked windshield with trim frame & glint
  ctx.fillStyle = palette.glass;
  ctx.beginPath();
  ctx.moveTo(0.18, -W * 0.35);
  ctx.quadraticCurveTo(0.42, -W * 0.33, 0.55, -W * 0.28);
  ctx.quadraticCurveTo(0.63, 0, 0.55, W * 0.28);
  ctx.quadraticCurveTo(0.42, W * 0.33, 0.18, W * 0.35);
  ctx.quadraticCurveTo(0.28, 0, 0.18, -W * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = palette.trim;
  ctx.lineWidth = 0.075;
  ctx.stroke();
  if (palette.glassGlint) {
    ctx.strokeStyle = palette.glassGlint;
    ctx.lineWidth = 0.09;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0.32, -W * 0.24);
    ctx.lineTo(0.48, -W * 0.05);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  // Rear deck seam, single right exhaust & oval taillights
  if (!isGhost) {
    ctx.strokeStyle = palette.bodyShade;
    ctx.lineWidth = 0.05;
    roundedRect(ctx, -hl + 0.22, -W * 0.29, 0.50, W * 0.58, 0.09);
    ctx.stroke();
    ctx.fillStyle = palette.exhaust;
    roundedRect(ctx, -hl - 0.10, W * 0.20, 0.16, 0.14, 0.05);
    ctx.fill();
  }
  ctx.fillStyle = palette.taillight;
  roundedRect(ctx, -hl + 0.06, -W * 0.37, 0.17, 0.38, 0.08);
  ctx.fill();
  roundedRect(ctx, -hl + 0.06, W * 0.37 - 0.38, 0.17, 0.38, 0.08);
  ctx.fill();
  if (!isGhost) {
    ctx.fillStyle = '#ffae2b';
    ctx.fillRect(-hl + 0.08, -W * 0.36, 0.12, 0.10);
    ctx.fillRect(-hl + 0.08, W * 0.36 - 0.10, 0.12, 0.10);
  }
  if (car.brake > 0.2 || car.handbrake) {
    ctx.fillStyle = 'rgba(255,58,38,0.52)';
    ctx.beginPath();
    ctx.arc(-hl + 0.10, -W * 0.26, 0.44, 0, Math.PI * 2);
    ctx.arc(-hl + 0.10, W * 0.26, 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff4b3a';
    roundedRect(ctx, -hl + 0.22, -0.18, 0.08, 0.36, 0.03);
    ctx.fill();
  }
}

// --- 2. Street Body (AE86-Inspired Angular 1980s JDM Liftback Hatchback) ----------------------
export function drawStreetBody(
  ctx,
  car,
  palette,
  { length = 4.24, width = 1.98, lightsUp = false, isGhost = false, silhouetteOnly = false } = {},
) {
  const L = length;
  const W = width;
  const hl = L / 2;
  const hw = W / 2;
  const sil = silhouetteOnly ? '#111318' : null;

  const wheelY = hw - 0.04;
  drawTyre(ctx, 1.24, -wheelY, 0.88, 0.42, 0.10, car.wheelAngle ?? 0, sil ?? palette.tyre);
  drawTyre(ctx, 1.24, wheelY, 0.88, 0.42, 0.10, car.wheelAngle ?? 0, sil ?? palette.tyre);
  drawTyre(ctx, -1.26, -wheelY, 0.88, 0.42, 0.10, 0, sil ?? palette.tyre);
  drawTyre(ctx, -1.26, wheelY, 0.88, 0.42, 0.10, 0, sil ?? palette.tyre);

  // Crisp angular 1980s wedge-nose & flat Kammback hatchback shell
  ctx.fillStyle = sil ?? palette.body;
  ctx.beginPath();
  ctx.moveTo(hl - 0.06, -W * 0.41);
  ctx.lineTo(hl + 0.03, -W * 0.34);
  ctx.lineTo(hl + 0.03, W * 0.34);
  ctx.lineTo(hl - 0.06, W * 0.41);
  ctx.lineTo(1.55, W * 0.48);
  ctx.lineTo(-hl + 0.12, W * 0.48);
  ctx.lineTo(-hl, W * 0.41);
  ctx.lineTo(-hl, -W * 0.41);
  ctx.lineTo(-hl + 0.12, -W * 0.48);
  ctx.lineTo(1.55, -W * 0.48);
  ctx.closePath();
  ctx.fill();

  // Sharp boxy 80s side mirrors
  ctx.fillStyle = sil ?? palette.accent;
  roundedRect(ctx, 0.32, -W * 0.55, 0.19, 0.15, 0.03);
  ctx.fill();
  roundedRect(ctx, 0.32, W * 0.55 - 0.15, 0.19, 0.15, 0.03);
  ctx.fill();

  // Angled left-side drift cannon exhaust
  ctx.fillStyle = sil ?? palette.exhaust;
  ctx.save();
  ctx.translate(-hl - 0.02, -W * 0.25);
  ctx.rotate(0.14);
  roundedRect(ctx, -0.18, -0.09, 0.22, 0.18, 0.04);
  ctx.fill();
  ctx.restore();

  if (silhouetteOnly) {
    ctx.fillStyle = '#252932';
    roundedRect(ctx, -1.78, -W * 0.36, 1.32, W * 0.72, 0.06);
    ctx.fill();
    ctx.fillStyle = '#111318';
    roundedRect(ctx, -hl + 0.02, -W * 0.45, 0.22, W * 0.90, 0.04);
    ctx.fill();
    return;
  }

  // Two-tone Panda lower bumpers
  ctx.fillStyle = palette.accent;
  roundedRect(ctx, hl - 0.26, -W * 0.44, 0.28, W * 0.88, 0.06);
  ctx.fill();
  roundedRect(ctx, -hl, -W * 0.44, 0.24, W * 0.88, 0.05);
  ctx.fill();

  if (!isGhost) {
    ctx.fillStyle = palette.accent;
    ctx.fillRect(-hl + 0.22, -W * 0.48, L - 0.48, 0.11);
    ctx.fillRect(-hl + 0.22, W * 0.48 - 0.11, L - 0.48, 0.11);
    ctx.strokeStyle = palette.bodyShade;
    ctx.lineWidth = 0.055;
    ctx.beginPath();
    ctx.moveTo(0.70, -W * 0.33);
    ctx.lineTo(hl - 0.30, -W * 0.30);
    ctx.moveTo(0.70, W * 0.33);
    ctx.lineTo(hl - 0.30, W * 0.30);
    ctx.stroke();
  }

  if (palette.outline) {
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = isGhost ? 0.15 : 0.10;
    ctx.beginPath();
    ctx.moveTo(hl - 0.06, -W * 0.41);
    ctx.lineTo(hl + 0.03, -W * 0.34);
    ctx.lineTo(hl + 0.03, W * 0.34);
    ctx.lineTo(hl - 0.06, W * 0.41);
    ctx.lineTo(1.55, W * 0.48);
    ctx.lineTo(-hl + 0.12, W * 0.48);
    ctx.lineTo(-hl, W * 0.41);
    ctx.lineTo(-hl, -W * 0.41);
    ctx.lineTo(-hl + 0.12, -W * 0.48);
    ctx.lineTo(1.55, -W * 0.48);
    ctx.closePath();
    ctx.stroke();
  }

  // Rectangular pop-up headlights + bumper corner signals
  for (const side of [-1, 1]) {
    const py = side * (W * 0.27);
    if (lightsUp) {
      ctx.fillStyle = palette.accent;
      roundedRect(ctx, hl - 0.64, py - 0.20, 0.38, 0.40, 0.04);
      ctx.fill();
      ctx.fillStyle = palette.headlight;
      roundedRect(ctx, hl - 0.38, py - 0.16, 0.16, 0.32, 0.03);
      ctx.fill();
    } else {
      ctx.fillStyle = palette.body;
      roundedRect(ctx, hl - 0.62, py - 0.19, 0.36, 0.38, 0.04);
      ctx.fill();
      ctx.strokeStyle = palette.bodyShade;
      ctx.lineWidth = 0.06;
      ctx.stroke();
      ctx.fillStyle = '#ffbe42';
      roundedRect(ctx, hl - 0.16, py - 0.15, 0.11, 0.30, 0.03);
      ctx.fill();
    }
  }

  // 3-door liftback glasshouse
  ctx.fillStyle = palette.glass;
  roundedRect(ctx, -1.78, -W * 0.38, 2.48, W * 0.76, 0.11);
  ctx.fill();

  if (!isGhost) {
    ctx.strokeStyle = 'rgba(200, 224, 245, 0.22)';
    ctx.lineWidth = 0.035;
    for (const gx of [-1.62, -1.46, -1.30, -1.14, -0.98]) {
      ctx.beginPath();
      ctx.moveTo(gx, -W * 0.31);
      ctx.lineTo(gx, W * 0.31);
      ctx.stroke();
    }
  }

  // Forward-set flat roof panel
  ctx.fillStyle = palette.roof;
  roundedRect(ctx, -0.78, -W * 0.34, 1.04, W * 0.68, 0.08);
  ctx.fill();
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 0.065;
  ctx.stroke();

  if (palette.glassGlint) {
    ctx.strokeStyle = palette.glassGlint;
    ctx.lineWidth = 0.09;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0.36, -W * 0.26);
    ctx.lineTo(0.58, -W * 0.04);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  // Black hatch ducktail / lip spoiler
  ctx.fillStyle = palette.wing;
  roundedRect(ctx, -hl + 0.18, -W * 0.44, 0.26, W * 0.88, 0.04);
  ctx.fill();

  // Horizontal segmented taillight bar
  ctx.fillStyle = palette.taillight;
  roundedRect(ctx, -hl + 0.03, -W * 0.40, 0.14, W * 0.33, 0.03);
  ctx.fill();
  roundedRect(ctx, -hl + 0.03, W * 0.07, 0.14, W * 0.33, 0.03);
  ctx.fill();
  if (!isGhost) {
    ctx.fillStyle = '#ff9c24';
    ctx.fillRect(-hl + 0.04, -W * 0.39, 0.11, 0.14);
    ctx.fillRect(-hl + 0.04, W * 0.39 - 0.14, 0.11, 0.14);
  }
  if (car.brake > 0.2 || car.handbrake) {
    ctx.fillStyle = 'rgba(255,48,32,0.52)';
    ctx.beginPath();
    ctx.arc(-hl + 0.08, -W * 0.24, 0.46, 0, Math.PI * 2);
    ctx.arc(-hl + 0.08, W * 0.24, 0.46, 0, Math.PI * 2);
    ctx.fill();
  }
}

// --- 3. Sport Body (Silvia S15-Inspired Turbocharged Aero Sports Coupe) -----------------------
export function drawSportBody(
  ctx,
  car,
  palette,
  { length = 4.52, width = 2.10, lightsUp = false, isGhost = false, silhouetteOnly = false } = {},
) {
  const L = length;
  const W = width;
  const hl = L / 2;
  const hw = W / 2;
  const sil = silhouetteOnly ? '#111318' : null;

  const wheelY = hw - 0.05;
  drawTyre(ctx, 1.34, -wheelY, 0.94, 0.46, 0.11, car.wheelAngle ?? 0, sil ?? palette.tyre);
  drawTyre(ctx, 1.34, wheelY, 0.94, 0.46, 0.11, car.wheelAngle ?? 0, sil ?? palette.tyre);
  drawTyre(ctx, -1.36, -wheelY, 0.94, 0.48, 0.11, 0, sil ?? palette.tyre);
  drawTyre(ctx, -1.36, wheelY, 0.94, 0.48, 0.11, 0, sil ?? palette.tyre);

  // Extended black carbon front aero splitter
  ctx.fillStyle = sil ?? palette.accent;
  ctx.beginPath();
  ctx.moveTo(hl - 0.12, -W * 0.43);
  ctx.quadraticCurveTo(hl + 0.16, 0, hl - 0.12, W * 0.43);
  ctx.lineTo(hl - 0.36, W * 0.45);
  ctx.lineTo(hl - 0.36, -W * 0.45);
  ctx.closePath();
  ctx.fill();

  // Sleek long-hood, wide-hipped coupe shell
  ctx.fillStyle = sil ?? palette.body;
  ctx.beginPath();
  ctx.moveTo(hl - 0.26, -W * 0.37);
  ctx.quadraticCurveTo(hl + 0.09, 0, hl - 0.26, W * 0.37);
  ctx.quadraticCurveTo(1.55, W * 0.50, 0.92, W * 0.48);
  ctx.quadraticCurveTo(0.05, W * 0.44, -0.70, W * 0.49);
  ctx.quadraticCurveTo(-1.50, W * 0.53, -hl + 0.24, W * 0.43);
  ctx.quadraticCurveTo(-hl - 0.04, 0, -hl + 0.24, -W * 0.43);
  ctx.quadraticCurveTo(-1.50, -W * 0.53, -0.70, -W * 0.49);
  ctx.quadraticCurveTo(0.05, -W * 0.44, 0.92, -W * 0.48);
  ctx.quadraticCurveTo(1.55, -W * 0.50, hl - 0.26, -W * 0.37);
  ctx.closePath();
  ctx.fill();

  // Swept aero side mirrors
  ctx.fillStyle = sil ?? palette.bodyShade;
  roundedRect(ctx, 0.24, -W * 0.53, 0.25, 0.14, 0.06);
  ctx.fill();
  roundedRect(ctx, 0.24, W * 0.53 - 0.14, 0.25, 0.14, 0.06);
  ctx.fill();

  // Dual sport exhaust tips
  ctx.fillStyle = sil ?? palette.exhaust;
  roundedRect(ctx, -hl - 0.12, W * 0.17, 0.18, 0.13, 0.04);
  ctx.fill();
  roundedRect(ctx, -hl - 0.12, W * 0.32, 0.18, 0.13, 0.04);
  ctx.fill();

  // Raised GT aero rear wing with vertical endplates
  const drawGtWing = (wingFill, endplateFill) => {
    if (!silhouetteOnly && !isGhost) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      roundedRect(ctx, -hl - 0.04, -W * 0.47, 0.34, W * 0.94, 0.05);
      ctx.fill();
    }
    ctx.fillStyle = endplateFill;
    ctx.fillRect(-hl + 0.16, -W * 0.22, 0.26, 0.07);
    ctx.fillRect(-hl + 0.16, W * 0.22 - 0.07, 0.26, 0.07);
    ctx.fillStyle = wingFill;
    ctx.beginPath();
    ctx.moveTo(-hl + 0.14, -W * 0.49);
    ctx.quadraticCurveTo(-hl + 0.26, 0, -hl + 0.14, W * 0.49);
    ctx.lineTo(-hl - 0.12, W * 0.49);
    ctx.quadraticCurveTo(-hl - 0.02, 0, -hl - 0.12, -W * 0.49);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = endplateFill;
    roundedRect(ctx, -hl - 0.15, -W * 0.52, 0.36, 0.08, 0.02);
    ctx.fill();
    roundedRect(ctx, -hl - 0.15, W * 0.52 - 0.08, 0.36, 0.08, 0.02);
    ctx.fill();
  };

  if (silhouetteOnly) {
    drawGtWing('#111318', '#111318');
    ctx.fillStyle = '#252932';
    roundedRect(ctx, -1.36, -W * 0.34, 1.86, W * 0.68, 0.26);
    ctx.fill();
    return;
  }

  if (palette.outline) {
    ctx.strokeStyle = palette.outline;
    ctx.lineWidth = isGhost ? 0.15 : 0.11;
    ctx.stroke();
  }

  if (!isGhost) {
    if (palette.highlight) {
      ctx.fillStyle = palette.highlight;
      ctx.globalAlpha = 0.24;
      ctx.beginPath();
      ctx.ellipse(1.12, 0, 0.78, W * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = palette.accent;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(1.16, side * W * 0.18);
      ctx.rotate(side * -0.16);
      roundedRect(ctx, -0.24, -0.09, 0.48, 0.18, 0.04);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = palette.accent;
    roundedRect(ctx, -0.82, -W * 0.48, 1.66, 0.08, 0.03);
    ctx.fill();
    roundedRect(ctx, -0.82, W * 0.48 - 0.08, 1.66, 0.08, 0.03);
    ctx.fill();
  }

  // Swept-back flush cat-eye projector headlights
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.fillStyle = lightsUp ? '#ffffff' : palette.headlight;
    ctx.beginPath();
    ctx.moveTo(hl - 0.14, side * W * 0.22);
    ctx.lineTo(hl - 0.56, side * W * 0.40);
    ctx.lineTo(hl - 0.66, side * W * 0.32);
    ctx.lineTo(hl - 0.28, side * W * 0.14);
    ctx.closePath();
    ctx.fill();
    if (lightsUp) {
      ctx.fillStyle = 'rgba(220, 240, 255, 0.45)';
      ctx.beginPath();
      ctx.arc(hl - 0.30, side * W * 0.27, 0.24, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Swept teardrop fastback coupe glasshouse & sculpted roof
  ctx.fillStyle = palette.glass;
  ctx.beginPath();
  ctx.moveTo(0.62, -W * 0.30);
  ctx.quadraticCurveTo(0.76, 0, 0.62, W * 0.30);
  ctx.quadraticCurveTo(-0.18, W * 0.39, -1.18, W * 0.33);
  ctx.quadraticCurveTo(-1.46, 0, -1.18, -W * 0.33);
  ctx.quadraticCurveTo(-0.18, -W * 0.39, 0.62, -W * 0.30);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = palette.roof;
  ctx.beginPath();
  ctx.moveTo(0.08, -W * 0.27);
  ctx.quadraticCurveTo(0.18, 0, 0.08, W * 0.27);
  ctx.lineTo(-0.78, W * 0.25);
  ctx.quadraticCurveTo(-0.92, 0, -0.78, -W * 0.25);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = palette.bodyShade;
  ctx.lineWidth = 0.05;
  ctx.stroke();

  if (palette.glassGlint) {
    ctx.strokeStyle = palette.glassGlint;
    ctx.lineWidth = 0.10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0.32, -W * 0.24);
    ctx.lineTo(0.56, -W * 0.03);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  // Taillights & brake glow
  ctx.fillStyle = palette.taillight;
  roundedRect(ctx, -hl + 0.06, -W * 0.38, 0.18, 0.44, 0.06);
  ctx.fill();
  roundedRect(ctx, -hl + 0.06, W * 0.38 - 0.44, 0.18, 0.44, 0.06);
  ctx.fill();
  if (car.brake > 0.2 || car.handbrake) {
    ctx.fillStyle = 'rgba(255,44,34,0.54)';
    ctx.beginPath();
    ctx.arc(-hl + 0.10, -W * 0.25, 0.48, 0, Math.PI * 2);
    ctx.arc(-hl + 0.10, W * 0.25, 0.48, 0, Math.PI * 2);
    ctx.fill();
  }

  drawGtWing(palette.wing, palette.accent);
}

// --- 4. Muscle Preview / Silhouette Helper (Gameplay uses unmodified src/render.js!) ----------
export function drawMusclePreviewBody(
  ctx,
  car,
  palette,
  { length = 4.9, width = 2.3, lightsUp = false, silhouetteOnly = false } = {},
) {
  const L = length;
  const W = width;
  const sil = silhouetteOnly ? '#111318' : null;
  drawTyre(ctx, 1.45, -1.05, 1.0, 0.50, 0.12, car.wheelAngle ?? 0, sil ?? palette.tyre);
  drawTyre(ctx, 1.45, 1.05, 1.0, 0.50, 0.12, car.wheelAngle ?? 0, sil ?? palette.tyre);
  drawTyre(ctx, -1.48, -1.05, 1.0, 0.50, 0.12, 0, sil ?? palette.tyre);
  drawTyre(ctx, -1.48, 1.05, 1.0, 0.50, 0.12, 0, sil ?? palette.tyre);

  ctx.fillStyle = sil ?? palette.body;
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
  if (!silhouetteOnly) {
    ctx.strokeStyle = '#181412';
    ctx.lineWidth = 0.09;
    ctx.stroke();
  }
  if (silhouetteOnly) {
    ctx.fillStyle = '#252932';
    roundedRect(ctx, -1.35, -W * 0.35, 1.95, W * 0.70, 0.25);
    ctx.fill();
    return;
  }
  ctx.fillStyle = palette.stripe;
  ctx.fillRect(-L / 2 + 0.05, -0.34, L - 0.14, 0.24);
  ctx.fillRect(-L / 2 + 0.05, 0.10, L - 0.14, 0.24);
  ctx.fillStyle = palette.bodyShade;
  roundedRect(ctx, 0.80, -0.22, 0.65, 0.44, 0.10);
  ctx.fill();
  ctx.fillStyle = palette.glass;
  roundedRect(ctx, -1.35, -W * 0.35, 1.95, W * 0.70, 0.25);
  ctx.fill();
  ctx.fillStyle = palette.roof;
  roundedRect(ctx, -1.08, -W * 0.28, 1.10, W * 0.56, 0.14);
  ctx.fill();
  ctx.fillStyle = lightsUp ? '#ffffff' : palette.headlight;
  ctx.fillRect(L / 2 - 0.30, -W * 0.36, 0.24, 0.40);
  ctx.fillRect(L / 2 - 0.30, W * 0.36 - 0.40, 0.24, 0.40);
  ctx.fillStyle = palette.taillight;
  ctx.fillRect(-L / 2 + 0.06, -W * 0.40, 0.20, 0.56);
  ctx.fillRect(-L / 2 + 0.06, W * 0.40 - 0.56, 0.20, 0.56);
  if (car.brake > 0.2 || car.handbrake) {
    ctx.fillStyle = 'rgba(255,48,32,0.52)';
    ctx.beginPath();
    ctx.arc(-L / 2 + 0.12, -W * 0.26, 0.48, 0, Math.PI * 2);
    ctx.arc(-L / 2 + 0.12, W * 0.26, 0.48, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawVehicleBody(ctx, car, vehicle, opts = {}) {
  const cfg = vehicle.render;
  const pal = opts.palette ?? (opts.isGhost ? cfg.ghostPalette : cfg.palette);
  const fullOpts = {
    length: cfg.length,
    width: cfg.width,
    lightsUp: !!opts.lightsUp,
    isGhost: !!opts.isGhost,
    silhouetteOnly: !!opts.silhouetteOnly,
  };
  if (cfg.style === 'roadster') drawRoadsterBody(ctx, car, pal, fullOpts);
  else if (cfg.style === 'street') drawStreetBody(ctx, car, pal, fullOpts);
  else if (cfg.style === 'sport') drawSportBody(ctx, car, pal, fullOpts);
  else drawMusclePreviewBody(ctx, car, pal, fullOpts);
}

export function buildVehicleGhostSprite(vehicle) {
  const cfg = vehicle?.render;
  if (!cfg || cfg.style === 'muscle') return null; // Production ghost sprite used for Muscle
  const sprite = document.createElement('canvas');
  sprite.width = Math.ceil((cfg.length + 1.2) * GHOST_SPRITE_SCALE);
  sprite.height = Math.ceil((cfg.width + 1.2) * GHOST_SPRITE_SCALE);
  const ctx = sprite.getContext('2d');
  ctx.translate(sprite.width / 2, sprite.height / 2);
  ctx.scale(GHOST_SPRITE_SCALE, GHOST_SPRITE_SCALE);
  drawVehicleBody(ctx, GHOST_CAR_STATE, vehicle, { isGhost: true, lightsUp: false });
  return sprite;
}

function drawExhaustPopFlame(ctx, tailX, yOffsets, exhaustPop, isTurbo = false) {
  if (exhaustPop <= 0) return;
  const t = exhaustPop / 0.13;
  const len = (isTurbo ? 0.64 : 0.50) + (isTurbo ? 0.56 : 0.44) * t;
  for (const py of yOffsets) {
    ctx.fillStyle = isTurbo
      ? `rgba(110, 195, 255, ${(0.88 * t).toFixed(2)})`
      : `rgba(170, 218, 255, ${(0.82 * t).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(tailX, py - 0.10);
    ctx.lineTo(tailX - len, py);
    ctx.lineTo(tailX, py + 0.10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = `rgba(255, 248, 224, ${(0.95 * t).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(tailX, py - 0.05);
    ctx.lineTo(tailX - len * 0.54, py);
    ctx.lineTo(tailX, py + 0.05);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawCustomVehicleCar(
  ctx,
  car,
  pose,
  { urban = false, exhaustPop = 0, chassisMotion = null, vehicle, drawHeadlightCones } = {},
) {
  const cfg = vehicle.render;
  const L = cfg.length;
  const W = cfg.width;

  if (urban && drawHeadlightCones) {
    drawHeadlightCones(ctx, pose.x, pose.y, pose.heading, cfg.headlightRange, cfg.headlightWidth, 0.20, cfg.headlightOrigin);
  }

  const roll = chassisMotion?.roll ?? 0;
  const pitch = chassisMotion?.pitch ?? 0;

  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.scale(cfg.drawScale, cfg.drawScale);

  // Grounded drop shadow anchored to road surface
  ctx.save();
  ctx.translate(0.24, 0.33);
  ctx.rotate(pose.heading);
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  const shadowR = cfg.style === 'street' ? 0.24 : cfg.style === 'sport' ? 0.44 : 0.62;
  roundedRect(ctx, -L / 2, -W / 2, L, W, shadowR);
  ctx.fill();
  ctx.restore();

  ctx.rotate(pose.heading);

  if (car.brake > 0.2 || car.handbrake) {
    ctx.fillStyle = urban ? 'rgba(255,48,36,0.28)' : 'rgba(255,48,36,0.16)';
    ctx.beginPath();
    ctx.ellipse(-L / 2 - 0.72, 0, 1.15, W * 0.58, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Vehicle-specific exhaust flame positions (right single / left cannon / dual sport)
  const layout = cfg.exhaustLayout;
  const tailX = -L / 2 - 0.05;
  if (layout === 'single-left') {
    drawExhaustPopFlame(ctx, tailX - 0.04, [-W * 0.25], exhaustPop, false);
  } else if (layout === 'dual-sport') {
    drawExhaustPopFlame(ctx, tailX - 0.03, [W * 0.23, W * 0.38], exhaustPop, true);
  } else {
    drawExhaustPopFlame(ctx, tailX, [W * 0.27], exhaustPop, false);
  }

  // Cosmetic sprung-body roll & pitch inside the body frame (zero when reduced-motion is active)
  ctx.translate(pitch, roll);
  drawVehicleBody(ctx, car, vehicle, { lightsUp: urban, isGhost: false });
  ctx.restore();
}

export function createVehicleRenderDelegate() {
  return Object.freeze({
    drawCar(ctx, car, pose, opts) {
      const style = opts.vehicle?.render?.style;
      if (!style || style === 'muscle') return false;
      drawCustomVehicleCar(ctx, car, pose, opts);
      return true;
    },
    buildGhostSprite(vehicle) {
      if (!vehicle?.render?.style || vehicle.render.style === 'muscle') return null;
      return buildVehicleGhostSprite(vehicle);
    },
  });
}
