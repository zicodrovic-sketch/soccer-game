// Players and team AI for Teak Garden Cup.
// One file, one job: build the two squads, move everyone who is not under
// the player's control, and decide passes, shots, tackles and keeper dives.

import {
  AWAY_TEAM,
  BALL_R,
  FORMATION,
  GOAL_BOTTOM,
  GOAL_TOP,
  HOME_TEAM,
  MATCH_SECONDS,
  PITCH,
  PITCH_CX,
  PITCH_CY,
  PLAYER_R,
  SHIRT_NUMBERS,
  SPRINT_DRAIN,
  SPRINT_SPEED,
  STAMINA_REGEN,
  TACKLE_COOLDOWN,
  TACKLE_RANGE,
  WALK_SPEED,
  clamp,
  createRng,
  dist,
} from './config.js';

export const TEAM_HOME = 'home';
export const TEAM_AWAY = 'away';

/** A player: position, velocity, stamina, role and which team they play for. */
export function createPlayer(team, index, x, y) {
  return {
    team,
    index,
    role: FORMATION[index].role,
    number: SHIRT_NUMBERS[index],
    x,
    y,
    vx: 0,
    vy: 0,
    dirX: team === TEAM_HOME ? 1 : -1,
    dirY: 0,
    stamina: 100,
    sprinting: false,
    tackleTimer: 0,
    hasBall: false,
  };
}

/** Build both squads from the formation, home attacking right. */
export function createSquads() {
  const squads = { home: [], away: [] };
  for (let i = 0; i < FORMATION.length; i++) {
    const slot = FORMATION[i];
    squads.home.push(
      createPlayer(
        TEAM_HOME,
        i,
        PITCH.x + slot.x * PITCH.w,
        PITCH.y + slot.y * PITCH.h,
      ),
    );
    squads.away.push(
      createPlayer(
        TEAM_AWAY,
        i,
        PITCH.x + (1 - slot.x) * PITCH.w,
        PITCH.y + slot.y * PITCH.h,
      ),
    );
  }
  return squads;
}

/** Where a player stands at kick-off, before the whistle. */
export function formationSpot(player) {
  const slot = FORMATION[player.index];
  const fx = player.team === TEAM_HOME ? slot.x : 1 - slot.x;
  return { x: PITCH.x + fx * PITCH.w, y: PITCH.y + slot.y * PITCH.h };
}

/** Send every player back to their kick-off spot, stamina restored. */
export function resetSquads(squads) {
  for (const side of [squads.home, squads.away]) {
    for (const player of side) {
      const spot = formationSpot(player);
      player.x = spot.x;
      player.y = spot.y;
      player.vx = 0;
      player.vy = 0;
      player.dirX = player.team === TEAM_HOME ? 1 : -1;
      player.dirY = 0;
      player.stamina = 100;
      player.tackleTimer = 0;
      player.hasBall = false;
    }
  }
}

function clampToPitch(player) {
  player.x = clamp(player.x, PITCH.x + PLAYER_R, PITCH.x + PITCH.w - PLAYER_R);
  player.y = clamp(player.y, PITCH.y + PLAYER_R, PITCH.y + PITCH.h - PLAYER_R);
}

/** Walk a player towards a target point at a given speed. */
function moveTowards(player, tx, ty, speed, dt) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) {
    player.vx = 0;
    player.vy = 0;
    return;
  }
  const step = Math.min(d, speed * dt);
  player.x += (dx / d) * step;
  player.y += (dy / d) * step;
  player.vx = (dx / d) * speed;
  player.vy = (dy / d) * speed;
  player.dirX = dx / d;
  player.dirY = dy / d;
}

/**
 * The brain of one AI-controlled player, run every frame.
 * `ctx` carries the ball, both squads, the controlled player and the rng.
 * Returns an intent the game loop acts on: { pass, shoot } or null.
 */
export function stepAiPlayer(player, ctx, dt) {
  const { ball, squads, controlled } = ctx;
  if (player === controlled) return null;
  if (player.tackleTimer > 0) player.tackleTimer -= dt;

  const team = player.team === TEAM_HOME ? HOME_TEAM : AWAY_TEAM;
  const mates = player.team === TEAM_HOME ? squads.home : squads.away;
  const foes = player.team === TEAM_HOME ? squads.away : squads.home;
  const goalX = team.attackDir === 1 ? PITCH.x + PITCH.w : PITCH.x;
  const ownGoalX = team.attackDir === 1 ? PITCH.x : PITCH.x + PITCH.w;
  const ballOwnedByUs = ball.holder && ball.holder.team === player.team;
  const ballOwnedByThem = ball.holder && ball.holder.team !== player.team;

  // --- Goalkeeper: hug the line, track the ball, dive at close shots. ---
  if (player.role === 'GK') {
    const guardX = ownGoalX + team.attackDir * 14;
    const targetY = clamp(
      PITCH_CY + (ball.y - PITCH_CY) * 0.42,
      GOAL_TOP + 14,
      GOAL_BOTTOM - 14,
    );
    const shotComing =
      !ball.holder &&
      Math.abs(ball.vx) > 420 &&
      ((team.attackDir === 1 && ball.vx < 0) || (team.attackDir === -1 && ball.vx > 0)) &&
      dist(ball.x, ball.y, ownGoalX, PITCH_CY) < 340;
    if (shotComing) moveTowards(player, guardX, ball.y, SPRINT_SPEED, dt);
    else moveTowards(player, guardX, targetY, WALK_SPEED * 0.9, dt);
    clampToPitch(player);
    return null;
  }

  // --- With the ball: dribble upfield, pass when pressed, shoot in range. ---
  if (ball.holder === player) {
    const toGoal = dist(player.x, player.y, goalX, PITCH_CY);
    const nearestFoe = Math.min(...foes.map((f) => dist(f.x, f.y, player.x, player.y)));
    if (toGoal < 250 && Math.abs(player.y - PITCH_CY) < 150) {
      return { shoot: true };
    }
    // Only pass when a defender is truly on top of us; with space ahead,
    // run at it instead — that is what makes a move develop instead of
    // ping-ponging around midfield.
    if (nearestFoe < 55) {
      const mate = pickPassTarget(player, mates, ctx.rng);
      if (mate) return { pass: mate };
    }
    // Dribble towards the goal, steering around the nearest defender.
    let ty = PITCH_CY + (player.y - PITCH_CY) * 0.4;
    const blocker = foes.reduce(
      (best, f) =>
        dist(f.x, f.y, player.x, player.y) < dist(best.x, best.y, player.x, player.y) ? f : best,
      foes[0],
    );
    if (blocker && dist(blocker.x, blocker.y, player.x, player.y) < 90) {
      ty = player.y + (player.y < blocker.y ? -70 : 70);
    }
    const dribbleSpeed = nearestFoe > 110 ? SPRINT_SPEED : WALK_SPEED;
    moveTowards(player, player.x + team.attackDir * 120, clamp(ty, PITCH.y + 30, PITCH.y + PITCH.h - 30), dribbleSpeed, dt);
    clampToPitch(player);
    return null;
  }

  // --- Our team has the ball: spread out, offer a passing lane. ---
  if (ballOwnedByUs) {
    const spot = formationSpot(player);
    const shift = (ball.x - PITCH_CX) * 0.35;
    const tx = clamp(spot.x + shift + team.attackDir * 40, PITCH.x + 30, PITCH.x + PITCH.w - 30);
    const ty = clamp(spot.y + (ball.y - PITCH_CY) * 0.25, PITCH.y + 30, PITCH.y + PITCH.h - 30);
    moveTowards(player, tx, ty, WALK_SPEED * 0.85, dt);
    clampToPitch(player);
    return null;
  }

  // --- Their team has the ball, or it is loose: press and cover. ---
  const isClosest = mates
    .filter((m) => m.role !== 'GK')
    .every((m) => dist(m.x, m.y, ball.x, ball.y) >= dist(player.x, player.y, ball.x, ball.y) - 1);
  const isSecond = mates
    .filter((m) => m.role !== 'GK' && m !== player)
    .every((m) => dist(m.x, m.y, ball.x, ball.y) >= dist(player.x, player.y, ball.x, ball.y) - 1);
  if (ballOwnedByThem && (isClosest || isSecond)) {
    // Press the carrier, aiming slightly goal-side of them.
    const pressX = ball.x + (ownGoalX - ball.x) * 0.04;
    moveTowards(player, pressX, ball.y, isClosest ? SPRINT_SPEED * 0.92 : WALK_SPEED, dt);
    if (isClosest) player.sprinting = true;
  } else if (!ball.holder) {
    // Loose ball: the nearest two chase it, the rest hold shape. A fast ball
    // is met at a lead point on its path, or the chasers never catch it.
    const rank = mates
      .filter((m) => m.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y))
      .indexOf(player);
    if (rank === 0 || rank === 1) {
      const ballSpeed = Math.hypot(ball.vx, ball.vy);
      const lead = ballSpeed > 200 ? 0.35 : 0;
      moveTowards(player, ball.x + ball.vx * lead, ball.y + ball.vy * lead, SPRINT_SPEED * 0.9, dt);
    } else {
      const spot = formationSpot(player);
      moveTowards(player, spot.x, spot.y, WALK_SPEED * 0.8, dt);
    }
  } else {
    // Mark goal-side: stay between the ball and our own goal.
    const spot = formationSpot(player);
    const tx = spot.x * 0.6 + ball.x * 0.4;
    const ty = clamp(spot.y * 0.5 + ball.y * 0.5, PITCH.y + 30, PITCH.y + PITCH.h - 30);
    moveTowards(player, tx, ty, WALK_SPEED * 0.85, dt);
  }
  clampToPitch(player);
  return null;
}

/**
 * Pick the best team-mate to pass to: prefer forward, open, and not too far.
 * A small random tie-break keeps the choice from looking scripted.
 */
export function pickPassTarget(passer, mates, rng) {
  const team = passer.team === TEAM_HOME ? HOME_TEAM : AWAY_TEAM;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    if (mate === passer || mate.role === 'GK') continue;
    const forward = (mate.x - passer.x) * team.attackDir;
    const d = dist(mate.x, mate.y, passer.x, passer.y);
    if (d < 40 || d > 620) continue;
    const score = forward * 1.1 - d * 0.35 + rng() * 60;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/**
 * Tackling: an opponent close to the ball carrier, off cooldown, wins the
 * ball. Returns the new holder or null.
 */
export function tryTackle(defender, ball, dt) {
  if (defender.tackleTimer > 0) return null;
  if (!ball.holder || ball.holder.team === defender.team) return null;
  if (dist(defender.x, defender.y, ball.x, ball.y) > TACKLE_RANGE + BALL_R) return null;
  defender.tackleTimer = TACKLE_COOLDOWN;
  return defender;
}

/**
 * Drain or restore sprint stamina. Sprinting is only possible above zero;
 * at zero the player drops back to walking speed until it recovers a little.
 */
export function stepStamina(player, sprinting, dt) {
  player.sprinting = sprinting && player.stamina > 1;
  if (player.sprinting) player.stamina = Math.max(0, player.stamina - SPRINT_DRAIN * dt);
  else player.stamina = Math.min(100, player.stamina + STAMINA_REGEN * dt);
}

/** Keep every player inside the pitch and apart from each other. */
export function separatePlayers(squads) {
  const all = [...squads.home, ...squads.away];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i];
      const b = all[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        clampToPitch(a);
        clampToPitch(b);
      }
    }
  }
}
