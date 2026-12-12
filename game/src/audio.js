// Tiny synthesized soundscape: no audio files, everything is oscillators
// and filtered noise shaped into chimes, thuds and portal whooshes.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  tone(freq, seconds, type = 'sine', volume = 0.2, slideTo = null, delay = 0) {
    if (!this.enabled || !this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + seconds);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  step() { this.tone(180 + Math.random() * 40, 0.06, 'triangle', 0.035); }
  gem() { this.tone(1180, 0.16, 'sine', 0.14); this.tone(1760, 0.22, 'sine', 0.1, null, 0.05); }
  oil() { this.tone(520, 0.18, 'triangle', 0.14, 760); }
  key() {
    [784, 988, 1319].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.16, null, i * 0.09));
  }
  unlock() {
    [392, 587, 784, 1175].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.16, null, i * 0.11));
  }
  portal() { this.tone(300, 0.45, 'sine', 0.18, 1400); this.tone(1500, 0.4, 'sine', 0.08, 400, 0.05); }
  dash() { this.tone(700, 0.22, 'sawtooth', 0.05, 180); }
  shrine() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.13, null, i * 0.08));
  }
  hurt() { this.tone(220, 0.35, 'sawtooth', 0.16, 90); }
  shieldBreak() { this.tone(1400, 0.3, 'square', 0.07, 500); }
  hint() { this.tone(880, 0.3, 'sine', 0.1, 1320); }
  win() {
    [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.55, 'triangle', 0.17, null, i * 0.13));
  }
  lose() {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.15, null, i * 0.16));
  }
  click() { this.tone(660, 0.07, 'triangle', 0.08); }
}
