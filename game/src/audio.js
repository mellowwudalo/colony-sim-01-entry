// Sound: tiny synthesised blips through WebAudio, no audio files.
// Everything is optional — the game plays fine with sound off — and the
// AudioContext is created on the first user gesture, never before.

let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function ensureCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

function blip(freq, dur, type = 'sine', gain = 0.08, when = 0) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t = ac.currentTime + when;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g);
  g.connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function playClick() {
  blip(660, 0.06, 'triangle', 0.05);
}

export function playPlace() {
  blip(220, 0.12, 'triangle', 0.09);
  blip(330, 0.14, 'triangle', 0.07, 0.07);
}

export function playBuildDone() {
  blip(392, 0.1, 'triangle', 0.07);
  blip(523, 0.12, 'triangle', 0.07, 0.09);
  blip(659, 0.18, 'triangle', 0.07, 0.18);
}

export function playNewDay() {
  blip(523, 0.09, 'sine', 0.05);
  blip(784, 0.14, 'sine', 0.04, 0.08);
}

export function playBad() {
  blip(180, 0.16, 'sawtooth', 0.05);
}
