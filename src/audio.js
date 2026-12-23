// Tiny procedural sound engine (WebAudio). No audio files.
export class Sfx {
  constructor() { this.on = true; this.vol = 0.5; this.last = {}; }
  ctx() { if (!this.ac) { try { this.ac = new (window.AudioContext || window.webkitAudioContext)(); this.master = this.ac.createGain(); this.master.gain.value = this.vol; this.master.connect(this.ac.destination); } catch { this.on = false; } } if (this.ac && this.ac.state === 'suspended') this.ac.resume().catch(() => {}); return this.ac; }
  setVol(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  tone(freq, dur, type = 'sine', gain = 0.2, slide = 0, delay = 0) {
    if (!this.on) return; const ac = this.ctx(); if (!ac) return;
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, gain = 0.2, freq = 1200, q = 1) {
    if (!this.on) return; const ac = this.ctx(); if (!ac) return;
    const n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain;
    s.connect(f).connect(g).connect(this.master); s.start();
  }
  // rate-limit by key so a creep wave does not become a wall of noise
  play(name, vol = 1) {
    if (!this.on || vol <= 0.02) return; const now = performance.now(), gap = { hit: 60, shot: 70, cast: 40 }[name] || 0;
    if (gap && now - (this.last[name] || 0) < gap) return; this.last[name] = now;
    switch (name) {
      case 'hit': this.noise(0.08, 0.16 * vol, 900 + Math.random() * 900, 1.5); break;
      case 'shot': this.tone(700 + Math.random() * 200, 0.09, 'triangle', 0.06 * vol, -400); break;
      case 'cast': this.tone(420, 0.28, 'sawtooth', 0.07 * vol, 500); this.noise(0.25, 0.08 * vol, 2400, 0.7); break;
      case 'boom': this.noise(0.5, 0.35 * vol, 220, 0.6); this.tone(90, 0.45, 'sine', 0.3 * vol, -50); break;
      case 'gold': this.tone(1320, 0.08, 'square', 0.05 * vol); this.tone(1760, 0.14, 'square', 0.05 * vol, 0, 0.07); break;
      case 'level': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.1 * vol, 0, i * 0.09)); break;
      case 'kill': this.tone(196, 0.5, 'sawtooth', 0.12 * vol, -80); this.tone(294, 0.5, 'sawtooth', 0.08 * vol, -100, 0.05); break;
      case 'death': this.tone(220, 0.9, 'sawtooth', 0.14 * vol, -160); break;
      case 'ui': this.tone(880, 0.05, 'square', 0.04 * vol); break;
      case 'error': this.tone(160, 0.14, 'square', 0.07 * vol); break;
      case 'buy': this.tone(988, 0.07, 'triangle', 0.09 * vol); this.tone(1319, 0.12, 'triangle', 0.09 * vol, 0, 0.06); break;
      case 'tower': this.noise(0.9, 0.4 * vol, 160, 0.5); this.tone(70, 0.8, 'sine', 0.35 * vol, -30); break;
      case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.12, 0, i * 0.14)); break;
      case 'lose': [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.6, 'sawtooth', 0.09, 0, i * 0.2)); break;
    }
  }
}
