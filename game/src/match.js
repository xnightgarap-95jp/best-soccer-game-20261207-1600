// The match: state machine, clock, score, possession, passing, shooting,
// tackling and kickoffs. Rendering reads this; it never draws anything.
import {
  AWAY,
  BALL_R,
  CARRIER_SPEED,
  GOAL_HALF,
  HALF_SECONDS,
  HALVES,
  HOME,
  MAX_SHOT_HOLD,
  PASS_SPEED,
  PITCH,
  PITCH_CX,
  PITCH_CY,
  PLAYER_R,
  SHOT_SPEED,
  SPRINT_SPEED,
  STAMINA_TIRED,
  WALK_SPEED,
  FORMATION,
  FORMATION_ORDER,
} from './config.js';
import { Ball, Player, clamp, dist, separatePlayers } from './physics.js';
import { pickPassTarget, stepAi } from './ai.js';
import { Confetti, Crowd } from './crowd.js';

const GOAL_BANNER_SECONDS = 2.6;
const HALFTIME_SECONDS = 3.0;

export class Match {
  constructor(sounds) {
    this.sounds = sounds;
    this.ball = new Ball();
    this.home = HOME.players.map((d) => new Player('home', d));
    this.away = AWAY.players.map((d) => new Player('away', d));
    this.crowd = new Crowd();
    this.confetti = new Confetti();
    this.phase = 'title'; // title | play | goal | halftime | fulltime | paused
    this.prevPhase = 'play';
    this.scoreHome = 0;
    this.scoreAway = 0;
    this.elapsed = 0; // match seconds, 0..120
    this.phaseTime = 0; // seconds in the current phase
    this.banner = null; // { text, sub, color, t }
    this.controlled = this.home[4];
    this.shotHold = 0; // seconds the shoot key has been held
    this.scorer = null;
    this.kickoffTeam = 'home';
    this._halftimeDone = false;
    this._lastShooter = null;
    this.time = 0; // wall-clock seconds since boot, for crowd sway
    this.setupKickoff('home');
  }

  get half() {
    return this.elapsed < HALF_SECONDS ? 1 : 2;
  }

  get clockText() {
    const total = Math.min(this.elapsed, HALF_SECONDS * HALVES);
    const m = Math.floor(total / 60);
    const s = Math.floor(total % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  get halfLabel() {
    return this.phase === 'fulltime' ? 'FULL TIME' : this.half === 1 ? '1ST HALF' : '2ND HALF';
  }

  get carrier() {
    return [...this.home, ...this.away].find((p) => p.hasBall) || null;
  }

  // Put both teams in formation and the ball at the centre spot.
  setupKickoff(team) {
    this.kickoffTeam = team;
    const place = (players, attacksRight) => {
      players.forEach((p, i) => {
        const [fx, fy] = FORMATION[FORMATION_ORDER[i]];
        const x = attacksRight ? PITCH.left + fx * (PITCH.right - PITCH.left) : PITCH.right - fx * (PITCH.right - PITCH.left);
        p.x = x;
        p.y = PITCH.top + fy * (PITCH.bottom - PITCH.top);
        p.homeX = p.x;
        p.homeY = p.y;
        p.vx = 0;
        p.vy = 0;
        p.hasBall = false;
        p.aiOrder = null;
        p.stamina = Math.max(p.stamina, 60);
      });
    };
    place(this.home, true);
    place(this.away, false);
    // The kickoff taker stands on the ball.
    const taker = team === 'home' ? this.home[4] : this.away[4];
    taker.x = PITCH_CX + (team === 'home' ? -16 : 16);
    taker.y = PITCH_CY;
    taker.hasBall = true;
    this.ball.place(PITCH_CX, PITCH_CY, team);
    this.controlled = team === 'home' ? taker : this.home[3];
    this.shotHold = 0;
  }

  startMatch() {
    this.scoreHome = 0;
    this.scoreAway = 0;
    this.elapsed = 0;
    this.banner = null;
    this.scorer = null;
    this._halftimeDone = false;
    this._lastShooter = null;
    this.phase = 'play';
    this.phaseTime = 0;
    this.setupKickoff('home');
    this.sounds.whistle(1);
  }

  // ---- actions the human player triggers ----

  passBall(from, tx, ty) {
    const mates = from.team === 'home' ? this.home : this.away;
    const foes = from.team === 'home' ? this.away : this.home;
    let target = null;
    if (tx !== undefined) {
      // Mouse pass: the teammate nearest the click, if one is in range.
      let best = Infinity;
      for (const m of mates) {
        if (m === from || m.role === 'gk') continue;
        const d = dist(m.x, m.y, tx, ty);
        if (d < best && dist(from.x, from.y, m.x, m.y) < 560) {
          best = d;
          target = m;
        }
      }
    }
    if (!target) target = pickPassTarget(from, mates, foes);
    if (!target) return false;
    from.hasBall = false;
    // Lead the receiver: aim where they will be, not where they are.
    const leadX = target.x + target.vx * 0.25;
    const leadY = target.y + target.vy * 0.25;
    this.ball.strike(leadX, leadY, PASS_SPEED, 0);
    this.ball.lastTouch = from.team;
    this.sounds.pass();
    this._pendingReceiver = target;
    return true;
  }

  shootBall(from, power, aimY) {
    const goalX = from.team === 'home' ? PITCH.right : PITCH.left;
    const tired = from.tired ? 0.75 : 1;
    const speed = SHOT_SPEED * (0.45 + 0.55 * power) * tired;
    from.hasBall = false;
    this.ball.strike(goalX, aimY, speed, 40 + 90 * power);
    this.ball.lastTouch = from.team;
    this._lastShooter = from;
    this.sounds.kick(power);
    this._pendingReceiver = null;
  }

  // ---- per-frame update ----

  update(dt, input) {
    this.time += dt;
    this.crowd.step(dt);
    this.confetti.step(dt);

    if (this.phase === 'title') {
      if (input.wasPressed('enter') || input.wasClicked()) this.startMatch();
      this._idleSway(dt);
      input.endFrame();
      return;
    }
    if (this.phase === 'fulltime') {
      if (input.wasPressed('r') || input.wasPressed('enter')) this.startMatch();
      this._idleSway(dt);
      input.endFrame();
      return;
    }
    if (this.phase === 'paused') {
      if (input.wasPressed('p') || input.wasPressed('escape')) this.phase = this.prevPhase;
      input.endFrame();
      return;
    }
    if (this.phase === 'goal') {
      this.phaseTime += dt;
      if (this.banner) this.banner.t += dt;
      this.ball.step(dt);
      if (this.phaseTime >= GOAL_BANNER_SECONDS) {
        this.banner = null;
        this.setupKickoff(this._conceded || 'away');
        this.phase = 'play';
        this.phaseTime = 0;
        this.sounds.whistle(1);
      }
      input.endFrame();
      return;
    }
    if (this.phase === 'halftime') {
      this.phaseTime += dt;
      if (this.phaseTime >= HALFTIME_SECONDS) {
        this.banner = null;
        this.setupKickoff('away');
        this.phase = 'play';
        this.phaseTime = 0;
        this.sounds.whistle(1);
      }
      input.endFrame();
      return;
    }

    // Phase 'play' below.
    if (input.wasPressed('p') || input.wasPressed('escape')) {
      this.prevPhase = 'play';
      this.phase = 'paused';
      return;
    }
    this.phaseTime += dt;
    this.elapsed += dt;

    // Human input: move, sprint, pass, shoot.
    const carrier = this.carrier;
    const me = this.controlled;
    const move = input.moveVector();
    const sprinting = input.sprinting() && me.stamina > 0;
    // With the ball, a sprint is a burst past the presser; without it, a run.
    const speed = me.hasBall ? (sprinting ? 235 : CARRIER_SPEED) : me.currentSpeed(WALK_SPEED, sprinting);
    me.moveBy(move.x, move.y, speed, dt);
    me.spendStamina(sprinting && (move.x !== 0 || move.y !== 0), dt);
    if (me.hasBall) {
      if (input.wasPressed('x') || input.wasClicked()) {
        if (input.wasClicked()) this.passBall(me, input.mouse.clickX, input.mouse.clickY);
        else this.passBall(me);
      }
      // A charged shot only leaves the boot while the shooter still has the
      // ball: a pass in the same frame cancels the shot instead of firing it.
      if (me.hasBall) {
        if (input.keys.has(' ') || input.keys.has('c')) {
          this.shotHold = Math.min(this.shotHold + dt, MAX_SHOT_HOLD);
        } else if (this.shotHold > 0) {
          const aimY = clamp(input.mouse.y || PITCH_CY, PITCH_CY - GOAL_HALF + 14, PITCH_CY + GOAL_HALF - 14);
          this.shootBall(me, this.shotHold / MAX_SHOT_HOLD, aimY);
          this.shotHold = 0;
        }
      } else {
        this.shotHold = 0;
      }
      if (input.wasPressed('q')) this._cycleControl();
    } else {
      this.shotHold = 0;
      if (input.wasPressed('q')) this._cycleControl();
    }

    // AI: everyone but the controlled player.
    const ctx = { ball: this.ball, home: this.home, away: this.away, controlled: this.controlled };
    for (const p of [...this.home, ...this.away]) {
      if (p !== this.controlled) {
        stepAi(p, ctx, dt);
        p.spendStamina(!!p._sprinting, dt);
        p._sprinting = false;
      }
      // An AI carrier's order from ai.js: pass or shoot now.
      if (p.hasBall && p.aiOrder) {
        const order = p.aiOrder;
        p.aiOrder = null;
        if (order.act === 'pass' && order.target) this.passBall(p);
        else if (order.act === 'shoot') this.shootBall(p, 0.75, order.ty);
      }
    }

    // The keeper with the ball distributes it upfield after a beat.
    const keeper = [...this.home, ...this.away].find((p) => p.role === 'gk' && p.hasBall);
    if (keeper) {
      keeper._holdTime = (keeper._holdTime || 0) + dt;
      if (keeper._holdTime > 0.7) {
        keeper._holdTime = 0;
        this.passBall(keeper);
      }
    }

    this._dribbleCarrier(dt);
    this._pickupsAndTackles();
    separatePlayers([...this.home, ...this.away]);

    // Ball step: goals, goal kicks, and the clock's halves.
    const result = this.ball.step(dt);
    if (result === 'home-goal' || result === 'away-goal') this._onGoal(result);
    else if (result === 'out') this._onGoalKick();

    // Control follows the ball: the receiver of a pass, or the nearest
    // defender when the other side has it.
    this._autoSwitch();

    if (this.elapsed >= HALF_SECONDS && !this._halftimeDone && this.phase === 'play') {
      this._halftimeDone = true;
      this.phase = 'halftime';
      this.phaseTime = 0;
      this.banner = { text: 'HALF TIME', sub: `${HOME.short} ${this.scoreHome} — ${this.scoreAway} ${AWAY.short}`, color: '#f1c40f', t: 0 };
      this.sounds.whistle(2);
    } else if (this.elapsed >= HALF_SECONDS * HALVES) {
      this.phase = 'fulltime';
      this.phaseTime = 0;
      this.sounds.whistle(3);
      this.sounds.cheer();
    }
    input.endFrame();
  }

  // Keep the ball glued to the carrier's feet, just ahead of their run.
  _dribbleCarrier() {
    const c = this.carrier;
    if (!c) return;
    const moving = Math.hypot(c.vx, c.vy) > 20;
    const fx = moving ? c.vx / Math.hypot(c.vx, c.vy) : c.team === 'home' ? 1 : -1;
    const fy = moving ? c.vy / Math.hypot(c.vx, c.vy) : 0;
    this.ball.x = c.x + fx * (PLAYER_R + BALL_R - 2);
    this.ball.y = c.y + fy * (PLAYER_R + BALL_R - 2);
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.z = 0;
  }

  // A loose ball is trapped by the first player who reaches it; a defender
  // shoulder-to-shoulder with the carrier wins it outright.
  _pickupsAndTackles() {
    const all = [...this.home, ...this.away];
    const carrier = this.carrier;
    if (!carrier && this.ball.z < 26 && this.ball.speed < 430) {
      for (const p of all) {
        if (dist(p.x, p.y, this.ball.x, this.ball.y) < PLAYER_R + BALL_R + 3) {
          p.hasBall = true;
          p.protect = 0.8;
          this.ball.lastTouch = p.team;
          if (this._pendingReceiver === p) this._pendingReceiver = null;
          if (p.team === 'home') this.controlled = p;
          break;
        }
      }
      return;
    }
    if (carrier) {
      const foes = carrier.team === 'home' ? this.away : this.home;
      for (const f of foes) {
        if (f.role === 'gk' && this.ball.z > 30) continue;
        if (carrier.protect > 0) break;
        if (f.stealCooldown <= 0 && dist(f.x, f.y, carrier.x, carrier.y) < PLAYER_R * 2 - 2) {
          carrier.hasBall = false;
          f.hasBall = true;
          f.protect = 0.8;
          f.stealCooldown = 0.9;
          carrier.stealCooldown = 0.9;
          this.ball.lastTouch = f.team;
          this.sounds.kick(0.3);
          if (f.team === 'home') this.controlled = f;
          break;
        }
      }
    }
  }

  _onGoal(result) {
    const homeScored = result === 'home-goal';
    if (homeScored) this.scoreHome++;
    else this.scoreAway++;
    const team = homeScored ? 'home' : 'away';
    const scorer = this._lastShooterName(team);
    this._conceded = homeScored ? 'away' : 'home';
    this.scorer = scorer;
    this.banner = {
      text: 'GOAL!',
      sub: scorer ? `${scorer} scores for ${homeScored ? HOME.name : AWAY.name}` : `${homeScored ? HOME.name : AWAY.name} score`,
      color: homeScored ? HOME.shirt : AWAY.shirt,
      t: 0,
    };
    this.crowd.celebrate(team);
    const goalX = homeScored ? PITCH.right : PITCH.left;
    this.confetti.burst(goalX, PITCH_CY, homeScored ? HOME.shirt : AWAY.shirt);
    this.sounds.cheer();
    this.sounds.whistle(1);
    this.phase = 'goal';
    this.phaseTime = 0;
  }

  _lastShooterName(team) {
    const s = this._lastShooter;
    if (s && s.team === team) return `No. ${s.num} ${s.name}`;
    return null;
  }

  _onGoalKick() {
    // Behind the goal, not in the mouth: the defending keeper restarts.
    const wasAttacker = this.ball.lastTouch;
    const behindLeft = this.ball.x < PITCH_CX;
    const defending = behindLeft ? 'home' : 'away';
    const keepers = defending === 'home' ? this.home[0] : this.away[0];
    const gkX = behindLeft ? PITCH.left + 60 : PITCH.right - 60;
    this.ball.place(gkX, PITCH_CY, defending);
    keepers.x = gkX;
    keepers.y = PITCH_CY;
    keepers.hasBall = true;
    keepers._holdTime = 0;
    if (defending === 'home') this.controlled = keepers;
    if (wasAttacker && wasAttacker !== defending) this.sounds.ooh();
  }

  // Control: the pass receiver, else the closest home outfield player to the
  // ball when defending. A 40 px hysteresis stops flicker between two players.
  _autoSwitch() {
    if (this._pendingReceiver && this._pendingReceiver.team === 'home' && this._pendingReceiver.hasBall) {
      this.controlled = this._pendingReceiver;
      this._pendingReceiver = null;
      return;
    }
    const carrier = this.carrier;
    if (carrier && carrier.team === 'away') {
      const candidates = this.home.filter((p) => p.role !== 'gk');
      let best = this.controlled;
      let bestD = dist(this.controlled.x, this.controlled.y, this.ball.x, this.ball.y);
      for (const p of candidates) {
        const d = dist(p.x, p.y, this.ball.x, this.ball.y);
        if (d < bestD - 40) {
          bestD = d;
          best = p;
        }
      }
      this.controlled = best;
    }
  }

  _cycleControl() {
    const mates = this.home.filter((p) => p.role !== 'gk');
    const i = mates.indexOf(this.controlled);
    this.controlled = mates[(i + 1) % mates.length];
  }

  // Title and full-time screens: players hold formation, the ball sits still.
  _idleSway(dt) {
    for (const p of [...this.home, ...this.away]) {
      p.x += Math.sin(this.time * 1.2 + p.num) * 0.02;
    }
  }
}
