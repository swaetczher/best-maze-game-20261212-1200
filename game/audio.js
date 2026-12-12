// audio.js — every sound is synthesized with WebAudio oscillators.
// No audio files, no network: steps, coins, doors, the wisp, win and lose.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastStepAt = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return false;
    this.ctx = new Ctor();
    return true;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, seconds, type, gain, slideTo, delay) {
    if (this.muted || !this.ensure()) return;
    const start = this.ctx.currentTime + (delay || 0);
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    amp.gain.setValueAtTime(gain || 0.08, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(amp);
    amp.connect(this.ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  step(sprinting) {
    const now = performance.now();
    if (now - this.lastStepAt < 70) return;
    this.lastStepAt = now;
    this.tone(sprinting ? 240 : 190, 0.05, 'triangle', 0.025, 140);
  }

  bump() {
    this.tone(95, 0.09, 'sine', 0.06, 70);
  }

  deadEndWarning() {
    this.tone(130, 0.16, 'sine', 0.035, 110);
  }

  coin() {
    this.tone(1320, 0.09, 'sine', 0.07);
    this.tone(1760, 0.14, 'sine', 0.07, null, 0.07);
  }

  keyPickup() {
    this.tone(880, 0.1, 'triangle', 0.08);
    this.tone(1174, 0.16, 'triangle', 0.08, null, 0.09);
  }

  doorOpen() {
    this.tone(220, 0.28, 'sawtooth', 0.035, 440);
    this.tone(660, 0.18, 'triangle', 0.06, null, 0.2);
  }

  doorLocked() {
    this.tone(160, 0.12, 'square', 0.04, 120);
    this.tone(160, 0.12, 'square', 0.04, 120, 0.14);
  }

  compass() {
    this.tone(1568, 0.22, 'sine', 0.06);
    this.tone(2093, 0.3, 'sine', 0.045, null, 0.1);
  }

  wispCatch() {
    this.tone(520, 0.4, 'sawtooth', 0.05, 130);
  }

  win() {
    const notes = [523, 659, 784, 1046, 1318];
    notes.forEach((freq, i) => this.tone(freq, 0.32, 'triangle', 0.09, null, i * 0.11));
  }

  lose() {
    const notes = [392, 330, 262, 196];
    notes.forEach((freq, i) => this.tone(freq, 0.34, 'sine', 0.08, null, i * 0.16));
  }

  click() {
    this.tone(740, 0.06, 'triangle', 0.05);
  }
}
