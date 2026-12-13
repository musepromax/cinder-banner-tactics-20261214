// Synthesized WebAudio sound effects — no audio files, everything is
// oscillators and filtered noise generated on the fly.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch { ctx = null; }
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.12, slide = 0, delay = 0 } = {}) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, { gain = 0.1, freq = 1200, delay = 0 } = {}) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = 0.8;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  unlock() { ensure(); },
  select() { tone(660, 0.07, { type: 'triangle', gain: 0.06 }); },
  move() { noise(0.08, { gain: 0.03, freq: 500 }); },
  denied() { tone(160, 0.14, { type: 'square', gain: 0.05, slide: -60 }); },
  swing() { noise(0.16, { gain: 0.08, freq: 2200 }); },
  bow() { tone(900, 0.18, { type: 'sawtooth', gain: 0.035, slide: -650 }); noise(0.1, { gain: 0.04, freq: 3200 }); },
  fire() { noise(0.45, { gain: 0.13, freq: 700 }); tone(140, 0.4, { type: 'sawtooth', gain: 0.05, slide: 160 }); },
  hit() { noise(0.14, { gain: 0.14, freq: 900 }); tone(110, 0.16, { type: 'triangle', gain: 0.14, slide: -50 }); },
  miss() { noise(0.2, { gain: 0.05, freq: 2800 }); },
  heal() { tone(523, 0.22, { type: 'sine', gain: 0.08 }); tone(784, 0.3, { type: 'sine', gain: 0.08, delay: 0.1 }); },
  shield() { tone(392, 0.25, { type: 'triangle', gain: 0.09 }); tone(587, 0.3, { type: 'triangle', gain: 0.07, delay: 0.08 }); },
  death() { tone(220, 0.5, { type: 'sawtooth', gain: 0.07, slide: -170 }); noise(0.4, { gain: 0.08, freq: 400 }); },
  turn() { tone(440, 0.12, { type: 'triangle', gain: 0.07 }); tone(587, 0.16, { type: 'triangle', gain: 0.07, delay: 0.09 }); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, { type: 'triangle', gain: 0.1, delay: i * 0.13 })); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, { type: 'triangle', gain: 0.09, delay: i * 0.16 })); },
};
