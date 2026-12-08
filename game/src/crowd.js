// The crowd: two stands of coloured dots above and below the pitch. Their
// seats are fixed at load from a seeded stream, so every render agrees; on a
// goal they jump and wave for a few seconds, then settle back down.
import { mulberry32 } from './random.js';
import { PITCH, VIEW_W } from './config.js';

const SHIRT_COLORS = ['#e74c3c', '#f1c40f', '#3498db', '#ecf0f1', '#9b59b6', '#1abc9c', '#e67e22', '#fd79a8'];
const TOP_Y = 74;
const BOTTOM_Y = 624;
const ROW_GAP = 16;

export class Crowd {
  constructor(seed = 20261207) {
    this.dots = [];
    const rng = mulberry32(seed);
    // Two stands, three rows each, a dot every ~13 px.
    for (const [baseY, rows] of [[TOP_Y, 3], [BOTTOM_Y, 3]]) {
      for (let r = 0; r < rows; r++) {
        for (let x = 24; x < VIEW_W - 24; x += 13) {
          // Leave a gap in the middle of the top stand for the scoreboard.
          if (baseY === TOP_Y && r === 0 && x > 470 && x < 810) continue;
          this.dots.push({
            x: x + rng() * 6,
            y: baseY + r * ROW_GAP + rng() * 4,
            color: SHIRT_COLORS[Math.floor(rng() * SHIRT_COLORS.length)],
            phase: rng() * Math.PI * 2,
            size: 3 + rng() * 2.5,
          });
        }
      }
    }
    this.cheer = 0; // seconds of cheering left
    this.cheerTeam = null; // 'home' | 'away' | null
  }

  // Start a celebration for the team that just scored.
  celebrate(team) {
    this.cheer = 3.2;
    this.cheerTeam = team;
  }

  step(dt) {
    if (this.cheer > 0) this.cheer = Math.max(0, this.cheer - dt);
  }

  // How high a dot jumps right now: cheering lifts the whole stand, with a
  // wave that travels left to right; idle dots sway almost imperceptibly.
  lift(dot, time) {
    if (this.cheer <= 0) return Math.sin(time * 1.4 + dot.phase) * 0.8;
    const wave = Math.sin(time * 9 - dot.x * 0.012);
    return -6 - Math.max(0, wave) * 7 + Math.sin(time * 2 + dot.phase) * 1.5;
  }
}

// Confetti burst for a goal: coloured rectangles that fall and fade.
export class Confetti {
  constructor() {
    this.pieces = [];
  }

  burst(x, y, color) {
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 120 + Math.random() * 260;
      this.pieces.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 120,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 12,
        life: 1.4 + Math.random() * 0.8,
        color: i % 3 === 0 ? color : ['#f1c40f', '#ffffff', '#2ecc71'][i % 3],
        size: 4 + Math.random() * 5,
      });
    }
  }

  step(dt) {
    for (const p of this.pieces) {
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.life -= dt;
    }
    this.pieces = this.pieces.filter((p) => p.life > 0 && p.y < 730);
  }
}
