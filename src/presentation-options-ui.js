// The Options sheet's presentation settings (v0.13.0 CTRL-R2): "Camera & Display" (presentation
// profile, gameplay camera) and "Controls & Interface" (controller presentation, the Controller
// layout reference, Restore presentation defaults). Built from the same data the game uses, so a
// menu can never offer a mode that does not exist. Research ids never appear here.
import { PROFILE_CHOICES } from './presentation-profile.js';
import { CAMERA_MODES, cameraById } from './camera.js';
import { CONTROLLER_STYLES, controllerStyleById } from './controller-prompts.js';

const FORM_FACTOR_NAME = Object.freeze({ desktop: 'Desktop', handheld: 'Handheld' });

function radioGroup(container, name, choices, noteId, onPick) {
  return choices.map((choice) => {
    const label = document.createElement('label');
    label.className = 'station';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = name;
    input.value = choice.id;
    input.setAttribute('aria-describedby', noteId);
    const text = document.createElement('span');
    text.textContent = choice.label;
    label.append(input, text);
    container.append(label);
    const select = () => { if (input.checked) onPick(choice.id); };
    input.addEventListener('change', select);
    // The checked camera or style can still be inherited. A click pins that choice.
    input.addEventListener('click', select);
    input.addEventListener('keydown', (event) => {
      if (event.code !== 'Space' || !input.checked) return;
      event.preventDefault();
      if (!event.repeat) select();
    });
    return input;
  });
}

export function profileNote(r) {
  const name = FORM_FACTOR_NAME[r.formFactor];
  if (r.profileSource === 'manual') return `${name} defaults, as chosen here.`;
  if (r.profileSource === 'detected') {
    return r.device === 'steam-deck' ? `Automatic: Steam Deck detected, so ${name} defaults.` : `Automatic: ${name.toLowerCase()} detected, so ${name} defaults.`;
  }
  return `Automatic: no handheld detected, so ${name} defaults.`;
}

const sourceNote = (source, r) => (source === 'saved' ? 'Your choice.' : `${FORM_FACTOR_NAME[r.formFactor]} default.`);

export function cameraNote(r) {
  return `${cameraById(r.camera).note} ${sourceNote(r.cameraSource, r)}`;
}

export function controllerStyleNote(r) {
  return `${controllerStyleById(r.controllerStyle).note} ${sourceNote(r.controllerStyleSource, r)}`;
}

export function createPresentationOptionsUi({ presentation, onOpenControls = null, $ = (id) => document.getElementById(id) }) {
  let restoreResult = null;
  const pick = (fn) => (id) => { restoreResult = null; fn(id); show(); };
  const profileInputs = radioGroup($('presentation-profiles'), 'presentation-profile', PROFILE_CHOICES, 'profile-note',
    pick((id) => presentation.setProfile(id)));
  const cameraInputs = radioGroup($('camera-modes'), 'camera-mode', CAMERA_MODES, 'camera-note',
    pick((id) => presentation.setCamera(id)));
  const styleInputs = radioGroup($('controller-styles'), 'controller-style', CONTROLLER_STYLES, 'controller-style-note',
    pick((id) => presentation.setControllerStyle(id)));

  const setText = (id, text) => {
    const el = $(id);
    if (el && el.textContent !== text) el.textContent = text;
  };

  function show() {
    const r = presentation.resolved;
    for (const input of profileInputs) input.checked = input.value === r.profile;
    for (const input of cameraInputs) input.checked = input.value === r.camera;
    for (const input of styleInputs) input.checked = input.value === r.controllerStyle;
    setText('profile-note', profileNote(r));
    setText('camera-note', cameraNote(r));
    let tail = '';
    if (restoreResult === 'cleared') tail = ' Presentation defaults restored.';
    else if (restoreResult === 'failed') tail = ' Defaults could not be saved. Current settings kept. Try again.';
    else if (!presentation.remembering) tail = ' Not saved: storage is unavailable, so this lasts until the game closes.';
    setText('controller-style-note', `${controllerStyleNote(r)}${tail}`);
  }

  $('presentation-restore').addEventListener('click', () => {
    restoreResult = presentation.restoreDefaults() ? 'cleared' : 'failed';
    show();
  });
  $('options-controls').addEventListener('click', (e) => onOpenControls?.(e.detail > 0 ? null : e.currentTarget));

  return { profileInputs, cameraInputs, styleInputs, show };
}
