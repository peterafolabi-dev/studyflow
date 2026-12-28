// All sound is made in the browser: engine, siren, horn, bumps, footsteps and a small Afrobeat radio.
let A = null, out, eng, sir, noiseB, radio = null; export let muted = false;
export function start() {
  if (A) { A.resume(); return; } const X = window.AudioContext || window.webkitAudioContext; if (!X) return; A = new X(); out = A.createGain(); out.gain.value = muted ? 0 : .8; const c = A.createDynamicsCompressor(); out.connect(c); c.connect(A.destination);
  noiseB = A.createBuffer(1, A.sampleRate, A.sampleRate); const d = noiseB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const g = A.createGain(), f = A.createBiquadFilter(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 300; const o = ['sawtooth', 'square', 'sine'].map((t, i) => { const k = A.createOscillator(); k.type = t; k.frequency.value = 40; const v = A.createGain(); v.gain.value = [.5, .22, .7][i]; k.connect(v); v.connect(f); k.start(); return k; }); f.connect(g); g.connect(out); eng = { g, f, o };
  const sg = A.createGain(); sg.gain.value = 0; const so = A.createOscillator(); so.type = 'square'; const sf = A.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 1100; so.connect(sf); sf.connect(sg); sg.connect(out); so.start(); sir = { g: sg, o: so };
  const n = A.createBufferSource(); n.buffer = noiseB; n.loop = true; const nf = A.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 260; const ng = A.createGain(); ng.gain.value = .035; n.connect(nf); nf.connect(ng); ng.connect(out); n.start();
}
export function mute(m) { muted = m; if (A) out.gain.setTargetAtTime(m ? 0 : .8, A.currentTime, .05); }
export function pause(p) { if (A) p ? A.suspend() : A.resume(); }
export function engine(on, sp, thr, small) { if (!A) return; const t = A.currentTime; eng.g.gain.setTargetAtTime(on ? .07 + thr * .07 : 0, t, .08); if (!on) return; const gear = sp < 9 ? sp / 9 : sp < 18 ? .45 + (sp - 9) / 18 : sp < 30 ? .5 + (sp - 18) / 26 : .6 + (sp - 30) / 60, f = (small ? 62 : 38) + gear * (small ? 130 : 92) + thr * 8; eng.o[0].frequency.setTargetAtTime(f, t, .06); eng.o[1].frequency.setTargetAtTime(f * .5, t, .06); eng.o[2].frequency.setTargetAtTime(f * 1.01, t, .06); eng.f.frequency.setTargetAtTime(240 + thr * 700 + sp * 14, t, .08); }
export function siren(v) { if (!A) return; const t = A.currentTime; sir.g.gain.setTargetAtTime(v * .16, t, .1); if (v > 0) sir.o.frequency.setTargetAtTime(760 + 420 * Math.abs(((t * .9) % 2) - 1), t, .03); }
let rn; export function rain(v) { if (!A) return; if (!rn) { const s = A.createBufferSource(); s.buffer = noiseB; s.loop = true; const f = A.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1400; rn = A.createGain(); rn.gain.value = 0; s.connect(f); f.connect(rn); rn.connect(out); s.start(); } rn.gain.setTargetAtTime(v * .11, A.currentTime, .6); }
export const thunder = () => burst(2.6, 220, 'lowpass', .7, .6, 40);
const burst = (dur, f, type, vol, q = 1, f2) => { if (!A) return; const t = A.currentTime, s = A.createBufferSource(); s.buffer = noiseB; s.loop = true; const b = A.createBiquadFilter(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + dur); const g = A.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + dur); };
const tone = (f, dur, type, vol, at = 0, f2, dst) => { if (!A) return; const t = A.currentTime + at, o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(dst || out); o.start(t); o.stop(t + dur + .02); };
export const crash = k => { burst(.35 + k * .3, 900, 'lowpass', Math.min(.9, .25 + k * .5), 1, 120); burst(.18, 3200, 'bandpass', .22 * k, 2); };
export const skid = () => burst(.16, 1500, 'bandpass', .09, 5, 1100);
export const step = r => burst(.06, r ? 420 : 300, 'lowpass', r ? .16 : .09);
export const horn = k => { const f = k === 'okada' || k === 'keke' ? [520, 620] : [370, 440]; f.forEach(x => tone(x, .34, 'square', .07)); };
export const door = () => { burst(.09, 500, 'lowpass', .5); tone(90, .1, 'sine', .4); };
export const ding = () => { tone(880, .12, 'triangle', .22); tone(1320, .22, 'triangle', .22, .09); };
export const win = () => [523, 659, 784, 1046].forEach((f, i) => tone(f, .3, 'triangle', .25, i * .11));
export const lose = () => [392, 330, 262, 196].forEach((f, i) => tone(f, .35, 'sawtooth', .12, i * .16));
export const star = () => { tone(300, .18, 'square', .1, 0, 700); };
/* Afrobeat loop, 104 bpm: log drum, kick, shaker, rim and two guitar chords, made fresh each bar */
export function toggleRadio() {
  if (!A) return false; if (radio) { clearInterval(radio.t); radio.g.gain.setTargetAtTime(0, A.currentTime, .1); radio = null; return false; }
  const g = A.createGain(); g.gain.value = .55; g.connect(out); let next = A.currentTime + .1, n = 0; const S = 60 / 104 / 4, bass = [55, 0, 0, 65.4, 0, 0, 73.4, 0, 0, 0, 82.4, 0, 73.4, 0, 65.4, 0], ch = [[440, 523, 659], [392, 494, 587], [349, 440, 523], [392, 494, 659]];
  const tick = () => { while (next < A.currentTime + .3) { const s = n % 16, bar = Math.floor(n / 16), at = next - A.currentTime; if (s === 0 || s === 6 || s === 10) tone(120, .18, 'sine', .55, at, 42, g); if (bass[s]) tone(bass[s] * (bar % 4 === 3 ? 1.12 : 1), .26, 'triangle', .42, at, bass[s] * .97, g); if (s === 4 || s === 12) tone(1700, .04, 'square', .1, at, 900, g); tone(6200 + (s % 2) * 900, .03, 'square', s % 4 === 2 ? .035 : .018, at, null, g); if ([0, 3, 6, 11, 14].includes(s)) ch[bar % 4].forEach(f => tone(f, .16, 'triangle', .06, at, null, g)); if (bar % 4 > 1 && [2, 5, 8, 9, 13].includes(s)) tone(ch[bar % 4][(s + bar) % 3] * 2, .12, 'sine', .07, at, null, g); next += S; n++; } };
  tick(); radio = { g, t: setInterval(tick, 120) }; return true;
}
