// Harbor Kickoff — match constants. One place for every number the match
// is tuned with, so physics, AI and rendering all agree on the same pitch.
export const VIEW_W = 1280;
export const VIEW_H = 720;

// The pitch, in canvas pixels. Crowd strips sit above and below it.
export const PITCH = { left: 100, top: 140, right: 1180, bottom: 600 };
export const PITCH_W = PITCH.right - PITCH.left;
export const PITCH_H = PITCH.bottom - PITCH.top;
export const PITCH_CX = (PITCH.left + PITCH.right) / 2;
export const PITCH_CY = (PITCH.top + PITCH.bottom) / 2;

// Goals: mouth half-height and net depth, in pixels.
export const GOAL_HALF = 70;
export const GOAL_DEPTH = 26;

// Match length: two halves of 60 seconds, shown on the clock as 00:00-02:00.
export const HALF_SECONDS = 60;
export const HALVES = 2;

// Players and ball.
export const PLAYER_R = 13;
export const BALL_R = 7;
export const WALK_SPEED = 185; // px/s, jogging
export const SPRINT_SPEED = 278; // px/s, while Shift is held and stamina lasts
export const CARRIER_SPEED = 168; // px/s, dribbling with the ball
export const GK_SPEED = 205;
export const BALL_FRICTION = 1.55; // 1/s exponential damping on the ball
export const PASS_SPEED = 520; // px/s, a firm ground pass
export const SHOT_SPEED = 780; // px/s, a full-power shot
export const MAX_SHOT_HOLD = 0.6; // seconds of hold for full shot power

// Stamina: sprint drains, jogging restores, empty legs run slow and shoot soft.
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN = 24; // per second of sprinting
export const STAMINA_REGEN = 13; // per second while not sprinting
export const STAMINA_TIRED = 15; // below this, speed and shot power drop

// The two clubs. Original names, kits and numbers — no commercial club here.
export const HOME = {
  key: 'home',
  name: 'Harbor Reds',
  short: 'HAR',
  shirt: '#d3382c',
  trim: '#ffffff',
  shorts: '#20242e',
  attacksRight: true,
  players: [
    { num: 1, name: 'K. Osei', role: 'gk' },
    { num: 4, name: 'D. Lima', role: 'df' },
    { num: 5, name: 'J. Park', role: 'df' },
    { num: 7, name: 'T. Alden', role: 'mf' },
    { num: 9, name: 'R. Marlin', role: 'fw' },
  ],
};

export const AWAY = {
  key: 'away',
  name: 'North Blues',
  short: 'NOR',
  shirt: '#2f6fd0',
  trim: '#ffffff',
  shorts: '#f2f2f2',
  attacksRight: false,
  players: [
    { num: 1, name: 'S. Vane', role: 'gk' },
    { num: 3, name: 'M. Costa', role: 'df' },
    { num: 6, name: 'P. Ivers', role: 'df' },
    { num: 8, name: 'L. Duarte', role: 'mf' },
    { num: 10, name: 'A. Novak', role: 'fw' },
  ],
};

// Kickoff shapes, as fractions of the pitch (x from the team's own goal).
// The home side attacks right, the away side attacks left, so away shapes mirror.
export const FORMATION = {
  gk: [0.04, 0.5],
  df: [0.24, 0.28],
  df2: [0.24, 0.72],
  mf: [0.4, 0.38],
  fw: [0.52, 0.66],
};
export const FORMATION_ORDER = ['gk', 'df', 'df2', 'mf', 'fw'];
