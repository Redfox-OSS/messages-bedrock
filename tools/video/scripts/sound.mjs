// The soundtrack for both cuts: node scripts/sound.mjs   and   node scripts/sound.mjs short. 120 BPM: a beat is half a second.
import {readFileSync} from 'node:fs'; import path from 'node:path'; import {fileURLToPath} from 'node:url'; import {createStudio} from './studio.mjs';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), read = (f) => JSON.parse(readFileSync(path.join(root, 'src', f))), T = read('times.json'), CUTS = read('cuts.json'), SHORT = process.argv[2] === 'short';
const s = createStudio({duration: SHORT ? CUTS.duration : T.duration, bpm: T.bpm, segments: SHORT ? CUTS.segments : null});
// F, C, Dm, B flat: open and bright, nothing like Thunder's
const CH = [{r: 41, p: [57, 60, 65, 69], a: [65, 69, 72, 77, 76, 72, 69, 72]}, {r: 48, p: [55, 60, 64, 67], a: [64, 67, 72, 76, 79, 76, 72, 67]}, {r: 38, p: [57, 62, 65, 69], a: [62, 65, 69, 74, 77, 74, 69, 65]}, {r: 46, p: [58, 62, 65, 70], a: [62, 65, 70, 74, 77, 74, 70, 65]}];
const LEAD = [[[81, 0], [84, 1], [81, 2.5]], [[79, 0], [76, 1.5], [79, 3]], [[77, 0], [81, 1], [77, 2.5]], [[74, 0], [77, 1.5], [79, 2.5]]];
/** Felt tip on paper: overlapping scratches that rise and fall with the hand, and a soft landing. */
const pen = (t, len, gain = 1) => { const n = Math.max(3, Math.round(len / 0.026)); for (let i = 0; i < n * gain; i++) s.scratch(t + (i % n) * (len / n), i % 5); s.whoosh(t - 0.02, len + 0.08, 0.5 * gain, 1, 2300); s.blip(t, 210, 120, 0.07, 0.16 * gain); };
const key = (t, k) => { s.blip(t, 1900 + (k * 37 % 5) * 160, 900, 0.018, 0.13); s.blip(t, 260, 150, 0.04, 0.12); };
const pop = (t, mine) => { s.blip(t, mine ? 620 : 420, mine ? 1050 : 760, 0.075, 0.42, mine ? 0.3 : -0.3, 0.3); };
const underline = (line, d = 0.55) => s.at(line + d, (t) => pen(t, 0.36, 0.5));

s.to('fx');
if (!SHORT) for (let i = 0; i < 25; i++) s.at(T.type + (T.word - 0.15 - T.type) * (i / 25), (t) => key(t, i));
for (let i = 0; i < 8; i++) s.at(T.word + i * 0.125, (t) => { s.blip(t, 170 + i * 14, 60, 0.13, 0.5); s.scratch(t, i % 5); });
s.at(T.strike - 0.05, (t) => { pen(t, 0.42, 3); s.blip(t + 0.05, 95, 34, 0.6, 0.6); });
s.at(T.phone - 0.35, (t) => s.whoosh(t, 0.9, 0.55, 1, 700));
s.at(T.codes, (t) => s.whoosh(t - 0.05, 0.5, 0.35)); s.at(T.circle, (t) => pen(t, 0.6, 1.8)); s.at(T.copy, (t) => { s.click(t, false); s.bell(84, t + 0.04, 0.1, 0, 0.8); s.bell(89, t + 0.13, 0.1, 0, 0.8); });
s.at(T.chat, (t) => s.whoosh(t - 0.05, 0.5, 0.35)); T.bubbles.forEach((b, i) => s.at(b, (t) => pop(t, i % 2 === 1)));
s.at(T.search, (t) => s.whoosh(t - 0.05, 0.5, 0.3, -1)); T.keys.forEach((k, i) => s.at(k, (t) => { key(t, i); s.mallet([69, 72, 77][i], t, 0.2); })); s.at(T.match, (t) => pen(t, 0.3, 1.8));
s.at(T.later, (t) => s.whoosh(t - 0.05, 0.5, 0.3)); s.at(T.hold, (t) => s.blip(t, 300, 420, 0.4, 0.2)); s.at(T.sheet, (t) => { s.whoosh(t - 0.05, 0.45, 0.6, -1, 1100); s.blip(t, 240, 160, 0.1, 0.35); }); s.at(T.pick, (t) => pen(t, 0.52, 1.8)); s.at(T.queued, (t) => { s.click(t, false); [77, 81, 84].forEach((m, i) => s.bell(m, t + i * 0.08, 0.09, 0, 0.9)); });
s.at(T.stars, (t) => s.whoosh(t - 0.05, 0.5, 0.3)); s.at(T.star, (t) => { pen(t, 0.66, 1.8); s.bell(89, t + 0.68, 0.13, 0, 1.4); });
T.cut.forEach((c, i) => { s.at(c, (t) => { s.blip(t, 150, 55, 0.16, 0.6); s.whoosh(t - 0.04, 0.22, 0.4, -1, 1500); }); s.at(c + 0.44, (t) => pen(t, 0.24, 2.6)); });
s.at(T.draw, (t) => pen(t, 0.75, 1.8)); s.at(T.draw + 0.75, (t) => pen(t, 0.14, 1.6)); s.at(T.draw + 0.95, (t) => pen(t, 0.12, 1.6)); s.at(T.logo, (t) => { s.blip(t, 100, 36, 0.9, 0.55); pop(t, true); }); s.at(T.logo + 0.95, (t) => pen(t, 0.42, 0.7));
if (SHORT) { [4.15, 8.15].forEach((l) => pen(l + 0.55, 0.36, 0.5)); } else [T.phone + 0.4, T.codes + 0.25, T.chat + 0.25, T.search + 0.25, T.later + 0.25, T.stars + 0.25].forEach((l) => underline(l));

s.to('music');
const end = [53, 60, 65, 69, 72, 79], bells = [77, 81, 84, 89, 93];
if (SHORT) { s.riser(0.6, 2, 0.2); s.pad(CH[3].p, 0, 1.8, 0.2, 0.4); s.groove(CH, 2, 4, 'full', {from: 0}); s.groove(CH, 4, 8, 'full', {from: 1}); s.groove(CH, 8, 8, 'peak', {from: 3, lead: LEAD}); s.groove(CH, 12, 8, 'peak', {from: 1, lead: LEAD}); s.riser(16, 17.5, 0.14); s.pad(CH[3].p, 16, 1.4, 0.26, 0.8); s.finale(17.5, end, 29, bells); }
else { s.pad(CH[3].p, 0.2, 1.7, 0.15, 0.2); s.pad(CH[1].p, 2, 1.9, 0.2, 0.45); s.riser(2.4, 4, 0.22); s.groove(CH, 4, 8, 'full'); s.groove(CH, 8, 8, 'full', {from: 2}); s.groove(CH, 12, 8, 'calm', {from: 0}); s.groove(CH, 16, 8, 'full', {from: 2}); s.groove(CH, 20, 8, 'calm', {from: 0}); s.groove(CH, 24, 8, 'full', {from: 2}); s.groove(CH, 28, 8, 'peak', {from: 0, lead: LEAD}); s.groove(CH, 32, 8, 'peak', {from: 2, lead: LEAD}); s.riser(36, 37.5, 0.14); s.pad(CH[3].p, 36, 1.4, 0.26, 0.8); s.finale(37.5, end, 29, bells); }
s.save(path.join(root, 'public', SHORT ? 'short' : 'film'), {fadeOut: 1.4}); console.log(SHORT ? 'short.m4a' : 'film.m4a', s.DURATION, 's');
