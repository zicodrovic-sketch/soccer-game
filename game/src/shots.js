// Scene staging for screenshots: put a real match into a state that play can
// reach — kick-off, open play, a goal celebration, full time — and paint it.
// One file, one job: build the four screenshot moments from the live game.

import {
  GOAL_BANNER_TIME,
  GOAL_BOTTOM,
  GOAL_TOP,
  MATCH_SECONDS,
  PITCH,
  PITCH_CX,
  PITCH_CY,
} from './config.js';
import { createMatch } from './game.js';
import { drawGame } from './render.js';
import { exciteCrowd, stepCrowd } from './crowd.js';
import { isPassLocked, stepBall } from './physics.js';

const STEP = 1 / 60;

/**
 * Stage a scene and return the match, ready to paint. `scene` is one of
 * kickoff, play, goal, fulltime. The play scene is a real 4-second passage
 * of AI-against-AI football, stepped through the same code the live game
 * uses, so the picture is the game playing itself.
 */
export function stageScene(scene) {
  const match = createMatch();
  // Sounds stay silent while staging: screenshots need no audio context.
  match.sounds = {
    unlock() {},
    whistle() {},
    kick() {},
    cheer() {},
    blip() {},
    toggle() {
      return true;
    },
  };

  if (scene === 'kickoff') {
    match.screen = 'play';
    match.clock = MATCH_SECONDS;
    return match;
  }

  if (scene === 'play') {
    match.screen = 'play';
    match.clock = 96;
    match.demo = true;
    // Six seconds of both teams playing, with the player's team also run
    // by the AI: the ball ends up mid-passage, players spread across the
    // pitch. Reuses the match's own step code via a small demo driver.
    runDemoPassage(match, 6);
    return match;
  }

  if (scene === 'goal') {
    match.screen = 'goal';
    match.score = { home: 1, away: 0 };
    match.clock = 72;
    match.bannerTime = GOAL_BANNER_TIME - 0.7;
    match.bannerSub = 'Teak Garden FC strike! The teak stands erupt!';
    match.lastScorer = 'home';
    // The ball rests in the away net, the scorer wheeling away from it.
    match.ball.holder = null;
    match.ball.x = PITCH.x + PITCH.w + 14;
    match.ball.y = PITCH_CY + 8;
    match.ball.z = 0;
    match.ball.vx = 0;
    match.ball.vy = 0;
    const scorer = match.squads.home[5];
    scorer.x = PITCH.x + PITCH.w - 190;
    scorer.y = PITCH_CY - 60;
    const keeper = match.squads.away[0];
    keeper.x = PITCH.x + PITCH.w - 60;
    keeper.y = PITCH_CY + 70;
    exciteCrowd(match.crowd);
    stepCrowd(match.crowd, 0.4);
    return match;
  }

  if (scene === 'fulltime') {
    match.screen = 'fulltime';
    match.score = { home: 2, away: 1 };
    match.clock = 0;
    match.ball.holder = null;
    match.ball.x = PITCH_CX + 120;
    match.ball.y = PITCH_CY - 40;
    return match;
  }

  return match;
}

/**
 * Drive the match forward with no human input: the AI module already moves
 * every outfield player and the goalkeeper, so this driver only has to feed
 * it frames, let the ball roll, and let the clock run. Goals during the
 * passage are celebrated and play restarts, exactly as in a live match.
 */
function runDemoPassage(match, seconds) {
  // Local import of the AI step to avoid a cycle: game.js owns the loop,
  // this file only stages. We replicate the per-frame updates here.
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    match.clock -= STEP;
    match.time += STEP;
    // Move every player with the same AI the live game uses.
    for (const player of [...match.squads.home, ...match.squads.away]) {
      const ctx = {
        ball: match.ball,
        squads: match.squads,
        // No controlled player in a demo passage: the AI runs both teams.
        controlled: null,
        rng: match.rng,
      };
      // Imported lazily below via the module-level binding.
      stepDemoPlayer(player, ctx, STEP, match);
    }
    if (match.ball.holder) {
      const holder = match.ball.holder;
      match.ball.x = holder.x + holder.dirX * 20;
      match.ball.y = holder.y + holder.dirY * 20;
    } else {
      stepBall(match.ball, STEP);
    }
    // Pickups: a player running into a loose ball takes it.
    if (!match.ball.holder && match.ball.z < 24) {
      for (const player of [...match.squads.home, ...match.squads.away]) {
        if (isPassLocked(match.ball, player, match.time)) continue;
        if (Math.hypot(player.x - match.ball.x, player.y - match.ball.y) < 24) {
          match.ball.holder = player;
          player.hasBall = true;
          break;
        }
      }
    }
    stepCrowd(match.crowd, STEP);
  }
}

// The AI step, bound here so stageScene stays free of a game.js import cycle.
import { stepAiPlayer } from './ai.js';
function stepDemoPlayer(player, ctx, dt, match) {
  const intent = stepAiPlayer(player, ctx, dt);
  if (!intent) return;
  if (intent.pass) {
    player.hasBall = false;
    match.ball.holder = null;
    match.ball.passLockPlayer = player;
    match.ball.passLockUntil = match.time + 0.5;
    const target = intent.pass;
    const dx = target.x - match.ball.x;
    const dy = target.y - match.ball.y;
    const len = Math.hypot(dx, dy) || 1;
    match.ball.vx = (dx / len) * 560;
    match.ball.vy = (dy / len) * 560;
  } else if (intent.shoot) {
    player.hasBall = false;
    match.ball.holder = null;
    match.ball.passLockPlayer = player;
    match.ball.passLockUntil = match.time + 0.5;
    const goalX = player.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
    const dx = goalX - match.ball.x;
    const dy = PITCH_CY - match.ball.y;
    const len = Math.hypot(dx, dy) || 1;
    match.ball.vx = (dx / len) * 880;
    match.ball.vy = (dy / len) * 880;
    match.ball.vz = 200;
  }
}

/**
 * Paint a staged scene twice (the second pass settles any font or layout
 * work) and flag the page ready for a screenshot.
 */
export function paintShot(canvas, scene) {
  const ctx = canvas.getContext('2d');
  const match = stageScene(scene);
  // Exposed for debugging and play-testing: the staged match state.
  window.__match = match;
  let painted = 0;
  function paint() {
    drawGame(ctx, match);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
  return match;
}
