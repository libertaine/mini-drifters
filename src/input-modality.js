// Input modality: which device the player is using right now (keyboard, mouse or controller),
// so prompts and guidance can name the right buttons, plus hysteresis-gated Left Stick menu
// navigation (v0.13.0 CTRL-R2).
//
// Pure logic module (no DOM, no storage, no physics writes). It only reads; src/controller.js
// and src/controls.js keep the driving dead zones, mappings and handling response untouched.
// The thresholds are the accepted CTRL-R0 research values (runtime 79307c4, src/ctrl-input.js):
// a controller is never claimed by stick or trigger drift, a neutral trigger, a connection on
// its own, or a synthetic event, and a quick device change cannot flicker the prompts.

export const INPUT_THRESHOLDS = Object.freeze({
  // UI device switching thresholds are intentionally higher than driving dead zones
  // (0.15 stick / 0.05 trigger) so minor analog drift never claims UI ownership.
  stickEngage: 0.38,
  stickStrong: 0.58,
  stickSustainMs: 50,
  triggerEngage: 0.25,
  triggerSustainMs: 45,
  // Deliberate mouse travel rejects micro-jitter and accidental Steam Deck trackpad brushes.
  mouseMoveDistancePx: 28,
  mouseMoveWindowMs: 300,
  // Hysteresis guards prevent rapid visual flickering between devices.
  hysteresisMs: 350,
  explicitSwitchGuardMs: 110,
  // Left Stick menu navigation hysteresis (edge-triggered with deliberate-hold repeat).
  menuStickEngage: 0.62,
  menuStickRelease: 0.35,
  menuStickRepeatDelayMs: 420,
  menuStickRepeatIntervalMs: 175,
});

// Pure modifier, lock, media and OS keys do not claim keyboard guidance.
export const IGNORED_KEYBOARD_CODES = Object.freeze(new Set([
  'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight',
  'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight',
  'CapsLock', 'NumLock', 'ScrollLock', 'ContextMenu',
  'Pause', 'PrintScreen', 'F11', 'F12',
  'MediaPlayPause', 'MediaStop', 'MediaTrackNext', 'MediaTrackPrevious',
  'Unidentified', '',
]));

export function isIntentionalKey(code) {
  if (typeof code !== 'string' || !code) return false;
  if (IGNORED_KEYBOARD_CODES.has(code)) return false;
  if (code.endsWith('VolumeUp') || code.endsWith('VolumeDown') || code.endsWith('VolumeMute')) return false;
  return true;
}

const clamp = (v, lo, hi) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : 0);
const btnVal = (b) => clamp(b?.value, 0, 1);
const btnDown = (b) => b?.pressed === true || btnVal(b) > 0.5;

// Reads raw standard-mapped gamepad state for device detection, Left Stick menu navigation and
// the Adaptive Arcade live controller test.
// Strictly read-only; never mutates the Gamepad object or driving inputs.
export function readExtendedPad(pads, currentRef = null) {
  const list = Array.isArray(pads) ? pads : [];
  const valid = (p) => Boolean(p?.connected && p.mapping === 'standard' && p.axes?.length >= 4 && p.buttons?.length >= 17);
  const pad = currentRef
    ? list.find((p) => p?.index === currentRef.index && p.id === currentRef.id && valid(p)) ?? null
    : list.find(valid) ?? null;
  if (!pad) return null;

  const lx = clamp(pad.axes[0], -1, 1);
  const ly = clamp(pad.axes[1], -1, 1);
  const rx = clamp(pad.axes[2], -1, 1);
  const ry = clamp(pad.axes[3], -1, 1);
  const l2 = btnVal(pad.buttons[6]);
  const r2 = btnVal(pad.buttons[7]);
  const buttons = {
    a: btnDown(pad.buttons[0]),
    b: btnDown(pad.buttons[1]),
    x: btnDown(pad.buttons[2]),
    y: btnDown(pad.buttons[3]),
    l1: btnDown(pad.buttons[4]),
    r1: btnDown(pad.buttons[5]),
    l2: l2 > 0.5 || pad.buttons[6]?.pressed === true,
    r2: r2 > 0.5 || pad.buttons[7]?.pressed === true,
    view: btnDown(pad.buttons[8]),
    menu: btnDown(pad.buttons[9]),
    up: btnDown(pad.buttons[12]),
    down: btnDown(pad.buttons[13]),
    left: btnDown(pad.buttons[14]),
    right: btnDown(pad.buttons[15]),
  };
  return {
    index: pad.index,
    id: pad.id || 'Standard Gamepad',
    lx,
    ly,
    rx,
    ry,
    l2,
    r2,
    buttons,
  };
}

export class InputDeviceTracker {
  constructor({ initialDevice = 'keyboard', thresholds = INPUT_THRESHOLDS } = {}) {
    this.T = thresholds;
    this.device = initialDevice;
    this.lastSwitchAt = -10000;
    this.connected = false;
    this.padId = '';
    this.disconnectCount = 0;
    this.reconnectCount = 0;
    this.lastEvent = 'init';
    this.stickHoldSince = null;
    this.triggerHoldSince = null;
    this.pointer = { x: null, y: null, windowStart: 0, dist: 0 };
    this.menuStick = { dir: null, since: 0, lastStepAt: 0, gated: true };
    this.lastSnapshot = null;
  }

  _trySwitch(nextDevice, now, { explicit = false } = {}) {
    if (nextDevice === this.device) return { changed: false, device: this.device };
    const minWait = explicit ? this.T.explicitSwitchGuardMs : this.T.hysteresisMs;
    if (now - this.lastSwitchAt < minWait) {
      return { changed: false, device: this.device };
    }
    this.device = nextDevice;
    this.lastSwitchAt = now;
    this.lastEvent = `${nextDevice}:${explicit ? 'explicit' : 'analog'}`;
    return { changed: true, device: this.device };
  }

  onKeyDown(code, now) {
    if (!isIntentionalKey(code)) return { changed: false, device: this.device };
    this.stickHoldSince = null;
    this.triggerHoldSince = null;
    return this._trySwitch('keyboard', now, { explicit: true });
  }

  onPointerDown(now) {
    this.stickHoldSince = null;
    this.triggerHoldSince = null;
    return this._trySwitch('mouse', now, { explicit: true });
  }

  onWheel(now) {
    return this._trySwitch('mouse', now, { explicit: true });
  }

  onPointerMove(x, y, now) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return { changed: false, device: this.device };
    const p = this.pointer;
    if (p.x === null || now - p.windowStart > this.T.mouseMoveWindowMs) {
      p.x = x;
      p.y = y;
      p.windowStart = now;
      p.dist = 0;
      return { changed: false, device: this.device };
    }
    const dx = x - p.x;
    const dy = y - p.y;
    p.x = x;
    p.y = y;
    p.dist += Math.hypot(dx, dy);
    if (p.dist >= this.T.mouseMoveDistancePx) {
      p.dist = 0;
      p.windowStart = now;
      return this._trySwitch('mouse', now, { explicit: false });
    }
    return { changed: false, device: this.device };
  }

  gateMenuStick() {
    this.menuStick.gated = true;
    this.menuStick.dir = null;
    this.menuStick.since = 0;
    this.menuStick.lastStepAt = 0;
  }

  onDisconnect() {
    if (this.connected) this.disconnectCount += 1;
    this.connected = false;
    this.padId = '';
    this.stickHoldSince = null;
    this.triggerHoldSince = null;
    this.lastSnapshot = null;
    this.gateMenuStick();
  }

  // Evaluates one frame of raw standard gamepad state.
  // Returns { changed, device, menuNav, reconnected, disconnected, pad }
  onGamepadFrame(rawPad, { lost = false, gated = false, now = 0, inMenu = false } = {}) {
    const out = {
      changed: false,
      device: this.device,
      menuNav: { up: false, down: false, left: false, right: false },
      reconnected: false,
      disconnected: false,
      pad: rawPad,
    };

    if (lost || !rawPad) {
      if (this.connected) {
        this.onDisconnect();
        out.disconnected = true;
      }
      return out;
    }

    if (!this.connected) {
      if (this.disconnectCount > 0) {
        this.reconnectCount += 1;
        out.reconnected = true;
      }
      this.connected = true;
      this.padId = rawPad.id;
      this.gateMenuStick();
    }
    this.lastSnapshot = rawPad;

    // Meaningful controller input detection (never triggered by merely being connected,
    // and never triggered by minor analog drift under UI thresholds).
    const b = rawPad.buttons;
    const digitalActive = b.a || b.b || b.x || b.y || b.menu || b.view
      || b.up || b.down || b.left || b.right || b.l1 || b.r1;
    const stickMag = Math.max(Math.abs(rawPad.lx), Math.abs(rawPad.ly));
    const triggerMag = Math.max(rawPad.l2, rawPad.r2);

    if (digitalActive) {
      const sw = this._trySwitch('controller', now, { explicit: true });
      out.changed = sw.changed;
      out.device = sw.device;
    } else {
      if (stickMag >= this.T.stickStrong) {
        const sw = this._trySwitch('controller', now, { explicit: false });
        out.changed = sw.changed;
        out.device = sw.device;
      } else if (stickMag >= this.T.stickEngage) {
        if (this.stickHoldSince === null) this.stickHoldSince = now;
        if (now - this.stickHoldSince >= this.T.stickSustainMs) {
          const sw = this._trySwitch('controller', now, { explicit: false });
          out.changed = sw.changed;
          out.device = sw.device;
        }
      } else {
        this.stickHoldSince = null;
      }

      if (!out.changed) {
        if (triggerMag >= this.T.triggerEngage) {
          if (this.triggerHoldSince === null) this.triggerHoldSince = now;
          if (now - this.triggerHoldSince >= this.T.triggerSustainMs) {
            const sw = this._trySwitch('controller', now, { explicit: false });
            out.changed = sw.changed;
            out.device = sw.device;
          }
        } else {
          this.triggerHoldSince = null;
        }
      }
    }

    // Left Stick menu navigation with dead-zone hysteresis and screen-transition gating.
    const ms = this.menuStick;
    const dominantMag = Math.max(Math.abs(rawPad.lx), Math.abs(rawPad.ly));
    if (!inMenu || gated) {
      if (dominantMag < this.T.menuStickRelease) ms.gated = false;
      ms.dir = null;
      return out;
    }
    if (ms.gated) {
      if (dominantMag < this.T.menuStickRelease) ms.gated = false;
      return out;
    }

    let nextDir = null;
    if (Math.abs(rawPad.ly) >= Math.abs(rawPad.lx)) {
      if (rawPad.ly <= -this.T.menuStickEngage) nextDir = 'up';
      else if (rawPad.ly >= this.T.menuStickEngage) nextDir = 'down';
    } else {
      if (rawPad.lx <= -this.T.menuStickEngage) nextDir = 'left';
      else if (rawPad.lx >= this.T.menuStickEngage) nextDir = 'right';
    }

    if (!nextDir) {
      if (dominantMag < this.T.menuStickRelease) {
        ms.dir = null;
        ms.since = 0;
        ms.lastStepAt = 0;
      }
      return out;
    }

    if (nextDir !== ms.dir) {
      ms.dir = nextDir;
      ms.since = now;
      ms.lastStepAt = now;
      out.menuNav[nextDir] = true;
    } else if (
      now - ms.since >= this.T.menuStickRepeatDelayMs
      && now - ms.lastStepAt >= this.T.menuStickRepeatIntervalMs
    ) {
      ms.lastStepAt = now;
      out.menuNav[nextDir] = true;
    }

    return out;
  }

  // The two-way device the existing v0.12.0 text helpers take ('controller' | 'keyboard').
  coarseDevice() {
    return this.device === 'controller' ? 'controller' : 'keyboard';
  }

  snapshot() {
    return {
      device: this.device,
      connected: this.connected,
      padId: this.padId,
      disconnectCount: this.disconnectCount,
      reconnectCount: this.reconnectCount,
      lastSwitchAt: this.lastSwitchAt,
      lastEvent: this.lastEvent,
    };
  }
}
