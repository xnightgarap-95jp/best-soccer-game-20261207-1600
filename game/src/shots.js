// Staged screenshot scenes: ?shot=start|play|goal|end&seed=N renders one
// frozen, deterministic frame of the game's own code — the same seed always
// gives the same picture. No screenshot is drawn by hand; each one is the
// match with its state set to that moment.
import { GOAL_HALF, PITCH, PITCH_CX, PITCH_CY } from './config.js';
import { mulberry32 } from './random.js';

// Put the ball mid-pass between two Reds, both teams spread upfield.
function stagePlay(match, rng) {
  match.phase = 'play';
  match.elapsed = 47;
  match.setupKickoff('home');
  const carrier = match.home[4];
  carrier.x = PITCH_CX - 60;
  carrier.y = PITCH_CY + 30;
  carrier.hasBall = false;
  match.ball.place(PITCH_CX + 40, PITCH_CY - 40, 'home');
  match.ball.vx = 420;
  match.ball.vy = -140;
  match.ball.trail = [
    { x: PITCH_CX - 120, y: PITCH_CY + 55 },
    { x: PITCH_CX - 80, y: PITCH_CY + 40 },
    { x: PITCH_CX - 40, y: PITCH_CY + 20 },
    { x: PITCH_CX, y: PITCH_CY - 10 },
    { x: PITCH_CX + 40, y: PITCH_CY - 40 },
  ];
  // Push both teams upfield into a real attack, with a presser closing in.
  match.home[3].x = PITCH_CX + 130;
  match.home[3].y = PITCH_CY - 90;
  match.home[2].x = PITCH_CX - 180;
  match.home[2].y = PITCH_CY + 120;
  match.home[1].x = PITCH_CX - 320;
  match.home[1].y = PITCH_CY - 110;
  match.away[4].x = PITCH_CX + 210;
  match.away[4].y = PITCH_CY + 60;
  match.away[3].x = PITCH_CX + 60;
  match.away[3].y = PITCH_CY - 120;
  match.away[2].x = PITCH_CX - 40;
  match.away[2].y = PITCH_CY + 150;
  match.away[1].x = PITCH_CX + 330;
  match.away[1].y = PITCH_CY + 40;
  match.away[0].x = PITCH.right - 26;
  match.away[0].y = PITCH_CY + 20;
  match.controlled = match.home[3];
  match.controlled.stamina = 62;
  void rng;
}

// The moment after a goal: ball in the net, banner up, crowd on its feet.
function stageGoal(match, rng) {
  match.phase = 'goal';
  match.phaseTime = 0.6;
  match.elapsed = 73;
  match.scoreHome = 1;
  match.scoreAway = 0;
  match.setupKickoff('home');
  match.ball.place(PITCH.right + 12, PITCH_CY + 8, 'home');
  match.ball.vx = 40;
  match.ball.vy = 0;
  match.scorer = 'No. 9 R. Marlin';
  match.banner = { text: 'GOAL!', sub: 'No. 9 R. Marlin scores for Harbor Reds', color: '#d3382c', t: 0.6 };
  match.crowd.celebrate('home');
  match.confetti.burst(PITCH.right - 40, PITCH_CY, '#d3382c');
  // Nudge the confetti a few steps so the burst is mid-air, not at origin.
  for (let i = 0; i < 12; i++) match.confetti.step(1 / 60);
  // The scorer wheels away; a Blue chases back, the keeper is beaten.
  match.home[4].x = PITCH.right - 190;
  match.home[4].y = PITCH_CY - 60;
  match.home[3].x = PITCH.right - 260;
  match.home[3].y = PITCH_CY + 80;
  match.away[0].x = PITCH.right - 30;
  match.away[0].y = PITCH_CY + GOAL_HALF + 30;
  match.away[2].x = PITCH.right - 150;
  match.away[2].y = PITCH_CY + 110;
  match.controlled = match.home[4];
  void rng;
}

// Full time: the final score on the board, both teams standing.
function stageEnd(match, rng) {
  match.phase = 'fulltime';
  match.elapsed = 120;
  match.scoreHome = 2;
  match.scoreAway = 1;
  match.setupKickoff('home');
  match.ball.place(PITCH_CX, PITCH_CY, 'home');
  match.home[4].x = PITCH_CX - 90;
  match.home[4].y = PITCH_CY - 40;
  match.away[4].x = PITCH_CX + 110;
  match.away[4].y = PITCH_CY + 50;
  void rng;
}

// Kickoff: both teams in formation, ball on the spot, clock at 00:00.
function stageStart(match, rng) {
  match.phase = 'play';
  match.elapsed = 0;
  match.setupKickoff('home');
  void rng;
}

const STAGES = { start: stageStart, play: stagePlay, goal: stageGoal, end: stageEnd };

// Read ?shot= and ?seed= from the URL; null when the game runs normally.
export function readShotQuery() {
  const q = new URLSearchParams(window.location.search);
  const shot = q.get('shot');
  if (!shot || !STAGES[shot]) return null;
  const seed = Number(q.get('seed') || '1') || 1;
  return { shot, seed };
}

// Apply a staged scene to a fresh match. The scene is frozen: the clock and
// the crowd do not advance, so the render is identical every time.
export function applyShot(match, name, seed) {
  const rng = mulberry32(seed * 7919 + name.length * 131);
  STAGES[name](match, rng);
  match.time = 2.5; // a fixed crowd-sway moment
}
