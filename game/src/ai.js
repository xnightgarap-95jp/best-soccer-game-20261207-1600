// The AI: pressing, marking, goalkeeping and attacking runs. Every
// non-controlled player gets a target each frame from here — the human side's
// off-ball players hold shape and offer passes, the AI side hunts the ball,
// and both keepers guard their line. No randomness in decisions: the same
// state always gives the same move, so the match stays readable.
import {
  CARRIER_SPEED,
  GK_SPEED,
  GOAL_HALF,
  PITCH,
  PITCH_CX,
  PITCH_CY,
  WALK_SPEED,
} from './config.js';
import { clamp, dist } from './physics.js';

// Where a player stands when their team has the ball: spread out, ahead of
// the ball, offering a passing lane.
function attackShape(p, ball, teamAttacksRight) {
  const dir = teamAttacksRight ? 1 : -1;
  const ahead = clamp(ball.x + dir * (90 + p.num * 12), PITCH.left + 40, PITCH.right - 40);
  const lane = p.role === 'df' ? ball.y : clamp(ball.y + (p.num % 2 === 0 ? -120 : 120), PITCH.top + 50, PITCH.bottom - 50);
  return { x: p.role === 'gk' ? (teamAttacksRight ? PITCH.left + 60 : PITCH.right - 60) : ahead, y: p.role === 'gk' ? PITCH_CY : lane };
}

// Where a player stands when the other team has the ball: between the ball
// and their own goal, goal-side of the nearest opponent.
function defendShape(p, ball, ownGoalX) {
  const gx = ownGoalX;
  const t = 0.45;
  return {
    x: clamp(ball.x + (gx - ball.x) * t + (p.num % 2 === 0 ? -30 : 30), PITCH.left + 30, PITCH.right - 30),
    y: clamp(ball.y + (PITCH_CY - ball.y) * 0.25 + (p.num % 2 === 0 ? -70 : 70), PITCH.top + 40, PITCH.bottom - 40),
  };
}

// The keeper's line: shuffle along the goal mouth, tracking the ball's angle,
// and rush out only when the ball is close and slow. When a shot is coming
// in, dive for the intercept point instead of shuffling.
export function keeperTarget(keeper, ball, ownGoalX) {
  const towardGoal = (ownGoalX < PITCH_CX && ball.vx < -40) || (ownGoalX > PITCH_CX && ball.vx > 40);
  const distToGoal = Math.abs(ball.x - ownGoalX);
  if (towardGoal && distToGoal < 240 && ball.speed > 200) {
    // A dive reads the shot late and guesses the line: the keeper commits to
    // where the ball is heading, not quite where it will arrive, so a well
    // placed shot still beats them.
    const t = distToGoal / Math.max(ball.speed, 1);
    const iy = clamp(ball.y + ball.vy * t * 0.6, PITCH_CY - GOAL_HALF + 10, PITCH_CY + GOAL_HALF - 10);
    return { x: ownGoalX + (ownGoalX < PITCH_CX ? 34 : -34), y: iy, dive: true };
  }
  const trackY = clamp(PITCH_CY + (ball.y - PITCH_CY) * 0.55, PITCH_CY - GOAL_HALF + 14, PITCH_CY + GOAL_HALF - 14);
  const nearBall = dist(ball.x, ball.y, ownGoalX, PITCH_CY) < 220 && ball.speed < 260;
  const x = nearBall ? ownGoalX + (ownGoalX < PITCH_CX ? 46 : -46) : ownGoalX + (ownGoalX < PITCH_CX ? 22 : -22);
  return { x, y: trackY, dive: false };
}

// Pick the best pass target for the carrier: the teammate furthest upfield
// who is open — no opponent within a small radius of the passing lane.
export function pickPassTarget(carrier, mates, foes) {
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    if (m === carrier || m.role === 'gk') continue;
    const forward = carrier.team === 'home' ? m.x - carrier.x : carrier.x - m.x;
    const d = dist(carrier.x, carrier.y, m.x, m.y);
    if (d < 40 || d > 520) continue;
    let blocked = false;
    for (const f of foes) {
      // Distance from the foe to the pass line.
      const px = f.x - carrier.x;
      const py = f.y - carrier.y;
      const seg = (px * (m.x - carrier.x) + py * (m.y - carrier.y)) / (d * d);
      const cx = carrier.x + (m.x - carrier.x) * clamp(seg, 0, 1);
      const cy = carrier.y + (m.y - carrier.y) * clamp(seg, 0, 1);
      if (dist(f.x, f.y, cx, cy) < 34) {
        blocked = true;
        break;
      }
    }
    const score = forward * 1.2 + (blocked ? -400 : 0) - Math.abs(m.y - PITCH_CY) * 0.2;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

// Decide what an AI carrier does with the ball: dribble at the goal, pass
// when a presser is close and a lane is open, shoot when inside range.
export function carrierDecision(carrier, mates, foes, goalX) {
  const goalDist = dist(carrier.x, carrier.y, goalX, PITCH_CY);
  const presser = foes.reduce((near, f) => {
    const d = dist(f.x, f.y, carrier.x, carrier.y);
    return d < near ? d : near;
  }, Infinity);
  const target = pickPassTarget(carrier, mates, foes);
  // In range, shoot — even under pressure, a snapshot beats losing the ball.
  if (goalDist < 300) return { act: 'shoot', tx: goalX, ty: PITCH_CY + (carrier.num % 2 === 0 ? -26 : 26) };
  if (presser < 40 && target) return { act: 'pass', target };
  if (goalDist < 380 && presser > 100) return { act: 'shoot', tx: goalX, ty: PITCH_CY };
  return { act: 'dribble', tx: goalX, ty: clamp(carrier.y + (PITCH_CY - carrier.y) * 0.15, PITCH.top + 40, PITCH.bottom - 40) };
}

// One frame of AI for a single player. `ctx` carries the ball, both teams,
// the controlled player and the side's goal. Returns nothing; moves the player.
export function stepAi(p, ctx, dt) {
  const { ball, home, away, controlled } = ctx;
  if (p === controlled) return;
  const team = p.team === 'home' ? home : away;
  const foes = p.team === 'home' ? away : home;
  const attacksRight = p.team === 'home';
  const ownGoalX = attacksRight ? PITCH.left : PITCH.right;
  const foeGoalX = attacksRight ? PITCH.right : PITCH.left;
  const myTeamHasBall = ball.lastTouch === p.team && !ballMovingFast(ball);

  if (p.role === 'gk') {
    const t = keeperTarget(p, ball, ownGoalX);
    p.moveToward(t.x, t.y, t.dive ? GK_SPEED * 1.3 : GK_SPEED, dt);
    p._sprinting = !!t.dive;
    return;
  }

  if (p.hasBall) {
    const dec = carrierDecision(p, team, foes, foeGoalX);
    if (dec.act === 'dribble') {
      // Burst past a close presser; otherwise jog upfield.
      const nearestFoe = foes.reduce((near, f) => Math.min(near, dist(f.x, f.y, p.x, p.y)), Infinity);
      const bursting = nearestFoe < 70 && p.stamina > 0;
      p._sprinting = bursting;
      p.moveToward(dec.tx, dec.ty, bursting ? 235 : CARRIER_SPEED, dt);
    }
    // Pass and shoot are handled by the match (it owns the ball), via
    // p.aiOrder, so the AI only sets the order here.
    p.aiOrder = dec.act === 'dribble' ? null : dec;
    if (dec.act === 'dribble') p.aiOrder = null;
    return;
  }

  if (myTeamHasBall) {
    // Off the ball, attack: offer a lane or make a run.
    const t = attackShape(p, ball, attacksRight);
    p.moveToward(t.x, t.y, WALK_SPEED, dt);
    return;
  }

  // Defending: the closest outfield player presses, the next one cuts the
  // lane, the rest hold goal-side shape. A pressing player sprints when the
  // carrier does, so a sprint is a burst past one defender, not past all.
  const sorted = [...team].filter((q) => q.role !== 'gk').sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  const presser = sorted[0];
  const cutter = sorted[1];
  const carrier = [...home, ...away].find((q) => q.hasBall);
  const carrierSprinting = carrier ? Math.hypot(carrier.vx, carrier.vy) > 200 : false;
  if (p === presser && ball.speed < 300) {
    p._sprinting = carrierSprinting && p.stamina > 0;
    p.moveToward(ball.x, ball.y, carrierSprinting ? 245 : WALK_SPEED * 1.18, dt);
  } else if (p === cutter) {
    const t = { x: (ball.x + ownGoalX) / 2, y: clamp(ball.y + (p.num % 2 === 0 ? -60 : 60), PITCH.top + 40, PITCH.bottom - 40) };
    p.moveToward(t.x, t.y, WALK_SPEED, dt);
  } else {
    const t = defendShape(p, ball, ownGoalX);
    p.moveToward(t.x, t.y, WALK_SPEED * 0.9, dt);
  }
}

function ballMovingFast(ball) {
  return ball.speed > 320;
}
