// Controller guidance: the drift-banking risk label, start-line reminders, calm coaching cues
// and the eight-skill mastery tracking that lets guidance recede (v0.13.0 CTRL-R2).
//
// Read-only with respect to the simulation: it observes `game` and never writes to it, and it
// never changes physics, scoring, timing or input. Adapted from the accepted CTRL-R0 research
// observer (runtime 79307c4, src/ctrl-onboarding.js) with the same thresholds and copy.
//
// What it remembers lives under a key of its own, mini-drifters-guidance-v1, separate from every
// other save: {"version":1,"runsStarted":0..4,"totalLostCombos":0..3,"skills":{<8 flags>}}.
// Every counter stops at the last value any guidance rule reads, so the record is written at
// most a handful of times over a player's whole history (four run starts, three lost combos,
// eight skills) and never again after that. A storage failure only means guidance is shown as
// if for a new player.

import { TUNING } from './tuning.js';
import { currentMultiplier } from './scoring.js';

export const GUIDANCE_STORAGE_KEY = 'mini-drifters-guidance-v1';
const DEG = 180 / Math.PI;
// The largest values any rule below reads: Minimalist's reminder shows for runsStarted <= 3;
// Native Console explains a lost combo while totalLostCombos <= 2.
export const GUIDANCE_CAPS = Object.freeze({ runsStarted: 4, totalLostCombos: 3 });

export const MASTERY_SKILLS = Object.freeze([
  { id: 'accelerate', label: 'Gas', toast: 'GAS ENGAGED' },
  { id: 'steer', label: 'Steer', toast: 'STEERING READY' },
  { id: 'brakeReverse', label: 'Brake / Rev', toast: 'BRAKE CONTROL' },
  { id: 'handbrake', label: 'Handbrake Tap', toast: 'HANDBRAKE TAP' },
  { id: 'drift', label: 'Initiate Drift', toast: 'DRIFT INITIATED' },
  { id: 'sustain', label: 'Sweet Spot 25°–50°', toast: 'SWEET SPOT DRIFT' },
  { id: 'link', label: 'Link Combo ×2', toast: 'COMBO LINKED ×2' },
  { id: 'bank', label: 'Bank Points', toast: 'POINTS BANKED SAFE' },
]);

function defaultState() {
  return {
    version: 1,
    runsStarted: 0,
    totalLostCombos: 0,
    skills: Object.fromEntries(MASTERY_SKILLS.map((s) => [s.id, false])),
  };
}

const count = (v, cap) => (Number.isSafeInteger(v) && v >= 0 ? Math.min(v, cap) : 0);

export function sanitizeGuidanceState(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object' || raw.version !== 1) return base;
  base.runsStarted = count(raw.runsStarted, GUIDANCE_CAPS.runsStarted);
  base.totalLostCombos = count(raw.totalLostCombos, GUIDANCE_CAPS.totalLostCombos);
  if (raw.skills && typeof raw.skills === 'object') {
    for (const s of MASTERY_SKILLS) base.skills[s.id] = raw.skills[s.id] === true;
  }
  return base;
}

export function createGuidanceStore(storage = null) {
  let state = defaultState();
  let available = false;
  if (storage) {
    try {
      const saved = storage.getItem(GUIDANCE_STORAGE_KEY);
      if (saved) state = sanitizeGuidanceState(JSON.parse(saved));
      available = true;
    } catch {
      available = false;
    }
  }

  // Only ever called when a value really changed.
  function persist() {
    if (!storage) return false;
    try {
      storage.setItem(GUIDANCE_STORAGE_KEY, JSON.stringify(state));
      available = true;
      return true;
    } catch {
      available = false;
      return false;
    }
  }

  return {
    get available() { return available; },
    getState() { return structuredClone(state); },
    recordRunStarted() {
      if (state.runsStarted >= GUIDANCE_CAPS.runsStarted) return false;
      state.runsStarted += 1;
      persist();
      return true;
    },
    recordSkill(skillId) {
      if (!(skillId in state.skills) || state.skills[skillId]) return false;
      state.skills[skillId] = true;
      persist();
      return true;
    },
    recordComboBanked() {
      // Banking is shown through the 'bank' skill; the count itself is not needed.
      return false;
    },
    recordComboLost() {
      if (state.totalLostCombos >= GUIDANCE_CAPS.totalLostCombos) return false;
      state.totalLostCombos += 1;
      persist();
      return true;
    },
    masteryCount() {
      return MASTERY_SKILLS.filter((s) => state.skills[s.id]).length;
    },
  };
}

// Classifies live unbanked drift score vs safe banked state purely from game.scoring.
export function classifyComboRisk(game) {
  const { scoring } = game;
  const combo = scoring.combo;
  if (!combo) {
    return {
      status: 'idle',
      unbanked: 0,
      mult: 1,
      graceFrac: 0,
      drifting: false,
      labelMinimal: '',
      labelConsole: '',
      labelArcade: '',
    };
  }
  const mult = currentMultiplier(combo);
  const unbanked = Math.round(combo.points * mult);
  const graceFrac = Math.max(0, Math.min(1, combo.grace / TUNING.comboGrace));
  const drifting = scoring.drifting;
  const highRisk = unbanked >= 500 || mult >= 2;
  const status = drifting ? (highRisk ? 'high-risk' : 'building') : 'banking';
  const fmt = unbanked.toLocaleString('en-US');

  return {
    status,
    unbanked,
    mult,
    graceFrac,
    drifting,
    labelMinimal: drifting ? 'UNBANKED' : 'BANKING…',
    labelConsole: drifting ? 'AT RISK · DRIFTING' : 'HOLD CLEAN · BANKING',
    labelArcade: drifting
      ? (mult > 1 ? `+${fmt} AT RISK · STRAIGHTEN TO BANK` : 'LIVE DRIFT · AT RISK')
      : `BANKING +${fmt} · STAY CLEAN`,
  };
}

// Read-only observer producing style-specific driving reminders, coaching cues, and Adaptive
// Arcade mastery confirmations without touching the simulation.
export function createGuidanceObserver(store) {
  let seenRunId = -1;
  let seenEventSerial = 0;
  let sweetSpotTime = 0;
  let steerLeftSeen = false;
  let steerRightSeen = false;
  let activeCue = null;       // { id, kind, title, body, until }
  let activeToast = null;     // { id, text, until }
  let lastCueEndedAt = -100;
  let runRacingSeconds = 0;
  let lastTicks = 0;
  let shownInRun = new Set();

  function resetRun(game) {
    seenRunId = game.runId;
    seenEventSerial = game.scoring.eventSerial;
    sweetSpotTime = 0;
    steerLeftSeen = false;
    steerRightSeen = false;
    activeCue = null;
    runRacingSeconds = 0;
    lastTicks = game.ticks;
    shownInRun = new Set();
  }

  function showCue(id, { kind = 'tip', title = '', body = '', duration = 4.2, now }) {
    if (shownInRun.has(id)) return false;
    if (activeCue && now < activeCue.until) return false;
    if (now - lastCueEndedAt < 2.2) return false;
    shownInRun.add(id);
    activeCue = { id, kind, title, body, until: now + duration };
    return true;
  }

  function pushToast(skill, now) {
    activeToast = { id: skill.id, text: skill.toast, until: now + 2.0 };
  }

  function controlsCopy(device) {
    if (device === 'controller') {
      return { gas: 'R2', brake: 'L2', steer: 'L-Stick', hb: 'A', pause: '≡', retry: 'X' };
    }
    return { gas: '↑', brake: '↓', steer: '← →', hb: 'Space', pause: 'P', retry: 'R' };
  }

  return {
    reset() {
      seenRunId = -1;
      activeCue = null;
      activeToast = null;
      lastCueEndedAt = -100;
      shownInRun.clear();
    },

    evaluate(game, { style, device, now, isTutorial = false }) {
      const risk = classifyComboRisk(game);
      if (game.state === 'menu' || game.state === 'finished' || isTutorial) {
        return {
          risk,
          gridReminder: null,
          liveCue: null,
          masteryToast: null,
          masteryStage: 'off',
          masteryCount: store.masteryCount(),
          masteryTotal: MASTERY_SKILLS.length,
        };
      }

      if (seenRunId !== game.runId) {
        if (game.paused) {
          return {
            risk,
            gridReminder: null,
            liveCue: null,
            masteryToast: null,
            masteryStage: store.masteryCount() >= MASTERY_SKILLS.length ? 'fluent' : store.masteryCount() >= 4 ? 'developing' : 'newcomer',
            masteryCount: store.masteryCount(),
            masteryTotal: MASTERY_SKILLS.length,
          };
        }
        resetRun(game);
        store.recordRunStarted();
      }

      const dt = Math.max(0, (game.ticks - lastTicks) * TUNING.simStep);
      lastTicks = game.ticks;
      if (game.state === 'racing' && !game.paused) {
        runRacingSeconds += dt;
      }

      // Expire active cue / toast
      if (activeCue && now >= activeCue.until) {
        activeCue = null;
        lastCueEndedAt = now;
      }
      if (activeToast && now >= activeToast.until) {
        activeToast = null;
      }

      const { car, scoring } = game;
      const c = controlsCopy(device);
      const isScoredMode = game.mode === 'normal'
        || (game.mode === 'gymkhana' && game.challengeDef?.kind === 'score' && game.challengeDef?.mission !== 'driver');

      // --- Silent 8-skill mastery observation (shared by every style) ---
      const discover = (skillId) => {
        if (store.recordSkill(skillId) && style === 'adaptive-arcade') {
          const def = MASTERY_SKILLS.find((s) => s.id === skillId);
          if (def && ['drift', 'sustain', 'link', 'bank'].includes(skillId)) {
            pushToast(def, now);
          }
        }
      };

      if (game.state === 'racing' && !game.paused) {
        if (car.forwardSpeed >= 8) discover('accelerate');
        if (car.forwardSpeed >= 4) {
          if (car.steer > 0.25) steerRightSeen = true;
          if (car.steer < -0.25) steerLeftSeen = true;
          if (steerLeftSeen && steerRightSeen) discover('steer');
        }
        if (car.brake > 0.2 || car.reversing) discover('brakeReverse');
        if (car.handbrake && car.speed >= 8) discover('handbrake');
        if (scoring.drifting) {
          discover('drift');
          const slipDeg = Math.abs(car.slipAngle) * DEG;
          if (slipDeg >= 25 && slipDeg <= 50) {
            sweetSpotTime += dt;
            if (sweetSpotTime >= 0.45) discover('sustain');
          }
        } else {
          sweetSpotTime = Math.max(0, sweetSpotTime - dt * 0.5);
        }
        if (scoring.combo && currentMultiplier(scoring.combo) >= 2) {
          discover('link');
        }
      }

      // Observe banking / losing combo events
      let newScoringEvent = null;
      if (scoring.eventSerial !== seenEventSerial) {
        seenEventSerial = scoring.eventSerial;
        newScoringEvent = scoring.event;
        if (newScoringEvent?.type === 'banked') {
          store.recordComboBanked();
          discover('bank');
        } else if (newScoringEvent?.type === 'lost') {
          store.recordComboLost();
        }
      }

      const state = store.getState();
      const mastered = store.masteryCount();
      const total = MASTERY_SKILLS.length;
      const masteryStage = mastered >= total ? 'fluent' : mastered >= 4 ? 'developing' : 'newcomer';

      // --- Grid start reminder (game.state === 'ready' && !paused) ---
      let gridReminder = null;
      if (game.state === 'ready' && !game.paused) {
        if (style === 'minimalist') {
          // Minimalist: brief 2-line reminder on grid (first 3 runs or until bank mastered)
          if (state.runsStarted <= 3 || !state.skills.bank) {
            gridReminder = {
              style: 'minimal',
              line1: `${c.gas} Gas · ${c.brake} Brake/Rev · ${c.steer} Steer · Tap ${c.hb} to drift`,
              line2: isScoredMode
                ? 'Straighten up to BANK drift points · Walls & spinouts lose unbanked points'
                : `${c.pause} Pause anytime`,
            };
          }
        } else if (style === 'native-console') {
          // Native Console: structured console quick-control card on grid
          gridReminder = {
            style: 'console',
            items: [
              { glyph: device === 'controller' ? 'r2' : 'up', label: 'Gas' },
              { glyph: device === 'controller' ? 'l2' : 'down', label: 'Brake / Rev' },
              { glyph: device === 'controller' ? 'lstick' : 'arrowsLr', label: 'Steer' },
              { glyph: device === 'controller' ? 'a' : 'space', label: 'Tap Drift' },
              { glyph: device === 'controller' ? 'menu' : 'keyP', label: 'Pause' },
            ],
            note: isScoredMode
              ? 'Hold 25°–50° drift angle · Straighten out for 2s to BANK points safely'
              : game.mode === 'practice'
                ? 'Open Practice Pad · Experiment freely — nothing timed or saved'
                : 'Ready on the line — press Gas to start the clock',
          };
        } else if (style === 'adaptive-arcade') {
          // Adaptive Arcade: recedes as player masters skills!
          if (masteryStage === 'newcomer') {
            gridReminder = {
              style: 'arcade',
              badge: `FIRST-RUN GUIDE · ${mastered}/${total} LEARNED`,
              line1: `Hold ${c.gas} to launch · Steer + quick tap ${c.hb} in corners to kick the tail out`,
              line2: isScoredMode
                ? 'Drift points stay UNBANKED until you straighten up cleanly for 2 seconds'
                : 'Press Gas when ready',
            };
          } else if (masteryStage === 'developing') {
            gridReminder = {
              style: 'arcade',
              badge: `ARCADE TIP · ${mastered}/${total}`,
              line1: !state.skills.link
                ? 'Chain a second drift within 2s before the bar empties to climb ×2 and ×3'
                : !state.skills.bank
                  ? 'Straighten out before walls to BANK your drift combo safely'
                  : `Hold ${c.gas} to roll · ${c.pause} Pause`,
              line2: '',
            };
          }
          // Stage 'fluent' (8/8): zero grid clutter!
        }
      }

      // --- Context-dependent live coaching during racing (Native Console and Adaptive Arcade only) ---
      if (game.state === 'racing' && !game.paused && isScoredMode) {
        if (style === 'native-console') {
          // Calm, event-driven coaching (never spams)
          if (scoring.handbrakeTime > 0.65 && !state.skills.drift) {
            showCue('hb-hold', {
              kind: 'tip',
              title: 'Quick Tap Handbrake',
              body: `Tap ${c.hb} briefly (~¼s) while turning — holding too long spins the car.`,
              duration: 4.5,
              now,
            });
          } else if (risk.unbanked >= 150 && !state.skills.bank) {
            showCue('bank-explain', {
              kind: 'bank',
              title: 'Unbanked Points At Risk',
              body: 'Straighten up for 2s to BANK safely — or link another corner for ×2!',
              duration: 4.5,
              now,
            });
          } else if (newScoringEvent?.type === 'lost' && state.totalLostCombos <= 2) {
            showCue('lost-explain', {
              kind: 'warn',
              title: `Unbanked Combo Lost (${newScoringEvent.reason})`,
              body: 'Ease off before walls, spinouts, or grass to bank your points first.',
              duration: 4.8,
              now,
            });
          }
        } else if (style === 'adaptive-arcade' && masteryStage !== 'fluent') {
          if (scoring.handbrakeTime > 0.65) {
            showCue('c-hb-tap', {
              kind: 'tip',
              title: `Tap ${c.hb}, Don't Hold`,
              body: 'A quick quarter-second tap kicks the rear out cleanly.',
              duration: 3.8,
              now,
            });
          } else if (newScoringEvent?.type === 'lost' && newScoringEvent.points >= 120) {
            showCue('c-risk-lost', {
              kind: 'warn',
              title: `Risk Lost · ${newScoringEvent.reason}`,
              body: 'Longer drifts pay big, but straightening out early locks points into Score.',
              duration: 4.4,
              now,
            });
          } else if (!state.skills.drift && runRacingSeconds >= 5.5 && car.speed >= 15) {
            showCue('c-try-drift', {
              kind: 'tip',
              title: 'Start a Slide',
              body: `Turn into the next bend with ${c.steer}, then tap ${c.hb} to slide.`,
              duration: 4.2,
              now,
            });
          } else if (scoring.drifting && !state.skills.bank && risk.unbanked >= 120) {
            showCue('c-bank-it', {
              kind: 'bank',
              title: 'Bank or Push?',
              body: 'Straighten out for 2s to bank safely — or hold & link for ×2/×3!',
              duration: 4.2,
              now,
            });
          } else if (state.skills.bank && !state.skills.link && scoring.drifting && risk.unbanked >= 150) {
            showCue('c-link-it', {
              kind: 'tip',
              title: 'Chain for ×2',
              body: 'Flick into the next bend before the grace bar empties to climb ×2!',
              duration: 4.0,
              now,
            });
          }
        }
      }

      return {
        risk,
        gridReminder,
        liveCue: activeCue ? { ...activeCue } : null,
        masteryToast: style === 'adaptive-arcade' && activeToast ? { ...activeToast } : null,
        masteryStage,
        masteryCount: mastered,
        masteryTotal: total,
      };
    },
  };
}
