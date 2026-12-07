// Teak Garden Cup — pitch geometry, teams and tuning constants.
// One file, one job: every number the rest of the game agrees on lives here.

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// The scoreboard strip across the top; the crowd stands live in the border
// between it and the pitch, and along the bottom edge.
export const HUD_H = 58;

// The pitch rectangle, in canvas pixels.
export const PITCH = { x: 64, y: 84, w: 1152, h: 612 };
export const PITCH_CX = PITCH.x + PITCH.w / 2;
export const PITCH_CY = PITCH.y + PITCH.h / 2;

// Goals sit on the left and right touchlines, mouth centred on mid-height.
export const GOAL_MOUTH = 132;
export const GOAL_DEPTH = 26;
export const GOAL_TOP = PITCH_CY - GOAL_MOUTH / 2;
export const GOAL_BOTTOM = PITCH_CY + GOAL_MOUTH / 2;

// Marked areas: penalty box, six-yard box and centre circle.
export const BOX_DEPTH = 150;
export const BOX_HEIGHT = 300;
export const SIX_DEPTH = 62;
export const SIX_HEIGHT = 186;
export const CENTRE_R = 82;

// A match is two minutes of play; the clock only runs while the ball is live.
export const MATCH_SECONDS = 120;

// Movement and ball tuning.
export const PLAYER_R = 13;
export const BALL_R = 9;
export const WALK_SPEED = 235;
export const SPRINT_SPEED = 335;
export const SPRINT_DRAIN = 34; // stamina per second while sprinting
export const STAMINA_REGEN = 22; // stamina per second while resting
export const PASS_SPEED = 560;
export const SHOT_SPEED = 880;
export const SHOT_LOFT = 260; // upward speed that makes a shot rise
export const DRIBBLE_KICK = 300; // nudge the ball ahead while dribbling
export const TACKLE_RANGE = 26;
export const TACKLE_COOLDOWN = 0.9;

// Celebration and restart timings, in seconds.
export const GOAL_BANNER_TIME = 2.6;
export const KICKOFF_PAUSE = 0.6;

// The two original clubs of the Teak Garden Cup.
export const HOME_TEAM = {
  key: 'home',
  name: 'Teak Garden FC',
  short: 'TEAK',
  shirt: '#0ea47f',
  shirtDark: '#0a7d61',
  shorts: '#f4f1e6',
  trim: '#ffe45c',
  gkShirt: '#c8f31d',
  attackDir: 1, // attacks the right-hand goal
};

export const AWAY_TEAM = {
  key: 'away',
  name: 'Riverside Athletic',
  short: 'RIVR',
  shirt: '#f5820d',
  shirtDark: '#c26408',
  shorts: '#20242e',
  trim: '#ffffff',
  gkShirt: '#ff4fa3',
  attackDir: -1, // attacks the left-hand goal
};

// Home formation, as fractions of the pitch (x from own goal, y from top).
// Away mirrors it. Index 0 is the goalkeeper.
export const FORMATION = [
  { x: 0.045, y: 0.5, role: 'GK' },
  { x: 0.22, y: 0.26, role: 'DF' },
  { x: 0.22, y: 0.74, role: 'DF' },
  { x: 0.44, y: 0.3, role: 'MF' },
  { x: 0.44, y: 0.7, role: 'MF' },
  { x: 0.6, y: 0.5, role: 'FW' },
];

export const SHIRT_NUMBERS = [1, 4, 5, 8, 10, 9];

/** Small deterministic generator so staged scenes play the same every run. */
export function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Clamp a value into [min, max]. */
export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** Distance between two points. */
export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}
