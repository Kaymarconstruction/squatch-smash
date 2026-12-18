// Procedural WebAudio retro SFX + toggleable synth bassline. No audio files.
let ctx = null, master = null, musicGain = null, noiseBuf = null;
const state = { muted: false, music: true };

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return true; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = state.muted ? 0 : 0.5; master.connect(ctx.destination);
  musicGain = ctx.createGain(); musicGain.gain.value = state.music ? 0.22 : 0; musicGain.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.0, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return true;
}

function tone({ type = 'square', f0 = 440, f1 = null, t = 0.1, vol = 0.3, delay = 0, dest = null }) {
  if (!ensure()) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  const s = ctx.currentTime + delay;
  o.type = type;
  o.frequency.setValueAtTime(f0, s);
  if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), s + t);
  g.gain.setValueAtTime(0.0001, s);
  g.gain.exponentialRampToValueAtTime(vol, s + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, s + t);
  o.connect(g); g.connect(dest || master);
  o.start(s); o.stop(s + t + 0.02);
}
function noise({ t = 0.2, vol = 0.3, f0 = 1200, f1 = 200, type = 'lowpass', delay = 0 }) {
  if (!ensure()) return;
  const n = ctx.createBufferSource(); n.buffer = noiseBuf;
  const flt = ctx.createBiquadFilter(); flt.type = type;
  const s = ctx.currentTime + delay;
  flt.frequency.setValueAtTime(f0, s); flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), s + t);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(0.0001, s + t);
  n.connect(flt); flt.connect(g); g.connect(master);
  n.start(s); n.stop(s + t + 0.02);
}

export const Sfx = {
  init: ensure,
  get muted() { return state.muted; },
  get music() { return state.music; },
  setMuted(m) { state.muted = m; if (master) master.gain.value = m ? 0 : 0.5; },
  setMusic(on) { state.music = on; if (musicGain) musicGain.gain.setTargetAtTime(on ? 0.22 : 0, ctx.currentTime, 0.05); if (on) Music.start(); },
  menu() { tone({ f0: 660, f1: 990, t: 0.08, vol: 0.2 }); },
  start() { [330, 440, 554, 660].forEach((f, i) => tone({ f0: f, t: 0.1, vol: 0.22, delay: i * 0.07 })); },
  windup() { tone({ type: 'triangle', f0: 120, f1: 220, t: 0.1, vol: 0.2 }); },
  smash() { noise({ t: 0.16, vol: 0.45, f0: 3000, f1: 300 }); tone({ type: 'square', f0: 160, f1: 50, t: 0.14, vol: 0.3 }); },
  crack() { noise({ t: 0.07, vol: 0.3, f0: 5000, f1: 1500, type: 'highpass' }); tone({ f0: 900, f1: 500, t: 0.05, vol: 0.12 }); },
  crumble() { noise({ t: 0.3, vol: 0.4, f0: 1800, f1: 120 }); tone({ type: 'triangle', f0: 90, f1: 40, t: 0.3, vol: 0.3 }); },
  collapse() { noise({ t: 1.4, vol: 0.6, f0: 1400, f1: 60 }); tone({ type: 'sawtooth', f0: 110, f1: 28, t: 1.3, vol: 0.35 }); },
  roar() { tone({ type: 'sawtooth', f0: 90, f1: 240, t: 0.25, vol: 0.35 }); tone({ type: 'sawtooth', f0: 200, f1: 70, t: 0.55, vol: 0.3, delay: 0.2 }); noise({ t: 0.6, vol: 0.25, f0: 800, f1: 150, delay: 0.1 }); },
  jump() { tone({ f0: 260, f1: 620, t: 0.12, vol: 0.18 }); },
  land() { noise({ t: 0.08, vol: 0.2, f0: 600, f1: 100 }); },
  climb() { tone({ type: 'triangle', f0: 180, f1: 150, t: 0.04, vol: 0.08 }); },
  hurt() { tone({ type: 'square', f0: 400, f1: 90, t: 0.3, vol: 0.3 }); noise({ t: 0.15, vol: 0.2, f0: 2000, f1: 400 }); },
  enemyDown() { tone({ f0: 800, f1: 200, t: 0.18, vol: 0.22 }); noise({ t: 0.2, vol: 0.25, f0: 2500, f1: 300 }); },
  zap() { tone({ type: 'sawtooth', f0: 1400, f1: 300, t: 0.12, vol: 0.15 }); },
  pickup() { [523, 659, 784, 1046].forEach((f, i) => tone({ f0: f, t: 0.08, vol: 0.2, delay: i * 0.05 })); },
  repair() { tone({ type: 'triangle', f0: 700, t: 0.05, vol: 0.12 }); tone({ type: 'triangle', f0: 900, t: 0.05, vol: 0.12, delay: 0.07 }); },
  drop() { tone({ type: 'sine', f0: 1200, f1: 400, t: 0.3, vol: 0.08 }); },
  oneUp() { [392, 523, 659, 784, 1046].forEach((f, i) => tone({ f0: f, t: 0.09, vol: 0.2, delay: i * 0.06 })); },
  levelClear() { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone({ f0: f, type: 'square', t: 0.14, vol: 0.22, delay: i * 0.11 })); },
  gameOver() { [330, 311, 294, 220].forEach((f, i) => tone({ f0: f, type: 'triangle', t: 0.3, vol: 0.28, delay: i * 0.25 })); },
  boss() { [110, 104, 110, 98].forEach((f, i) => tone({ f0: f, type: 'sawtooth', t: 0.25, vol: 0.3, delay: i * 0.22 })); },
};

// ---- bassline sequencer ----
const N = { A1: 55, C2: 65.41, D2: 73.42, E2: 82.41, G1: 49, F1: 43.65, A2: 110, G2: 98, E1: 41.2 };
const PATTERNS = [
  ['A1','A1','A2','A1','C2','A1','D2','E2', 'A1','A1','A2','A1','G1','G1','E2','D2'],
  ['E1','E1','E2','E1','G1','E1','A1','G1', 'E1','E1','E2','E1','D2','C2','A1','G1'],
  ['D2','D2','A1','D2','F1','F1','C2','F1', 'G1','G1','D2','G1','A1','G1','E2','A2'],
  ['C2','C2','G1','C2','A1','A1','E2','A1', 'F1','F1','C2','F1','G1','G2','E2','D2'],
  ['A1',null,'A1','A2','F1',null,'F1','C2', 'G1',null,'G1','D2','E2','D2','C2','G1'],
];
export const Music = {
  on: false, step: 0, nextT: 0, timer: null, level: 0, tempo: 132, intensity: 1,
  start() {
    if (!ensure()) return;
    if (this.timer) return;
    this.on = true; this.nextT = ctx.currentTime + 0.05;
    this.timer = setInterval(() => this.tick(), 25);
  },
  stop() { this.on = false; if (this.timer) { clearInterval(this.timer); this.timer = null; } },
  setLevel(n) { this.level = (n - 1) % PATTERNS.length; this.tempo = 126 + n * 6; },
  tick() {
    if (!this.on || !ctx) return;
    const stepDur = 60 / this.tempo / 2;
    while (this.nextT < ctx.currentTime + 0.12) {
      const pat = PATTERNS[this.level];
      const note = pat[this.step % pat.length];
      const t = Math.max(0, this.nextT - ctx.currentTime);
      if (note) {
        tone({ type: 'sawtooth', f0: N[note], t: stepDur * 0.85, vol: 0.35, delay: t, dest: musicGain });
        tone({ type: 'square', f0: N[note] * 2, t: stepDur * 0.5, vol: 0.08, delay: t, dest: musicGain });
      }
      if (this.step % 4 === 0) { // kick
        const o = ctx.createOscillator(), g = ctx.createGain(); const s = ctx.currentTime + t;
        o.frequency.setValueAtTime(140, s); o.frequency.exponentialRampToValueAtTime(40, s + 0.12);
        g.gain.setValueAtTime(0.6, s); g.gain.exponentialRampToValueAtTime(0.001, s + 0.14);
        o.connect(g); g.connect(musicGain); o.start(s); o.stop(s + 0.16);
      }
      if (this.step % 4 === 2) noise({ t: 0.05, vol: 0.06, f0: 7000, f1: 5000, type: 'highpass', delay: t });
      if (this.level >= 4 && this.step % 8 === 6) tone({ type: 'square', f0: 220, f1: 180, t: 0.1, vol: 0.08, delay: t, dest: musicGain });
      this.step++; this.nextT += stepDur;
    }
  },
};
