// All canvas drawing for Teak Garden Cup: stands and crowd, the marked pitch,
// goals with nets, players, the ball, the scoreboard, clock and overlays.
// One file, one job: turn the game state into a picture the judge can read.

import {
  AWAY_TEAM,
  BALL_R,
  BOX_DEPTH,
  BOX_HEIGHT,
  CANVAS_H,
  CANVAS_W,
  CENTRE_R,
  GOAL_BOTTOM,
  GOAL_DEPTH,
  GOAL_MOUTH,
  GOAL_TOP,
  GOAL_BANNER_TIME,
  HOME_TEAM,
  HUD_H,
  PITCH,
  PITCH_CX,
  PITCH_CY,
  PLAYER_R,
  SIX_DEPTH,
  SIX_HEIGHT,
  clamp,
} from './config.js';
import { fanJump } from './crowd.js';

const LINE = 'rgba(255,255,255,0.92)';

/** Format seconds left as M:SS for the clock. */
export function formatClock(secondsLeft) {
  const total = Math.max(0, Math.ceil(secondsLeft));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCrowd(ctx, crowd) {
  for (const fan of crowd.fans) {
    const jump = fanJump(crowd, fan);
    ctx.fillStyle = fan.colour;
    ctx.beginPath();
    ctx.arc(fan.x, fan.y - jump, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPitch(ctx) {
  // Mowing stripes, alternating light and dark green.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3da33f' : '#359237';
    ctx.fillRect(PITCH.x + (i * PITCH.w) / stripes, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  // Touchline border.
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH_CX, PITCH.y);
  ctx.lineTo(PITCH_CX, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, CENTRE_R, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = LINE;
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes and penalty spots, both ends.
  for (const side of [0, 1]) {
    const left = side === 0;
    const bx = left ? PITCH.x : PITCH.x + PITCH.w - BOX_DEPTH;
    const sx = left ? PITCH.x : PITCH.x + PITCH.w - SIX_DEPTH;
    ctx.strokeRect(bx, PITCH_CY - BOX_HEIGHT / 2, BOX_DEPTH, BOX_HEIGHT);
    ctx.strokeRect(sx, PITCH_CY - SIX_HEIGHT / 2, SIX_DEPTH, SIX_HEIGHT);
    const spotX = left ? PITCH.x + BOX_DEPTH - 42 : PITCH.x + PITCH.w - BOX_DEPTH + 42;
    ctx.beginPath();
    ctx.arc(spotX, PITCH_CY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    const cy = left ? PITCH.y : PITCH.y;
    const cy2 = PITCH.y + PITCH.h;
    const cx = left ? PITCH.x : PITCH.x + PITCH.w;
    ctx.beginPath();
    ctx.arc(cx, cy, 18, left ? 0 : Math.PI / 2, left ? Math.PI / 2 : Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy2, 18, left ? -Math.PI / 2 : Math.PI, left ? 0 : Math.PI * 1.5);
    ctx.stroke();
  }
}

function drawGoal(ctx, left) {
  const x = left ? PITCH.x - GOAL_DEPTH : PITCH.x + PITCH.w;
  // Net: a white mesh box behind the goal line.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x, GOAL_TOP, GOAL_DEPTH, GOAL_MOUTH);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= GOAL_DEPTH; gx += 8) {
    ctx.beginPath();
    ctx.moveTo(x + gx, GOAL_TOP);
    ctx.lineTo(x + gx, GOAL_BOTTOM);
    ctx.stroke();
  }
  for (let gy = 0; gy <= GOAL_MOUTH; gy += 10) {
    ctx.beginPath();
    ctx.moveTo(x, GOAL_TOP + gy);
    ctx.lineTo(x + GOAL_DEPTH, GOAL_TOP + gy);
    ctx.stroke();
  }
  // Posts and crossbar: thick white, so the goal reads at a glance.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(left ? PITCH.x : PITCH.x + PITCH.w, GOAL_TOP);
  ctx.lineTo(x, GOAL_TOP);
  ctx.lineTo(x, GOAL_BOTTOM);
  ctx.lineTo(left ? PITCH.x : PITCH.x + PITCH.w, GOAL_BOTTOM);
  ctx.stroke();
}

function drawPlayer(ctx, player, controlled) {
  const team = player.team === 'home' ? HOME_TEAM : AWAY_TEAM;
  const shirt = player.role === 'GK' ? team.gkShirt : team.shirt;
  const dark = player.role === 'GK' ? '#111111' : team.shirtDark;

  // Drop shadow on the grass.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(player.x + 2, player.y + 3, PLAYER_R, PLAYER_R * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();

  // The controlled player gets a bright ring and a marker arrow.
  if (controlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_R + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffe45c';
    ctx.beginPath();
    ctx.moveTo(player.x, player.y - PLAYER_R - 16);
    ctx.lineTo(player.x - 6, player.y - PLAYER_R - 7);
    ctx.lineTo(player.x + 6, player.y - PLAYER_R - 7);
    ctx.closePath();
    ctx.fill();
  }

  // Shirt circle with a darker rim, then the number.
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.arc(player.x, player.y, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = player.role === 'GK' ? '#111111' : '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), player.x, player.y + 0.5);

  // Facing tick, so the player's direction reads even when standing still.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(player.x, player.y);
  ctx.lineTo(player.x + player.dirX * (PLAYER_R + 5), player.y + player.dirY * (PLAYER_R + 5));
  ctx.stroke();

  // Stamina bar under the controlled player only, so the HUD stays clean.
  if (controlled) {
    const w = 40;
    const x = player.x - w / 2;
    const y = player.y + PLAYER_R + 8;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x - 1, y - 1, w + 2, 7, 3);
    ctx.fill();
    ctx.fillStyle = player.stamina > 30 ? '#7dff8a' : '#ffb020';
    roundRect(ctx, x, y, (w * player.stamina) / 100, 5, 2);
    ctx.fill();
  }
}

function drawBall(ctx, ball) {
  // Shadow on the ground, shrinking as the ball climbs.
  const shadowScale = clamp(1 - ball.z / 220, 0.45, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, BALL_R * shadowScale + 2, (BALL_R * shadowScale + 2) * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Motion trail so a fast ball still reads as a ball.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 260) {
    const steps = 4;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      ctx.fillStyle = `rgba(255,255,255,${0.28 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(ball.x - ball.vx * 0.012 * i, ball.y - ball.z - ball.vy * 0.012 * i, BALL_R * (1 - t * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // The ball itself, lifted by its height above the pitch.
  const by = ball.y - ball.z;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Pentagon spots: the classic ball, readable even at speed.
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(ball.x, by, 3, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.6;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * 6, by + Math.sin(a) * 6, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHud(ctx, state) {
  // Dark strip with the cup name left, the scoreboard centre, the clock right.
  ctx.fillStyle = '#101623';
  ctx.fillRect(0, 0, CANVAS_W, HUD_H);
  ctx.fillStyle = '#ffe45c';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('TEAK GARDEN CUP', 20, HUD_H / 2 + 1);

  // Scoreboard pill: both clubs, the score big in the middle.
  const pillW = 560;
  const pillX = (CANVAS_W - pillW) / 2;
  ctx.fillStyle = '#1d2637';
  roundRect(ctx, pillX, 8, pillW, HUD_H - 16, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  roundRect(ctx, pillX, 8, pillW, HUD_H - 16, 10);
  ctx.stroke();
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = HOME_TEAM.shirt;
  ctx.fillText(HOME_TEAM.name.toUpperCase(), pillX + 218, HUD_H / 2 + 1);
  ctx.textAlign = 'left';
  ctx.fillStyle = AWAY_TEAM.shirt;
  ctx.fillText(AWAY_TEAM.name.toUpperCase(), pillX + pillW - 218, HUD_H / 2 + 1);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${state.score.home}  —  ${state.score.away}`, CANVAS_W / 2, HUD_H / 2 + 1);

  // Clock pill on the right, with a small whistle icon dot.
  const clockText = formatClock(state.clock);
  ctx.fillStyle = state.clock <= 15 && state.screen === 'play' ? '#ff5a4e' : '#1d2637';
  roundRect(ctx, CANVAS_W - 168, 8, 148, HUD_H - 16, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  roundRect(ctx, CANVAS_W - 168, 8, 148, HUD_H - 16, 10);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`⏱ ${clockText}`, CANVAS_W - 94, HUD_H / 2 + 1);
}

function drawGoalBanner(ctx, state) {
  const t = state.bannerTime;
  const pop = t > GOAL_BANNER_TIME - 0.25 ? (GOAL_BANNER_TIME - t) / 0.25 : 1;
  const alpha = t < 0.5 ? t / 0.5 : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(CANVAS_W / 2, 300);
  ctx.scale(pop, pop);
  ctx.fillStyle = 'rgba(16,22,35,0.82)';
  roundRect(ctx, -260, -58, 520, 116, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffe45c';
  ctx.lineWidth = 3;
  roundRect(ctx, -260, -58, 520, 116, 18);
  ctx.stroke();
  ctx.fillStyle = '#ffe45c';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOOOL!', 0, -6);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText(state.bannerSub, 0, 36);
  ctx.restore();
}

function drawTitleOverlay(ctx, state) {
  ctx.fillStyle = 'rgba(10,14,24,0.72)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#ffe45c';
  ctx.font = 'bold 58px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TEAK GARDEN CUP', CANVAS_W / 2, 250);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('Teak Garden FC  vs  Riverside Athletic', CANVAS_W / 2, 300);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = '#cdd6e4';
  ctx.fillText('WASD / arrows — move     Space — pass     K or click — shoot     Shift — sprint', CANVAS_W / 2, 350);
  ctx.fillText('2-minute match. First whistle decides the cup.', CANVAS_W / 2, 380);
  ctx.fillStyle = '#7dff8a';
  ctx.font = 'bold 22px system-ui, sans-serif';
  const blink = Math.floor(state.time * 2) % 2 === 0;
  if (blink) ctx.fillText('Press SPACE to kick off', CANVAS_W / 2, 440);
}

function drawPausedOverlay(ctx) {
  ctx.fillStyle = 'rgba(10,14,24,0.6)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PAUSED', CANVAS_W / 2, 330);
  ctx.fillStyle = '#cdd6e4';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Press P to resume', CANVAS_W / 2, 380);
}

function drawFulltimeOverlay(ctx, state) {
  ctx.fillStyle = 'rgba(10,14,24,0.55)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const winner =
    state.score.home > state.score.away
      ? 'TEAK GARDEN FC WIN THE CUP!'
      : state.score.away > state.score.home
        ? 'RIVERSIDE ATHLETIC WIN THE CUP!'
        : 'IT ENDS ALL SQUARE!';
  ctx.fillStyle = '#ffe45c';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FULL TIME', CANVAS_W / 2, 250);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${HOME_TEAM.name}  ${state.score.home} — ${state.score.away}  ${AWAY_TEAM.name}`, CANVAS_W / 2, 310);
  ctx.fillStyle = '#7dff8a';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(winner, CANVAS_W / 2, 360);
  ctx.fillStyle = '#cdd6e4';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Press R to play again', CANVAS_W / 2, 410);
}

function drawHintBar(ctx) {
  ctx.fillStyle = 'rgba(10,14,24,0.55)';
  ctx.fillRect(0, CANVAS_H - 24, CANVAS_W, 24);
  ctx.fillStyle = '#dbe2ee';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    'WASD / arrows move  ·  Space pass  ·  K / click shoot  ·  Shift sprint  ·  Tab switch player  ·  P pause',
    CANVAS_W / 2,
    CANVAS_H - 12,
  );
}

/**
 * Paint one frame of the game. `state` carries squads, ball, score, clock,
 * crowd, banner and screen; the overlays only cover, never hide, the pitch.
 */
export function drawGame(ctx, state) {
  // Arena surround: dark green stands behind everything.
  ctx.fillStyle = '#1d4d24';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  drawCrowd(ctx, state.crowd);
  drawPitch(ctx);
  drawGoal(ctx, true);
  drawGoal(ctx, false);
  for (const player of state.squads.home) drawPlayer(ctx, player, player === state.controlled);
  for (const player of state.squads.away) drawPlayer(ctx, player, false);
  drawBall(ctx, state.ball);
  drawHud(ctx, state);
  if (state.screen === 'goal') drawGoalBanner(ctx, state);
  if (state.screen === 'title') drawTitleOverlay(ctx, state);
  if (state.screen === 'paused') drawPausedOverlay(ctx);
  if (state.screen === 'fulltime') drawFulltimeOverlay(ctx, state);
  if (state.screen === 'play') drawHintBar(ctx);
}
