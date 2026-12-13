// audio.js — synthesized sound for The Last Light on Stillwater.
// No audio files: every splash, pluck, reel click and bird is made with
// WebAudio oscillators and filtered noise. Starts on the first input
// (browser autoplay rules), M or the speaker button mutes everything.

export class LakeAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.ambientNodes = [];
  }

  ensureStarted() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(this.ctx.destination);
    this.startAmbience();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.55;
  }

  noiseBuffer(seconds) {
    const rate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, rate * seconds, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  startAmbience() {
    // Water lapping: looped noise through a slowly breathing low-pass.
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(3);
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.045;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.14;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.022;
    lfo.connect(lfoGain).connect(gain.gain);
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    lfo.start();
    this.ambientNodes.push(src, lfo);
  }

  tone(freq, { type = 'sine', dur = 0.25, gain = 0.16, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noiseBurst({ dur = 0.3, gain = 0.2, freq = 900, q = 0.8, delay = 0, sweepTo = null }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(dur + 0.1);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, t0);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.1);
  }

  castWhoosh(power) {
    this.noiseBurst({ dur: 0.45, gain: 0.1 + power * 0.12, freq: 500, sweepTo: 1800, q: 1.6 });
  }

  splash(big = false) {
    this.noiseBurst({ dur: big ? 0.55 : 0.3, gain: big ? 0.32 : 0.18, freq: 1100, sweepTo: 380, q: 0.6 });
    if (big) this.noiseBurst({ dur: 0.4, gain: 0.16, freq: 2400, sweepTo: 900, delay: 0.06 });
  }

  nibble() {
    this.tone(660, { type: 'sine', dur: 0.09, gain: 0.05, slideTo: 520 });
  }

  biteAlert() {
    this.tone(1175, { type: 'triangle', dur: 0.16, gain: 0.2 });
    this.tone(1568, { type: 'triangle', dur: 0.22, gain: 0.18, delay: 0.09 });
    this.splash(false);
  }

  hookSet() {
    this.tone(320, { type: 'triangle', dur: 0.18, gain: 0.2, slideTo: 640 });
    this.splash(true);
  }

  reelClick() {
    this.noiseBurst({ dur: 0.035, gain: 0.05, freq: 3200, q: 4 });
  }

  surgeWarning() {
    this.tone(196, { type: 'sawtooth', dur: 0.3, gain: 0.07, slideTo: 262 });
  }

  lineSnap() {
    this.noiseBurst({ dur: 0.12, gain: 0.3, freq: 4200, q: 2 });
    this.tone(880, { type: 'sine', dur: 0.4, gain: 0.12, slideTo: 220, delay: 0.03 });
  }

  catchFanfare(rarity) {
    const base = [523, 659, 784, 1047];
    const notes = rarity >= 3 ? [...base, 1319, 1568] : base;
    notes.forEach((f, i) => {
      this.tone(f, { type: 'triangle', dur: 0.42, gain: 0.16, delay: i * 0.11 });
      this.tone(f * 2, { type: 'sine', dur: 0.3, gain: 0.05, delay: i * 0.11 });
    });
    this.splash(true);
  }

  coinClink() {
    this.tone(2093, { type: 'square', dur: 0.09, gain: 0.05 });
    this.tone(2637, { type: 'square', dur: 0.14, gain: 0.045, delay: 0.06 });
  }

  uiClick() {
    this.tone(740, { type: 'sine', dur: 0.07, gain: 0.07 });
  }

  birdChirp() {
    const base = 2400 + Math.random() * 900;
    this.tone(base, { dur: 0.12, gain: 0.035, slideTo: base * 1.35 });
    this.tone(base * 1.2, { dur: 0.1, gain: 0.03, slideTo: base * 0.9, delay: 0.16 });
  }

  dayEndChime() {
    [392, 494, 587, 784].forEach((f, i) =>
      this.tone(f, { type: 'sine', dur: 0.9, gain: 0.11, delay: i * 0.22 }));
  }
}
