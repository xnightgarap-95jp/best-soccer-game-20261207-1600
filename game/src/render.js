// All canvas drawing: the stands, the marked pitch, the teams, the ball,
// the scoreboard and the overlays. Every scene is drawn inside its own area:
// the pitch never paints over the stands, the banners sit on panels sized
// from the text they hold, and no label is drawn outside the canvas.
import {
  AWAY,
  BALL_R,
  GOAL_DEPTH,
  GOAL_HALF,
  HOME,
  PITCH,
  PITCH_CX,
  PITCH_CY,
  PLAYER_R,
  VIEW_H,
  VIEW_W,
} from './config.js';
import { dist } from './physics.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function centerText(ctx, text, x, y) {
  ctx.fillText(text, x, y);
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  draw(match) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    this._drawStands(ctx, match);
    this._drawPitch(ctx);
    this._drawGoals(ctx);
    this._drawPlayers(ctx, match);
    this._drawBall(ctx, match);
    this._drawScoreboard(ctx, match);
    this._drawHud(ctx, match);
    this._drawOverlays(ctx, match);
    this._drawConfetti(ctx, match);
  }

  _drawConfetti(ctx, match) {
    for (const p of match.confetti.pieces) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // ---- stands ----

  _drawStands(ctx, match) {
    ctx.fillStyle = '#101623';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const t = match.time;
    for (const dot of match.crowd.dots) {
      const lift = match.crowd.lift(dot, t);
      ctx.fillStyle = dot.color;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y + lift, dot.size, 0, Math.PI * 2);
      ctx.fill();
    }
    // Stand boards, top and bottom, with the ground name.
    ctx.fillStyle = '#1d2739';
    ctx.fillRect(0, 122, VIEW_W, 6);
    ctx.fillRect(0, 606, VIEW_W, 6);
    ctx.fillStyle = '#8fa3c0';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('HARBOR PARK', 24, 135);
    ctx.textAlign = 'right';
    ctx.fillText('5-A-SIDE', VIEW_W - 24, 135);
    ctx.textAlign = 'center';
  }

  // ---- pitch ----

  _drawPitch(ctx) {
    // Mowed stripes, alternating light and dark green.
    const stripes = 12;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#3f9e4d' : '#379145';
      const x = PITCH.left + (i * (PITCH.right - PITCH.left)) / stripes;
      ctx.fillRect(x, PITCH.top, (PITCH.right - PITCH.left) / stripes + 1, PITCH.bottom - PITCH.top);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    // Boundary.
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH_CX, PITCH.top);
    ctx.lineTo(PITCH_CX, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH_CX, PITCH_CY, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(PITCH_CX, PITCH_CY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes, spots and corner arcs, both ends.
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? PITCH.left : PITCH.right;
      const dir = -side;
      ctx.strokeRect(x0 + (side < 0 ? 0 : -150), PITCH_CY - 130, 150 * 1, 260);
      ctx.strokeRect(x0 + (side < 0 ? 0 : -62), PITCH_CY - 78, 62, 156);
      ctx.beginPath();
      ctx.arc(x0 + dir * 104, PITCH_CY, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Corner arcs, quarter circles inside the pitch.
    const corners = [
      [PITCH.left, PITCH.top, 0, Math.PI / 2],
      [PITCH.right, PITCH.top, Math.PI / 2, Math.PI],
      [PITCH.left, PITCH.bottom, -Math.PI / 2, 0],
      [PITCH.right, PITCH.bottom, Math.PI, (Math.PI * 3) / 2],
    ];
    for (const [cx, cy, a0, a1] of corners) {
      ctx.beginPath();
      ctx.arc(cx, cy, 16, a0, a1);
      ctx.stroke();
    }
  }

  _drawGoals(ctx) {
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? PITCH.left : PITCH.right;
      const nx = x0 + side * GOAL_DEPTH;
      // Net: white mesh on a dark backing, set outside the pitch line.
      ctx.fillStyle = 'rgba(10,14,22,0.85)';
      ctx.fillRect(Math.min(x0, nx), PITCH_CY - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      for (let gx = Math.min(x0, nx); gx <= Math.max(x0, nx); gx += 8) {
        ctx.beginPath();
        ctx.moveTo(gx, PITCH_CY - GOAL_HALF);
        ctx.lineTo(gx, PITCH_CY + GOAL_HALF);
        ctx.stroke();
      }
      for (let gy = PITCH_CY - GOAL_HALF; gy <= PITCH_CY + GOAL_HALF; gy += 10) {
        ctx.beginPath();
        ctx.moveTo(Math.min(x0, nx), gy);
        ctx.lineTo(Math.max(x0, nx), gy);
        ctx.stroke();
      }
      // Posts and crossbar, bright white so the mouth reads at a glance.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x0, PITCH_CY - GOAL_HALF);
      ctx.lineTo(nx, PITCH_CY - GOAL_HALF);
      ctx.lineTo(nx, PITCH_CY + GOAL_HALF);
      ctx.lineTo(x0, PITCH_CY + GOAL_HALF);
      ctx.stroke();
    }
  }

  // ---- players and ball ----

  _drawPlayers(ctx, match) {
    const all = [...match.home, ...match.away];
    // Pass hint: a faint dotted lane from the carrier to the best receiver.
    const carrier = match.carrier;
    if (carrier && carrier.team === 'home' && match.phase === 'play') {
      const mates = match.home.filter((p) => p !== carrier && p.role !== 'gk');
      let best = null;
      let bestScore = -Infinity;
      for (const m of mates) {
        const fwd = m.x - carrier.x;
        const score = fwd - Math.abs(m.y - carrier.y) * 0.4;
        if (score > bestScore) {
          bestScore = score;
          best = m;
        }
      }
      if (best && bestScore > 40) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 7]);
        ctx.beginPath();
        ctx.moveTo(carrier.x, carrier.y);
        ctx.lineTo(best.x, best.y);
        ctx.stroke();
        ctx.restore();
      }
    }
    for (const p of all) {
      const team = p.team === 'home' ? HOME : AWAY;
      // Ground shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + PLAYER_R - 2, PLAYER_R, PLAYER_R * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
      // Controlled player: a yellow ring and a YOU tag.
      if (p === match.controlled && match.phase === 'play') {
        ctx.strokeStyle = '#ffd21f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, PLAYER_R + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffd21f';
        ctx.font = 'bold 11px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText('YOU', p.x, p.y - PLAYER_R - 9);
        ctx.textBaseline = 'middle';
      }
      // Shirt, trim ring, number.
      ctx.fillStyle = team.shirt;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = team.trim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_R - 1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.num), p.x, p.y + 0.5);
      // Tired legs: a small grey puff under a spent player.
      if (p.tired) {
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.font = 'bold 10px Arial, sans-serif';
        ctx.fillText('…', p.x, p.y + PLAYER_R + 10);
      }
    }
  }

  _drawBall(ctx, match) {
    const b = match.ball;
    // Speed streak: fading dots along the trail when the ball is moving fast.
    if (b.speed > 260) {
      for (let i = 0; i < b.trail.length; i++) {
        const pt = b.trail[i];
        const a = (i / b.trail.length) * 0.35;
        ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, BALL_R * (0.4 + 0.6 * (i / b.trail.length)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Shadow stays on the grass; the ball rises above it on shots.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + 3, BALL_R + 3, (BALL_R + 3) * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    const lift = b.z * 0.9;
    const scale = 1 + b.z / 320;
    const by = b.y - lift;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1c1c1c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(b.x, by, BALL_R * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Pentagon mark, so the ball reads as a ball even at speed.
    ctx.fillStyle = '#1c1c1c';
    ctx.beginPath();
    ctx.arc(b.x, by, BALL_R * scale * 0.38, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- scoreboard and HUD ----

  _drawScoreboard(ctx, match) {
    const w = 420;
    const h = 48;
    const x = (VIEW_W - w) / 2;
    const y = 8;
    ctx.fillStyle = 'rgba(8,12,20,0.88)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, w, h, 10);
    ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px Arial, sans-serif';
    const score = `${HOME.short}  ${match.scoreHome} — ${match.scoreAway}  ${AWAY.short}`;
    ctx.fillText(score, VIEW_W / 2 - 8, y + h / 2);
    ctx.fillStyle = '#ffd21f';
    ctx.font = 'bold 19px Arial, sans-serif';
    ctx.fillText(match.clockText, VIEW_W / 2 + 146, y + h / 2);
    // The half label lives inside the bar, left, so it never sits on the crowd.
    ctx.fillStyle = '#9fb2cc';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(match.halfLabel, x + 12, y + h / 2);
    ctx.textAlign = 'center';
  }

  _drawHud(ctx, match) {
    // Stamina bar for the controlled player, bottom left.
    const me = match.controlled;
    const bx = 24;
    const by = VIEW_H - 34;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(8,12,20,0.75)';
    roundRect(ctx, bx - 8, by - 14, 212, 28, 7);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px Arial, sans-serif';
    ctx.fillText('SPRINT', bx, by);
    ctx.fillStyle = '#222c3d';
    ctx.fillRect(bx + 58, by - 5, 110, 10);
    ctx.fillStyle = me.stamina > 30 ? '#2ecc71' : '#e74c3c';
    ctx.fillRect(bx + 58, by - 5, 110 * (me.stamina / 100), 10);
    ctx.fillStyle = '#9fb2cc';
    ctx.font = '11px Arial, sans-serif';
    ctx.fillText('SHIFT', bx + 174, by);
    // Shot power bar, only while charging a shot.
    if (match.shotHold > 0) {
      const w = 240;
      const x = (VIEW_W - w) / 2;
      const y = VIEW_H - 52;
      ctx.fillStyle = 'rgba(8,12,20,0.8)';
      roundRect(ctx, x - 10, y - 16, w + 20, 34, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SHOT POWER', VIEW_W / 2, y - 4);
      ctx.fillStyle = '#222c3d';
      ctx.fillRect(x, y + 6, w, 9);
      ctx.fillStyle = match.shotHold > 0.45 ? '#e74c3c' : '#f1c40f';
      ctx.fillRect(x, y + 6, w * (match.shotHold / 0.6), 9);
    }
    // Controls hint, bottom right.
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '12px Arial, sans-serif';
    ctx.fillText('WASD move · X / click pass · hold SPACE shoot · SHIFT sprint · Q switch · P pause', VIEW_W - 24, VIEW_H - 20);
    ctx.textAlign = 'center';
  }

  // ---- overlays ----

  _panel(ctx, lines, accent) {
    // lines: [{ text, font, color, gap }] — a dark panel sized from the text.
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    let width = 0;
    let height = 36;
    for (const l of lines) {
      ctx.font = l.font;
      width = Math.max(width, ctx.measureText(l.text).width);
      height += l.gap;
    }
    width += 120;
    const x = (VIEW_W - width) / 2;
    const y = (VIEW_H - height) / 2 - 20;
    ctx.fillStyle = 'rgba(8,12,20,0.86)';
    roundRect(ctx, x, y, width, height, 14);
    ctx.fill();
    ctx.strokeStyle = accent || 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, width, height, 14);
    ctx.stroke();
    let cy = y + 30;
    for (const l of lines) {
      ctx.font = l.font;
      ctx.fillStyle = l.color;
      centerText(ctx, l.text, VIEW_W / 2, cy);
      cy += l.gap;
    }
  }

  _drawOverlays(ctx, match) {
    if (match.phase === 'title') {
      ctx.fillStyle = 'rgba(8,12,20,0.62)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      this._panel(ctx, [
        { text: 'HARBOR KICKOFF', font: 'bold 54px Arial, sans-serif', color: '#ffffff', gap: 66 },
        { text: 'Harbor Reds vs North Blues  ·  5-a-side  ·  2 minutes', font: 'bold 20px Arial, sans-serif', color: '#ffd21f', gap: 38 },
        { text: 'Move with WASD or arrows — pass with X or a mouse click', font: '18px Arial, sans-serif', color: '#dbe4f0', gap: 30 },
        { text: 'Hold SPACE to charge a shot, aim with the mouse, SHIFT to sprint', font: '18px Arial, sans-serif', color: '#dbe4f0', gap: 30 },
        { text: 'Pass to shape the move — sprinting drains stamina', font: '18px Arial, sans-serif', color: '#dbe4f0', gap: 40 },
        { text: 'Press ENTER to kick off', font: 'bold 22px Arial, sans-serif', color: '#2ecc71', gap: 0 },
      ]);
      return;
    }
    if (match.phase === 'paused') {
      ctx.fillStyle = 'rgba(8,12,20,0.55)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      this._panel(ctx, [
        { text: 'PAUSED', font: 'bold 44px Arial, sans-serif', color: '#ffffff', gap: 56 },
        { text: 'Press P to resume', font: '18px Arial, sans-serif', color: '#dbe4f0', gap: 0 },
      ]);
      return;
    }
    if (match.banner) {
      const b = match.banner;
      const pop = b.t < 0.18 ? 0.7 + (b.t / 0.18) * 0.3 : 1;
      ctx.save();
      ctx.translate(VIEW_W / 2, 300);
      ctx.scale(pop, pop);
      ctx.translate(-VIEW_W / 2, -300);
      this._panel(ctx, [
        { text: b.text, font: 'bold 64px Arial, sans-serif', color: b.color === '#d3382c' || b.color === '#2f6fd0' ? '#ffffff' : b.color, gap: 76 },
        { text: b.sub, font: 'bold 19px Arial, sans-serif', color: '#ffd21f', gap: 0 },
      ], b.color);
      ctx.restore();
      // The score under a goal banner, so the moment reads whole.
      if (b.text === 'GOAL!') {
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 30px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${HOME.short} ${match.scoreHome} — ${match.scoreAway} ${AWAY.short}`, VIEW_W / 2, 430);
      }
      return;
    }
    if (match.phase === 'fulltime') {
      const homeWon = match.scoreHome > match.scoreAway;
      const draw = match.scoreHome === match.scoreAway;
      const result = draw ? 'It ends level at Harbor Park' : homeWon ? 'Harbor Reds take it at Harbor Park' : 'North Blues take it at Harbor Park';
      ctx.fillStyle = 'rgba(8,12,20,0.6)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      this._panel(ctx, [
        { text: 'FULL TIME', font: 'bold 52px Arial, sans-serif', color: '#ffffff', gap: 64 },
        { text: `${HOME.short}  ${match.scoreHome} — ${match.scoreAway}  ${AWAY.short}`, font: 'bold 40px Arial, sans-serif', color: '#ffd21f', gap: 52 },
        { text: result, font: '20px Arial, sans-serif', color: '#dbe4f0', gap: 40 },
        { text: 'Press R to play again', font: 'bold 20px Arial, sans-serif', color: '#2ecc71', gap: 0 },
      ]);
    }
  }
}
