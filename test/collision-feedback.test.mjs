// Focused R2B regression tests for MD-001 (multi-tick wall impact loss) and
// duplicate scenery spark replay on zero-tick redraws, plus threshold, lifecycle,
// and deterministic physics/scoring preservation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, startRun, restartRun, returnToMenu, togglePause, tick, advance, selectImpactFeedback, NO_INPUT } from '../src/game.js';
import { TUNING as T } from '../src/tuning.js';
import { trackById } from '../src/track.js';
import { handlingById } from '../src/handling.js';
import { createUrbanChallenge } from '../src/getaway-urban.js';
import { padTrack } from '../src/practice-pad.js';
import { GameAudio } from '../src/audio.js';

const AUDIO_THRESHOLDS = Object.freeze({ barrierMin: 3, obstacleMin: 3 });
const VISUAL_THRESHOLDS = Object.freeze({ barrierMin: 3.5, obstacleMin: 3 });

function wallApproachGame({ vx = 15, offsetFromWall = 0.01, trackId = 'original', handlingId = 'classic' } = {}) {
  const game = createGame(trackById(trackId), { handling: handlingById(handlingId) });
  startRun(game, { ghost: false });
  game.state = 'racing';
  game.obstacles = [];
  Object.assign(game.car, {
    x: game.track.bounds.maxX - T.carRadius - offsetFromWall,
    y: game.track.start.y,
    vx,
    vy: 0,
    heading: 0,
    speed: Math.abs(vx),
    forwardSpeed: vx,
  });
  return game;
}

function sceneryApproachGame({ vx = 15, kind = 'container', offset = 0.01 } = {}) {
  const game = createGame();
  startRun(game, { ghost: false });
  game.state = 'racing';
  game.obstacles = [{ minX: T.carRadius + offset, maxX: T.carRadius + offset + 4, minY: -8, maxY: 8, kind }];
  Object.assign(game.car, {
    x: 0,
    y: 0,
    vx,
    vy: 0,
    heading: 0,
    speed: Math.abs(vx),
    forwardSpeed: vx,
  });
  return game;
}

function fakeAudioContext() {
  let time = 1;
  const param = (v = 0) => ({
    value: v,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    setTargetAtTime() {},
    cancelScheduledValues() {},
  });
  const node = () => ({
    gain: param(1),
    frequency: param(100),
    Q: param(1),
    type: 'sine',
    threshold: param(-12),
    knee: param(12),
    ratio: param(4),
    attack: param(0.01),
    release: param(0.1),
    connect() { return this; },
    disconnect() {},
    start() {},
    stop() {},
    onended: null,
    buffer: null,
  });
  return {
    state: 'running',
    sampleRate: 44100,
    get currentTime() { return time; },
    advance(dt) { time += dt; },
    destination: node(),
    createGain: node,
    createOscillator: node,
    createBiquadFilter: node,
    createDynamicsCompressor: node,
    createBufferSource: node,
    createBuffer(channels, length) {
      const data = new Float32Array(length);
      return { getChannelData: () => data, duration: length / 44100 };
    },
    resume: async () => {},
    suspend: async () => {},
    close: async () => {},
  };
}

// --- 1. Physics-to-frame timing ---------------------------------------------

test('single physics tick with barrier impact delivers barrier event to both consumers', () => {
  const game = wallApproachGame({ vx: 15 });
  assert.equal(advance(game, T.simStep), 1);
  assert.ok(game.lastImpact > 14);
  assert.ok(game.impactFrame.barrier);
  assert.equal(game.impactFrame.obstacle, null);
  assert.equal(game.impactFrame.barrier.source, 'barrier');
  assert.equal(game.impactFrame.barrier.kind, 'wall');
  assert.equal(game.impactFrame.barrier.tick, 0);

  const audioPick = selectImpactFeedback(game, 0, AUDIO_THRESHOLDS);
  const visualPick = selectImpactFeedback(game, 0, VISUAL_THRESHOLDS);
  assert.equal(audioPick.event.source, 'barrier');
  assert.equal(visualPick.event.source, 'barrier');
  assert.equal(audioPick.event.impact, game.lastImpact);
  assert.equal(visualPick.event.impact, game.lastImpact);
  assert.equal(audioPick.serial, 1);
  assert.equal(visualPick.serial, 1);
});

test('multi-tick frame where only the first tick hits a wall preserves feedback (MD-001)', () => {
  const split = wallApproachGame({ vx: 15 });
  assert.equal(advance(split, T.simStep), 1);
  const firstTickImpact = split.lastImpact;
  assert.equal(advance(split, T.simStep), 1);
  assert.equal(split.lastImpact, 0);

  for (const ticks of [2, 3, 6]) {
    const grouped = wallApproachGame({ vx: 15 });
    assert.equal(advance(grouped, ticks * T.simStep), ticks);
    assert.equal(grouped.lastImpact, 0, `${ticks}-tick frame still clears per-tick lastImpact`);
    assert.ok(grouped.impactFrame.barrier, `${ticks}-tick frame retains barrier impact`);
    assert.equal(grouped.impactFrame.barrier.impact, firstTickImpact);
    assert.equal(grouped.impactFrame.barrier.tick, 0);
    const audioPick = selectImpactFeedback(grouped, 0, AUDIO_THRESHOLDS);
    const visualPick = selectImpactFeedback(grouped, 0, VISUAL_THRESHOLDS);
    assert.equal(audioPick.event.impact, firstTickImpact);
    assert.equal(visualPick.event.impact, firstTickImpact);
    if (ticks === 2) assert.deepEqual(grouped.car, split.car);
  }
});

test('multi-tick frame where only the last tick hits a wall delivers feedback on that tick', () => {
  // Position car so tick 0 travels toward the wall without touching and tick 1 hits it.
  const vx = 15;
  const stepDist = vx * T.simStep; // ~0.125 m
  const game = wallApproachGame({ vx, offsetFromWall: stepDist * 1.4 });
  assert.equal(advance(game, 2 * T.simStep), 2);
  assert.ok(game.lastImpact > 14, 'impact happened on the second (last) tick');
  assert.ok(game.impactFrame.barrier);
  assert.equal(game.impactFrame.barrier.tick, 1);
  const audioPick = selectImpactFeedback(game, 0, AUDIO_THRESHOLDS);
  const visualPick = selectImpactFeedback(game, 0, VISUAL_THRESHOLDS);
  assert.equal(audioPick.event.tick, 1);
  assert.equal(visualPick.event.tick, 1);
});

test('multiple distinct impacts in one frame retain strongest per source and respect independent thresholds', () => {
  // 1) Barrier (3.3 m/s, audio-only) + obstacle (3.1 m/s, both audio & visual) in the same frame.
  const mixed = createGame();
  startRun(mixed, { ghost: false });
  mixed.state = 'racing';
  // Place an obstacle right next to the maxX boundary so tick 0 hits barrier (~3.3)
  // and bounces or we place obstacle at exact impact in same tick.
  mixed.obstacles = [
    { minX: mixed.track.bounds.maxX - T.carRadius - 4.005, maxX: mixed.track.bounds.maxX - T.carRadius - 0.005, minY: -200, maxY: 200, kind: 'container' },
  ];
  // Easier & exact: test both real multi-tick bounce between two walls AND direct barrier+obstacle tick.
  // Real bounce: car hits maxX barrier at 15 m/s on tick 0 (rebounds at vx ≈ -4.5 m/s),
  // then hits an obstacle just behind it on tick 1 (~4.47 m/s).
  const bounce = wallApproachGame({ vx: 15, offsetFromWall: 0.01 });
  const maxX = bounce.track.bounds.maxX;
  const y = bounce.track.start.y;
  // After tick 0 rebound, car is at maxX - r moving left at ~-4.5 m/s (~0.0375 m/tick).
  // Put a container right behind the car's left edge so tick 1 strikes it cleanly.
  bounce.obstacles = [
    { minX: maxX - 2 * T.carRadius - 4.02, maxX: maxX - 2 * T.carRadius - 0.02, minY: y - 5, maxY: y + 5, kind: 'container' },
  ];
  assert.equal(advance(bounce, 2 * T.simStep), 2);
  assert.ok(bounce.impactFrame.barrier && bounce.impactFrame.barrier.impact > 14, 'tick 0 hit barrier');
  assert.ok(bounce.impactFrame.obstacle && bounce.impactFrame.obstacle.impact > 4, 'tick 1 hit container');
  assert.equal(bounce.impactFrame.obstacle.kind, 'container');
  // Both audio and visual select the stronger barrier impact (14.99 > 4.47).
  const a1 = selectImpactFeedback(bounce, 0, AUDIO_THRESHOLDS);
  const v1 = selectImpactFeedback(bounce, 0, VISUAL_THRESHOLDS);
  assert.equal(a1.event.source, 'barrier');
  assert.equal(v1.event.source, 'barrier');
  // High-water serial marks BOTH events consumed so neither replays on a zero-tick redraw.
  assert.equal(a1.serial, bounce.impactSerial);
  assert.equal(selectImpactFeedback(bounce, a1.serial, AUDIO_THRESHOLDS).event, null);
  assert.equal(selectImpactFeedback(bounce, v1.serial, VISUAL_THRESHOLDS).event, null);

  // 2) Independently eligible thresholds: 3.3 m/s barrier + 3.1 m/s obstacle in the same frame.
  // Audio (> 3 / > 3) chooses stronger 3.3 m/s barrier; Visual (> 3.5 / > 3) chooses eligible 3.1 m/s obstacle.
  const splitThresh = createGame();
  startRun(splitThresh, { ghost: false });
  splitThresh.impactSerial = 2;
  splitThresh.impactFrame = {
    barrier: { source: 'barrier', kind: 'wall', impact: 3.3, tick: 0, serial: 1 },
    obstacle: { source: 'obstacle', kind: 'container', impact: 3.1, x: 12, y: -4, nx: -1, ny: 0, tick: 1, serial: 2 },
  };
  const audioSel = selectImpactFeedback(splitThresh, 0, AUDIO_THRESHOLDS);
  const visualSel = selectImpactFeedback(splitThresh, 0, VISUAL_THRESHOLDS);
  assert.equal(audioSel.event.source, 'barrier');
  assert.equal(audioSel.event.impact, 3.3);
  assert.equal(audioSel.serial, 2);
  assert.equal(visualSel.event.source, 'obstacle');
  assert.equal(visualSel.event.kind, 'container');
  assert.equal(visualSel.event.impact, 3.1);
  assert.deepEqual([visualSel.event.x, visualSel.event.y, visualSel.event.nx, visualSel.event.ny], [12, -4, -1, 0]);
  assert.equal(visualSel.serial, 2);

  // 3) Equal impact tie-breaks in favor of obstacle (preserves material & exact contact geometry).
  splitThresh.impactSerial = 4;
  splitThresh.impactFrame = {
    barrier: { source: 'barrier', kind: 'wall', impact: 10, tick: 2, serial: 3 },
    obstacle: { source: 'obstacle', kind: 'tree', impact: 10, x: 5, y: 6, nx: 0, ny: 1, tick: 2, serial: 4 },
  };
  assert.equal(selectImpactFeedback(splitThresh, 2, AUDIO_THRESHOLDS).event.source, 'obstacle');
  assert.equal(selectImpactFeedback(splitThresh, 2, VISUAL_THRESHOLDS).event.source, 'obstacle');
});

test('stronger scenery impact in tick 0 is not erased by a weaker scenery brush in tick 1', () => {
  const game = sceneryApproachGame({ vx: 15, kind: 'container', offset: 0.01 });
  // Place a second obstacle behind the car so tick 1 rebounds into it at ~4.5 m/s (weaker than 15 m/s).
  game.obstacles.push({
    minX: -T.carRadius - 4.02,
    maxX: -T.carRadius - 0.02,
    minY: -8,
    maxY: 8,
    kind: 'tree',
  });
  assert.equal(advance(game, 2 * T.simStep), 2);
  // Per-tick lastContact is the latest tick's contact ('tree'), while impactFrame keeps the stronger hit ('container').
  assert.equal(game.lastContact.kind, 'tree');
  assert.equal(game.impactFrame.obstacle.kind, 'container');
  assert.ok(game.impactFrame.obstacle.impact > 14);
});

test('zero-tick redraw clears frame summary and never replays consumed barrier or scenery impacts', () => {
  // Scenery zero-tick redraw (R1-V defect)
  const sc = sceneryApproachGame({ vx: 15, kind: 'wall' });
  assert.equal(advance(sc, T.simStep), 1);
  const firstVisual = selectImpactFeedback(sc, 0, VISUAL_THRESHOLDS);
  const firstAudio = selectImpactFeedback(sc, 0, AUDIO_THRESHOLDS);
  assert.equal(firstVisual.event.source, 'obstacle');
  assert.equal(firstAudio.event.source, 'obstacle');
  // Even without calling advance(), repeated consumer polling cannot replay due to serial cursor.
  assert.equal(selectImpactFeedback(sc, firstVisual.serial, VISUAL_THRESHOLDS).event, null);
  assert.equal(selectImpactFeedback(sc, firstAudio.serial, AUDIO_THRESHOLDS).event, null);
  // Calling advance() with dt < simStep (0 physics ticks) also clears impactFrame explicitly.
  assert.equal(advance(sc, 0.001), 0);
  assert.equal(sc.impactFrame.barrier, null);
  assert.equal(sc.impactFrame.obstacle, null);
  assert.equal(selectImpactFeedback(sc, 0, VISUAL_THRESHOLDS).event, null);

  // Consecutive clean frames stay empty
  for (let i = 0; i < 5; i += 1) {
    assert.equal(advance(sc, T.simStep), 1);
    assert.equal(sc.impactFrame.barrier, null);
    assert.equal(sc.impactFrame.obstacle, null);
  }
});

test('different simulated rendering frequencies (30/60/120/144/240 Hz) deliver identical physics and exactly one collision cue', () => {
  const results = [];
  for (const hz of [30, 60, 120, 144, 240]) {
    const game = wallApproachGame({ vx: 15, offsetFromWall: 0.05 });
    const dt = 1 / hz;
    let audioCursor = 0;
    let visualCursor = 0;
    let audioHits = 0;
    let visualHits = 0;
    let audioImpact = 0;
    let visualImpact = 0;
    // Simulate exactly 0.5 s (60 physics ticks): an exact integer frame count for 30/60/120/144/240 Hz.
    const frames = Math.round(0.5 * hz);
    for (let f = 0; f < frames; f += 1) {
      advance(game, dt);
      const a = selectImpactFeedback(game, audioCursor, AUDIO_THRESHOLDS);
      audioCursor = a.serial;
      if (a.event) { audioHits += 1; audioImpact = a.event.impact; }
      const v = selectImpactFeedback(game, visualCursor, VISUAL_THRESHOLDS);
      visualCursor = v.serial;
      if (v.event) { visualHits += 1; visualImpact = v.event.impact; }
    }
    assert.equal(game.ticks, 60, `${hz} Hz ran 60 physics ticks`);
    assert.equal(audioHits, 1, `${hz} Hz delivered exactly 1 audio impact`);
    assert.equal(visualHits, 1, `${hz} Hz delivered exactly 1 visual impact`);
    results.push({ hz, x: game.car.x, vx: game.car.vx, audioImpact, visualImpact });
  }
  for (const r of results.slice(1)) {
    assert.equal(r.x, results[0].x, `${r.hz} Hz car.x matches 30 Hz`);
    assert.equal(r.vx, results[0].vx, `${r.hz} Hz car.vx matches 30 Hz`);
    assert.equal(r.audioImpact, results[0].audioImpact, `${r.hz} Hz audio impact matches 30 Hz`);
    assert.equal(r.visualImpact, results[0].visualImpact, `${r.hz} Hz visual impact matches 30 Hz`);
  }
});

// --- 2. Feedback lifecycle & thresholds -------------------------------------

test('existing barrier (>3 audio, >3.5 visual) and scenery (>3 both) activation thresholds are preserved', () => {
  const game = createGame();
  startRun(game, { ghost: false });

  // Barrier exactly at 3.0 -> neither
  game.impactSerial = 1;
  game.impactFrame = { barrier: { source: 'barrier', kind: 'wall', impact: 3.0, tick: 0, serial: 1 }, obstacle: null };
  assert.equal(selectImpactFeedback(game, 0, AUDIO_THRESHOLDS).event, null);
  assert.equal(selectImpactFeedback(game, 0, VISUAL_THRESHOLDS).event, null);

  // Barrier at 3.2 -> audio ONLY (visual barrier threshold is > 3.5)
  game.impactSerial = 2;
  game.impactFrame = { barrier: { source: 'barrier', kind: 'wall', impact: 3.2, tick: 1, serial: 2 }, obstacle: null };
  assert.ok(selectImpactFeedback(game, 1, AUDIO_THRESHOLDS).event);
  assert.equal(selectImpactFeedback(game, 1, VISUAL_THRESHOLDS).event, null);

  // Barrier exactly at 3.5 -> audio ONLY
  game.impactSerial = 3;
  game.impactFrame = { barrier: { source: 'barrier', kind: 'wall', impact: 3.5, tick: 2, serial: 3 }, obstacle: null };
  assert.ok(selectImpactFeedback(game, 2, AUDIO_THRESHOLDS).event);
  assert.equal(selectImpactFeedback(game, 2, VISUAL_THRESHOLDS).event, null);

  // Barrier at 3.51 -> both audio and visual
  game.impactSerial = 4;
  game.impactFrame = { barrier: { source: 'barrier', kind: 'wall', impact: 3.51, tick: 3, serial: 4 }, obstacle: null };
  assert.ok(selectImpactFeedback(game, 3, AUDIO_THRESHOLDS).event);
  assert.ok(selectImpactFeedback(game, 3, VISUAL_THRESHOLDS).event);

  // Scenery at 3.01 -> BOTH audio and visual (scenery visual threshold is > 3)
  game.impactSerial = 5;
  game.impactFrame = { barrier: null, obstacle: { source: 'obstacle', kind: 'tree', impact: 3.01, x: 0, y: 0, nx: 1, ny: 0, tick: 4, serial: 5 } };
  assert.ok(selectImpactFeedback(game, 4, AUDIO_THRESHOLDS).event);
  assert.ok(selectImpactFeedback(game, 4, VISUAL_THRESHOLDS).event);
});

test('audio consumer cooldown suppresses rapid repeat without queuing late replay, then fires on new impact', () => {
  const ctx = fakeAudioContext();
  const audio = new GameAudio({ contextFactory: () => ctx, storage: null });
  audio.session = { ctx, master: ctx.createGain(), effects: ctx.createGain(), impactVoices: [] };
  audio.mode = 'live';
  audio.effectsVolume = 1;

  let cursor = 0;
  let cd = 0;
  function stepAudio(game, dt) {
    cd = Math.max(0, cd - dt);
    const sel = selectImpactFeedback(game, cursor, AUDIO_THRESHOLDS);
    cursor = sel.serial;
    if (sel.event && cd <= 0) {
      cd = 0.14;
      audio.impact(Math.min(1, sel.event.impact / 22), sel.event.kind);
    }
  }

  // Hit 1 at t = 0
  const game = wallApproachGame({ vx: 15 });
  advance(game, 2 * T.simStep);
  stepAudio(game, 2 * T.simStep);
  assert.equal(audio.fx.impacts, 1);

  // Hit 2 at t = 0.05 s (inside 0.14 s cooldown): suppressed, not queued
  Object.assign(game.car, { x: game.track.bounds.maxX - T.carRadius - 0.01, vx: 14, vy: 0 });
  advance(game, 2 * T.simStep);
  ctx.advance(0.05);
  stepAudio(game, 0.05);
  assert.equal(audio.fx.impacts, 1, 'second impact inside 0.14 s cooldown is suppressed');

  // Clean frames advance past cooldown: suppressed Hit 2 must NOT replay late
  advance(game, 2 * T.simStep);
  ctx.advance(0.15);
  stepAudio(game, 0.15);
  assert.equal(audio.fx.impacts, 1, 'suppressed impact does not replay once cooldown expires');

  // Hit 3 after cooldown expired: fires cleanly
  Object.assign(game.car, { x: game.track.bounds.maxX - T.carRadius - 0.01, vx: 12, vy: 0 });
  advance(game, 2 * T.simStep);
  stepAudio(game, 2 * T.simStep);
  assert.equal(audio.fx.impacts, 2, 'distinct new impact after cooldown fires');
});

test('repeated gentle barrier contact stays below threshold while new hard impact fires', () => {
  const game = wallApproachGame({ vx: 2.0 }); // below 3 m/s
  assert.equal(advance(game, 2 * T.simStep), 2);
  assert.ok(game.impactFrame.barrier && game.impactFrame.barrier.impact < 3);
  const a1 = selectImpactFeedback(game, 0, AUDIO_THRESHOLDS);
  const v1 = selectImpactFeedback(game, 0, VISUAL_THRESHOLDS);
  assert.equal(a1.event, null);
  assert.equal(v1.event, null);

  // Now slam harder into the wall: must trigger both
  Object.assign(game.car, { x: game.track.bounds.maxX - T.carRadius - 0.01, vx: 12, vy: 0 });
  assert.equal(advance(game, 2 * T.simStep), 2);
  const a2 = selectImpactFeedback(game, a1.serial, AUDIO_THRESHOLDS);
  const v2 = selectImpactFeedback(game, v1.serial, VISUAL_THRESHOLDS);
  assert.ok(a2.event && a2.event.impact > 11);
  assert.ok(v2.event && v2.event.impact > 11);
});

test('pause, resume, restart, and mode transitions clear feedback and prevent stale leakage', () => {
  // Pause & resume: unconsumed impact cleared on togglePause(true)
  const game = wallApproachGame({ vx: 15 });
  assert.equal(advance(game, 2 * T.simStep), 2);
  assert.ok(game.impactFrame.barrier);
  assert.equal(togglePause(game), true);
  assert.equal(game.impactFrame.barrier, null, 'pausing clears unconsumed impactFrame');
  assert.equal(advance(game, 2 * T.simStep), 0);
  assert.equal(togglePause(game), false);
  assert.equal(advance(game, 0.001), 0);
  assert.equal(selectImpactFeedback(game, 0, AUDIO_THRESHOLDS).event, null, 'resuming with zero ticks replays nothing');

  // Restart clears serial, impactFrame, and bumps runId
  Object.assign(game.car, { x: game.track.bounds.maxX - T.carRadius - 0.01, vx: 15, vy: 0 });
  assert.equal(advance(game, 2 * T.simStep), 2);
  const prevRunId = game.runId;
  restartRun(game, { ghost: false });
  assert.equal(game.runId, prevRunId + 1);
  assert.equal(game.impactSerial, 0);
  assert.equal(game.impactFrame.barrier, null);
  assert.equal(game.impactFrame.obstacle, null);

  // Mode transitions (normal -> practice -> gymkhana -> menu -> normal)
  game.state = 'racing';
  Object.assign(game.car, { x: game.track.bounds.maxX - T.carRadius - 0.01, vx: 15, vy: 0 });
  advance(game, T.simStep);
  assert.ok(game.impactFrame.barrier);

  startRun(game, { track: padTrack(), mode: 'practice', ghost: false });
  assert.equal(game.impactSerial, 0);
  assert.equal(game.impactFrame.barrier, null);

  startRun(game, { mode: 'gymkhana', ghost: false, challenge: createUrbanChallenge() });
  assert.equal(game.impactSerial, 0);
  assert.equal(game.impactFrame.barrier, null);
  assert.equal(game.impactFrame.obstacle, null);

  returnToMenu(game);
  assert.equal(game.impactSerial, 0);
  assert.equal(game.impactFrame.barrier, null);
  assert.equal(game.impactFrame.obstacle, null);
  assert.equal(advance(game, 2 * T.simStep), 0);
});

test('direct tick() calls remain isolated per step while advance() aggregates sub-ticks', () => {
  const game = wallApproachGame({ vx: 15 });
  tick(game, NO_INPUT);
  assert.ok(game.impactFrame.barrier && game.impactFrame.barrier.impact > 14);
  tick(game, NO_INPUT);
  assert.equal(game.impactFrame.barrier, null, 'direct clean tick clears previous single-step frame');
});

test('a qualifying contact survives the active tick that finishes a challenge', () => {
  const challenge = createUrbanChallenge({ timeLimit: 2 * T.simStep });
  const game = createGame();
  startRun(game, { mode: 'gymkhana', ghost: false, challenge });
  game.state = 'racing';
  const { x, y } = game.car;
  game.obstacles = [{ minX: x + T.carRadius + 0.01, maxX: x + 4, minY: y - 4, maxY: y + 4, kind: 'container' }];
  Object.assign(game.car, { vx: 15, vy: 0, heading: 0, speed: 15, forwardSpeed: 15 });
  assert.equal(advance(game, 2 * T.simStep), 2);
  assert.equal(game.state, 'finished');
  assert.equal(game.lastImpact, 0);
  const first = selectImpactFeedback(game, 0, VISUAL_THRESHOLDS);
  assert.ok(first.event?.impact > 14);
  assert.equal(selectImpactFeedback(game, first.serial, VISUAL_THRESHOLDS).event, null);
  assert.equal(advance(game, T.simStep), 0);
  assert.equal(selectImpactFeedback(game, 0, VISUAL_THRESHOLDS).event, null);
});

test('direct steps in paused, menu, and completed states cannot publish new presentation impacts', () => {
  for (const state of ['paused', 'menu', 'finished']) {
    const game = wallApproachGame({ vx: 15 });
    if (state === 'paused') togglePause(game);
    else game.state = state;
    tick(game);
    assert.ok(game.lastImpact > 14, 'the direct step retains its physics and per-tick diagnostics');
    assert.deepEqual(game.impactFrame, { barrier: null, obstacle: null });
  }
});

test('finish fade accepts only explicitly eligible impact audio and retains the existing voice gates', () => {
  const ctx = fakeAudioContext();
  const audio = new GameAudio({ contextFactory: () => ctx, storage: null });
  audio.session = { ctx, master: ctx.createGain(), impactVoices: [] };
  audio.mode = 'fade';
  audio.impact(0.8, 'container');
  assert.equal(audio.fx.impacts, 0);
  audio.impact(0.8, 'container', { finishing: true });
  audio.impact(0.8, 'container', { finishing: true });
  audio.impact(0.8, 'container', { finishing: true });
  assert.equal(audio.fx.impacts, 2, 'the two-voice limit still applies');
  audio.session.impactVoices.length = 0;
  audio.mode = 'silent';
  audio.impact(0.8, 'container', { finishing: true });
  audio.mode = 'fade';
  audio.effectsVolume = 0;
  audio.impact(0.8, 'container', { finishing: true });
  assert.equal(audio.fx.impacts, 2);
});

// --- 3. Gameplay preservation (physics & scoring parity) --------------------

test('deterministic simulation inputs produce identical physics, collisions, and scoring across 30/60/120 Hz', () => {
  for (const [trackId, handlingId] of [['original', 'classic'], ['dockyard', 'revised']]) {
    const snapshots = [];
    for (const hz of [30, 60, 120]) {
      const game = createGame(trackById(trackId), { handling: handlingById(handlingId) });
      startRun(game, { ghost: false });
      const stepsPerFrame = 120 / hz;
      const totalSeconds = 4;
      const totalFrames = totalSeconds * hz;
      for (let f = 0; f < totalFrames; f += 1) {
        const tickAtFrameStart = f * stepsPerFrame;
        const input = {
          up: true,
          down: false,
          left: tickAtFrameStart >= 144 && tickAtFrameStart < 288,
          right: tickAtFrameStart >= 288,
          handbrake: tickAtFrameStart >= 180 && tickAtFrameStart < 216,
        };
        assert.equal(advance(game, stepsPerFrame * T.simStep, input), stepsPerFrame);
      }
      snapshots.push({
        hz,
        ticks: game.ticks,
        car: { ...game.car },
        score: game.scoring.score,
        comboPoints: game.scoring.combo?.points ?? 0,
        lastImpact: game.lastImpact,
        lastContact: game.lastContact,
        progress: game.progress,
        laps: { completed: game.laps.completed, next: game.laps.next, valid: game.laps.valid },
      });
    }
    for (const s of snapshots.slice(1)) {
      assert.deepEqual(s.car, snapshots[0].car, `${trackId}/${handlingId} ${s.hz} Hz car parity`);
      assert.equal(s.score, snapshots[0].score, `${trackId}/${handlingId} ${s.hz} Hz score parity`);
      assert.equal(s.comboPoints, snapshots[0].comboPoints, `${trackId}/${handlingId} ${s.hz} Hz combo parity`);
      assert.equal(s.lastImpact, snapshots[0].lastImpact, `${trackId}/${handlingId} ${s.hz} Hz lastImpact parity`);
      assert.deepEqual(s.lastContact, snapshots[0].lastContact, `${trackId}/${handlingId} ${s.hz} Hz lastContact parity`);
      assert.equal(s.progress, snapshots[0].progress, `${trackId}/${handlingId} ${s.hz} Hz progress parity`);
      assert.deepEqual(s.laps, snapshots[0].laps, `${trackId}/${handlingId} ${s.hz} Hz laps parity`);
    }
  }
});
