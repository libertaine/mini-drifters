// Presentation settings coordinator (v0.13.0 CTRL-R2): the player's saved choices, the platform
// signal and the resolved presentation (profile, gameplay camera, controller presentation).
//
// The page owns no presentation state of its own: it asks here, and is told through onChange
// whenever something changes (a choice in Options, Restore presentation defaults, or the
// standalone app's hardware identification arriving after the page has started). Changes never
// touch the simulation, its timing or its input; main.js only re-points the renderer's camera and
// the controller UI's style.
import { PLATFORM_HINT_EVENT, detectFormFactor, readPlatformHint, resolvePresentation } from './presentation-profile.js';
import { NO_PRESENTATION_CHOICES, readPresentationPreferences, writePresentationPreferences } from './presentation-preferences.js';
import { CAMERA_IDS } from './camera.js';
import { CONTROLLER_STYLE_IDS } from './controller-prompts.js';
import { PROFILE_IDS } from './presentation-profile.js';

export function createPresentation({ storage = null, env = globalThis, onChange = null } = {}) {
  const loaded = readPresentationPreferences(storage);
  let prefs = loaded.prefs;
  const loadStatus = loaded.status;
  let lastWrite = null; // 'saved' | 'cleared' | 'unsaved' after the player's latest choice
  let hint = readPlatformHint(env);
  let detection = detectFormFactor(hint);
  let resolved = resolvePresentation(prefs, detection);

  function refresh() {
    const previous = resolved;
    resolved = resolvePresentation(prefs, detection);
    onChange?.(resolved, previous);
    return resolved;
  }

  function choose(patch) {
    prefs = Object.freeze({ ...prefs, ...patch });
    lastWrite = writePresentationPreferences(storage, prefs);
    return refresh();
  }

  // The standalone main process sends its hardware identification once the page has loaded.
  // It only ever changes what "Automatic" means; saved choices stay as they are.
  env?.addEventListener?.(PLATFORM_HINT_EVENT, () => {
    const next = readPlatformHint(env);
    if (!next) return;
    hint = next;
    detection = detectFormFactor(hint);
    refresh();
  });

  return {
    get resolved() { return resolved; },
    get prefs() { return prefs; },
    // Whether choices are being remembered: false when storage is missing or refused a write.
    get remembering() { return loadStatus !== 'unavailable' && lastWrite !== 'unsaved'; },
    setProfile(id) {
      if (!PROFILE_IDS.includes(id) || prefs.profile === id) return resolved;
      return choose({ profile: id });
    },
    setCamera(id) {
      if (!CAMERA_IDS.includes(id) || prefs.camera === id) return resolved;
      return choose({ camera: id });
    },
    setControllerStyle(id) {
      if (!CONTROLLER_STYLE_IDS.includes(id) || prefs.controllerStyle === id) return resolved;
      return choose({ controllerStyle: id });
    },
    // Back to Automatic and the profile's defaults. Touches nothing but this record.
    restoreDefaults() {
      lastWrite = writePresentationPreferences(storage, NO_PRESENTATION_CHOICES);
      if (lastWrite !== 'cleared') return false;
      prefs = NO_PRESENTATION_CHOICES;
      refresh();
      return true;
    },
    snapshot() {
      return {
        ...resolved,
        prefs: { ...prefs },
        loadStatus,
        lastWrite,
        remembering: loadStatus !== 'unavailable' && lastWrite !== 'unsaved',
        hint: hint ? { ...hint } : null,
      };
    },
  };
}
