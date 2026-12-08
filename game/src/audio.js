// All sound is synthesised with WebAudio — no audio files, no network.
// A short thump for kicks, a two-tone whistle, and filtered noise for the
// crowd. Everything is guarded: if audio is unavailable the game stays silent.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  // Create the context on the first user gesture, as browsers require.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
    } catch {
      this.ctx = null;
    }
  }

  _tone(freq, dur, type, gain, when = 0) {
    if (!this.ctx || !this.enabled) return;
    try {
      const t0 = this.ctx.currentTime + when;
      const osc = this.ctx.createOscillator();
      const amp = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      amp.gain.setValueAtTime(gain, t0);
      amp.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(amp).connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // Sound is garnish; a failure here must never break the match.
    }
  }

  _noise(dur, gain, lowFreq) {
    if (!this.ctx || !this.enabled) return;
    try {
      const t0 = this.ctx.currentTime;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowFreq;
      const amp = this.ctx.createGain();
      amp.gain.setValueAtTime(gain, t0);
      amp.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filter).connect(amp).connect(this.ctx.destination);
      src.start(t0);
    } catch {
      // See _tone.
    }
  }

  // Boot thump when a foot meets the ball.
  kick(power = 0.5) {
    this._tone(150 + 90 * power, 0.09, 'sine', 0.25 + 0.3 * power);
    this._noise(0.05, 0.12, 900);
  }

  // A pass is a softer kick.
  pass() {
    this._tone(220, 0.06, 'sine', 0.18);
  }

  // Two blasts: kickoff, half time, full time.
  whistle(times = 2) {
    for (let i = 0; i < times; i++) {
      this._tone(2350, 0.16, 'square', 0.06, i * 0.22);
      this._tone(2450, 0.16, 'square', 0.04, i * 0.22);
    }
  }

  // The crowd rises when the ball crosses the line.
  cheer() {
    this._noise(1.6, 0.5, 1400);
    this._noise(1.1, 0.3, 2400);
  }

  // A short gasp when a shot rattles the woodwork or flies wide.
  ooh() {
    this._noise(0.5, 0.2, 1000);
  }
}
