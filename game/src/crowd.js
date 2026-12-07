// The crowd around the Teak Garden Cup pitch.
// One file, one job: where the supporters sit, how they wave, and how they
// jump when a goal goes in. The renderer only asks for their positions.

import { CANVAS_H, CANVAS_W, PITCH, createRng } from './config.js';

// Shirt colours of the little supporters, mixed across both clubs.
const CROWD_COLOURS = [
  '#0ea47f', '#f5820d', '#ffe45c', '#ffffff', '#ff4fa3',
  '#4fa8ff', '#c8f31d', '#ff6b5e', '#7b5cff', '#f4f1e6',
];

const STAND_ROWS = [
  // Top stand, above the pitch.
  { y: 64, count: 46 },
  // Bottom stand, below the pitch.
  { y: 708, count: 46 },
];

/**
 * Build the crowd once: dots in the stands with a colour, a wave phase and a
 * seat. `excitement` (0..1) is raised by the game on goals and decays in
 * `stepCrowd`; the renderer turns it into jump height.
 */
export function createCrowd(seed = 20261207) {
  const rng = createRng(seed);
  const fans = [];
  for (const row of STAND_ROWS) {
    for (let i = 0; i < row.count; i++) {
      fans.push({
        x: 40 + (i / (row.count - 1)) * (CANVAS_W - 80) + (rng() - 0.5) * 10,
        y: row.y + (rng() - 0.5) * 6,
        colour: CROWD_COLOURS[Math.floor(rng() * CROWD_COLOURS.length)],
        phase: rng() * Math.PI * 2,
        speed: 1.6 + rng() * 1.4,
      });
    }
  }
  // Side stands: two columns of fans along each touchline.
  for (let i = 0; i < 22; i++) {
    const y = PITCH.y + 24 + (i / 21) * (PITCH.h - 48);
    fans.push({
      x: 26 + (rng() - 0.5) * 8,
      y,
      colour: CROWD_COLOURS[Math.floor(rng() * CROWD_COLOURS.length)],
      phase: rng() * Math.PI * 2,
      speed: 1.6 + rng() * 1.4,
    });
    fans.push({
      x: CANVAS_W - 26 + (rng() - 0.5) * 8,
      y,
      colour: CROWD_COLOURS[Math.floor(rng() * CROWD_COLOURS.length)],
      phase: rng() * Math.PI * 2,
      speed: 1.6 + rng() * 1.4,
    });
  }
  return { fans, excitement: 0.15, waveTime: 0 };
}

/** A goal sends the crowd wild; the wave then settles back to a murmur. */
export function exciteCrowd(crowd) {
  crowd.excitement = 1;
}

/** Advance the Mexican wave and let excitement fade over ~4 seconds. */
export function stepCrowd(crowd, dt) {
  crowd.waveTime += dt;
  if (crowd.excitement > 0.12) {
    crowd.excitement = Math.max(0.12, crowd.excitement - dt * 0.22);
  }
}

/**
 * How high this fan is jumping right now: a travelling wave along the stand
 * plus a goal-celebration bounce that scales with excitement.
 */
export function fanJump(crowd, fan) {
  const wave = Math.sin(crowd.waveTime * fan.speed + fan.phase) * 1.6;
  const bounce =
    crowd.excitement > 0.3
      ? Math.abs(Math.sin(crowd.waveTime * 9 + fan.phase * 3)) * 9 * crowd.excitement
      : 0;
  return wave + bounce;
}
