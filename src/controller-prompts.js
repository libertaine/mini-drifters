// Controller presentation styles, button glyphs and the truthful, context-sensitive action
// inventory behind the on-screen prompts (v0.13.0 CTRL-R2).
//
// Pure data and logic: every prompt maps to an input the game really handles on that screen and
// in that mode (verified against src/main.js; CONTROLLER_INTEGRATION.md). Adapted from the
// accepted CTRL-R0 research inventory (runtime 79307c4, src/ctrl-prompts.js).

// The three presentations the player can choose. They change how prompts, focus and guidance
// look, never what any button does. `researchId` ties each to its CTRL-R0 research variant and is never
// shown in a menu. The v0.12.0 presentation (research "Baseline", here "Legacy") is retired
// from the choices; its keyboard and mouse controls all remain.
export const CONTROLLER_STYLES = Object.freeze([
  Object.freeze({ id: 'minimalist', researchId: 'A', label: 'Minimalist', note: 'Compact prompts in place and a light focus ring. Brief start-line reminders.' }),
  Object.freeze({ id: 'native-console', researchId: 'B', label: 'Native Console', note: 'A full prompt bar, bold focus and a quick-control card on the line.' }),
  Object.freeze({ id: 'adaptive-arcade', researchId: 'C', label: 'Adaptive Arcade', note: 'Live prompts and coaching that fade once you know the skills.' }),
]);
export const CONTROLLER_STYLE_IDS = Object.freeze(CONTROLLER_STYLES.map((c) => c.id));
export const RETIRED_CONTROLLER_STYLE = 'legacy';

export function controllerStyleById(id) {
  return CONTROLLER_STYLES.find((c) => c.id === id) ?? CONTROLLER_STYLES[1];
}

// Semantic button/key glyph descriptors (rendered as original inline SVG or keycaps in controller-ui.js).
export const GLYPHS = Object.freeze({
  // Steam Deck / Standard Controller
  a: { kind: 'face', code: 'A', tone: 'green', aria: 'A button' },
  b: { kind: 'face', code: 'B', tone: 'red', aria: 'B button' },
  x: { kind: 'face', code: 'X', tone: 'blue', aria: 'X button' },
  y: { kind: 'face', code: 'Y', tone: 'amber', aria: 'Y button' },
  r2: { kind: 'trigger', code: 'R2', alt: 'RT', aria: 'R2 trigger' },
  l2: { kind: 'trigger', code: 'L2', alt: 'LT', aria: 'L2 trigger' },
  lstick: { kind: 'stick', code: 'L', aria: 'Left stick' },
  dpad: { kind: 'dpad', code: 'D-Pad', aria: 'D-Pad' },
  dpadUd: { kind: 'dpad-ud', code: '↑↓', aria: 'D-Pad Up or Down' },
  dpadLr: { kind: 'dpad-lr', code: '←→', aria: 'D-Pad Left or Right' },
  menu: { kind: 'pill', code: '≡', alt: 'Menu', aria: 'Menu button' },
  // Keyboard
  enter: { kind: 'key', code: 'Enter', aria: 'Enter key' },
  esc: { kind: 'key', code: 'Esc', aria: 'Escape key' },
  space: { kind: 'key', code: 'Space', aria: 'Spacebar' },
  arrows: { kind: 'key', code: '↑↓←→', aria: 'Arrow keys' },
  arrowsUd: { kind: 'key', code: '↑↓', aria: 'Up and Down arrows' },
  arrowsLr: { kind: 'key', code: '←→', aria: 'Left and Right arrows' },
  up: { kind: 'key', code: '↑', aria: 'Up arrow' },
  down: { kind: 'key', code: '↓', aria: 'Down arrow' },
  tab: { kind: 'key', code: 'Tab', aria: 'Tab key' },
  keyH: { kind: 'key', code: 'H', aria: 'H key' },
  keyV: { kind: 'key', code: 'V', aria: 'V key' },
  keyO: { kind: 'key', code: 'O', aria: 'O key' },
  keyP: { kind: 'key', code: 'P', aria: 'P key' },
  keyR: { kind: 'key', code: 'R', aria: 'R key' },
  keyG: { kind: 'key', code: 'G', aria: 'G key' },
  keyN: { kind: 'key', code: 'N', aria: 'N key' },
  // Mouse
  click: { kind: 'mouse', code: 'Click', aria: 'Click' },
  drag: { kind: 'mouse', code: 'Drag', aria: 'Drag slider' },
});

const act = (id, glyph, label, opts = {}) => Object.freeze({ id, glyph, label, ...opts });

export const SCREEN_TITLES = Object.freeze({
  menu: 'Main Menu',
  tracks: 'Tracks',
  garage: 'Garage',
  tour: 'Circuit Tour',
  'tour-intro': 'Tour Round',
  'tour-result': 'Round Result',
  'tour-final': 'Tour Final',
  challenges: 'Gymkhana',
  missions: 'Getaway',
  environments: 'Getaway Environments',
  options: 'Options',
  help: 'How to Play',
  'controls-ref': 'Controller Reference',
  paused: 'Paused',
  results: 'Run Results',
  'gymkhana-results': 'Challenge Results',
  done: 'Lesson Complete',
  'confirm-dialog': 'Confirm',
  'driving-normal': 'Circuit Run',
  'driving-practice': 'Practice Pad',
  'driving-tutorial': 'Driving Lesson',
  'driving-gymkhana': 'Gymkhana',
  'driving-getaway': 'Getaway',
});

// Returns the truthful, verified action list for the current screen, focused control,
// active input device, and game state. Never advertises unavailable actions.
export function resolveScreenActions({
  screen = 'menu',
  device = 'controller',
  style = 'native-console',
  focusKind = 'button', // 'button' | 'radio' | 'range' | 'vehicle-pill' | 'primary'
  focusActionLabel = 'Select',
  isGetaway = false,
  ghostAvailable = true,
  hasTourJoker = false,
  canTourRestart = true,
  isTourRound = false,
} = {}) {
  const isPad = device === 'controller';
  const isMouse = device === 'mouse';

  if (screen === 'confirm-dialog') {
    if (isPad) {
      return [
        act('choose', 'dpadLr', 'Choose'),
        act('confirm', 'a', 'Confirm'),
        act('cancel', 'b', 'Cancel'),
      ];
    }
    if (isMouse) return [act('click', 'click', 'Choose option'), act('cancel', 'esc', 'Cancel')];
    return [
      act('choose', 'arrowsLr', 'Choose'),
      act('confirm', 'enter', 'Confirm'),
      act('cancel', 'esc', 'Cancel'),
    ];
  }

  if (screen === 'controls-ref') {
    if (isPad) {
      return [
        ...(style !== 'minimalist' ? [act('tab', 'dpadLr', 'Switch Tab')] : []),
        act('close', 'b', 'Close'),
      ];
    }
    if (isMouse) return [act('click', 'click', 'Switch tab or close'), act('close', 'esc', 'Close')];
    return [
      ...(style !== 'minimalist' ? [act('tab', 'arrowsLr', 'Switch Tab')] : []),
      act('close', 'esc', 'Close'),
    ];
  }

  if (screen === 'menu') {
    if (isPad) {
      const list = [];
      if (focusKind === 'radio') list.push(act('handling', 'dpadLr', 'Change Handling'));
      list.push(act('nav', 'dpadUd', 'Navigate'));
      if (focusKind !== 'radio') list.push(act('confirm', 'a', focusActionLabel || 'Select', { primary: true }));
      return list;
    }
    if (isMouse) {
      return [
        act('click', 'click', 'Choose mode or handling'),
        act('garage', 'keyV', 'Garage'),
        act('options', 'keyO', 'Options'),
      ];
    }
    return [
      act('nav', 'arrowsUd', 'Navigate'),
      act('confirm', 'enter', 'Select', { primary: true }),
      act('handling', 'keyH', 'Handling'),
      act('garage', 'keyV', 'Garage'),
      act('options', 'keyO', 'Options'),
    ];
  }

  if (screen === 'tracks') {
    if (isPad) {
      return [
        act('track', 'dpadLr', 'Change Track'),
        act('nav', 'dpadUd', 'Navigate'),
        act('confirm', 'a', focusKind === 'vehicle-pill' ? 'Open Garage' : focusActionLabel || 'Start', { primary: true }),
        act('back', 'b', 'Back'),
      ];
    }
    if (isMouse) {
      return [
        act('click', 'click', 'Pick track or Start'),
        act('handling', 'keyH', 'Handling'),
        act('garage', 'keyV', 'Garage'),
        act('back', 'esc', 'Back'),
      ];
    }
    return [
      act('track', 'arrowsLr', 'Change Track'),
      act('confirm', 'enter', 'Start', { primary: true }),
      act('handling', 'keyH', 'Handling'),
      act('garage', 'keyV', 'Garage'),
      act('back', 'esc', 'Back'),
    ];
  }

  if (screen === 'garage') {
    if (isPad) {
      const lrLabel = focusKind === 'radio' ? 'Switch Selection' : 'Move';
      return [
        act('switch', 'dpadLr', lrLabel),
        act('nav', 'dpadUd', 'Section'),
        act('confirm', 'a', focusActionLabel || 'Continue', { primary: true }),
        act('back', 'b', 'Back'),
      ];
    }
    if (isMouse) {
      return [
        act('click', 'click', 'Pick car or handling'),
        act('back', 'esc', 'Back'),
      ];
    }
    return [
      act('switch', 'arrowsLr', 'Switch Car'),
      act('handling', 'keyH', 'Handling'),
      act('confirm', 'enter', 'Drive Tracks', { primary: true }),
      act('back', 'esc', 'Back'),
    ];
  }

  if (screen === 'tour') {
    if (isPad) {
      const list = [];
      if (focusKind === 'radio') list.push(act('opt', 'dpadLr', 'Change Option'));
      list.push(act('nav', 'dpadUd', 'Navigate'));
      list.push(act('confirm', 'a', focusKind === 'vehicle-pill' ? 'Open Garage' : focusActionLabel || 'Confirm', { primary: true }));
      list.push(act('back', 'b', 'Back'));
      return list;
    }
    if (isMouse) {
      return [
        act('click', 'click', 'Configure or Start Tour'),
        act('handling', 'keyH', 'Handling'),
        act('garage', 'keyV', 'Garage'),
        act('back', 'esc', 'Back'),
      ];
    }
    return [
      act('opt', 'arrowsLr', 'Change Option'),
      act('confirm', 'enter', 'Start / Continue', { primary: true }),
      act('handling', 'keyH', 'Handling'),
      act('garage', 'keyV', 'Garage'),
      act('back', 'esc', 'Back'),
    ];
  }

  if (screen === 'tour-intro') {
    if (isPad) {
      return [
        act('nav', 'dpadLr', 'Choose Action'),
        act('confirm', 'a', hasTourJoker ? focusActionLabel || 'Drive / Joker' : focusActionLabel || 'Drive', { primary: true }),
        act('drive', 'menu', 'Drive'),
        act('back', 'b', 'Save & Leave'),
      ];
    }
    if (isMouse) return [act('click', 'click', 'Drive or Play Joker'), act('back', 'esc', 'Save & Leave')];
    return [
      act('confirm', 'enter', 'Drive', { primary: true }),
      act('options', 'keyO', 'Options'),
      act('radio', 'keyN', 'Radio'),
      act('back', 'esc', 'Save & Leave'),
    ];
  }

  if (screen === 'tour-result' || screen === 'tour-final') {
    const primaryLbl = screen === 'tour-final' ? 'Rematch' : 'Next Round';
    const backLbl = screen === 'tour-final' ? 'Tour Menu' : 'Save & Leave';
    if (isPad) {
      return [
        act('nav', 'dpadLr', 'Choose Action'),
        act('confirm', 'a', focusActionLabel || primaryLbl, { primary: true }),
        act('back', 'b', backLbl),
      ];
    }
    if (isMouse) return [act('click', 'click', 'Choose action'), act('back', 'esc', backLbl)];
    return [
      act('confirm', 'enter', primaryLbl, { primary: true }),
      act('options', 'keyO', 'Options'),
      act('back', 'esc', backLbl),
    ];
  }

  if (screen === 'challenges' || screen === 'environments') {
    const itemName = screen === 'environments' ? 'Environment' : 'Challenge';
    const backName = screen === 'environments' ? 'Missions' : 'Back';
    if (isPad) {
      return [
        act('pick', 'dpadLr', `Change ${itemName}`),
        act('nav', 'dpadUd', 'Navigate'),
        act('confirm', 'a', focusKind === 'vehicle-pill' ? 'Open Garage' : focusActionLabel || 'Start', { primary: true }),
        act('back', 'b', backName),
      ];
    }
    if (isMouse) {
      return [
        act('click', 'click', `Pick ${itemName.toLowerCase()} or Start`),
        act('handling', 'keyH', 'Handling'),
        act('garage', 'keyV', 'Garage'),
        act('back', 'esc', backName),
      ];
    }
    return [
      act('pick', 'arrowsLr', `Change ${itemName}`),
      act('confirm', 'enter', 'Start', { primary: true }),
      act('handling', 'keyH', 'Handling'),
      act('garage', 'keyV', 'Garage'),
      act('back', 'esc', backName),
    ];
  }

  if (screen === 'missions') {
    if (isPad) {
      return [
        act('nav', 'dpadUd', 'Choose Mission'),
        act('confirm', 'a', focusActionLabel || 'Select', { primary: true }),
        act('back', 'b', 'Back'),
      ];
    }
    if (isMouse) return [act('click', 'click', 'Choose mission'), act('back', 'esc', 'Back')];
    return [
      act('nav', 'arrowsUd', 'Choose Mission'),
      act('confirm', 'enter', 'Select', { primary: true }),
      act('back', 'esc', 'Back'),
    ];
  }

  if (screen === 'options') {
    if (isPad) {
      const list = [];
      if (focusKind === 'range') list.push(act('adjust', 'dpadLr', 'Volume ±5%'));
      else if (focusKind === 'radio') list.push(act('adjust', 'dpadLr', 'Switch Option'));
      list.push(act('nav', 'dpadUd', 'Navigate'));
      if (focusKind === 'button') list.push(act('confirm', 'a', focusActionLabel || 'Select', { primary: true }));
      list.push(act('back', 'b', 'Done'));
      return list;
    }
    if (isMouse) {
      return [
        act('click', 'click', 'Select station or ghost'),
        act('drag', 'drag', 'Adjust volume'),
        act('back', 'esc', 'Done'),
      ];
    }
    return [
      act('nav', 'tab', 'Move'),
      act('adjust', 'arrowsLr', 'Adjust'),
      act('back', 'esc', 'Done'),
    ];
  }

  if (screen === 'help') {
    if (isPad) {
      return [
        act('nav', 'dpadLr', 'Choose'),
        act('confirm', 'a', focusActionLabel || 'Select', { primary: true }),
        act('back', 'b', 'Back'),
      ];
    }
    if (isMouse) return [act('click', 'click', 'Try driving lesson or go Back'), act('back', 'esc', 'Back')];
    return [
      act('nav', 'tab', 'Move'),
      act('confirm', 'enter', 'Select', { primary: true }),
      act('back', 'esc', 'Back'),
    ];
  }

  if (screen === 'paused') {
    if (isPad) {
      const aLabel = focusActionLabel || 'Select';
      return [
        act('nav', 'dpadUd', 'Navigate'),
        act('confirm', 'a', aLabel, { primary: true }),
        act('resume', 'b', aLabel === 'Resume' ? 'Back' : 'Resume'),
        act('menu', 'menu', 'Resume'),
      ];
    }
    if (isMouse) {
      return [
        act('click', 'click', 'Choose action'),
        act('resume', 'keyP', 'Resume'),
        ...(!isTourRound || canTourRestart ? [act('restart', 'keyR', 'Restart')] : []),
      ];
    }
    return [
      act('nav', 'tab', 'Move'),
      act('resume', 'keyP', 'Resume', { primary: true }),
      ...(!isTourRound || canTourRestart ? [act('restart', 'keyR', 'Restart')] : []),
      act('options', 'keyO', 'Options'),
    ];
  }

  if (screen === 'results') {
    if (isPad) {
      return [
        act('nav', 'dpadLr', 'Choose Action'),
        act('confirm', 'a', focusActionLabel || 'Drive Again', { primary: true }),
        act('back', 'b', 'Title'),
      ];
    }
    if (isMouse) return [act('click', 'click', 'Drive again or return to title')];
    return [
      act('again', 'enter', 'Drive Again', { primary: true }),
      act('restart', 'keyR', 'Drive Again'),
      act('options', 'keyO', 'Options'),
    ];
  }

  if (screen === 'gymkhana-results') {
    const backLbl = isGetaway ? 'Environments' : 'Title';
    if (isPad) {
      return [
        act('nav', 'dpadLr', 'Choose Action'),
        act('confirm', 'a', focusActionLabel || 'Try Again', { primary: true }),
        act('back', 'b', backLbl),
      ];
    }
    if (isMouse) return [act('click', 'click', 'Try again or switch challenge')];
    return [
      act('again', 'keyR', 'Try Again', { primary: true }),
      act('nav', 'tab', 'Move'),
    ];
  }

  if (screen === 'done') {
    if (isPad) {
      return [
        act('nav', 'dpadLr', 'Choose Action'),
        act('confirm', 'a', focusActionLabel || 'Start Driving', { primary: true }),
        act('back', 'b', 'Title'),
      ];
    }
    if (isMouse) return [act('click', 'click', 'Start driving or practice again')];
    return [
      act('nav', 'tab', 'Move'),
      act('confirm', 'enter', 'Select', { primary: true }),
      act('back', 'esc', 'Title'),
    ];
  }

  // --- Driving modes (strictly truthful to main.js pollController & keydown) ---
  if (screen.startsWith('driving-')) {
    if (isPad) {
      const list = [
        act('steer', 'lstick', 'Steer'),
        act('gas', 'r2', 'Gas'),
        act('brake', 'l2', 'Brake / Rev'),
        act('handbrake', 'a', 'Handbrake'),
      ];
      if (screen === 'driving-normal' && ghostAvailable) list.push(act('ghost', 'x', 'Ghost'));
      if (screen === 'driving-gymkhana' || screen === 'driving-getaway') list.push(act('retry', 'x', 'Retry'));
      list.push(act('radio', 'y', 'Radio'));
      if (screen === 'driving-getaway') list.push(act('envs', 'b', 'Environments'));
      list.push(act('pause', 'menu', 'Pause'));
      return list;
    }
    const list = [
      act('steer', 'arrowsLr', 'Steer'),
      act('gas', 'up', 'Gas'),
      act('brake', 'down', 'Brake / Rev'),
      act('handbrake', 'space', 'Handbrake'),
    ];
    if (screen === 'driving-normal' && ghostAvailable) list.push(act('ghost', 'keyG', 'Ghost'));
    list.push(act('radio', 'keyN', 'Radio'));
    list.push(act('restart', 'keyR', screen === 'driving-gymkhana' || screen === 'driving-getaway' ? 'Retry' : 'Restart'));
    list.push(act('pause', 'keyP', 'Pause'));
    if (screen === 'driving-getaway') list.push(act('envs', 'esc', 'Environments'));
    else if (screen === 'driving-practice' || screen === 'driving-tutorial' || screen === 'driving-gymkhana') {
      list.push(act('exit', 'esc', 'Title'));
    }
    return list;
  }

  return [];
}

// Controller reference sections: one source shared by all three presentations.
export const CONTROLLER_REFERENCE_GROUPS = Object.freeze({
  driving: Object.freeze([
    { glyph: 'lstick', label: 'Left Stick', alt: '← →', action: 'Proportional steering & countersteering' },
    { glyph: 'r2', label: 'R2 / RT', alt: '↑', action: 'Analog acceleration (hold to drive & sustain slides)' },
    { glyph: 'l2', label: 'L2 / LT', alt: '↓', action: 'Analog brake, then hold to reverse' },
    { glyph: 'a', label: 'A', alt: 'Space', action: 'Handbrake — quick ~¼s tap while turning initiates a drift' },
    { glyph: 'x', label: 'X', alt: 'G / R', action: 'Toggle Ghost (Circuits) · Quick Retry (Gymkhana & Getaway)' },
    { glyph: 'y', label: 'Y', alt: 'N', action: 'Cycle Radio station while driving' },
    { glyph: 'b', label: 'B', alt: 'Esc', action: 'Return to Environments (Getaway only)' },
    { glyph: 'menu', label: 'Menu', alt: 'P', action: 'Pause run / open Pause menu' },
  ]),
  menus: Object.freeze([
    { glyph: 'dpad', label: 'D-Pad / L-Stick', alt: 'Arrows', action: 'Move selection & switch Tracks, Cars, Handling, Options' },
    { glyph: 'a', label: 'A', alt: 'Enter', action: 'Confirm / Select highlighted button' },
    { glyph: 'b', label: 'B', alt: 'Esc', action: 'Back one screen · Resume from Pause · Return to Title from Results' },
    { glyph: 'menu', label: 'Menu', alt: 'P', action: 'Resume immediately from Pause · Drive from Tour Round sheet' },
  ]),
  scoring: Object.freeze([
    { step: '1. SLIDE', detail: 'Turn into a corner at speed (~40 mph+) and tap A (~¼s) to break the rear loose. Countersteer with L-Stick while keeping R2 on.' },
    { step: '2. SWEET SPOT', detail: 'Hold 25°–50° drift angle on the road with speed. Slow slides or grass pay nothing.' },
    { step: '3. LINK (×2 / ×3)', detail: 'Chain another drift within 2 seconds before the grace bar empties to climb ×1 → ×2 → ×3.' },
    { step: '4. BANK vs RISK', detail: 'Straighten out and stay clean for 2 seconds to BANK points safely. Wall hits, spinouts, or staying off-track LOSE unbanked points!' },
  ]),
});
