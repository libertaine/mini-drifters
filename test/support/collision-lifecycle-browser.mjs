import assert from 'node:assert/strict';

const TICK_MS = 1000 / 120;

function watchFrames() {
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) => {
    if (window.__collisionHold) window.__collisionFrame = callback;
    else raf((now) => {
      if (window.__collisionHold) window.__collisionFrame = callback;
      else { window.__collisionNow = now; callback(now); }
    });
  };
  const { stroke, translate } = CanvasRenderingContext2D.prototype;
  CanvasRenderingContext2D.prototype.stroke = function (...args) {
    if (this.canvas.id === 'view' && ['#fffef5', '#dceeff'].includes(this.strokeStyle)) window.__collisionStrokes += 1;
    return stroke.apply(this, args);
  };
  CanvasRenderingContext2D.prototype.translate = function (x, y) {
    if (this.canvas.id === 'view' && Math.abs(x - innerWidth / 2) < 7 && Math.abs(y - innerHeight / 2) < 7) {
      window.__collisionShake = [x - innerWidth / 2, y - innerHeight / 2];
    }
    return translate.call(this, x, y);
  };
  window.__collisionDraw = (dt) => {
    window.__collisionStrokes = 0;
    window.__collisionShake = null;
    window.__collisionNow += dt;
    window.__collisionFrame(window.__collisionNow);
    const h = window.__miniDrifters;
    const g = h.game;
    return {
      state: g.state, tick: g.ticks, runId: g.runId, lastImpact: g.lastImpact,
      summary: structuredClone(g.impactFrame), audio: h.fxAudio().impacts, calls: [...window.__collisionCalls],
      strokes: window.__collisionStrokes, shake: window.__collisionShake,
      pose: [g.car.x, g.car.y, g.car.heading, g.car.vx, g.car.vy, g.car.yawRate],
      result: g.challenge?.result ?? g.results,
    };
  };
}

async function observe(browser, base, realtimeAudio, kind, inspect, data) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'no-preference' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await page.addInitScript(watchFrames);
    await page.goto(base);
    if (kind === 'getaway') {
      await page.locator('#getaway').click();
      await page.locator('#getaway-missions button').first().click();
      await page.locator('#gymkhana-start').click();
    } else {
      await page.locator('#tracks-open').click();
      await page.locator('#start').click();
    }
    if (realtimeAudio) {
      await page.waitForFunction(() => window.__miniDrifters.audio().contextState === 'running');
    }
    await page.evaluate(async () => {
      const { GameAudio } = await import('/src/audio.js');
      const impact = GameAudio.prototype.impact;
      window.__collisionCalls = [];
      GameAudio.prototype.impact = function (...args) {
        const previous = this.fx.impacts;
        const result = impact.apply(this, args);
        window.__collisionCalls.push({
          kind: args[1], finishing: args[2]?.finishing === true, mode: this.mode,
          voices: this.fx.impacts - previous, attachedVoices: this.session?.impactVoices?.length ?? 0,
        });
        return result;
      };
      window.__collisionHold = true;
    });
    await page.waitForFunction(() => !!window.__collisionFrame, null, { polling: 20 });
    const results = await page.evaluate(inspect, data);
    assert.deepEqual(errors, []);
    return results;
  } finally {
    await page.close();
  }
}

function finishGetaway({ tickMs, variant }) {
  const g = window.__miniDrifters.game;
  const seed = () => {
    const { x, y } = g.car;
    g.accumulator = 0;
    g.obstacles = [{ minX: x + 2.21, maxX: x + 4, minY: y - 4, maxY: y + 4, kind: 'container' }];
    g.state = 'racing';
    Object.assign(g.car, { vx: 15, vy: 0, heading: 0, speed: 15, forwardSpeed: 15 });
  };
  seed();
  let prior = null;
  if (variant === 'cooldown') {
    prior = window.__collisionDraw(tickMs);
    seed();
  } else if (variant === 'clean') {
    g.obstacles = [];
  }
  const two = variant === 'split' || variant === 'grouped';
  g.challenge.time = g.challengeDef.timeLimit - (two ? 1.5 : 0.5) * tickMs / 1000;
  const frames = variant === 'split'
    ? [window.__collisionDraw(tickMs), window.__collisionDraw(tickMs)]
    : [window.__collisionDraw(two ? 2 * tickMs : tickMs)];
  const redraws = [window.__collisionDraw(1), window.__collisionDraw(1)];
  for (let i = 0; i < 10; i += 1) redraws.push(window.__collisionDraw(50));
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', bubbles: true }));
  const restart = window.__collisionDraw(1);
  seed();
  return { prior, frames, redraws, restart, fresh: window.__collisionDraw(tickMs) };
}

async function finishCircuit(tickMs) {
  const { TUNING: T } = await import('/src/tuning.js');
  const g = window.__miniDrifters.game;
  const f = g.track.finish;
  const { x: cx, y: cy } = g.track.points[0];
  // A lateral hit allows a forward crossing on the same physics tick.
  const vx = f.tx * 15 - f.ty * 10;
  const vy = f.ty * 15 + f.tx * 10;
  // The Original finish tangent is east at this fixture.
  g.obstacles = [{ minX: cx - 4, maxX: cx + 4, minY: cy + T.carRadius + 0.005, maxY: cy + T.carRadius + 2, kind: 'container' }];
  g.accumulator = 0;
  g.state = 'racing';
  g.laps.completed = T.runLaps - 1;
  g.laps.next = g.track.gates.length;
  const speed = Math.hypot(vx, vy);
  Object.assign(g.car, { x: cx - f.tx * 0.035, y: cy - f.ty * 0.035, vx, vy, heading: Math.atan2(vy, vx), speed, forwardSpeed: speed });
  return window.__collisionDraw(tickMs);
}

async function rendererResets() {
  const { createGame, startRun, restartRun, tick } = await import('/src/game.js');
  const { createRenderer, drawFrame, resetEffects } = await import('/src/render.js');
  let g = createGame();
  startRun(g, { ghost: false });
  const r = createRenderer(document.createElement('canvas'), g.track);
  const hit = () => {
    g.state = 'racing';
    g.obstacles = [{ minX: 2.21, maxX: 4, minY: -4, maxY: 4, kind: 'container' }];
    Object.assign(g.car, { x: 0, y: 0, heading: 0, vx: 15, vy: 0, speed: 15, forwardSpeed: 15 });
    tick(g);
  };
  const draw = () => {
    drawFrame(r, g, 1, 0.01, {});
    return { runId: g.runId, tick: g.ticks, count: r.sparks.length, fresh: r.sparks.filter((p) => p.age === 0.01).length, shake: r.shake.mag };
  };
  const cosmetic = () => { resetEffects(r, g.car); return draw(); };
  hit();
  const first = draw();
  const redraw = draw();
  const sameRun = [cosmetic(), cosmetic()];
  hit();
  const freshImpact = draw();
  restartRun(g, { ghost: false });
  hit();
  const simulationOnly = draw();
  restartRun(g, { ghost: false });
  resetEffects(r, g.car);
  hit();
  const combined = draw();
  const sameNumber = g.runId;
  g = createGame();
  while (g.runId < sameNumber) startRun(g, { ghost: false });
  resetEffects(r, g.car);
  hit();
  const differentGame = draw();
  return { first, redraw, sameRun, freshImpact, simulationOnly, combined, differentGame };
}

export async function captureCollisionLifecycle(browser, base, realtimeAudio = true) {
  const finishes = {};
  for (const variant of ['split', 'grouped', 'terminal-hit', 'clean', 'cooldown']) {
    finishes[variant] = await observe(browser, base, realtimeAudio, 'getaway', finishGetaway, { tickMs: TICK_MS, variant });
  }
  const circuit = await observe(browser, base, realtimeAudio, 'circuit', finishCircuit, TICK_MS);
  const reset = await observe(browser, base, realtimeAudio, 'circuit', rendererResets);
  return { finishes, circuit, reset };
}

export function assertCollisionLifecycle({ finishes, circuit, reset }, realtimeAudio = true) {
  const [beforeFinish, afterFinish] = finishes.split.frames;
  const [grouped] = finishes.grouped.frames;
  const [terminal] = finishes['terminal-hit'].frames;
  const [clean] = finishes.clean.frames;
  const [suppressed] = finishes.cooldown.frames;
  assert.equal(beforeFinish.state, 'racing');
  assert.equal(afterFinish.state, 'finished');
  assert.deepEqual(grouped.pose, afterFinish.pose);
  assert.deepEqual(grouped.result, afterFinish.result);
  assert.equal(grouped.lastImpact, 0);
  assert.ok(grouped.summary.obstacle.impact > 14);
  assert.ok(terminal.lastImpact > 14);
  assert.ok(circuit.lastImpact > 3);
  assert.equal(circuit.state, 'finished', 'the Original fixture crosses the final lap line');
  assert.equal(circuit.result.score, 0);
  for (const frame of [grouped, terminal, circuit, suppressed]) {
    assert.equal(frame.state, 'finished');
    assert.ok(frame.strokes > 0 && frame.shake.some((value) => value !== 0));
  }
  assert.equal(grouped.strokes, beforeFinish.strokes);
  assert.equal(terminal.strokes, beforeFinish.strokes);
  assert.equal(clean.strokes, 0);
  assert.deepEqual(clean.shake, [0, 0]);
  assert.equal(clean.calls.length, 0);
  assert.equal(suppressed.calls.length, 1, 'finish-frame impacts still obey collision cooldown');
  for (const attempt of Object.values(finishes)) {
    const frame = attempt.frames.at(-1);
    for (const redraw of attempt.redraws) {
      assert.deepEqual(redraw.calls, frame.calls);
      assert.ok(redraw.strokes <= frame.strokes);
    }
    assert.equal(attempt.redraws.at(-1).strokes, 0);
    assert.deepEqual(attempt.redraws.at(-1).shake, [0, 0]);
    assert.equal(attempt.restart.state, 'ready');
    assert.ok(attempt.restart.runId > frame.runId);
    assert.equal(attempt.restart.strokes, 0);
    assert.equal(attempt.fresh.strokes, 11);
    if (realtimeAudio) assert.equal(attempt.fresh.audio, frame.audio + 1);
  }
  if (realtimeAudio) {
    for (const frame of [grouped, terminal, circuit]) {
      assert.equal(frame.audio, 1);
      assert.equal(frame.calls.length, 1);
      const [call] = frame.calls;
      assert.equal(call.mode, 'fade');
      assert.equal(call.finishing, true);
      assert.equal(call.voices, 1);
      assert.equal(call.attachedVoices, 1);
    }
    assert.equal(afterFinish.audio, 1);
    assert.equal(suppressed.audio, 1);
  }
  assert.equal(reset.first.fresh, 11);
  assert.equal(reset.redraw.fresh, 0);
  assert.ok(reset.redraw.shake < reset.first.shake);
  for (const frame of reset.sameRun) {
    assert.equal(frame.tick, reset.first.tick);
    assert.equal(frame.runId, reset.first.runId);
    assert.equal(frame.count, 0);
    assert.equal(frame.shake, 0);
  }
  assert.equal(reset.freshImpact.runId, reset.first.runId);
  assert.ok(reset.simulationOnly.runId > reset.freshImpact.runId);
  assert.ok(reset.combined.runId > reset.simulationOnly.runId);
  assert.equal(reset.differentGame.runId, reset.combined.runId);
  for (const frame of [reset.freshImpact, reset.simulationOnly, reset.combined, reset.differentGame]) {
    assert.equal(frame.fresh, 11);
    assert.ok(frame.shake > 0);
  }
}
