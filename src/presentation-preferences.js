// The player's presentation choices: presentation profile, gameplay camera and controller
// presentation (v0.13.0 CTRL-R2). One small record under a key of its own, separate from the
// records, ghosts, Tours, sound, radio, vehicle and handling preferences, none of which it touches.
//
//   mini-drifters-presentation-v1 = {"version":1,"profile":"auto"|"desktop"|"handheld",
//                                    "camera":<camera id>|null,"controllerStyle":<style id>|null}
//
// null (and "auto") mean "no choice: follow the profile's defaults". The record is written only
// when the player makes a choice in Options, never at startup, and it is removed outright when
// nothing in it is a choice any more (Restore presentation defaults), so a player who never opens
// Options never has the key at all. v0.12.0 does not read it, so a downgrade ignores it and an
// upgrade back finds it again. Anything unreadable reads as "no choice"; a storage failure costs
// only the memory of the choice, which still applies for this visit.
import { CAMERA_IDS } from './camera.js';
import { PROFILE_IDS } from './presentation-profile.js';
import { CONTROLLER_STYLE_IDS } from './controller-prompts.js';

export const PRESENTATION_PREFERENCE_KEY = 'mini-drifters-presentation-v1';
export const PRESENTATION_SCHEMA_VERSION = 1;

export const NO_PRESENTATION_CHOICES = Object.freeze({ profile: 'auto', camera: null, controllerStyle: null });

export function sanitizePresentationPreferences(raw) {
  if (!raw || typeof raw !== 'object' || raw.version !== PRESENTATION_SCHEMA_VERSION) return null;
  return Object.freeze({
    profile: PROFILE_IDS.includes(raw.profile) ? raw.profile : 'auto',
    camera: CAMERA_IDS.includes(raw.camera) ? raw.camera : null,
    controllerStyle: CONTROLLER_STYLE_IDS.includes(raw.controllerStyle) ? raw.controllerStyle : null,
  });
}

// { prefs, status }: status is 'empty', 'ok', 'invalid' (present but unreadable: ignored, and
// left in place until the player's next choice replaces it) or 'unavailable' (no storage).
export function readPresentationPreferences(storage) {
  if (!storage) return { prefs: NO_PRESENTATION_CHOICES, status: 'unavailable' };
  let saved = null;
  try {
    saved = storage.getItem(PRESENTATION_PREFERENCE_KEY);
  } catch {
    return { prefs: NO_PRESENTATION_CHOICES, status: 'unavailable' };
  }
  if (saved === null || saved === undefined) return { prefs: NO_PRESENTATION_CHOICES, status: 'empty' };
  let parsed = null;
  try { parsed = JSON.parse(saved); } catch { /* invalid */ }
  const prefs = sanitizePresentationPreferences(parsed);
  return prefs ? { prefs, status: 'ok' } : { prefs: NO_PRESENTATION_CHOICES, status: 'invalid' };
}

export function hasPresentationChoices(prefs) {
  return Boolean(prefs && (prefs.profile !== 'auto' || prefs.camera || prefs.controllerStyle));
}

// Returns 'saved', 'cleared' or 'unsaved' (storage refused: the choice lasts this visit only).
export function writePresentationPreferences(storage, prefs) {
  const clean = sanitizePresentationPreferences({ version: PRESENTATION_SCHEMA_VERSION, ...prefs }) ?? NO_PRESENTATION_CHOICES;
  if (!storage) return 'unsaved';
  try {
    if (!hasPresentationChoices(clean)) {
      storage.removeItem(PRESENTATION_PREFERENCE_KEY);
      return 'cleared';
    }
    storage.setItem(PRESENTATION_PREFERENCE_KEY, JSON.stringify({ version: PRESENTATION_SCHEMA_VERSION, ...clean }));
    return 'saved';
  } catch {
    return 'unsaved';
  }
}
