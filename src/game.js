// The session: ties the car, track, laps and scoring together on a fixed
// timestep. Contains no browser code, so the tests can run it directly.
import { TUNING } from './tuning.js';
import { drivingCommands } from './controls.js';
import { stepCar, updateDerived } from './physics.js';
import { DEFAULT_TRACK_ID, trackById, projectOnTrack, surfaceFromDistance, isOnCourse, trackDelta } from './track.js';
import { obstaclesFor } from './obstacles.js';
import { createLaps, updateLaps } from './laps.js';
import { createScoring, updateScoring, bankCombo, loseCombo, currentMultiplier } from './scoring.js';
import { createGhost, beginGhostRecording, recordGhostTick } from './ghost.js';
import { DEFAULT_HANDLING } from './handling.js';
import { DEFAULT_VEHICLE, resolveVehicle, resolveVehicleTuning } from './vehicles.js';
import { createVehicleCar, stepVehicleCar, resolveVehicleBarrier, resolveVehicleObstacles } from './vehicle-physics.js';
import { createSpinoutPolicyState, resolveSpinoutPolicy, stepSpinoutPolicyScoring } from './spinout-policy.js';

export const NO_INPUT = Object.freeze({ up: false, down: false, left: false, right: false, handbrake: false });

// `handling` is the mode the car is driven with (handling.js), and `vehicle` is the frozen
// vehicle definition (vehicles.js). A run locks both when it starts and keeps them until the
// next start: tuning, collision shape and spinout policy are fixed in resetRun, so nothing can
// mutate them mid-run. The rules (scoring, barriers, session length) always read TUNING.
export function createGame(track = trackById(DEFAULT_TRACK_ID), { onRunEvent = null, handling = DEFAULT_HANDLING, vehicle = DEFAULT_VEHICLE } = {}) {
  const resolvedVehicle = resolveVehicle(vehicle);
  // Like ghostVisible, ghostSource ('previous' | 'reference' | 'off') is a display preference,
  // not part of a run. ghostReference is the saved reference lap the browser glue hands this run,
  // cleared whenever a run starts. The simulation reads neither.
  const game = { onRunEvent, track, handling, vehicle: resolvedVehicle, vehicleId: resolvedVehicle.identity.id,
    mode: 'normal', state: 'menu', paused: false, ghostVisible: true,
    ghostSource: 'previous', ghostReference: null, challengeDef: null, challenge: null };
  resetRun(game);
  game.state = 'menu';
  return game;
}

function resetRun(game) {
  const { track, vehicle } = game;
  // The only place the car's tuning, collision model and spinout policy are bound: a fresh car,
  // driven by the session's vehicle and handling mode. Muscle preserves exact v0.10.0 execution.
  game.vehicleId = vehicle.identity.id;
  game.tuning = game.handling.tuning;
  game.vehicleTuning = game.vehicleId === 'muscle'
    ? null
    : resolveVehicleTuning(vehicle, game.handling.id);
  game.spinoutPolicy = resolveSpinoutPolicy(vehicle, game.handling.id);
  game.spinoutState = createSpinoutPolicyState();
  game.lastSteerCmd = 0;
  game.car = createVehicleCar(track.start, vehicle);
  updateDerived(game.car);
  game.prev = { x: game.car.x, y: game.car.y, heading: game.car.heading };
  game.laps = createLaps();
  game.scoring = createScoring();
  game.runTime = 0;
  game.accumulator = 0;
  game.ticks = 0;
  game.paused = false;
  game.lapEvent = null;
  game.lapEventSerial = 0;
  game.wrongWayTime = 0;
  game.results = null;
  // Points only count from laps that count. Everything scored on a lap is held against
  // that lap, and handed back if the lap is voided at the line. Kept outside the scoring
  // and lap state, which stay exactly as they were.
  game.lapScoreStart = 0;   // the score when this lap began
  game.lapBestCombo = 0;    // the best combo banked on this lap
  game.lapBestMultiplier = 1;
  game.countedBestCombo = 0;
  game.countedBestMultiplier = 1;
  game.forfeited = 0;       // points from voided laps, which the run doesn't keep
  game.lastForfeit = 0;     // what the most recent voided lap cost, for the HUD

  const at = projectOnTrack(track, game.car.x, game.car.y);
  game.trackS = at.s;
  game.trackInfo = at;
  game.progress = 0;       // unwrapped distance along the circuit
  game.furthest = 0;       // the "new ground" high-water mark
  game.startS = at.s;
  game.reached = 0;        // the same mark, placed by the checkpoints rather than counted
  game.credited = 0;       // all the new ground the scoring has been given this run
  game.progressRate = 0;   // smoothed along-track speed
  game.lastImpact = 0;
  game.onCourse = true;
  game.obstacles = obstaclesFor(track); // solid scenery, if the circuit has any
  game.lastContact = null;              // the most recent scenery hit, for the debug view
  game.impactSerial = 0;                // monotonic per-run counter for presentation impact feedback
  game.impactFrame = { barrier: null, obstacle: null }; // bounded per-frame collision summary
  game.ghost = game.vehicleTuning ? createGhost(track, game.vehicleTuning, game.vehicleId) : createGhost(track, game.tuning);
  game.ghostReference = null; // a reference belongs to one track and mode, so never carries over
  game.runId = (game.runId ?? 0) + 1;
}

// Start (or restart) a run. The clock waits on the grid for the first pedal press.
// A run that shouldn't leave a ghost behind passes { ghost: false }, and a run on another
// circuit passes { track }. Lessons explicitly pass { mode: 'tutorial' } for observers, and
// the practice pad passes { mode: 'practice' }, which is never scored, timed or lapped (tick).
// { handling } chooses the car's mode; without it the run keeps the mode it had.
// Everything about the session is rebuilt either way, so nothing
// from the last circuit's run carries over. Without { track }, the run stays where it was.
// { mode: 'gymkhana', challenge } runs one of gymkhana.js's challenges on the challenge's own
// pad. Like the practice pad it is never lapped or ghosted; the challenge keeps its own clock
// and result (game.challenge), judges every step (tick), and ends the session when its run is
// over (finishChallenge). A restart without { challenge } repeats the same one.
export function startRun(game, { ghost = true, track = game.track, mode = 'normal', handling = game.handling,
  vehicle = game.vehicle, challenge = mode === 'gymkhana' ? game.challengeDef : null } = {}) {
  const resolvedVehicle = resolveVehicle(vehicle);
  if (mode === 'gymkhana') track = challenge.track;
  game.track = track;
  game.handling = handling;
  game.vehicle = resolvedVehicle;
  game.mode = mode;
  resetRun(game);
  game.challengeDef = mode === 'gymkhana' ? challenge : null;
  game.challenge = mode === 'gymkhana' ? challenge.createRun() : null;
  if (!ghost || mode === 'practice' || mode === 'gymkhana') game.ghost = null;
  game.state = 'ready';
  const event = {
    type: 'start',
    trackId: track.id,
    runId: game.runId,
    mode,
    handling: handling.id,
    vehicleId: resolvedVehicle.identity.id,
  };
  if (mode === 'gymkhana') event.challengeId = challenge.id;
  game.onRunEvent?.(event);
}

export const restartRun = startRun;

// Abandon the session and go back to the state the game opens in. Nothing runs from here
// until the next startRun: advance() does nothing on the menu.
export function returnToMenu(game) {
  game.onRunEvent?.({ type: 'abandon' });
  resetRun(game);
  game.challengeDef = null;
  game.challenge = null;
  game.state = 'menu';
}

export function togglePause(game) {
  if (game.state === 'ready' || game.state === 'racing') {
    game.paused = !game.paused;
    if (game.paused) clearImpactFrame(game);
  }
  return game.paused;
}

function clearImpactFrame(game) {
  game.impactFrame.barrier = null;
  game.impactFrame.obstacle = null;
}

function recordBarrierImpact(game, impact, tickIndex) {
  if (impact <= 0) return;
  const prev = game.impactFrame.barrier;
  if (!prev || impact > prev.impact) {
    game.impactSerial += 1;
    game.impactFrame.barrier = {
      source: 'barrier',
      kind: 'wall',
      impact,
      tick: tickIndex,
      serial: game.impactSerial,
    };
  }
}

function recordObstacleImpact(game, contact, tickIndex) {
  if (!contact || contact.impact <= 0) return;
  const prev = game.impactFrame.obstacle;
  if (!prev || contact.impact > prev.impact) {
    game.impactSerial += 1;
    game.impactFrame.obstacle = {
      source: 'obstacle',
      kind: contact.kind,
      impact: contact.impact,
      x: contact.x,
      y: contact.y,
      nx: contact.nx,
      ny: contact.ny,
      tick: tickIndex,
      serial: game.impactSerial,
    };
  }
}

// Select the strongest unseen impact from the current frame summary that satisfies the
// caller's per-source thresholds. Returning the frame's high-water serial lets each
// presentation consumer mark the whole frame consumed so zero-tick redraws or cooldown
// drops cannot replay stale hits.
export function selectImpactFeedback(game, lastSerial, { barrierMin, obstacleMin }) {
  const frame = game.impactFrame;
  if (!frame) return { event: null, serial: lastSerial };
  const { barrier, obstacle } = frame;
  const maxSerial = Math.max(
    lastSerial,
    barrier ? barrier.serial : 0,
    obstacle ? obstacle.serial : 0,
  );
  const bOk = barrier && barrier.serial > lastSerial && barrier.impact > barrierMin ? barrier : null;
  const oOk = obstacle && obstacle.serial > lastSerial && obstacle.impact > obstacleMin ? obstacle : null;
  if (!bOk && !oOk) return { event: null, serial: maxSerial };
  if (bOk && oOk) {
    return { event: oOk.impact >= bOk.impact ? oOk : bOk, serial: maxSerial };
  }
  return { event: oOk ?? bOk, serial: maxSerial };
}

// Only hides the ghost. It keeps recording, so it can come back at any time.
export function toggleGhost(game) {
  game.ghostVisible = !game.ghostVisible;
  return game.ghostVisible;
}

function resolveBarrier(game) {
  const { car, track } = game;
  const T = TUNING;
  if (game.vehicle?.dimensions?.collisionModel === 'capsule') {
    return resolveVehicleBarrier(car, track, game.vehicle);
  }
  const { minX, maxX, minY, maxY } = track.bounds;
  const r = T.carRadius;
  let impact = 0;
  const hit = (axis, normal, limit) => {
    const speedIn = -(axis === 'x' ? car.vx : car.vy) * normal;
    if (speedIn <= 0) return;
    impact = Math.max(impact, speedIn);
    if (axis === 'x') {
      car.x = limit;
      car.vx = normal * speedIn * T.barrierRestitution;
      car.vy *= T.barrierScrub;
    } else {
      car.y = limit;
      car.vy = normal * speedIn * T.barrierRestitution;
      car.vx *= T.barrierScrub;
    }
    car.yawRate *= 0.6;
  };
  if (car.x - r < minX) hit('x', 1, minX + r);
  if (car.x + r > maxX) hit('x', -1, maxX - r);
  if (car.y - r < minY) hit('y', 1, minY + r);
  if (car.y + r > maxY) hit('y', -1, maxY - r);
  return impact;
}

// The counted progress above can drift from where the car really is, because a jump across
// the infield is left out of it. After a cut back across the infield it runs ahead of the
// car, and would pay for road the car has already driven. The checkpoints can't drift:
// between the last gate the car crossed and the next one, its place on the circuit is known.
// So counted new ground is only paid out where the checkpoints agree the car is, close to
// the furthest place it has really been, and never more in total than it has really gone.
const SECTOR_TOLERANCE = 12; // clean driving strays under a metre past its sector, wild driving about 7 m
const REACHED_SLACK = 4;     // the nearest centreline point hops a metre or two inside a hairpin

function checkedNewGround(game, s, counted) {
  const { track, laps } = game;
  const sector = track.length / (track.gates.length + 1);
  const centre = (laps.next + 0.5) * sector;
  const offset = trackDelta(track, centre, s);
  if (Math.abs(offset) > sector / 2 + SECTOR_TOLERANCE) return 0;
  const placed = (laps.completed + laps.voided) * track.length + centre + offset - game.startS;
  const nearFront = placed >= game.reached - REACHED_SLACK;
  if (placed > game.reached) game.reached = placed;
  if (!nearFront || counted <= 0) return 0;
  const paid = Math.min(counted, game.reached + REACHED_SLACK - game.credited);
  if (paid <= 0) return 0;
  game.credited += paid;
  return paid;
}

// One fixed simulation step. Direct callers get a single-step impact frame;
// advance() clears the impact frame once and accumulates across all sub-ticks.
export function tick(game, input = NO_INPUT) {
  clearImpactFrame(game);
  stepTick(game, input);
}

function stepTick(game, input = NO_INPUT) {
  const T = TUNING;
  const dt = T.simStep;
  const { car, track } = game;

  game.prev.x = car.x;
  game.prev.y = car.y;
  game.prev.heading = car.heading;

  const commands = drivingCommands(input);
  game.lastSteerCmd = commands.steer;
  if (game.state === 'ready' && (commands.accelerator > 0 || commands.brake > 0)) {
    game.state = 'racing';
    if (game.ghost) beginGhostRecording(game.ghost, car.x, car.y, car.heading);
  }
  const racing = game.state === 'racing';

  const ax = car.x;
  const ay = car.y;
  // The surface decides how the car drives; whether it is on the course is the rules' own question.
  game.onCourse = isOnCourse(track, game.trackInfo.distance);
  if (game.vehicleTuning) {
    stepVehicleCar(car, input, surfaceFromDistance(track, game.trackInfo.distance), dt, game.vehicleTuning);
  } else {
    stepCar(car, input, surfaceFromDistance(track, game.trackInfo.distance), dt, game.tuning);
  }
  const barrierImpact = resolveBarrier(game);
  let impact = barrierImpact;
  let impactKind = 'wall';
  const contact = resolveVehicleObstacles(car, game.obstacles, ax, ay, game.vehicle);
  if (contact) {
    if (contact.impact > impact) impactKind = contact.kind;
    impact = Math.max(impact, contact.impact);
    game.lastContact = { ...contact, tick: game.ticks };
  }
  if (impact > 0 || contact) updateDerived(car);
  game.lastImpact = impact;
  // Record eligibility before scoring or a challenge step can finish the run.
  if (!game.paused && (racing || game.state === 'ready')) {
    recordBarrierImpact(game, barrierImpact, game.ticks);
    recordObstacleImpact(game, contact, game.ticks);
  }

  // Along-track progress. Jumps (the nearest centreline point hopping to another
  // part of the circuit while crossing the infield) are not treated as driving.
  const at = projectOnTrack(track, car.x, car.y);
  game.trackInfo = at;
  const ds = trackDelta(track, game.trackS, at.s);
  game.trackS = at.s;
  const plausible = Math.abs(ds) <= car.speed * dt * 2 + 0.5;
  const moved = plausible ? ds : 0;
  game.progress += moved;
  const counted = Math.max(0, game.progress - game.furthest);
  if (counted > 0) game.furthest = game.progress;
  const newGround = checkedNewGround(game, at.s, counted);
  const instantRate = moved / dt;
  game.progressRate += (instantRate - game.progressRate) * Math.min(1, T.progressRateSmoothing * dt);

  // A car heading the wrong way gets a gentle reminder from the HUD.
  const along = car.vx * at.tx + car.vy * at.ty;
  game.wrongWayTime = along < -4 ? game.wrongWayTime + dt : 0;

  game.ticks += 1;
  if (!racing) return;

  game.runTime += dt;
  // Practice is free driving: no score, combo, lap, ghost or finish is ever kept for it.
  if (game.mode === 'practice') return;
  // A gymkhana challenge judges the step itself: no lap, ghost or circuit result is kept for it.
  if (game.mode === 'gymkhana') {
    game.challengeDef.step(game.challenge, game, ax, ay, impact);
    if (game.challenge.phase !== 'running') finishChallenge(game);
    return;
  }
  const scoreBefore = game.scoring.score;
  if (game.spinoutPolicy) {
    stepSpinoutPolicyScoring(game.scoring, game.spinoutState, {
      speed: car.speed,
      forwardSpeed: car.forwardSpeed,
      slipAngle: car.slipAngle,
      yawRate: car.yawRate,
      steerCmd: commands.steer,
      surface: car.surface,
      offCourse: !game.onCourse,
      progressRate: game.progressRate,
      newGround,
      handbrake: car.handbrake,
      impact,
      impactKind,
    }, dt, T, game.spinoutPolicy);
  } else {
    updateScoring(game.scoring, {
      speed: car.speed,
      forwardSpeed: car.forwardSpeed,
      slipAngle: car.slipAngle,
      surface: car.surface,
      offCourse: !game.onCourse,
      progressRate: game.progressRate,
      newGround,
      handbrake: car.handbrake,
      impact,
      impactKind,
    }, dt, T);
  }
  noteLapScoring(game, game.scoring.score - scoreBefore);

  const vehicleId = game.vehicle.identity.id;
  const lapResult = updateLaps(game.laps, track, ax, ay, car.x, car.y, dt);
  if (lapResult) {
    settleLap(game, lapResult);
    game.lapEvent = lapResult;
    game.lapEventSerial += 1;
    game.onRunEvent?.({ type: 'lap', trackId: track.id, runId: game.runId, handling: game.handling.id, vehicleId, valid: lapResult === 'lap', time: game.laps.lastLap });
  }
  // The ghost gets copies of these numbers and hands nothing back to the simulation.
  const keptLap = game.ghost ? recordGhostTick(game.ghost, car.x, car.y, car.heading, lapResult) : null;
  // A kept lap is offered to the saved reference ghost (reference-ghost.js), after the records
  // have seen this lap. Only a lap timed from the line is a flying lap: a run's first lap starts
  // at rest on the grid, 6 m past it. Nothing is handed back.
  if (keptLap) {
    game.onRunEvent?.({ type: 'ghost', trackId: track.id, runId: game.runId, handling: game.handling.id, vehicleId,
      time: game.laps.lastLap, flying: game.laps.completed + game.laps.voided > 1, recording: keptLap });
  }
  if (game.laps.completed >= T.runLaps) finishRun(game);
}

// Called after every scoring step: `banked` is what a combo banked on this step, if any. A
// step banks at most one combo, so it is that combo's points exactly.
function noteLapScoring(game, banked) {
  if (banked > game.lapBestCombo) game.lapBestCombo = banked;
  const { combo } = game.scoring;
  if (combo && currentMultiplier(combo) > game.lapBestMultiplier) game.lapBestMultiplier = currentMultiplier(combo);
}

// At the line, a counted lap keeps what it scored. A voided lap gives back the points it
// banked, and a combo still running is lost with it, so missing a checkpoint can never
// be worth anything. A combo running across a counted line carries on into the next lap,
// as it always has, and belongs to the lap it is banked on.
function settleLap(game, result) {
  const { scoring } = game;
  if (result === 'void') {
    const { combo } = scoring;
    const unbanked = combo ? Math.round(combo.points * currentMultiplier(combo)) : 0;
    if (combo) loseCombo(scoring, 'lap not counted');
    const banked = scoring.score - game.lapScoreStart;
    game.forfeited += banked;
    game.lastForfeit = banked + unbanked;
  } else {
    game.countedBestCombo = Math.max(game.countedBestCombo, game.lapBestCombo);
    game.countedBestMultiplier = Math.max(game.countedBestMultiplier, game.lapBestMultiplier);
  }
  game.lapScoreStart = scoring.score;
  game.lapBestCombo = 0;
  game.lapBestMultiplier = 1;
}

// The score the run keeps: everything banked, less the voided laps. During a lap it
// includes what this lap has banked so far, which a void at the line would take back.
export function countedScore(game) {
  return game.scoring.score - game.forfeited;
}

function remarkFor(score, spinouts) {
  if (score === 0) return 'Very tidy. Now try the space bar.';
  if (spinouts >= 6) return 'Plenty of angle. Some of it on purpose.';
  if (score < 2000) return 'A few good slides in there. Link them up next time.';
  if (score < 8000) return spinouts > 2
    ? 'Real commitment. Catch the spins and that score climbs fast.'
    : 'Clean and sideways. Hold those combos through the transition.';
  if (score < 20000) return spinouts > 2
    ? 'Big scores, big moments. Calm the spins and it gets scary.'
    : 'Now that is proper car control.';
  return 'The tyre company sends its thanks.';
}

function finishRun(game) {
  const { scoring, laps } = game;
  // The run finishes on a counted lap, so a combo banked at the line counts too.
  const before = scoring.score;
  bankCombo(scoring, 'finished');
  const bestCombo = Math.max(game.countedBestCombo, scoring.score - before);
  game.state = 'finished';
  const score = countedScore(game);
  const vehicleId = game.vehicle.identity.id;
  game.results = {
    vehicleId,
    score,
    bestLap: laps.bestLap,
    runTime: game.runTime,
    bestCombo,
    bestMultiplier: game.countedBestMultiplier,
    spinouts: scoring.spinouts,
    voidedLaps: laps.voided,
    forfeited: game.forfeited,
    remark: remarkFor(score, scoring.spinouts),
  };
  game.onRunEvent?.({ type: 'finish', trackId: game.track.id, runId: game.runId, handling: game.handling.id, vehicleId, completed: laps.completed, score: game.results.score, bestCombo: game.results.bestCombo });
}

// A challenge's run is over, completed or failed. The session stops where a circuit run does,
// in 'finished', with the run itself (game.challenge) as its result. Only a completed run
// carries a value for the records.
function finishChallenge(game) {
  const { challenge: run, challengeDef: def } = game;
  game.state = 'finished';
  const completed = run.phase === 'complete';
  const event = { type: 'challenge', challengeId: def.id, runId: game.runId, handling: game.handling.id,
    completed, value: completed ? run.result.value : null };
  if (game.vehicleId !== 'muscle') event.vehicleId = game.vehicleId;
  game.onRunEvent?.(event);
}

// Consume real frame time in fixed steps. Rendering speed never changes the
// result: only how many steps run per frame.
export function advance(game, frameDt, input = NO_INPUT) {
  clearImpactFrame(game);
  if (game.state === 'menu' || game.state === 'finished' || game.paused) return 0;
  const T = TUNING;
  game.accumulator += Math.min(frameDt, T.maxFrameTime);
  let steps = 0;
  // The small tolerance stops rounding from pushing a whole step into the next frame.
  while (game.accumulator >= T.simStep - 1e-9 && game.state !== 'finished') {
    stepTick(game, input);
    game.accumulator -= T.simStep;
    steps += 1;
  }
  return steps;
}
