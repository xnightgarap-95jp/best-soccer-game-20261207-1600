// Ball and player physics: the ball rolls, rises on shots, bounces off the
// pitch walls, and crosses the line only through a goal mouth. No DOM, no
// rendering here — just numbers the match steps each frame.
import {
  BALL_FRICTION,
  BALL_R,
  GOAL_DEPTH,
  GOAL_HALF,
  PITCH,
  PITCH_CX,
  PITCH_CY,
  PLAYER_R,
} from './config.js';

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// The ball: position, ground velocity, and height above the pitch (z) with
// its own vertical velocity. A shot rises; gravity brings it back down.
export class Ball {
  constructor() {
    this.reset();
  }

  reset() {
    this.x = PITCH_CX;
    this.y = PITCH_CY;
    this.vx = 0;
    this.vy = 0;
    this.z = 0;
    this.vz = 0;
    this.lastTouch = null; // 'home' | 'away' | null
    this.trail = []; // recent ground positions, for the speed streak
  }

  // Place the ball still at a spot, used by kickoff and goal kicks.
  place(x, y, touch) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.z = 0;
    this.vz = 0;
    this.lastTouch = touch;
    this.trail = [];
  }

  // Strike the ball toward (tx, ty) at speed, optionally with lift.
  strike(tx, ty, speed, lift = 0) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const len = Math.hypot(dx, dy) || 1;
    this.vx = (dx / len) * speed;
    this.vy = (dy / len) * speed;
    this.vz = lift;
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  // Step the ball one frame. Returns 'home-goal' | 'away-goal' | 'out' | null:
  // a goal when the ball fully crosses a line inside the mouth, 'out' when it
  // crosses behind a goal outside the mouth (a goal kick follows).
  step(dt) {
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 10) this.trail.shift();

    const damp = Math.exp(-BALL_FRICTION * dt);
    this.vx *= damp;
    this.vy *= damp;
    if (Math.abs(this.vx) < 2) this.vx = 0;
    if (Math.abs(this.vy) < 2) this.vy = 0;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Height: gravity pulls the ball back to the grass.
    if (this.z > 0 || this.vz > 0) {
      this.vz -= 520 * dt;
      this.z += this.vz * dt;
      if (this.z <= 0) {
        this.z = 0;
        this.vz = 0;
      }
    }

    // Top and bottom walls always bounce.
    if (this.y < PITCH.top + BALL_R) {
      this.y = PITCH.top + BALL_R;
      this.vy = Math.abs(this.vy) * 0.55;
    }
    if (this.y > PITCH.bottom - BALL_R) {
      this.y = PITCH.bottom - BALL_R;
      this.vy = -Math.abs(this.vy) * 0.55;
    }

    const inMouth = Math.abs(this.y - PITCH_CY) < GOAL_HALF;
    // Fully past a goal line: a goal inside the mouth, a goal kick outside it.
    // The goal fires the moment the ball is wholly over the line, so a slow
    // roller counts as surely as a rocket; the net only catches the ball
    // afterwards, while the celebration runs.
    if (this.x + BALL_R < PITCH.left) {
      if (inMouth) {
        if (this.x < PITCH.left - GOAL_DEPTH + BALL_R) {
          this.x = PITCH.left - GOAL_DEPTH + BALL_R;
          this.vx = Math.abs(this.vx) * 0.25;
        }
        return 'away-goal';
      }
      return 'out';
    }
    if (this.x - BALL_R > PITCH.right) {
      if (inMouth) {
        if (this.x > PITCH.right + GOAL_DEPTH - BALL_R) {
          this.x = PITCH.right + GOAL_DEPTH - BALL_R;
          this.vx = -Math.abs(this.vx) * 0.25;
        }
        return 'home-goal';
      }
      return 'out';
    }
    // Posts: the ball clips the goal frame outside the mouth and bounces back.
    if (!inMouth) {
      if (this.x < PITCH.left + BALL_R) {
        this.x = PITCH.left + BALL_R;
        this.vx = Math.abs(this.vx) * 0.6;
      }
      if (this.x > PITCH.right - BALL_R) {
        this.x = PITCH.right - BALL_R;
        this.vx = -Math.abs(this.vx) * 0.6;
      }
    }
    return null;
  }
}

// One player on the pitch: position, velocity, stamina, and the role the AI
// and the match use to decide what they do.
export class Player {
  constructor(team, def) {
    this.team = team; // 'home' | 'away'
    this.num = def.num;
    this.name = def.name;
    this.role = def.role;
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.stamina = 100;
    this.hasBall = false;
    this.stealCooldown = 0;
    this.protect = 0; // seconds after gaining the ball during which a tackle cannot win it
    this.homeX = 0; // formation anchor, for holding shape
    this.homeY = 0;
  }

  get tired() {
    return this.stamina < 15;
  }

  // Move toward a target at a capped speed, with a little smoothing.
  moveToward(tx, ty, speed, dt) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    if (d < 1) {
      this.vx *= 0.8;
      this.vy *= 0.8;
    } else {
      this.vx = (dx / d) * speed;
      this.vy = (dy / d) * speed;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.clampToPitch();
  }

  // Direct velocity control, used for the human player.
  moveBy(mx, my, speed, dt) {
    this.vx = mx * speed;
    this.vy = my * speed;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.clampToPitch();
  }

  clampToPitch() {
    this.x = clamp(this.x, PITCH.left + PLAYER_R, PITCH.right - PLAYER_R);
    this.y = clamp(this.y, PITCH.top + PLAYER_R, PITCH.bottom - PLAYER_R);
  }

  // Sprint drains stamina, jogging restores it; called once per frame.
  spendStamina(sprinting, dt) {
    if (sprinting && this.stamina > 0) {
      this.stamina = Math.max(0, this.stamina - 24 * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + 13 * dt);
    }
    if (this.stealCooldown > 0) this.stealCooldown -= dt;
    if (this.protect > 0) this.protect -= dt;
  }

  // How fast this player can run right now: tired legs are slower.
  currentSpeed(base, sprinting) {
    if (this.tired) return base * 0.8;
    return sprinting && this.stamina > 0 ? base * 1.5 : base;
  }
}

// Keep two players from standing inside each other: push both apart along
// the line between them. Cheap and stable at this player count.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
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
        a.clampToPitch();
        b.clampToPitch();
      }
    }
  }
}
