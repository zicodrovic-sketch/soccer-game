// Ball physics for Teak Garden Cup: friction, wall bounces, goal detection,
// loft (the ball's height above the pitch) and the dribble stick.
// One file, one job: move the ball and say what happened to it.

import {
  BALL_R,
  GOAL_BOTTOM,
  GOAL_DEPTH,
  GOAL_TOP,
  PITCH,
} from './config.js';

export const BALL_FREE = 0;
export const BALL_HELD = 1;

/** A shot that climbs has height; a goal only counts while the ball is low. */
export const GOAL_MAX_HEIGHT = 42;

/**
 * Create the ball at the centre spot, at rest on the ground.
 * `holder` is the player carrying it, or null when it is free.
 */
export function createBall() {
  return {
    x: PITCH.x + PITCH.w / 2,
    y: PITCH.y + PITCH.h / 2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    holder: null,
    lastTouch: null,
    // After a kick, the kicker cannot catch their own ball for a moment:
    // without this a backwards pass flies straight through the passer and
    // is caught again on the same frame it was kicked.
    passLockPlayer: null,
    passLockUntil: 0,
  };
}

/** Put the ball back on the centre spot for a kick-off. */
export function resetBall(ball) {
  ball.x = PITCH.x + PITCH.w / 2;
  ball.y = PITCH.y + PITCH.h / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.holder = null;
  ball.passLockPlayer = null;
  ball.passLockUntil = 0;
}

/** True while `player` is locked out of picking the ball up. */
export function isPassLocked(ball, player, now) {
  return ball.passLockPlayer === player && now < ball.passLockUntil;
}

/** Launch the ball: pass, shot or clearance, with optional loft. */
export function strikeBall(ball, tx, ty, speed, loft = 0) {
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.vz = loft;
  ball.holder = null;
}

/**
 * Step the ball one frame. Returns 'goal-home' when the ball crosses the
 * away goal line inside the mouth, 'goal-away' for the other end, else null.
 * A free ball rolls with friction, bounces off the walls except at the goal
 * mouths, and falls back to the ground from any loft.
 */
export function stepBall(ball, dt) {
  if (ball.holder) return null;

  const rollFriction = Math.exp(-1.15 * dt);
  ball.vx *= rollFriction;
  ball.vy *= rollFriction;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Loft: gravity pulls the ball back down; it lands with a soft bounce.
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= 900 * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 120 ? -ball.vz * 0.35 : 0;
    }
  }

  const inMouth = ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM;
  const lowEnough = ball.z < GOAL_MAX_HEIGHT;

  // Top and bottom walls always bounce.
  if (ball.y < PITCH.y + BALL_R) {
    ball.y = PITCH.y + BALL_R;
    ball.vy = Math.abs(ball.vy) * 0.72;
  } else if (ball.y > PITCH.y + PITCH.h - BALL_R) {
    ball.y = PITCH.y + PITCH.h - BALL_R;
    ball.vy = -Math.abs(ball.vy) * 0.72;
  }

  // End walls bounce, unless the ball is inside a goal mouth and low: then
  // it is a goal, and it keeps travelling into the net instead of bouncing.
  if (ball.x < PITCH.x + BALL_R) {
    if (inMouth && lowEnough) return 'goal-away';
    ball.x = PITCH.x + BALL_R;
    ball.vx = Math.abs(ball.vx) * 0.72;
  } else if (ball.x > PITCH.x + PITCH.w - BALL_R) {
    if (inMouth && lowEnough) return 'goal-home';
    ball.x = PITCH.x + PITCH.w - BALL_R;
    ball.vx = -Math.abs(ball.vx) * 0.72;
  }

  // Inside the net the ball slows down fast so it settles in the goal.
  const inNet =
    (ball.x < PITCH.x - GOAL_DEPTH + 8 || ball.x > PITCH.x + PITCH.w + GOAL_DEPTH - 8) &&
    inMouth;
  if (inNet) {
    ball.vx *= Math.exp(-6 * dt);
    ball.vy *= Math.exp(-6 * dt);
  }

  // A ball that crawls to a stop is truly at rest.
  if (Math.hypot(ball.vx, ball.vy) < 6 && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
  }
  return null;
}

/**
 * Keep a carried ball glued just ahead of its holder, so dribbling reads as
 * the player pushing the ball forward instead of it teleporting.
 */
export function carryBall(ball, holder, dirX, dirY) {
  ball.x = holder.x + dirX * 20;
  ball.y = holder.y + dirY * 20;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
}
