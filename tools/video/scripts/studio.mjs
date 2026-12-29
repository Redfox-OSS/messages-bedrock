// A small studio in code: instruments, effects and a mixer. No samples and no downloads, so there is nothing to license.
// Everything takes a start time in seconds. createStudio() also maps film times onto the short cut.
import {spawnSync} from 'node:child_process'; import {mkdirSync, rmSync, writeFileSync} from 'node:fs'; import {dirname} from 'node:path';
export function createStudio({duration, bpm, segments = null}) {
const SR = 48000, DURATION = duration, N = Math.ceil(SR * DURATION), BEAT = 60 / bpm;
let seed = 0x51f15e; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
const midi = (m) => 440 * 2 ** ((m - 69) / 12), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (t, a, b) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
// Music and effects are kept on separate buses, so check.mjs can tell whether an effect can be heard over the music.
const bus = () => ({L: new Float32Array(N), R: new Float32Array(N), revL: new Float32Array(N), revR: new Float32Array(N)});
const buses = {music: bus(), fx: bus()}, duck = new Float32Array(N).fill(1); let L, R, revL, revR;
const to = (name) => { ({L, R, revL, revR} = buses[name]); }; to('music');

// ── Tiny DSP kit ──
/** polyBLEP sawtooth, band-limited enough for pads and bass. */
function saw(phase, dt) {
  let v = 2 * phase - 1;
  if (phase < dt) { const t = phase / dt; v -= t + t - t * t - 1; }
  else if (phase > 1 - dt) { const t = (phase - 1) / dt; v -= t * t + t + t + 1; }
  return v;
}
/** State-variable low-pass, per voice. */
function makeLP() {
  let low = 0, band = 0;
  return (x, cutoff, q = 0.7) => {
    const f = 2 * Math.sin((Math.PI * Math.min(cutoff, SR / 6)) / SR);
    low += f * band;
    const high = x - low - (1 / q) * band;
    band += f * high;
    return low;
  };
}
function makeHP() {
  let low = 0, band = 0;
  return (x, cutoff, q = 0.7) => {
    const f = 2 * Math.sin((Math.PI * Math.min(cutoff, SR / 6)) / SR);
    low += f * band;
    const high = x - low - (1 / q) * band;
    band += f * high;
    return high;
  };
}
const add = (i, l, r, send = 0) => {
  if (i < 0 || i >= N) return;
  L[i] += l; R[i] += r;
  if (send) { revL[i] += l * send; revR[i] += r * send; }
};

// ── Instruments ──

/** A soft supersaw pad: three detuned voices per note, slow attack, filter that opens with `bright`. */
function pad(notes, start, len, gain, bright = 1, send = 0.55) {
  const s0 = Math.floor(start * SR), n = Math.floor((len + 1.2) * SR);
  notes.forEach((m, k) => {
    const voices = [-0.09, 0, 0.1].map((det, v) => ({f: midi(m + det), ph: (k * 0.31 + v * 0.17) % 1, lp: makeLP(), pan: (v - 1) * 0.5 + (k % 2 ? 0.15 : -0.15)}));
    for (let j = 0; j < n; j++) {
      const t = j / SR;
      const env = smooth(t, 0, 0.6) * (t > len ? Math.exp(-(t - len) * 4) : 1);
      if (env < 1e-4 && t > len) break;
      let l = 0, r = 0;
      for (const vo of voices) {
        const dt = vo.f / SR;
        vo.ph = (vo.ph + dt) % 1;
        const x = vo.lp(saw(vo.ph, dt), 800 + 2400 * bright + 300 * Math.sin(t * 0.7 + k), 0.8);
        l += x * (0.5 - vo.pan * 0.5); r += x * (0.5 + vo.pan * 0.5);
      }
      const g = (gain * env) / voices.length / notes.length * 2.2;
      add(s0 + j, l * g, r * g, send);
    }
  });
}

/** Round sub bass with a little bite, plucked on eighths. */
function bass(m, start, len, gain) {
  const s0 = Math.floor(start * SR), n = Math.floor((len + 0.05) * SR);
  const f = midi(m), lp = makeLP();
  let ph = 0;
  for (let j = 0; j < n; j++) {
    const t = j / SR;
    const env = smooth(t, 0, 0.006) * Math.exp(-t * 2.2) * (1 - smooth(t, len - 0.03, len + 0.05));
    ph = (ph + f / SR) % 1;
    const x = Math.sin(2 * Math.PI * ph) * 0.7 + lp(saw(ph, f / SR), 420 + 1400 * Math.exp(-t * 12), 1.1) * 0.7;
    const v = Math.tanh(x * 1.4) * gain * env;
    add(s0 + j, v, v);
  }
}

function kick(start, gain) {
  const s0 = Math.floor(start * SR), n = Math.floor(0.5 * SR);
  let ph = 0;
  for (let j = 0; j < n; j++) {
    const t = j / SR;
    const f = 44 + 120 * Math.exp(-t * 38);
    ph += f / SR;
    const v = (Math.sin(2 * Math.PI * ph) * Math.exp(-t * 7.5) + (t < 0.004 ? rnd() * 0.25 * (1 - t / 0.004) : 0)) * gain;
    add(s0 + j, v, v);
  }
  // Duck the pad and bass under each kick, a gentle pump.
  const dn = Math.floor(0.42 * SR);
  for (let j = 0; j < dn && s0 + j < N; j++) {
    const t = j / SR;
    duck[s0 + j] = Math.min(duck[s0 + j], 1 - 0.42 * Math.exp(-t * 9) * smooth(t, 0, 0.004) - 0.42 * (t < 0.004 ? 1 - t / 0.004 : 0));
  }
}

function hat(start, gain, open = false) {
  const s0 = Math.floor(start * SR), n = Math.floor((open ? 0.32 : 0.07) * SR);
  const hp = makeHP();
  const pan = open ? 0.25 : -0.2;
  for (let j = 0; j < n; j++) {
    const t = j / SR;
    const v = hp(rnd(), 8000, 0.9) * Math.exp(-t * (open ? 11 : 60)) * gain;
    add(s0 + j, v * (1 - pan), v * (1 + pan), 0.08);
  }
}

/** A soft clap: three quick noise bursts and a tail, band-passed. */
function clap(start, gain) {
  const s0 = Math.floor(start * SR), n = Math.floor(0.35 * SR);
  const hp = makeHP(), lp = makeLP();
  for (let j = 0; j < n; j++) {
    const t = j / SR;
    const bursts = [0, 0.011, 0.023].reduce((a, o) => a + (t >= o ? Math.exp(-(t - o) * 180) : 0), 0);
    const env = bursts * 0.7 + Math.exp(-t * 16) * 0.5;
    const v = lp(hp(rnd(), 900), 3200) * env * gain;
    add(s0 + j, v, v, 0.35);
  }
}

/** Glassy pluck for the arps: triangle plus a fifth partial, quick filter decay. */
function pluck(m, start, gain, pan = 0, send = 0.4) {
  const s0 = Math.floor(start * SR), n = Math.floor(0.9 * SR);
  const f = midi(m), lp = makeLP();
  let ph = 0;
  for (let j = 0; j < n; j++) {
    const t = j / SR;
    ph = (ph + f / SR) % 1;
    const tri = 1 - 4 * Math.abs(ph - 0.5);
    const x = lp(tri + 0.3 * Math.sin(2 * Math.PI * ph * 3), 900 + 4200 * Math.exp(-t * 18));
    const v = x * Math.exp(-t * 6) * smooth(t, 0, 0.002) * gain;
    add(s0 + j, v * (1 - pan), v * (1 + pan), send);
  }
}

/** Bell: two inharmonic sines, long ring. For the top line and the end card shimmer. */
function bell(m, start, gain, pan = 0, decay = 2.2) {
  const s0 = Math.floor(start * SR), n = Math.floor(decay * 2.2 * SR);
  const f = midi(m);
  for (let j = 0; j < n; j++) {
    const t = j / SR;
    const x = Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(2 * Math.PI * f * 2.76 * t) * Math.exp(-t * 3) + 0.15 * Math.sin(2 * Math.PI * f * 5.4 * t) * Math.exp(-t * 7);
    const v = x * Math.exp(-t / decay * 1.6) * smooth(t, 0, 0.003) * gain;
    add(s0 + j, v * (1 - pan), v * (1 + pan), 0.6);
  }
}

/** Filtered noise sweeping up into the drop. */
function riser(start, end, gain) {
  const s0 = Math.floor(start * SR), n = Math.floor((end - start) * SR);
  const lp = makeLP(), hp = makeHP();
  for (let j = 0; j < n; j++) {
    const u = j / n;
    const v = hp(lp(rnd(), 400 + 9000 * u ** 2, 1.4), 200 + 2000 * u) * u ** 2.2 * gain;
    const w = Math.sin(u * Math.PI * 6) * 0.3;
    add(s0 + j, v * (1 - w), v * (1 + w), 0.5);
  }
}

/** A soft low swell for the very start, as the laptop rises out of black. */
function swell(start, len, gain) {
  const s0 = Math.floor(start * SR), n = Math.floor(len * SR);
  for (let j = 0; j < n; j++) {
    const t = j / SR;
    const env = smooth(t, 0, len * 0.6) * (1 - smooth(t, len * 0.7, len));
    const v = (Math.sin(2 * Math.PI * midi(26) * t) * 0.6 + Math.sin(2 * Math.PI * midi(38) * t) * 0.3) * env * gain;
    add(s0 + j, v, v);
  }
}

// ── Sound effects ──
/** One rounded blip whose pitch slides from f0 to f1. Bubbles, ticks and pops are all made of these. */
function blip(start, f0, f1, len, gain, pan = 0, send = 0.15) { const s0 = Math.floor(start * SR), n = Math.floor(len * SR); let ph = 0; for (let j = 0; j < n; j++) { const u = j / n; ph += (f0 * (f1 / f0) ** u) / SR; const v = Math.sin(6.28318 * ph) * Math.sin(Math.PI * Math.min(1, u * 6) / 2) * (1 - u) ** 1.6 * gain; add(s0 + j, v * (1 - pan), v * (1 + pan), send); } }
/** Band-passed noise shaped like a passing hand: camera moves. */
function whoosh(start, len, gain, dir = 1, f = 900) { const s0 = Math.floor(start * SR), n = Math.floor(len * SR), lp = makeLP(), hp = makeHP(); for (let j = 0; j < n; j++) { const u = j / n, c = f * (0.5 + 2.4 * Math.sin(Math.PI * u)), v = hp(lp(rnd(), c, 1.1), c * 0.35) * Math.sin(Math.PI * u) ** 2 * gain, p = dir * (u - 0.5) * 1.2; add(s0 + j, v * (1 - p), v * (1 + p), 0.25); } }
/** Liquid: dark noise that wobbles as it settles. */
function wash(start, len, gain) { const s0 = Math.floor(start * SR), n = Math.floor(len * SR), lp = makeLP(), hp = makeHP(); for (let j = 0; j < n; j++) { const t = j / SR, w = 0.5 + 0.5 * Math.sin(t * 7.5 - 0.6), v = hp(lp(rnd(), 260 + 900 * w * Math.exp(-t * 1.2), 1.6), 110) * smooth(t, 0, 0.05) * Math.exp(-t * 1.9) * (0.35 + 0.65 * w) * gain, p = 0.5 * Math.sin(t * 7.5); add(s0 + j, v * (1 - p), v * (1 + p), 0.25); } }
/** A connector finding its port: a scrape, the hard click, and the body answering. */
function click(at, big) { const s0 = Math.floor((at - 0.09) * SR), hp = makeHP(); for (let j = 0; j < 0.09 * SR; j++) { const v = hp(rnd(), 3200) * (j / (0.09 * SR)) ** 2 * 0.07; add(s0 + j, v, v, 0.1); }
  for (const [d, g] of [[0, 1], [0.022, 0.6]]) { const h = makeHP(), a = Math.floor((at + d) * SR); for (let j = 0; j < 0.02 * SR; j++) { const v = h(rnd(), 1800) * Math.exp(-j / SR * 420) * 0.75 * g; add(a + j, v, v, 0.3); } blip(at + d, 2300, 1500, 0.03, 0.2 * g); }
  blip(at, 150, 62, 0.22, big ? 0.6 : 0.3, 0, 0.1); if (big) zap(at + 0.03, 0.42, 0.17); }
/** Electricity: a buzzing saw, chopped by noise, falling away. */
function zap(start, len, gain) { const s0 = Math.floor(start * SR), n = Math.floor(len * SR), hp = makeHP(); let ph = 0, hold = 0; for (let j = 0; j < n; j++) { const u = j / n; if (j % 90 === 0) hold = rnd() > -0.25 + u ? 1 : 0.12; ph = (ph + (100 + 1500 * (1 - u) ** 3) / SR) % 1; const v = hp((2 * ph - 1) * 0.6 + rnd() * 0.5, 900 + 1600 * (1 - u)) * hold * (1 - u) ** 2 * gain, p = Math.sin(u * 40) * 0.5; add(s0 + j, v * (1 - p), v * (1 + p), 0.35); } }
function release(at) { blip(at, 1500, 500, 0.035, 0.28); blip(at + 0.02, 420, 170, 0.16, 0.24, 0, 0.3); const h = makeHP(), a = Math.floor(at * SR); for (let j = 0; j < 0.02 * SR; j++) { const v = h(rnd(), 2200) * Math.exp(-j / SR * 350) * 0.4; add(a + j, v, v, 0.3); } }
/** Many small blips: bubbles, sparks, rain. Tie `perSecond` to something real in the picture. */
function particles(a, b, perSecond, gain) { for (let t = a + 0.05; t < b; t += (0.35 + 0.65 * Math.abs(rnd())) * 1.6 / perSecond) { const f = 330 + 560 * Math.abs(rnd()); blip(t, f, f * (1.7 + Math.abs(rnd())), 0.035 + 0.05 * Math.abs(rnd()), gain * (0.4 + 0.6 * Math.abs(rnd())), rnd() * 0.6, 0.3); } }
function scratch(at, i = 0) { const s0 = Math.floor(at * SR), bp = makeLP(), hp = makeHP(); for (let j = 0; j < 0.05 * SR; j++) { const u = j / (0.05 * SR), v = hp(bp(rnd(), 2600 + i * 160, 1.5), 1300) * Math.sin(Math.PI * u) * 0.45; add(s0 + j, v * (1 - i * 0.06), v * (0.7 + i * 0.06), 0.25); } }
/** A phone notification: two bright notes, twice, with the buzz of the motor underneath. */
function chime(at) { [[0, 83], [0.13, 88], [0.45, 83], [0.58, 88]].forEach(([d, m]) => bell(m, at + d, 0.17, 0, 0.7)); for (const d of [0, 0.45]) { const s0 = Math.floor((at + d) * SR); for (let j = 0; j < 0.26 * SR; j++) { const t = j / SR, v = Math.tanh(Math.sin(6.28318 * 168 * t) * 2.5) * smooth(t, 0, 0.02) * (1 - smooth(t, 0.2, 0.26)) * 0.075; add(s0 + j, v, v); } } }
/** Wooden, round, with a small thud: one thing landing on another. */
function mallet(m, at, gain) { const s0 = Math.floor(at * SR), f = midi(m); for (let j = 0; j < 0.7 * SR; j++) { const t = j / SR, v = (Math.sin(6.28318 * f * t) * Math.exp(-t * 7) + 0.4 * Math.sin(6.28318 * f * 3.93 * t) * Math.exp(-t * 28)) * smooth(t, 0, 0.002) * gain; add(s0 + j, v, v, 0.35); } blip(at, 130, 70, 0.12, gain * 1.3); }


// ── A groove ──
/** chords: [{r: bass root, p: [pad notes], a: [eight arpeggio notes]}] in MIDI numbers, one per bar; lead: [[[note, beat], ...] per bar].
 *  kind: full (drive), peak (drive with the lead), calm (half time), slow (it can barely turn over). */
function groove(chords, t0, beats, kind, {from = 0, lead = null} = {}) { for (let b = 0; b < beats; b++) { const t = t0 + b * BEAT, i = b % 4, bar = from + Math.floor(b / 4), ch = chords[bar % chords.length], full = kind === 'full' || kind === 'peak', left = Math.min(4, beats - b);
  if (i === 0) pad(ch.p, t, left * BEAT, kind === 'slow' ? 0.2 : 0.23, full ? 0.95 : kind === 'calm' ? 0.55 : 0.08);
  if (kind === 'slow') { if (i % 2 === 0) kick(t, 0.2); bass(ch.r - 12, t, BEAT * 0.9, i % 2 ? 0.06 : 0.12); continue; }
  if (full || i % 2 === 0) kick(t, full ? 0.5 : 0.36);
  if (full ? i % 2 === 1 : i === 2) clap(t, full ? 0.32 : 0.2);
  for (const [o, m, l] of full ? [[0, 0, 0.4], [0.5, 12, 0.3], [0.75, 0, 0.22]] : [[0, 0, 0.85]]) bass(ch.r - 12 + m, t + o * BEAT, l * BEAT, full ? 0.24 : 0.19);
  for (let s = 0; s < 4; s++) { if (full) hat(t + s * BEAT / 4, s === 2 ? 0.13 : 0.055, s === 2 && i === 3); else if (s === 2) hat(t + s * BEAT / 4, 0.07);
    if (full || s % 2 === 0) pluck(ch.a[(i * 4 + s) % 8] + (kind === 'peak' && i > 1 ? 12 : 0), t + s * BEAT / 4, full ? 0.115 : 0.075, Math.sin((b * 4 + s) * 0.9) * 0.6); }
  if (kind === 'peak' && i === 0 && lead) lead[bar % lead.length].forEach(([m, d]) => d < left && bell(m, t + d * BEAT, 0.08, d > 1 ? 0.3 : -0.3)); } }
/** The last chord: a soft hit, a wide pad and a few bells. */
function finale(at, padNotes, root, bells) { pad(padNotes, at, DURATION - at - 0.6, 0.32, 0.7, 0.75); bass(root, at, 3, 0.26); kick(at, 0.6); bells.forEach((m, i) => bell(m, at + 0.1 + i * 0.13, 0.07, (i - 2) * 0.25, 2.4)); }

// ── Film time to this cut's time ──
/** Runs f(t) if the moment is in this cut. */
const at = (t, f) => { if (!segments) return f(t); const g = segments.find(([, from, len]) => t >= from - 0.01 && t < from + len - 0.02); if (g) f(g[0] + t - g[1]); };
/** Runs f(a, b) for each part of a stretch of film that is in this cut. */
const span = (a, b, f) => { if (!segments) return f(a, b); for (const [s, from, len] of segments) { const x = Math.max(a, from), y = Math.min(b, from + len); if (y > x) f(s + x - from, s + y - from); } };

// Reverb: a small Freeverb (8 combs and 4 all-passes per side), pre-delay 18 ms.
function freeverb(inp, spread) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map((d) => ({buf: new Float32Array(d + spread), i: 0, store: 0}));
  const aps = [556, 441, 341, 225].map((d) => ({buf: new Float32Array(d + spread), i: 0}));
  const out = new Float32Array(N);
  const pre = Math.floor(0.018 * SR);
  const feedback = 0.86, damp = 0.32;
  for (let n = 0; n < N; n++) {
    const x = (n >= pre ? inp[n - pre] : 0) * 0.015;
    let y = 0;
    for (const c of combs) {
      const o = c.buf[c.i];
      c.store = o * (1 - damp) + c.store * damp;
      c.buf[c.i] = x + c.store * feedback;
      c.i = (c.i + 1) % c.buf.length;
      y += o;
    }
    for (const a of aps) {
      const b = a.buf[a.i];
      a.buf[a.i] = y + b * 0.5;
      a.i = (a.i + 1) % a.buf.length;
      y = b - y;
    }
    out[n] = y;
  }
  return out;
}
/** Writes path.m4a at -15 LUFS, plus path-music.wav and path-fx.wav for check.mjs. */
function save(path, {fadeIn = 0.05, fadeOut = 1.6} = {}) {
  mkdirSync(dirname(path), {recursive: true});
  const stems = Object.values(buses).map((b) => { for (let i = 0; i < N; i++) { const d = 0.62 + 0.38 * duck[i]; b.L[i] *= d; b.R[i] *= d; } const l = freeverb(b.revL, 0), r = freeverb(b.revR, 23); for (let i = 0; i < N; i++) { const t = i / SR, g = smooth(t, 0, fadeIn) * (1 - smooth(t, DURATION - fadeOut, DURATION - 0.05)); b.L[i] = (b.L[i] + l[i] * 0.85) * g; b.R[i] = (b.R[i] + r[i] * 0.85) * g; } return b; });
  const mL = new Float32Array(N), mR = new Float32Array(N); let peak = 0; for (let i = 0; i < N; i++) { mL[i] = Math.tanh((stems[0].L[i] + stems[1].L[i]) * 1.15); mR[i] = Math.tanh((stems[0].R[i] + stems[1].R[i]) * 1.15); peak = Math.max(peak, Math.abs(mL[i]), Math.abs(mR[i])); }
  const wav = (file, l, r, k) => { const d = Buffer.alloc(N * 4 + 44); d.write('RIFF', 0); d.writeUInt32LE(36 + N * 4, 4); d.write('WAVEfmt ', 8); d.writeUInt32LE(16, 16); d.writeUInt16LE(1, 20); d.writeUInt16LE(2, 22); d.writeUInt32LE(SR, 24); d.writeUInt32LE(SR * 4, 28); d.writeUInt16LE(4, 32); d.writeUInt16LE(16, 34); d.write('data', 36); d.writeUInt32LE(N * 4, 40); for (let i = 0; i < N; i++) { d.writeInt16LE(Math.round(clamp(l[i] * k, -1, 1) * 32767), 44 + i * 4); d.writeInt16LE(Math.round(clamp(r[i] * k, -1, 1) * 32767), 46 + i * 4); } writeFileSync(file, d); };
  wav(`${path}.wav`, mL, mR, 0.89 / (peak || 1)); wav(`${path}-music.wav`, stems[0].L, stems[0].R, 0.7); wav(`${path}-fx.wav`, stems[1].L, stems[1].R, 0.7);
  const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', `${path}.wav`, '-af', 'loudnorm=I=-15:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '256k', `${path}.m4a`], {stdio: 'inherit'}); if (r.status !== 0) throw new Error('ffmpeg failed'); rmSync(`${path}.wav`); }
return {BEAT, DURATION, to, at, span, groove, finale, save, bass, bell, blip, chime, clap, click, hat, kick, mallet, pad, particles, pluck, release, riser, scratch, swell, wash, whoosh, zap};
}
