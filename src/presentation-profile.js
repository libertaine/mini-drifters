// Presentation profile: which set of presentation defaults (camera, controller presentation)
// the game starts from when the player has not chosen one (v0.13.0 CTRL-R2).
//
// Pure module: no DOM, no storage. It never decides anything about the simulation.
//
// Signals, in order (PLATFORM_PROFILE_CONTRACT.md):
//   1. A profile the player chose by hand in Options (Desktop or Handheld).
//   2. A hardware identification from the standalone app's own main process, read from the
//      Linux DMI identity files (/sys/class/dmi/id). Only a positive Steam Deck match counts;
//      anything else is "unknown". It reaches the page as a frozen global on the app's own
//      origin, never from the page itself, a URL, or a browser.
//   3. The deterministic fallback: Desktop.
// Screen size, resolution, Linux, fullscreen, touch, a connected controller and the user agent
// are never used: a docked Steam Deck, a desktop with a controller and a small laptop window
// would all be misread. Browser play on any device starts from Desktop and can pick Handheld.

export const PROFILE_CHOICES = Object.freeze([
  Object.freeze({ id: 'auto', label: 'Automatic' }),
  Object.freeze({ id: 'desktop', label: 'Desktop' }),
  Object.freeze({ id: 'handheld', label: 'Handheld' }),
]);
export const PROFILE_IDS = Object.freeze(PROFILE_CHOICES.map((p) => p.id));
export const FORM_FACTORS = Object.freeze(['desktop', 'handheld']);
export const FALLBACK_FORM_FACTOR = 'desktop';

// Owner decision recorded in CTRL_R1_OWNER_ACCEPTANCE.md: Steam Deck defaults to Look-Ahead
// and Native Console; desktop defaults to Dynamic and Native Console.
export const PROFILE_DEFAULTS = Object.freeze({
  desktop: Object.freeze({ camera: 'dynamic', controllerStyle: 'native-console' }),
  handheld: Object.freeze({ camera: 'look-ahead', controllerStyle: 'native-console' }),
});

// The standalone app's origin (desktop/policy.cjs APP_ORIGIN). The platform hint is honoured
// only there; a browser page never has it.
export const STANDALONE_PROTOCOL = 'app:';
export const STANDALONE_HOST = 'mini-drifters';
export const PLATFORM_HINT_GLOBAL = '__miniDriftersPlatform';
export const PLATFORM_HINT_EVENT = 'mini-drifters:platform';

const HINT_FORM_FACTORS = new Set(['handheld', 'desktop', 'unknown']);
const HINT_DEVICES = new Set(['steam-deck']);

// Accepts only the exact shape desktop/main.cjs sends; anything else is no hint at all.
export function validatePlatformHint(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.v !== 1 || raw.basis !== 'dmi' || !HINT_FORM_FACTORS.has(raw.formFactor)) return null;
  const device = HINT_DEVICES.has(raw.device) ? raw.device : null;
  return Object.freeze({ formFactor: raw.formFactor, basis: 'dmi', device });
}

export function readPlatformHint(env = globalThis) {
  const loc = env?.location;
  if (!loc || loc.protocol !== STANDALONE_PROTOCOL || loc.host !== STANDALONE_HOST) return null;
  let raw = null;
  try { raw = env[PLATFORM_HINT_GLOBAL]; } catch { return null; }
  return validatePlatformHint(raw);
}

// What the hardware says, before any choice of the player's.
export function detectFormFactor(hint) {
  if (hint && (hint.formFactor === 'handheld' || hint.formFactor === 'desktop')) {
    return Object.freeze({ formFactor: hint.formFactor, source: 'detected', reliable: true, device: hint.device ?? null });
  }
  return Object.freeze({
    formFactor: FALLBACK_FORM_FACTOR,
    source: hint ? 'standalone-unknown' : 'fallback',
    reliable: false,
    device: null,
  });
}

// Precedence: a saved explicit choice, then the defaults of a manually chosen profile, then
// those of a reliably detected one, then the fallback's. Nothing here writes anything, so the
// automatic defaults never turn into saved choices.
export function resolvePresentation(prefs, detection) {
  const profile = PROFILE_IDS.includes(prefs?.profile) ? prefs.profile : 'auto';
  const manual = profile === 'desktop' || profile === 'handheld';
  const formFactor = manual ? profile : detection.formFactor;
  const profileSource = manual ? 'manual' : detection.reliable ? 'detected' : 'fallback';
  const defaults = PROFILE_DEFAULTS[formFactor];
  const camera = prefs?.camera ?? null;
  const controllerStyle = prefs?.controllerStyle ?? null;
  return Object.freeze({
    profile,
    formFactor,
    profileSource,
    detected: detection.formFactor,
    detectionSource: detection.source,
    device: detection.device,
    camera: camera ?? defaults.camera,
    cameraSource: camera ? 'saved' : profileSource,
    controllerStyle: controllerStyle ?? defaults.controllerStyle,
    controllerStyleSource: controllerStyle ? 'saved' : profileSource,
    defaults,
  });
}
