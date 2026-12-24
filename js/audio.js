/* Synthesised sounds: no audio files to download. */
window.HH = window.HH || {};
HH.audio = (() => {
'use strict';
let ctx = null, sound = true, ambient = true, hum = null, riding = false, birdTimer = 0;
function init() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; } }
  if (ctx.state === 'suspended') ctx.resume();
}
function tone(freq, dur, type = 'sine', vol = 0.12, delay = 0, endFreq) {
  if (!sound || !ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur);
}
// Low rumble of town traffic, made from filtered noise
function makeHum() {
  const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
  const g = ctx.createGain(); g.gain.value = 0;
  src.connect(f).connect(g).connect(ctx.destination); src.start();
  return g;
}
return {
  init, tone,
  setSound(v) { sound = v; },
  setAmbient(v) { ambient = v; },
  update(dt, isRiding) {
    riding = isRiding;
    if (!ctx) return;
    const on = sound && ambient && riding && !document.hidden;
    if (on && !hum) hum = makeHum();
    if (hum) hum.gain.setTargetAtTime(on ? 0.09 : 0, ctx.currentTime, 0.4);
    if (on && (birdTimer -= dt) <= 0) {
      birdTimer = 2.5 + Math.random() * 5;
      const f = 2400 + Math.random() * 1200;
      for (let i = 0; i < 3; i++) tone(f, 0.08, 'sine', 0.025, i * 0.11, f * 1.35);
    }
  },
  bell() { [0, 0.16].forEach(d => { tone(1960, 0.5, 'sine', 0.1, d); tone(2630, 0.4, 'sine', 0.06, d); }); },
  chime() { [660, 880, 1320].forEach((f, i) => tone(f, 0.25, 'triangle', 0.14, i * 0.09)); },
  thud() { tone(110, 0.3, 'square', 0.12); tone(420, 0.35, 'sawtooth', 0.07, 0.05); },
  horn() { tone(380, 0.18, 'square', 0.05); tone(300, 0.22, 'square', 0.05, 0.2); },
  fanfare() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.14, i * 0.14)); }
};
})();
