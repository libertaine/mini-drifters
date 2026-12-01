// Isolated R2B development vehicle switcher bar.
// Served ONLY by server.mjs when DEV_VEHICLES=1 (never published to GitHub Pages, never imported by src/).
// Production-facing vehicle selection UI and menu redesign are reserved for R2C.

const ENGINE_LABELS = Object.freeze({
  coyote: 'Coyote V8',
  fallback: 'V8 Fallback',
  'i4-roadster': 'Roadster NA',
  'i4-street': 'Street 16V ITB',
  'i4-sport': 'Sport Turbo',
});

function installDevVehicleBar() {
  const api = window.__miniDrifters;
  if (!api || typeof api.selectVehicle !== 'function' || document.getElementById('r2b-dev-bar')) return;

  const style = document.createElement('style');
  style.id = 'r2b-dev-bar-style';
  style.textContent = `
    #r2b-dev-bar {
      position: fixed;
      top: 10px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 9000;
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      max-width: calc(100vw - 24px);
      padding: 6px 10px;
      border-radius: 999px;
      background: rgba(16, 18, 22, 0.90);
      border: 1px solid rgba(246, 241, 228, 0.18);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.42);
      color: #f6f1e4;
      font: 600 12px/1.15 "Trebuchet MS", "Segoe UI", system-ui, sans-serif;
      backdrop-filter: blur(8px);
      user-select: none;
    }
    #r2b-dev-bar[data-collapsed="true"] .r2b-body {
      display: none;
    }
    #r2b-dev-bar .r2b-body {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    #r2b-dev-bar .r2b-tag {
      padding: 3px 7px;
      border-radius: 999px;
      background: rgba(255, 182, 39, 0.16);
      color: #ffb627;
      letter-spacing: 0.06em;
      font-size: 10px;
      text-transform: uppercase;
    }
    #r2b-dev-bar .r2b-group {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 2px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.05);
    }
    #r2b-dev-bar button {
      appearance: none;
      border: 1px solid transparent;
      background: transparent;
      color: rgba(246, 241, 228, 0.82);
      padding: 4px 9px;
      border-radius: 999px;
      font: inherit;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
    }
    #r2b-dev-bar button:hover {
      background: rgba(255, 255, 255, 0.10);
      color: #ffffff;
    }
    #r2b-dev-bar button[aria-pressed="true"] {
      background: rgba(246, 241, 228, 0.16);
      border-color: rgba(246, 241, 228, 0.36);
      color: #ffffff;
    }
    #r2b-dev-bar .r2b-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      flex: 0 0 auto;
      box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.45);
    }
    #r2b-dev-bar .r2b-key {
      opacity: 0.55;
      font-size: 10px;
    }
    #r2b-dev-bar .r2b-chip {
      padding: 3px 8px;
      border-radius: 999px;
      font-size: 11px;
      white-space: nowrap;
    }
    #r2b-dev-bar .r2b-chip[data-tone="s2"] {
      background: rgba(74, 214, 134, 0.18);
      color: #79e8a8;
      border: 1px solid rgba(74, 214, 134, 0.38);
    }
    #r2b-dev-bar .r2b-chip[data-tone="audio"] {
      background: rgba(102, 178, 255, 0.14);
      color: #a9d3ff;
    }
    #r2b-dev-bar .r2b-chip[data-tone="protect"] {
      background: rgba(255, 176, 56, 0.16);
      color: #ffd082;
      border: 1px solid rgba(255, 176, 56, 0.34);
    }
    #r2b-dev-bar .r2b-chip[data-tone="warn"] {
      background: rgba(255, 96, 84, 0.22);
      color: #ffb1aa;
    }
    #r2b-dev-bar .r2b-toggle {
      padding: 3px 7px;
      font-size: 12px;
      opacity: 0.78;
    }
  `;
  document.head.append(style);

  const bar = document.createElement('div');
  bar.id = 'r2b-dev-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'R2B Integration Vehicle Selector');
  bar.dataset.collapsed = 'false';

  const tag = document.createElement('span');
  tag.className = 'r2b-tag';
  tag.textContent = 'R2B Preview';

  const body = document.createElement('div');
  body.className = 'r2b-body';

  const vehicleGroup = document.createElement('div');
  vehicleGroup.className = 'r2b-group';
  const vehicles = api.vehicles();
  const vehicleButtons = vehicles.map((v, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.vehicle = v.id;
    btn.title = `Select ${v.name} (key ${idx + 1})`;
    const dot = document.createElement('span');
    dot.className = 'r2b-dot';
    dot.style.background = v.accent;
    const key = document.createElement('span');
    key.className = 'r2b-key';
    key.textContent = String(idx + 1);
    const label = document.createElement('span');
    label.textContent = v.shortName;
    btn.append(dot, key, label);
    btn.addEventListener('click', () => {
      applyVehicle(v.id);
      btn.blur();
    });
    vehicleGroup.append(btn);
    return btn;
  });

  const handlingGroup = document.createElement('div');
  handlingGroup.className = 'r2b-group';
  const handlingModes = [
    { id: 'classic', label: 'Classic' },
    { id: 'revised', label: 'Power' },
  ];
  const handlingButtons = handlingModes.map((m) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.handling = m.id;
    btn.textContent = m.label;
    btn.title = `Switch to ${m.label} handling`;
    btn.addEventListener('click', () => {
      const res = api.selectHandlingMode(m.id, { restartActive: true });
      if (!res.ok) flashNotice(noticeForReason(res.reason));
      sync();
      btn.blur();
    });
    handlingGroup.append(btn);
    return btn;
  });

  const s2Chip = document.createElement('span');
  s2Chip.className = 'r2b-chip';
  s2Chip.dataset.tone = 's2';
  s2Chip.textContent = 'S2 Spinout';
  s2Chip.title = 'R2A S2 context-sensitive spinout policy active exclusively for Sport Power';

  const audioChip = document.createElement('span');
  audioChip.className = 'r2b-chip';
  audioChip.dataset.tone = 'audio';

  const protectChip = document.createElement('span');
  protectChip.className = 'r2b-chip';
  protectChip.dataset.tone = 'protect';
  protectChip.textContent = 'Records Protected';
  protectChip.title = 'Non-Muscle sessions do not overwrite v0.10.0 Muscle records, reference ghosts or Tour saves (R3). Tour & Tutorial remain Muscle-only.';

  const noticeChip = document.createElement('span');
  noticeChip.className = 'r2b-chip';
  noticeChip.dataset.tone = 'warn';
  noticeChip.hidden = true;

  const collapseBtn = document.createElement('button');
  collapseBtn.type = 'button';
  collapseBtn.className = 'r2b-toggle';
  collapseBtn.textContent = '−';
  collapseBtn.title = 'Collapse or expand R2B preview bar';
  collapseBtn.addEventListener('click', () => {
    const collapsed = bar.dataset.collapsed === 'true';
    bar.dataset.collapsed = collapsed ? 'false' : 'true';
    collapseBtn.textContent = collapsed ? '−' : '+';
    collapseBtn.blur();
  });

  body.append(vehicleGroup, handlingGroup, s2Chip, audioChip, protectChip, noticeChip);
  bar.append(tag, body, collapseBtn);
  document.body.append(bar);

  let noticeTimer = 0;
  function flashNotice(text) {
    if (!text) return;
    noticeChip.textContent = text;
    noticeChip.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { noticeChip.hidden = true; }, 2800);
  }

  function noticeForReason(reason) {
    if (reason === 'tour-locked') return 'Circuit Tour locked to Muscle in R2B';
    if (reason === 'tutorial-locked') return 'Tutorial locked to Muscle + Classic in R2B';
    return 'Switch unavailable right now';
  }

  function applyVehicle(id) {
    const res = api.selectVehicle(id, { restartActive: true });
    if (!res.ok) flashNotice(noticeForReason(res.reason));
    sync();
  }

  function sync() {
    const inRun = api.game.state !== 'menu';
    const currentVehicle = inRun ? api.activeVehicle() : api.selectedVehicle();
    const currentHandling = inRun ? api.game.handling.id : api.selectedHandling();
    for (const btn of vehicleButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.vehicle === currentVehicle));
    }
    for (const btn of handlingButtons) {
      btn.setAttribute('aria-pressed', String(btn.dataset.handling === currentHandling));
    }
    const s2Active = currentVehicle === 'sport' && currentHandling === 'revised';
    s2Chip.hidden = !s2Active;

    const sound = api.audio();
    const vMeta = vehicles.find((v) => v.id === currentVehicle);
    const engineKey = sound.engine && sound.engine !== 'none' ? sound.engine : vMeta?.audioProfile ?? 'coyote';
    audioChip.textContent = ENGINE_LABELS[engineKey] ?? engineKey;
    protectChip.hidden = currentVehicle === 'muscle';
    bar.dataset.vehicle = currentVehicle;
    bar.dataset.handling = currentHandling;
    bar.dataset.s2 = String(s2Active);
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
    if (idx < 0 || !vehicles[idx]) return;
    e.preventDefault();
    applyVehicle(vehicles[idx].id);
  });

  sync();
  setInterval(sync, 250);
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', installDevVehicleBar, { once: true });
} else {
  installDevVehicleBar();
}
