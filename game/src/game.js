// Teak Garden Cup — the match itself: screens, the clock, player control,
// passing and shooting, goals, celebrations and the full-time whistle.
// One file, one job: own the state machine and step it every frame.

import {
  AWAY_TEAM,
  BALL_R,
  GOAL_BANNER_TIME,
  GOAL_BOTTOM,
  GOAL_TOP,
  HOME_TEAM,
  KICKOFF_PAUSE,
  MATCH_SECONDS,
  PASS_SPEED,
  PITCH,
  PITCH_CX,
  PITCH_CY,
  SHOT_LOFT,
  SHOT_SPEED,
  SPRINT_SPEED,
  TACKLE_RANGE,
  WALK_SPEED,
  clamp,
  createRng,
  dist,
} from './config.js';
import { createSoundBank } from './audio.js';
import { createCrowd, exciteCrowd, stepCrowd } from './crowd.js';
import {
  createBall,
  resetBall,
  carryBall,
  isPassLocked,
  stepBall,
  strikeBall,
} from './physics.js';
import {
  TEAM_AWAY,
  TEAM_HOME,
  createSquads,
  pickPassTarget,
  resetSquads,
  separatePlayers,
  stepAiPlayer,
  stepStamina,
  tryTackle,
} from './ai.js';
import {
  ACTION_CONFIRM,
  ACTION_PASS,
  ACTION_PAUSE,
  ACTION_RESTART,
  ACTION_SHOOT,
  ACTION_SWITCH,
  createInput,
} from './input.js';
import { drawGame } from './render.js';

const STEP = 1 / 60;
const MAX_FRAME = 0.25;

/** The whole match in one object, so the renderer and the loop agree. */
export function createMatch() {
  const squads = createSquads();
  return {
    screen: 'title',
    squads,
    ball: createBall(),
    crowd: createCrowd(),
    score: { home: 0, away: 0 },
    clock: MATCH_SECONDS,
    time: 0,
    bannerTime: 0,
    bannerSub: '',
    controlled: squads.home[5],
    kickoffTeam: TEAM_HOME,
    kickoffPause: 0,
    lastScorer: null,
    rng: createRng(20261207),
    demo: false,
  };
}

/** Put everyone on their kick-off spots; `team` takes the kick-off. */
function setupKickoff(match, team) {
  resetSquads(match.squads);
  resetBall(match.ball);
  match.kickoffTeam = team;
  match.kickoffPause = KICKOFF_PAUSE;
  match.controlled = match.squads.home[5];
  // The kick-off taker stands on the ball, facing the other goal.
  const taker = team === TEAM_HOME ? match.squads.home[5] : match.squads.away[5];
  taker.x = PITCH_CX - (team === TEAM_HOME ? 26 : -26);
  taker.y = PITCH_CY;
  taker.dirX = team === TEAM_HOME ? 1 : -1;
  match.ball.holder = taker;
  taker.hasBall = true;
}

/** The nearest home outfield player to the ball takes control. */
function autoSwitch(match) {
  const outfield = match.squads.home.filter((p) => p.role !== 'GK');
  let best = outfield[0];
  let bestD = Infinity;
  for (const player of outfield) {
    const d = dist(player.x, player.y, match.ball.x, match.ball.y);
    if (d < bestD) {
      bestD = d;
      best = player;
    }
  }
  match.controlled = best;
}

/** A pass from `passer` to `target`, leading the runner slightly. */
function doPass(match, passer, target) {
  const lead = 0.35;
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  passer.hasBall = false;
  match.ball.lastTouch = passer;
  match.ball.passLockPlayer = passer;
  match.ball.passLockUntil = match.time + 0.5;
  strikeBall(match.ball, tx, ty, PASS_SPEED, 0);
  match.sounds.kick(0.7);
}

/** A shot at the opponent's goal, aimed with a little error, rising as it flies. */
function doShoot(match, shooter, aimX, aimY) {
  const team = shooter.team === TEAM_HOME ? HOME_TEAM : AWAY_TEAM;
  const goalX = team.attackDir === 1 ? PITCH.x + PITCH.w : PITCH.x;
  const targetX = aimX === null ? goalX : aimX;
  const targetY =
    aimY === null
      ? PITCH_CY + (match.rng() - 0.5) * (GOAL_BOTTOM - GOAL_TOP) * 0.7
      : aimY;
  shooter.hasBall = false;
  match.ball.lastTouch = shooter;
  match.ball.passLockPlayer = shooter;
  match.ball.passLockUntil = match.time + 0.5;
  const d = dist(shooter.x, shooter.y, targetX, targetY);
  const power = clamp(0.75 + d / 1400, 0.8, 1.15);
  strikeBall(match.ball, targetX, targetY, SHOT_SPEED * power, SHOT_LOFT * power);
  match.sounds.kick(1);
}

/** A goal: score, crowd, banner, whistle — then a fresh kick-off. */
function onGoal(match, scoringTeam) {
  if (scoringTeam === TEAM_HOME) match.score.home += 1;
  else match.score.away += 1;
  match.lastScorer = scoringTeam;
  match.screen = 'goal';
  match.bannerTime = GOAL_BANNER_TIME;
  match.bannerSub =
    scoringTeam === TEAM_HOME
      ? `${HOME_TEAM.name} strike! The teak stands erupt!`
      : `${AWAY_TEAM.name} strike against the run of play!`;
  exciteCrowd(match.crowd);
  match.sounds.cheer(true);
  match.sounds.whistle(false);
}

function endMatch(match) {
  match.screen = 'fulltime';
  match.clock = 0;
  match.sounds.whistle(true);
  match.sounds.cheer(match.score.home !== match.score.away);
}

/** One fixed step of the match while the ball is live. */
function stepPlay(match, input, dt) {
  const ball = match.ball;
  const squads = match.squads;

  // The clock only runs while the ball is live.
  match.clock -= dt;
  if (match.clock <= 0) {
    match.clock = 0;
    endMatch(match);
    return;
  }

  // --- The controlled player: move, sprint, pass, shoot, switch. ---
  const me = match.controlled;
  const actions = input.takeActions();
  const move = input.moveVector();
  const wantSprint = input.sprint() && (move.x !== 0 || move.y !== 0);
  stepStamina(me, wantSprint, dt);
  const speed = me.sprinting ? SPRINT_SPEED : WALK_SPEED;
  if (move.x !== 0 || move.y !== 0) {
    me.x += move.x * speed * dt;
    me.y += move.y * speed * dt;
    me.dirX = move.x;
    me.dirY = move.y;
    me.vx = move.x * speed;
    me.vy = move.y * speed;
  } else {
    me.vx = 0;
    me.vy = 0;
  }
  me.x = clamp(me.x, PITCH.x + 13, PITCH.x + PITCH.w - 13);
  me.y = clamp(me.y, PITCH.y + 13, PITCH.y + PITCH.h - 13);

  // Pick up a loose ball we run into, or steal it with a tackle.
  if (
    !ball.holder &&
    ball.z < 24 &&
    !isPassLocked(ball, me, match.time) &&
    dist(me.x, me.y, ball.x, ball.y) < 24
  ) {
    ball.holder = me;
    me.hasBall = true;
    ball.lastTouch = me;
  }
  if (ball.holder && ball.holder.team !== TEAM_HOME) {
    const won = tryTackle(me, ball, dt);
    if (won === me) {
      ball.holder.hasBall = false;
      ball.holder = me;
      me.hasBall = true;
      match.sounds.kick(0.4);
    }
  }

  // Pass and shoot, only while we actually have the ball.
  if (ball.holder === me) {
    if (actions & ACTION_PASS) {
      const target = pickPassTarget(me, squads.home, match.rng);
      if (target) doPass(match, me, target);
    } else if (actions & ACTION_SHOOT) {
      const mouse = input.mousePosition();
      if (mouse.inside) doShoot(match, me, mouse.x, mouse.y);
      else doShoot(match, me, null, null);
    }
  }
  if (actions & ACTION_SWITCH) {
    const outfield = squads.home.filter((p) => p.role !== 'GK' && p !== me);
    outfield.sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    match.controlled = outfield[0];
  }

  // --- Everyone else thinks for themselves. ---
  const ctx = { ball, squads, controlled: match.controlled, rng: match.rng };
  for (const player of [...squads.home, ...squads.away]) {
    if (player === match.controlled) continue;
    const intent = stepAiPlayer(player, ctx, dt);
    if (intent && intent.pass) doPass(match, player, intent.pass);
    else if (intent && intent.shoot) doShoot(match, player, null, null);
    // AI tacklers win the ball from the carrier they press.
    if (player.team === TEAM_AWAY && ball.holder && ball.holder.team === TEAM_HOME) {
      const won = tryTackle(player, ball, dt);
      if (won === player) {
        ball.holder.hasBall = false;
        ball.holder = player;
        player.hasBall = true;
      }
    }
  }

  // AI players also pick up a loose ball they run into.
  if (!ball.holder && ball.z < 24) {
    for (const player of [...squads.home, ...squads.away]) {
      if (player === me) continue;
      if (isPassLocked(ball, player, match.time)) continue;
      if (dist(player.x, player.y, ball.x, ball.y) < 24) {
        ball.holder = player;
        player.hasBall = true;
        ball.lastTouch = player;
        if (player.team === TEAM_HOME) match.controlled = player;
        break;
      }
    }
  }

  // The carrier dribbles the ball along; a loose ball obeys physics.
  if (ball.holder) {
    const holder = ball.holder;
    carryBall(ball, holder, holder.dirX, holder.dirY);
  } else {
    const result = stepBall(ball, dt);
    if (result === 'goal-home') onGoal(match, TEAM_HOME);
    else if (result === 'goal-away') onGoal(match, TEAM_AWAY);
  }

  separatePlayers(squads);
  stepCrowd(match.crowd, dt);

  // Control follows the ball: whoever has it (or is nearest to it) is ours.
  if (ball.holder && ball.holder.team === TEAM_HOME && ball.holder.role !== 'GK') {
    match.controlled = ball.holder;
  } else if (!ball.holder) {
    autoSwitch(match);
  }
}

/** Boot the game: canvas, input, sounds, screens and the frame loop. */
export function bootGame(canvas, statusEl) {
  const ctx2d = canvas.getContext('2d');
  const match = createMatch();
  match.sounds = createSoundBank();
  const input = createInput(canvas);
  let last = performance.now();
  let accumulator = 0;

  function announce(message) {
    if (statusEl) statusEl.textContent = message;
  }

  function startMatch() {
    match.score = { home: 0, away: 0 };
    match.clock = MATCH_SECONDS;
    setupKickoff(match, TEAM_HOME);
    match.screen = 'play';
    match.sounds.unlock();
    match.sounds.whistle(false);
    announce('Kick-off! Teak Garden FC against Riverside Athletic.');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    match.time += elapsed;

    if (match.screen === 'title') {
      const actions = input.takeActions();
      // Space (pass) or Enter both kick off: the title says "Press SPACE".
      if (actions & (ACTION_CONFIRM | ACTION_PASS)) startMatch();
      accumulator = 0;
    } else if (match.screen === 'fulltime') {
      const actions = input.takeActions();
      if (actions & ACTION_RESTART) startMatch();
      accumulator = 0;
    } else if (match.screen === 'paused') {
      const actions = input.takeActions();
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        match.screen = 'play';
        announce('Playing.');
      }
      accumulator = 0;
    } else if (match.screen === 'play') {
      accumulator += elapsed;
      // P pauses the match; the clock stops with it.
      const peek = input.takeActions();
      if (peek & ACTION_PAUSE) {
        match.screen = 'paused';
        announce('Paused.');
        accumulator = 0;
      } else {
        // One-shot actions are drained by the first step of the frame; later
        // steps in the same frame see none, so a key press never repeats.
        // (The peek above already drained them, so hand them back to the
        // first step through the input's own queue.)
        if (peek) input.replayActions(peek);
        while (accumulator >= STEP && match.screen === 'play') {
          stepPlay(match, input, STEP);
          accumulator -= STEP;
        }
        if (match.screen !== 'play') accumulator = 0;
      }
    } else if (match.screen === 'goal') {
      match.bannerTime -= elapsed;
      stepCrowd(match.crowd, elapsed);
      accumulator = 0;
      if (match.bannerTime <= 0) {
        setupKickoff(match, match.lastScorer === TEAM_HOME ? TEAM_AWAY : TEAM_HOME);
        match.screen = 'play';
        announce('Kick-off, the conceding team restarts.');
      }
    }
    drawGame(ctx2d, match);
  }

  setupKickoff(match, TEAM_HOME);
  announce('Teak Garden Cup. Press Space to kick off.');
  // Exposed for debugging and play-testing: the live match state.
  window.__match = match;
  requestAnimationFrame(frame);
  return match;
}
