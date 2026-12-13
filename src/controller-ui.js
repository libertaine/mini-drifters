// Controller presentation UI (v0.13.0 CTRL-R2).
//
// Builds and manages, for the three controller presentations (Minimalist, Native Console,
// Adaptive Arcade):
//   - original inline-SVG controller, keyboard and mouse glyphs (no external or proprietary art)
//   - the contextual prompt footer, focus styling hooks and in-place button badge swaps
//   - the driving HUD guidance: combo risk label, start-line reminder, coaching cue, mastery
//     toast and quick-action chips
//   - the Controller layout reference (Minimalist: compact table; Native Console: handheld
//     diagram with tabs; Adaptive Arcade: live input test with skill progress)
//   - a controller-accessible confirm dialog (Tour retire) and the device change toast
// Presentation only: it never changes a mapping, presses a button or touches the simulation.
// Adapted from the accepted CTRL-R0 research UI (runtime 79307c4, src/ctrl-ui.js); the research
// selector, research labels and simulated Exit Game are not part of production.

import { GLYPHS, SCREEN_TITLES, CONTROLLER_REFERENCE_GROUPS, resolveScreenActions } from './controller-prompts.js';
import { MASTERY_SKILLS } from './controller-guidance.js';

function svgNamespace() {
  return document.getElementById('track-preview')?.namespaceURI
    ?? document.querySelector('svg')?.namespaceURI
    ?? '';
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k === 'hidden') node.hidden = Boolean(v);
    else node.setAttribute(k, String(v));
  }
  for (const child of children) {
    if (child !== null && child !== undefined && child !== false) {
      node.append(typeof child === 'string' ? document.createTextNode(child) : child);
    }
  }
  return node;
}

function svgEl(tag, attrs = {}, children = []) {
  const ns = svgNamespace();
  const node = ns ? document.createElementNS(ns, tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  for (const child of children) {
    if (child) node.append(child);
  }
  return node;
}

// Original vector glyph badge (Steam Deck / keyboard / mouse).
export function createGlyphNode(glyphId, { compact = false } = {}) {
  const spec = GLYPHS[glyphId];
  if (!spec) return el('span', { className: 'ctrl-glyph ctrl-glyph-key', text: String(glyphId) });

  const cls = ['ctrl-glyph', `ctrl-glyph-${spec.kind}`];
  if (spec.tone) cls.push(`ctrl-tone-${spec.tone}`);
  if (compact) cls.push('ctrl-glyph-compact');

  const wrap = el('span', { className: cls.join(' '), 'aria-hidden': 'true' });

  if (spec.kind === 'dpad' || spec.kind === 'dpad-ud' || spec.kind === 'dpad-lr') {
    const svg = svgEl('svg', { viewBox: '0 0 24 24', class: 'ctrl-svg-icon' }, [
      svgEl('path', {
        d: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
        class: 'dpad-base',
      }),
      spec.kind === 'dpad-ud'
        ? svgEl('path', { d: 'M10 4h4v16h-4z', class: 'dpad-hi' })
        : spec.kind === 'dpad-lr'
          ? svgEl('path', { d: 'M4 10h16v4H4z', class: 'dpad-hi' })
          : svgEl('circle', { cx: '12', cy: '12', r: '2.2', class: 'dpad-hi' }),
    ]);
    wrap.append(svg);
    return wrap;
  }

  if (spec.kind === 'stick') {
    const svg = svgEl('svg', { viewBox: '0 0 24 24', class: 'ctrl-svg-icon' }, [
      svgEl('circle', { cx: '12', cy: '12', r: '9', class: 'stick-ring' }),
      svgEl('circle', { cx: '12', cy: '12', r: '5.2', class: 'stick-cap' }),
      svgEl('text', { x: '12', y: '15', 'text-anchor': 'middle', class: 'stick-txt' }),
    ]);
    svg.querySelector('.stick-txt').textContent = 'L';
    wrap.append(svg);
    return wrap;
  }

  if (spec.kind === 'mouse') {
    const svg = svgEl('svg', { viewBox: '0 0 20 24', class: 'ctrl-svg-icon' }, [
      svgEl('rect', { x: '3', y: '2', width: '14', height: '20', rx: '7', class: 'mouse-body' }),
      svgEl('line', { x1: '10', y1: '2', x2: '10', y2: '10', class: 'mouse-div' }),
      svgEl('line', { x1: '10', y1: '5', x2: '10', y2: '8.5', class: 'mouse-wheel' }),
    ]);
    wrap.append(svg, el('span', { className: 'ctrl-mouse-lbl', text: spec.code }));
    return wrap;
  }

  if (spec.kind === 'pill') {
    const svg = svgEl('svg', { viewBox: '0 0 22 18', class: 'ctrl-svg-icon ctrl-svg-pill' }, [
      svgEl('line', { x1: '4', y1: '4.5', x2: '18', y2: '4.5', class: 'pill-stroke' }),
      svgEl('line', { x1: '4', y1: '9', x2: '18', y2: '9', class: 'pill-stroke' }),
      svgEl('line', { x1: '4', y1: '13.5', x2: '18', y2: '13.5', class: 'pill-stroke' }),
    ]);
    wrap.append(svg);
    return wrap;
  }

  wrap.textContent = spec.code;
  return wrap;
}


// Original vector handheld/gamepad schematic SVG (no proprietary artwork).
function buildHandheldDiagramSvg({ interactive = false } = {}) {
  const svg = svgEl('svg', {
    viewBox: '0 0 640 270',
    class: `ctrl-diagram-svg${interactive ? ' is-interactive' : ''}`,
    role: 'img',
    'aria-label': 'Handheld controller button layout diagram',
  });

  // Outer handheld chassis silhouette (original geometric motorsport schematic)
  const chassis = svgEl('g', { class: 'diag-chassis' }, [
    // Left & right trigger shoulders
    svgEl('path', { d: 'M142 42 Q146 22 174 22 L230 22 Q244 22 246 42 Z', class: 'diag-part diag-trigger', 'data-part': 'l2' }),
    svgEl('path', { d: 'M394 42 Q396 22 410 22 L466 22 Q494 22 498 42 Z', class: 'diag-part diag-trigger', 'data-part': 'r2' }),
    // Main handheld grip body
    svgEl('path', {
      d: 'M132 46 L508 46 Q550 46 558 88 L566 198 Q568 238 524 242 L470 242 Q446 242 436 220 L204 220 Q194 242 170 242 L116 242 Q72 238 74 198 L82 88 Q90 46 132 46 Z',
      class: 'diag-body',
    }),
    // Center recessed screen panel
    svgEl('rect', { x: '226', y: '62', width: '188', height: '120', rx: '8', class: 'diag-screen' }),
    // Racing stripe detail across top of schematic screen
    svgEl('rect', { x: '226', y: '62', width: '116', height: '5', class: 'diag-stripe-burnt' }),
    svgEl('rect', { x: '344', y: '62', width: '42', height: '5', class: 'diag-stripe-amber' }),
    svgEl('rect', { x: '388', y: '62', width: '26', height: '5', class: 'diag-stripe-ink' }),
  ]);

  const screenTitle = svgEl('text', { x: '320', y: '108', 'text-anchor': 'middle', class: 'diag-screen-title' });
  screenTitle.textContent = 'MINI DRIFTERS';
  const screenSub = svgEl('text', { x: '320', y: '128', 'text-anchor': 'middle', class: 'diag-screen-sub', 'data-part': 'live-readout' });
  screenSub.textContent = interactive ? 'PRESS ANY CONTROL TO TEST' : 'STEAM DECK / STANDARD PAD';

  // Live analog gauges inside the screen (Adaptive Arcade live test)
  const liveMeters = svgEl('g', { class: 'diag-live-meters' });
  if (interactive) {
    liveMeters.append(
      svgEl('text', { x: '240', y: '150', class: 'diag-meter-lbl' }),
      svgEl('rect', { x: '266', y: '141', width: '112', height: '10', rx: '3', class: 'diag-meter-bg' }),
      svgEl('rect', { x: '266', y: '141', width: '0', height: '10', rx: '3', class: 'diag-meter-fill diag-meter-l2', 'data-part': 'l2-bar' }),
      svgEl('text', { x: '384', y: '150', class: 'diag-meter-val', 'data-part': 'l2-val' }),
      svgEl('text', { x: '240', y: '169', class: 'diag-meter-lbl' }),
      svgEl('rect', { x: '266', y: '160', width: '112', height: '10', rx: '3', class: 'diag-meter-bg' }),
      svgEl('rect', { x: '266', y: '160', width: '0', height: '10', rx: '3', class: 'diag-meter-fill diag-meter-r2', 'data-part': 'r2-bar' }),
      svgEl('text', { x: '384', y: '169', class: 'diag-meter-val', 'data-part': 'r2-val' }),
    );
    const lbls = liveMeters.querySelectorAll('.diag-meter-lbl');
    lbls[0].textContent = 'L2';
    lbls[1].textContent = 'R2';
    liveMeters.querySelector('[data-part="l2-val"]').textContent = '0%';
    liveMeters.querySelector('[data-part="r2-val"]').textContent = '0%';
  }

  // Left Stick
  const lstick = svgEl('g', { class: 'diag-part diag-stick', 'data-part': 'lstick' }, [
    svgEl('circle', { cx: '176', cy: '104', r: '24', class: 'diag-stick-well' }),
    svgEl('circle', { cx: '176', cy: '104', r: '14', class: 'diag-stick-cap', 'data-part': 'lstick-dot' }),
  ]);

  // D-Pad
  const dpad = svgEl('g', { class: 'diag-dpad' }, [
    svgEl('rect', { x: '118', y: '146', width: '18', height: '18', rx: '3', class: 'diag-part diag-dpad-arm', 'data-part': 'up' }),
    svgEl('rect', { x: '118', y: '182', width: '18', height: '18', rx: '3', class: 'diag-part diag-dpad-arm', 'data-part': 'down' }),
    svgEl('rect', { x: '100', y: '164', width: '18', height: '18', rx: '3', class: 'diag-part diag-dpad-arm', 'data-part': 'left' }),
    svgEl('rect', { x: '136', y: '164', width: '18', height: '18', rx: '3', class: 'diag-part diag-dpad-arm', 'data-part': 'right' }),
    svgEl('rect', { x: '118', y: '164', width: '18', height: '18', class: 'diag-dpad-center' }),
  ]);

  // View & Menu pills (pure geometric SVG — zero font-dependent Unicode glyphs). View has no
  // action in the game, so it is drawn without a callout.
  const viewBtn = svgEl('g', { class: 'diag-part diag-sys', 'data-part': 'view' }, [
    svgEl('rect', { x: '192', y: '62', width: '24', height: '13', rx: '6', class: 'diag-sys-pill' }),
    svgEl('rect', { x: '198', y: '64.5', width: '6.5', height: '5.5', rx: '1', class: 'diag-sys-mark' }),
    svgEl('rect', { x: '202.5', y: '67', width: '6.5', height: '5.5', rx: '1', class: 'diag-sys-mark-front' }),
  ]);

  const menuBtn = svgEl('g', { class: 'diag-part diag-sys', 'data-part': 'menu' }, [
    svgEl('rect', { x: '424', y: '62', width: '24', height: '13', rx: '6', class: 'diag-sys-pill' }),
    svgEl('line', { x1: '430', y1: '65.5', x2: '442', y2: '65.5', class: 'diag-sys-mark' }),
    svgEl('line', { x1: '430', y1: '68.5', x2: '442', y2: '68.5', class: 'diag-sys-mark' }),
    svgEl('line', { x1: '430', y1: '71.5', x2: '442', y2: '71.5', class: 'diag-sys-mark' }),
  ]);

  // Face buttons ABXY
  const faceSpec = [
    { id: 'y', cx: '506', cy: '94', letter: 'Y', cls: 'tone-amber' },
    { id: 'x', cx: '482', cy: '118', letter: 'X', cls: 'tone-blue' },
    { id: 'b', cx: '530', cy: '118', letter: 'B', cls: 'tone-red' },
    { id: 'a', cx: '506', cy: '142', letter: 'A', cls: 'tone-green' },
  ];
  const faces = svgEl('g', { class: 'diag-faces' }, faceSpec.map((f) => {
    const g = svgEl('g', { class: `diag-part diag-face ${f.cls}`, 'data-part': f.id }, [
      svgEl('circle', { cx: f.cx, cy: f.cy, r: '12.5', class: 'diag-face-circle' }),
      svgEl('text', { x: f.cx, y: String(Number(f.cy) + 4.5), 'text-anchor': 'middle', class: 'diag-face-txt' }),
    ]);
    g.querySelector('text').textContent = f.letter;
    return g;
  }));

  // Callout lines & crisp Steam Deck labels
  const callouts = [
    { x1: 186, y1: 22, x2: 70, y2: 22, tx: 10, ty: 26, anchor: 'start', key: 'L2 / LT', desc: 'Brake & Reverse' },
    { x1: 454, y1: 22, x2: 570, y2: 22, tx: 630, ty: 26, anchor: 'end', key: 'R2 / RT', desc: 'Analog Gas' },
    { x1: 152, y1: 104, x2: 72, y2: 104, tx: 10, ty: 100, anchor: 'start', key: 'L-STICK', desc: 'Steer / Menus' },
    { x1: 100, y1: 173, x2: 72, y2: 173, tx: 10, ty: 170, anchor: 'start', key: 'D-PAD', desc: 'Menu Move' },
    { x1: 518, y1: 90, x2: 574, y2: 78, tx: 630, ty: 78, anchor: 'end', key: 'Y', desc: 'Radio Station' },
    { x1: 542, y1: 118, x2: 574, y2: 118, tx: 630, ty: 118, anchor: 'end', key: 'B', desc: 'Back / Getaway' },
    { x1: 518, y1: 146, x2: 574, y2: 158, tx: 630, ty: 158, anchor: 'end', key: 'A', desc: 'Handbrake / OK' },
    { points: '482,131 482,198 574,198', tx: 630, ty: 198, anchor: 'end', key: 'X', desc: 'Ghost / Retry' },
    { x1: 436, y1: 75, x2: 436, y2: 248, tx: 428, ty: 256, anchor: 'end', key: 'MENU', desc: 'Pause / Resume' },
  ];
  const calloutGroup = svgEl('g', { class: 'diag-callouts' });
  for (const c of callouts) {
    if (c.points) {
      calloutGroup.append(svgEl('polyline', { points: c.points, fill: 'none', class: 'diag-line' }));
    } else {
      calloutGroup.append(svgEl('line', { x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2, class: 'diag-line' }));
    }
    const k = svgEl('text', { x: c.tx, y: c.ty, 'text-anchor': c.anchor, class: 'diag-key-lbl' });
    k.textContent = c.key;
    const d = svgEl('text', { x: c.tx, y: c.ty + 14, 'text-anchor': c.anchor, class: 'diag-desc-lbl' });
    d.textContent = c.desc;
    calloutGroup.append(k, d);
  }

  svg.append(chassis, screenTitle, screenSub, liveMeters, lstick, dpad, viewBtn, menuBtn, faces, calloutGroup);
  return svg;
}

export function createControllerUi({ store, onRefreshActiveScreen }) {
  // The keyboard hint inside each button, so the keyboard text can come back after a controller swap.
  const trackedBadgeSelectors = [
    '#handling-label',
    '#track-label',
    '#garage-menu .garage-handling-box .track-label',
    '.title-menu .options-open',
    '#tracks-menu #start',
    '#tracks-menu #tracks-back',
    '#garage-menu #garage-drive',
    '#garage-menu #garage-back',
    '#tour-menu #tour-resume',
    '#tour-menu #tour-back',
    '#tour-round #tour-drive',
    '#tour-round #tour-round-leave',
    '#tour-result #tour-next',
    '#tour-result #tour-result-leave',
    '#tour-final #tour-rematch',
    '#tour-final #tour-exit',
    '#getaway-menu #getaway-back',
    '#gymkhana-menu #gymkhana-start',
    '#gymkhana-menu #gymkhana-back',
    '#gymkhana-results #gymkhana-again',
    '#paused .options-open',
    '#paused #restart',
    '#results #again',
    '#results .options-open',
    '#tutorial-done .return-title',
    '#help #help-back',
    '#options #options-close',
  ];
  const originalSpanMeta = new Map();
  for (const sel of trackedBadgeSelectors) {
    const node = document.querySelector(sel);
    const span = node?.querySelector('span');
    if (node && span) {
      originalSpanMeta.set(sel, { node, span, text: span.textContent });
    }
  }

  // --- Presentation DOM ---

  // 1. Contextual Action Footer / Legend (shared container, styled per presentation)
  const footerEl = el('div', { id: 'ctrl-footer', className: 'ctrl-footer', hidden: true, 'aria-live': 'polite' });
  const footerLeft = el('div', { className: 'ctrl-footer-left' });
  const footerCrumb = el('span', { id: 'ctrl-footer-crumb', className: 'ctrl-footer-crumb' });
  const footerDevice = el('span', { id: 'ctrl-footer-device', className: 'ctrl-footer-device' });
  footerLeft.append(footerCrumb, footerDevice);
  const footerActions = el('div', { id: 'ctrl-footer-actions', className: 'ctrl-footer-actions' });
  footerEl.append(footerLeft, footerActions);
  document.body.append(footerEl);

  // 2. HUD Risk Sub-label (inside #combo) & Live Onboarding / Mastery containers (inside #hud)
  const comboEl = document.getElementById('combo');
  const comboRiskEl = el('div', { id: 'ctrl-combo-risk', className: 'ctrl-combo-risk', hidden: true });
  comboEl?.append(comboRiskEl);

  const hudEl = document.getElementById('hud');
  const gridCardEl = el('div', { id: 'ctrl-grid-reminder', className: 'ctrl-grid-reminder', hidden: true, 'aria-live': 'polite' });
  const liveCueEl = el('div', { id: 'ctrl-live-cue', className: 'ctrl-live-cue', hidden: true, 'aria-live': 'polite' });
  const masteryToastEl = el('div', { id: 'ctrl-mastery-toast', className: 'ctrl-mastery-toast', hidden: true, 'aria-live': 'polite' });
  const hudQuickEl = el('div', { id: 'ctrl-hud-quick', className: 'ctrl-hud-quick', hidden: true });
  hudEl?.append(gridCardEl, liveCueEl, masteryToastEl, hudQuickEl);

  // 3. Disconnect / Reconnect / Device Toast
  const toastEl = el('div', { id: 'ctrl-device-toast', className: 'ctrl-device-toast', role: 'status', 'aria-live': 'polite', hidden: true });
  document.body.append(toastEl);

  // 4. Controller Reference Modal (#ctrl-controls-ref)
  const controlsOverlay = el('section', {
    id: 'ctrl-controls-ref',
    className: 'overlay ctrl-modal-overlay',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-labelledby': 'ctrl-ref-title',
    hidden: true,
  });
  const controlsSheet = el('div', { className: 'sheet ctrl-ref-sheet' });
  const controlsHead = el('div', { className: 'ctrl-ref-head' }, [
    el('div', {}, [
      el('p', { id: 'ctrl-ref-eyebrow', className: 'eyebrow', text: 'Controller & Controls Reference' }),
      el('h2', { id: 'ctrl-ref-title', className: 'sheet-title', text: 'Controls' }),
    ]),
    el('div', { id: 'ctrl-ref-tabs', className: 'ctrl-ref-tabs', role: 'tablist', 'aria-label': 'Reference sections' }),
  ]);
  const controlsBody = el('div', { id: 'ctrl-ref-body', className: 'ctrl-ref-body' });
  const controlsCloseBtn = el('button', { id: 'ctrl-ref-close', type: 'button', text: 'Close' });
  const controlsActions = el('div', { className: 'actions ctrl-ref-actions' }, [controlsCloseBtn]);
  controlsSheet.append(controlsHead, controlsBody, controlsActions);
  controlsOverlay.append(controlsSheet);
  document.body.append(controlsOverlay);

  // 5. Confirmation Modal (#ctrl-confirm-modal)
  const confirmOverlay = el('section', {
    id: 'ctrl-confirm-modal',
    className: 'overlay ctrl-modal-overlay',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-labelledby': 'ctrl-confirm-title',
    'aria-describedby': 'ctrl-confirm-body ctrl-confirm-note ctrl-confirm-status',
    hidden: true,
  });
  const confirmSheet = el('div', { className: 'sheet small ctrl-confirm-sheet' });
  const confirmEyebrow = el('p', { id: 'ctrl-confirm-eyebrow', className: 'eyebrow' });
  const confirmTitle = el('h2', { id: 'ctrl-confirm-title', className: 'sheet-title' });
  const confirmBody = el('p', { id: 'ctrl-confirm-body', className: 'pitch' });
  const confirmNote = el('p', { id: 'ctrl-confirm-note', className: 'stats-note' });
  const confirmCancelBtn = el('button', { id: 'ctrl-confirm-cancel', type: 'button', text: 'Cancel' });
  const confirmAcceptBtn = el('button', { id: 'ctrl-confirm-accept', type: 'button', className: 'quiet ctrl-danger-btn', text: 'Confirm' });
  const confirmActions = el('div', { className: 'actions ctrl-confirm-actions' }, [confirmCancelBtn, confirmAcceptBtn]);
  const confirmStatus = el('p', { id: 'ctrl-confirm-status', className: 'stats-note', role: 'status', hidden: true });
  confirmSheet.append(confirmEyebrow, confirmTitle, confirmBody, confirmNote, confirmActions, confirmStatus);
  confirmOverlay.append(confirmSheet);
  document.body.append(confirmOverlay);


  // --- Internal UI State ---
  let controlsOpen = false;
  let controlsOpener = null;
  let controlsTab = 'diagram'; // 'diagram' | 'driving' | 'menus' | 'scoring'
  let confirmState = null;     // { kind, opener, onConfirm }
  let activeStyle = 'native-console';
  let activeDevice = 'keyboard';
  let toastTimer = null;
  let lastFooterKey = '';
  let lastGridKey = '';
  let lastCueKey = '';
  let lastToastKey = '';
  let lastHudQuickKey = '';
  let liveDiagramSvg = null;

  function showToast(text, { tone = 'info', ms = 3200 } = {}) {
    toastEl.textContent = text;
    toastEl.dataset.tone = tone;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms);
  }

  // --- Controller Reference Screen (distinct per presentation) ---
  const REF_TABS = [
    { id: 'diagram', label: 'Controller Map' },
    { id: 'driving', label: 'Driving' },
    { id: 'menus', label: 'Menus' },
    { id: 'scoring', label: 'Drift Scoring' },
  ];

  function renderControlsTable(groupKey) {
    const rows = CONTROLLER_REFERENCE_GROUPS[groupKey] ?? [];
    if (groupKey === 'scoring') {
      return el('div', { className: 'ctrl-scoring-guide' }, rows.map((r) => el('div', { className: 'ctrl-scoring-step' }, [
        el('strong', { className: 'ctrl-scoring-tag', text: r.step }),
        el('p', { text: r.detail }),
      ])));
    }
    return el('div', { className: 'ctrl-ref-table' }, rows.map((row) => el('div', { className: 'ctrl-ref-row' }, [
      el('div', { className: 'ctrl-ref-keys' }, [
        createGlyphNode(row.glyph),
        el('span', { className: 'ctrl-ref-name', text: row.label }),
        el('span', { className: 'ctrl-ref-alt', text: `Key: ${row.alt}` }),
      ]),
      el('div', { className: 'ctrl-ref-action', text: row.action }),
    ])));
  }

  function renderControlsBody() {
    const tabsEl = document.getElementById('ctrl-ref-tabs');
    const eyebrow = document.getElementById('ctrl-ref-eyebrow');
    liveDiagramSvg = null;

    if (activeStyle === 'minimalist') {
      // Minimalist: compact 2-column text & pill action table, zero heavy chrome
      eyebrow.textContent = 'Minimalist Action Reference · Driving & Menus';
      tabsEl.replaceChildren();
      tabsEl.hidden = true;
      controlsSheet.dataset.refStyle = 'table';
      controlsBody.replaceChildren(
        el('div', { className: 'ctrl-ref-cols' }, [
          el('section', {}, [
            el('h3', { text: 'Driving' }),
            renderControlsTable('driving'),
          ]),
          el('section', {}, [
            el('h3', { text: 'Menus & Scoring' }),
            renderControlsTable('menus'),
            el('div', { className: 'ctrl-ref-mini-scoring' }, [
              el('strong', { text: 'Drift Banking: ' }),
              'Hold 25°–50° slides to build unbanked points. Link within 2s for ×2/×3. Straighten up for 2s to BANK safely; walls, spinouts, or grass lose unbanked points.',
            ]),
          ]),
        ]),
      );
      return;
    }

    // Native Console & Adaptive Arcade: tabbed visual reference (static diagram + tabs; or live input schematic + skill progress)
    const isInteractive = activeStyle === 'adaptive-arcade';
    eyebrow.textContent = isInteractive
      ? 'Interactive Live-Input Controller Test & Scoring Flow'
      : 'Steam Deck & Standard Controller Visual Layout';
    controlsSheet.dataset.refStyle = isInteractive ? 'interactive' : 'diagram';
    tabsEl.hidden = false;
    tabsEl.replaceChildren(...REF_TABS.map((tab) => {
      const btn = el('button', {
        type: 'button',
        role: 'tab',
        className: 'ctrl-ref-tab',
        dataset: { tab: tab.id, active: tab.id === controlsTab ? 'true' : 'false' },
        'aria-selected': tab.id === controlsTab ? 'true' : 'false',
        text: tab.label,
      });
      btn.addEventListener('click', () => {
        controlsTab = tab.id;
        renderControlsBody();
        if (activeDevice === 'controller') {
          const activeBtn = tabsEl.querySelector(`[data-tab="${controlsTab}"]`);
          activeBtn?.focus();
          activeBtn?.classList.add('controller-focus');
        }
      });
      return btn;
    }));

    if (controlsTab === 'diagram') {
      liveDiagramSvg = buildHandheldDiagramSvg({ interactive: isInteractive });
      const children = [el('div', { className: 'ctrl-diagram-wrap' }, [liveDiagramSvg])];
      if (isInteractive) {
        const st = store.getState();
        const mastered = MASTERY_SKILLS.filter((s) => st.skills[s.id]).length;
        children.push(
          el('div', { className: 'ctrl-ref-skill-strip' }, [
            el('span', { className: 'ctrl-skill-count', text: `Skills Discovered: ${mastered}/${MASTERY_SKILLS.length}` }),
            el('div', { className: 'ctrl-skill-pills' }, MASTERY_SKILLS.map((s) => el('span', {
              className: 'ctrl-skill-pill',
              dataset: { done: st.skills[s.id] ? 'true' : 'false' },
              text: `${st.skills[s.id] ? '✓ ' : ''}${s.label}`,
            }))),
          ]),
        );
      } else {
        children.push(el('p', {
          className: 'ctrl-ref-hint',
          text: 'Use D-Pad Left / Right on tabs above for full Driving, Menus, and Drift Scoring breakdowns. Steam Deck tip: use "Gamepad with Joystick Trackpad".',
        }));
      }
      controlsBody.replaceChildren(...children);
    } else {
      controlsBody.replaceChildren(renderControlsTable(controlsTab));
    }
  }

  function openControlsRef(opener = null) {
    controlsOpen = true;
    controlsOpener = opener;
    controlsTab = 'diagram';
    renderControlsBody();
    controlsOverlay.hidden = false;
    const firstTab = controlsOverlay.querySelector('.ctrl-ref-tab[data-active="true"]');
    const target = activeStyle === 'minimalist' ? controlsCloseBtn : (firstTab ?? controlsCloseBtn);
    target.focus();
    if (activeDevice === 'controller') target.classList.add('controller-focus');
    onRefreshActiveScreen?.();
  }

  function closeControlsRef({ restoreFocus = true } = {}) {
    if (!controlsOpen) return;
    controlsOpen = false;
    controlsOverlay.hidden = true;
    liveDiagramSvg = null;
    if (restoreFocus && controlsOpener instanceof HTMLElement && controlsOpener.isConnected && !controlsOpener.hidden) {
      controlsOpener.focus();
      if (activeDevice === 'controller') controlsOpener.classList.add('controller-focus');
    }
    controlsOpener = null;
    onRefreshActiveScreen?.();
  }

  // Updates Adaptive Arcade's live controller diagram from raw gamepad state each frame.
  function updateLiveDiagram(rawPad) {
    if (!controlsOpen || !liveDiagramSvg || activeStyle !== 'adaptive-arcade') return;
    const part = (name) => liveDiagramSvg.querySelector(`[data-part="${name}"]`);
    const readout = part('live-readout');
    if (!rawPad) {
      if (readout) readout.textContent = 'CONNECT CONTROLLER TO TEST LIVE';
      return;
    }
    const activeNames = [];
    for (const [k, label] of [
      ['a', 'A (Handbrake/Confirm)'], ['b', 'B (Back)'], ['x', 'X (Ghost/Retry)'],
      ['y', 'Y (Radio)'], ['menu', 'MENU (Pause)'],
      ['up', 'D-PAD UP'], ['down', 'D-PAD DOWN'], ['left', 'D-PAD LEFT'], ['right', 'D-PAD RIGHT'],
    ]) {
      const down = Boolean(rawPad.buttons[k]);
      part(k)?.classList.toggle('is-active', down);
      if (down) activeNames.push(label);
    }
    part('l2')?.classList.toggle('is-active', rawPad.l2 > 0.05);
    part('r2')?.classList.toggle('is-active', rawPad.r2 > 0.05);
    part('lstick')?.classList.toggle('is-active', Math.hypot(rawPad.lx, rawPad.ly) > 0.15);

    const dot = part('lstick-dot');
    if (dot) {
      dot.setAttribute('cx', (176 + rawPad.lx * 10).toFixed(1));
      dot.setAttribute('cy', (104 + rawPad.ly * 10).toFixed(1));
    }
    const l2Bar = part('l2-bar');
    const r2Bar = part('r2-bar');
    const l2Val = part('l2-val');
    const r2Val = part('r2-val');
    if (l2Bar) l2Bar.setAttribute('width', String(Math.round(rawPad.l2 * 112)));
    if (r2Bar) r2Bar.setAttribute('width', String(Math.round(rawPad.r2 * 112)));
    if (l2Val) l2Val.textContent = `${Math.round(rawPad.l2 * 100)}%`;
    if (r2Val) r2Val.textContent = `${Math.round(rawPad.r2 * 100)}%`;

    if (rawPad.r2 > 0.05) activeNames.push(`R2 ${Math.round(rawPad.r2 * 100)}%`);
    if (rawPad.l2 > 0.05) activeNames.push(`L2 ${Math.round(rawPad.l2 * 100)}%`);
    if (Math.abs(rawPad.lx) > 0.15) activeNames.push(`STEER ${rawPad.lx > 0 ? '+' : ''}${Math.round(rawPad.lx * 100)}%`);

    if (readout) {
      readout.textContent = activeNames.length ? activeNames.slice(0, 2).join(' · ') : 'CONTROLLER LIVE — PRESS ANY INPUT';
    }
  }

  // --- Safe Confirmation Modal ---
  function openConfirmDialog({
    kind = 'confirm',
    eyebrow = 'Confirm Action',
    title = 'Are you sure?',
    body = '',
    note = '',
    cancelLabel = 'Cancel',
    acceptLabel = 'Confirm',
    opener = null,
    onConfirm = null,
  }) {
    confirmState = { kind, opener, onConfirm };
    confirmOverlay.dataset.kind = kind;
    confirmEyebrow.textContent = eyebrow;
    confirmEyebrow.hidden = !eyebrow;
    confirmTitle.textContent = title;
    confirmBody.textContent = body;
    confirmBody.hidden = !body;
    confirmNote.textContent = note;
    confirmNote.hidden = !note;
    confirmCancelBtn.textContent = cancelLabel;
    confirmAcceptBtn.textContent = acceptLabel;
    confirmAcceptBtn.hidden = false;
    confirmOverlay.hidden = false;
    setConfirmPending(false);
    // Always default focus to Cancel to prevent accidental double-tap activation!
    confirmCancelBtn.focus();
    if (activeDevice === 'controller') confirmCancelBtn.classList.add('controller-focus');
    onRefreshActiveScreen?.();
  }


  function setConfirmPending(pending, message = '') {
    confirmState.pending = pending;
    confirmCancelBtn.disabled = pending;
    confirmAcceptBtn.disabled = pending;
    confirmStatus.hidden = !message;
    confirmStatus.textContent = message;
    if (!pending && message) confirmCancelBtn.focus();
  }

  function closeConfirmDialog({ restoreFocus = true } = {}) {
    if (!confirmState || confirmState.pending) return;
    const prevOpener = confirmState.opener;
    confirmState = null;
    confirmOverlay.hidden = true;
    if (restoreFocus && prevOpener instanceof HTMLElement && prevOpener.isConnected && !prevOpener.hidden) {
      prevOpener.focus();
      if (activeDevice === 'controller') prevOpener.classList.add('controller-focus');
    }
    onRefreshActiveScreen?.();
  }


  // --- Wire modal buttons ---
  controlsCloseBtn.addEventListener('click', (e) => closeControlsRef({ restoreFocus: e.detail === 0 }));
  confirmCancelBtn.addEventListener('click', (e) => {
    closeConfirmDialog({ restoreFocus: e.detail === 0 || confirmState?.kind === 'exit-game' });
  });
  confirmAcceptBtn.addEventListener('click', () => {
    if (confirmState?.pending) return;
    const fn = confirmState?.onConfirm;
    if (fn) fn();
    else closeConfirmDialog({ restoreFocus: false });
  });


  // --- Inline button badge adaptation ---
  function adaptInlineBadges(style, device) {

    const isPad = device === 'controller';
    const isMouse = device === 'mouse';
    const padSwap = {
      '#track-label': 'D-Pad ← →',
      '#tracks-menu #start': 'A',
      '#tracks-menu #tracks-back': 'B',
      '#garage-menu #garage-drive': 'A',
      '#garage-menu #garage-back': 'B',
      '#tour-menu #tour-resume': 'A',
      '#tour-menu #tour-back': 'B',
      '#tour-round #tour-drive': 'A',
      '#tour-round #tour-round-leave': 'B',
      '#tour-result #tour-next': 'A',
      '#tour-result #tour-result-leave': 'B',
      '#tour-final #tour-rematch': 'A',
      '#tour-final #tour-exit': 'B',
      '#getaway-menu #getaway-back': 'B',
      '#gymkhana-menu #gymkhana-start': 'A',
      '#gymkhana-menu #gymkhana-back': 'B',
      '#tutorial-done .return-title': 'B',
      '#help #help-back': 'B',
      '#options #options-close': 'B',
    };
    // Keyboard-only shortcuts that do NOT exist on controller — hide on controller!
    const hideOnPad = new Set([
      '#handling-label',
      '#garage-menu .garage-handling-box .track-label',
      '.title-menu .options-open',
      '#gymkhana-results #gymkhana-again',
      '#paused .options-open',
      '#paused #restart',
      '#results #again',
      '#results .options-open',
    ]);

    for (const [sel, { span, text }] of originalSpanMeta.entries()) {
      if (isPad) {
        if (hideOnPad.has(sel)) {
          span.hidden = true;
          delete span.dataset.ctrlGlyph;
        } else if (padSwap[sel]) {
          span.hidden = false;
          span.classList.add('ctrl-inline-glyph');
          span.dataset.ctrlGlyph = padSwap[sel];
          if (span.textContent !== padSwap[sel]) span.textContent = padSwap[sel];
        } else {
          span.hidden = false;
          span.classList.remove('ctrl-inline-glyph');
          delete span.dataset.ctrlGlyph;
          if (span.textContent !== text) span.textContent = text;
        }
      } else if (isMouse && style !== 'minimalist') {
        // Mouse mode in Native Console / Adaptive Arcade keeps buttons clean of keyboard shortcuts
        span.hidden = true;
        delete span.dataset.ctrlGlyph;
      } else {
        span.hidden = false;
        span.classList.remove('ctrl-inline-glyph');
        delete span.dataset.ctrlGlyph;
        if (span.textContent !== text) span.textContent = text;
      }
    }
  }


  // --- Sync the presentation style and input device ---
  function applyStyle(style, device) {
    activeStyle = style;
    activeDevice = device;
    document.body.dataset.controllerStyle = style;
    document.body.dataset.inputDevice = device;

    // The vehicle pills open the Garage, so keyboard and controller can reach them too.
    for (const id of ['tracks-vehicle', 'gymkhana-vehicle', 'tour-vehicle']) {
      const pill = document.getElementById(id);
      if (!pill) continue;
      pill.setAttribute('tabindex', '0');
      pill.setAttribute('role', 'button');
    }

    adaptInlineBadges(style, device);
  }


  // --- Update Contextual Footer / Prompt Bar on Menus ---
  function updateMenuPrompts(ctx) {
    const isDriving = ctx.screen.startsWith('driving-');
    if (isDriving) {
      footerEl.hidden = true;
      lastFooterKey = '';
      return;
    }

    const actions = resolveScreenActions({
      screen: ctx.screen,
      device: activeDevice,
      style: activeStyle,
      focusKind: ctx.focusKind,
      focusActionLabel: ctx.focusActionLabel,
      isGetaway: ctx.isGetaway,
      ghostAvailable: ctx.ghostAvailable,
      hasTourJoker: ctx.hasTourJoker,
      canTourRestart: ctx.canTourRestart,
      isTourRound: ctx.isTourRound,
    });

    const screenName = SCREEN_TITLES[ctx.screen] ?? ctx.screen;
    const crumbText = ctx.vehicleName && ctx.handlingName
      ? `${screenName} · ${ctx.vehicleName} · ${ctx.handlingName}`
      : screenName;
    const deviceLabel = activeDevice === 'controller' ? 'GAMEPAD' : activeDevice === 'mouse' ? 'MOUSE' : 'KEYBOARD';

    const key = JSON.stringify([activeStyle, activeDevice, crumbText, actions.map((a) => `${a.id}:${a.glyph}:${a.label}`), ctx.focusHint || '']);
    footerEl.hidden = false;
    footerEl.dataset.style = activeStyle;
    if (key === lastFooterKey) return;
    lastFooterKey = key;

    footerCrumb.textContent = activeStyle === 'adaptive-arcade' && ctx.focusHint
      ? ctx.focusHint
      : crumbText;
    footerDevice.textContent = deviceLabel;
    footerDevice.dataset.device = activeDevice;

    const compact = activeStyle === 'minimalist';
    footerActions.replaceChildren(...actions.map((a) => el('span', {
      className: `ctrl-action-item${a.primary ? ' is-primary' : ''}`,
    }, [
      createGlyphNode(a.glyph, { compact }),
      el('span', { className: 'ctrl-action-label', text: a.label }),
    ])));
  }

  // --- Update Driving HUD Prompts, Onboarding, Risk Indicator & Quick Chips ---
  function updateDrivingUi(game, onboarding, { isTutorial = false, isGetaway = false, isGymkhana = false } = {}) {
    if (game.state === 'menu') {
      comboRiskEl.hidden = true;
      gridCardEl.hidden = true;
      liveCueEl.hidden = true;
      masteryToastEl.hidden = true;
      hudQuickEl.hidden = true;
      lastGridKey = '';
      lastCueKey = '';
      lastToastKey = '';
      lastHudQuickKey = '';
      return;
    }

    // 1. Combo risk-vs-banking sub-label right beneath #combo-grace-bar
    const risk = onboarding.risk;
    const showRisk = risk.status !== 'idle' && !isTutorial && game.mode !== 'practice' && game.challengeDef?.mission !== 'driver';
    comboRiskEl.hidden = !showRisk;
    if (showRisk) {
      comboRiskEl.dataset.status = risk.status;
      const text = activeStyle === 'minimalist' ? risk.labelMinimal
        : activeStyle === 'native-console' ? risk.labelConsole
          : risk.labelArcade;
      if (comboRiskEl.textContent !== text) comboRiskEl.textContent = text;
    }

    // 2. Grid Start Reminder (only while game.state === 'ready' && !paused)
    const grid = onboarding.gridReminder;
    if (!grid) {
      gridCardEl.hidden = true;
      lastGridKey = '';
    } else {
      gridCardEl.hidden = false;
      gridCardEl.dataset.style = grid.style;
      const gKey = JSON.stringify(grid);
      if (gKey !== lastGridKey) {
        lastGridKey = gKey;
        if (grid.style === 'console') {
          gridCardEl.replaceChildren(
            el('div', { className: 'ctrl-grid-items' }, grid.items.map((it) => el('span', { className: 'ctrl-grid-item' }, [
              createGlyphNode(it.glyph),
              el('span', { text: it.label }),
            ]))),
            el('p', { className: 'ctrl-grid-note', text: grid.note }),
          );
        } else if (grid.style === 'arcade') {
          gridCardEl.replaceChildren(...[
            el('span', { className: 'ctrl-grid-badge', text: grid.badge }),
            el('p', { className: 'ctrl-grid-l1', text: grid.line1 }),
            grid.line2 ? el('p', { className: 'ctrl-grid-l2', text: grid.line2 }) : null,
          ].filter(Boolean));
        } else {
          gridCardEl.replaceChildren(...[
            el('p', { className: 'ctrl-grid-l1', text: grid.line1 }),
            grid.line2 ? el('p', { className: 'ctrl-grid-l2', text: grid.line2 }) : null,
          ].filter(Boolean));
        }
      }
    }

    // 3. Live Contextual Coaching Cue (Native Console & Adaptive Arcade, never paused or on the line)
    const cue = game.paused || game.state !== 'racing' ? null : onboarding.liveCue;
    if (!cue) {
      liveCueEl.hidden = true;
      lastCueKey = '';
    } else {
      liveCueEl.hidden = false;
      liveCueEl.dataset.kind = cue.kind;
      const cKey = `${cue.id}|${cue.title}|${cue.body}`;
      if (cKey !== lastCueKey) {
        lastCueKey = cKey;
        liveCueEl.replaceChildren(
          el('strong', { className: 'ctrl-cue-title', text: cue.title }),
          el('span', { className: 'ctrl-cue-body', text: cue.body }),
        );
      }
    }

    // 4. Adaptive Arcade Mastery Toast
    const toast = game.paused ? null : onboarding.masteryToast;
    if (!toast) {
      masteryToastEl.hidden = true;
      lastToastKey = '';
    } else {
      masteryToastEl.hidden = false;
      const tKey = `${toast.id}|${toast.text}`;
      if (tKey !== lastToastKey) {
        lastToastKey = tKey;
        masteryToastEl.replaceChildren(
          el('span', { className: 'ctrl-toast-check', text: '✓' }),
          el('span', { text: toast.text }),
        );
      }
    }

    // 5. Truthful Driving HUD Quick-Action Chips (top-right / non-obstructive)
    const showHudQuick = game.state !== 'menu' && !game.paused && !isTutorial;
    if (!showHudQuick) {
      hudQuickEl.hidden = true;
      lastHudQuickKey = '';
    } else {
      const isPad = activeDevice === 'controller';
      const chips = [];
      if (game.mode === 'normal' && game.ghostSource !== 'off') {
        chips.push({ glyph: isPad ? 'x' : 'keyG', label: game.ghostVisible ? 'Ghost' : 'Ghost Off' });
      }
      if (isGymkhana) {
        chips.push({ glyph: isPad ? 'x' : 'keyR', label: 'Retry' });
      }
      if (isGetaway) {
        chips.push({ glyph: isPad ? 'b' : 'esc', label: 'Envs' });
      }
      chips.push({ glyph: isPad ? 'y' : 'keyN', label: 'Radio' });
      chips.push({ glyph: isPad ? 'menu' : 'keyP', label: 'Pause' });

      const qKey = `${activeStyle}|${activeDevice}|${chips.map((c) => `${c.glyph}:${c.label}`).join('|')}`;
      hudQuickEl.hidden = false;
      hudQuickEl.dataset.style = activeStyle;
      if (qKey !== lastHudQuickKey) {
        lastHudQuickKey = qKey;
        hudQuickEl.replaceChildren(...chips.map((c) => el('span', { className: 'ctrl-hud-chip' }, [
          createGlyphNode(c.glyph, { compact: true }),
          el('span', { text: c.label }),
        ])));
      }
    }
  }


  // --- Modal keyboard & controller helpers ---
  function activeModalSheet() {
    if (confirmState) return confirmOverlay;
    if (controlsOpen) return controlsOverlay;
    return null;
  }

  function activeModalScreenId() {
    if (confirmState) return 'confirm-dialog';
    if (controlsOpen) return 'controls-ref';
    return null;
  }

  function modalControls() {
    const sheet = activeModalSheet();
    if (!sheet) return [];
    return [...sheet.querySelectorAll('button')].filter((b) => !b.disabled && !b.hidden && b.getClientRects().length);
  }

  function stepReferenceTab(direction) {
    const idx = REF_TABS.findIndex((t) => t.id === controlsTab);
    controlsTab = REF_TABS[(idx + direction + REF_TABS.length) % REF_TABS.length].id;
    renderControlsBody();
    return controlsOverlay.querySelector(`.ctrl-ref-tab[data-tab="${controlsTab}"]`);
  }

  function handleModalController(pressed, focusFn) {
    if (!activeModalSheet()) return false;

    if (pressed.back) {
      if (confirmState) closeConfirmDialog({ restoreFocus: true });
      else if (controlsOpen) closeControlsRef({ restoreFocus: true });
      return true;
    }

    if (controlsOpen && !confirmState && activeStyle !== 'minimalist' && (pressed.left || pressed.right)) {
      const tabBtn = stepReferenceTab(pressed.right ? 1 : -1);
      if (tabBtn) focusFn(tabBtn);
      return true;
    }

    const controls = modalControls();
    if (!controls.length) return true;
    const current = controls.indexOf(document.activeElement);
    const dir = pressed.down || pressed.right ? 1 : pressed.up || pressed.left ? -1 : 0;
    if (dir) {
      const next = current < 0 ? (dir > 0 ? 0 : controls.length - 1) : (current + dir + controls.length) % controls.length;
      focusFn(controls[next]);
      return true;
    }
    if (pressed.confirm) {
      const elTarget = controls[current < 0 ? 0 : current];
      focusFn(elTarget);
      elTarget.click();
      return true;
    }
    return true;
  }

  function handleModalKeyDown(e) {
    if (!activeModalSheet()) return false;
    if (e.repeat) {
      e.preventDefault();
      return true;
    }
    if (e.code === 'Escape') {
      e.preventDefault();
      if (confirmState) closeConfirmDialog({ restoreFocus: true });
      else if (controlsOpen) closeControlsRef({ restoreFocus: true });
      return true;
    }
    if (controlsOpen && !confirmState && activeStyle !== 'minimalist' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
      e.preventDefault();
      stepReferenceTab(e.code === 'ArrowRight' ? 1 : -1)?.focus();
      return true;
    }
    const dir = e.code === 'ArrowDown' || e.code === 'ArrowRight' ? 1
      : e.code === 'ArrowUp' || e.code === 'ArrowLeft' ? -1 : 0;
    if (dir) {
      e.preventDefault();
      const controls = modalControls();
      if (controls.length) {
        const cur = controls.indexOf(document.activeElement);
        const nxt = cur < 0 ? (dir > 0 ? 0 : controls.length - 1) : (cur + dir + controls.length) % controls.length;
        controls[nxt].focus();
      }
      return true;
    }
    if (e.code === 'Enter' || e.code === 'Space') {
      // A focused button inside the dialog activates itself; nothing leaks to the game behind it.
      const controls = modalControls();
      if (!controls.includes(document.activeElement)) {
        e.preventDefault();
        if (e.code === 'Enter' && controls[0]) controls[0].click();
      }
      return true;
    }
    if (e.code === 'Tab') {
      e.preventDefault();
      // Keep Tab inside the dialog.
      const controls = modalControls();
      if (controls.length) {
        const cur = controls.indexOf(document.activeElement);
        const step = e.shiftKey ? -1 : 1;
        controls[cur < 0 ? 0 : (cur + step + controls.length) % controls.length].focus();
      }
      return true;
    }
    return true;
  }

  // Whether the start-line card stands in for the "press gas to go" prompt: always in Native
  // Console; in Minimalist for the first runs or until banking is learned; in Adaptive Arcade until
  // all eight skills are known (the same rules the guidance observer uses to show the card).
  function hasStartCard() {
    if (activeStyle === 'native-console') return true;
    const st = store.getState();
    if (activeStyle === 'minimalist') return st.runsStarted <= 3 || !st.skills.bank;
    return store.masteryCount() < MASTERY_SKILLS.length;
  }

  // The challenge brief names the controller's buttons the way the rest of the controller UI does
  // (R2 for gas), and lists B for Environments in Getaway, which src/main.js handles.
  function adaptChallengePrompt(promptEl, { isGetaway = false } = {}) {
    const spans = promptEl.querySelectorAll('span');
    if (spans[0]) spans[0].textContent = spans[0].textContent.replace('RT to go.', 'R2 to go.');
    if (spans[1]) spans[1].textContent = isGetaway ? 'X retry · B environments · ≡ pause' : 'X retry · ≡ pause';
  }

  return {
    get activeStyle() { return activeStyle; },
    get activeDevice() { return activeDevice; },
    get controlsOpen() { return controlsOpen; },
    get confirmOpen() { return Boolean(confirmState); },
    applyStyle,
    hasStartCard,
    adaptChallengePrompt,
    openControlsRef,
    closeControlsRef,
    openConfirmDialog,
    setConfirmPending,
    closeConfirmDialog,
    showToast,
    updateMenuPrompts,
    updateDrivingUi,
    updateLiveDiagram,
    activeModalSheet,
    activeModalScreenId,
    handleModalController,
    handleModalKeyDown,
    snapshot() {
      return {
        style: activeStyle,
        device: activeDevice,
        controlsOpen,
        controlsTab,
        confirmOpen: Boolean(confirmState),
        confirmKind: confirmState?.kind ?? null,
        footerVisible: !footerEl.hidden,
        footerText: footerEl.textContent?.trim() ?? '',
        gridReminderVisible: !gridCardEl.hidden,
        liveCueVisible: !liveCueEl.hidden,
        hudQuickVisible: !hudQuickEl.hidden,
        comboRiskText: comboRiskEl.hidden ? '' : comboRiskEl.textContent,
        guidance: store.getState(),
      };
    },
  };
}
