// node scripts/check.mjs <video.mp4> [short] : watches a rendered cut and reports what a person would notice.
// Writes <name>-sheet.jpg (two frames a second) and, for the short cut, <name>-joins.jpg (frames either side of every join). Look at both.
import {spawnSync} from 'node:child_process'; import {existsSync, readFileSync} from 'node:fs'; import path from 'node:path'; import {fileURLToPath} from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), [file, kind] = process.argv.slice(2), SHORT = kind === 'short'; if (!file || !existsSync(file)) { console.error('Usage: node scripts/check.mjs <video.mp4> [short]'); process.exit(1); }
const read = (f) => JSON.parse(readFileSync(path.join(root, 'src', f))), T = read('times.json'), CUTS = read('cuts.json'), base = file.replace(/\.[^.]+$/, ''), notes = [];
const run = (bin, args) => { const r = spawnSync(bin, args, {encoding: 'utf8', maxBuffer: 1 << 28}); if (r.error) throw r.error; return r.stdout + r.stderr; }, ff = (...a) => run('ffmpeg', ['-hide_banner', '-y', ...a]), warn = (s) => notes.push(s);

const info = JSON.parse(run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file])), v = info.streams.find((s) => s.codec_type === 'video'), a = info.streams.find((s) => s.codec_type === 'audio'), len = +info.format.duration, want = SHORT ? CUTS.duration : T.duration;
console.log(`${v.width}x${v.height}, ${v.avg_frame_rate} fps, ${len.toFixed(1)} s, ${(info.format.size / 1e6).toFixed(1)} MB, audio: ${a ? a.codec_name : 'none'}`);
if (!a) warn('There is no sound.'); if (Math.abs(len - want) > 0.2) warn(`It runs ${len.toFixed(1)} s but the timeline says ${want} s.`); if (v.pix_fmt !== 'yuv420p' && v.pix_fmt !== 'yuvj420p') warn(`Pixel format ${v.pix_fmt} may not play everywhere.`);

const log = ff('-i', file, '-vf', 'scale=640:-2,freezedetect=n=0.0003:d=0.5,blackdetect=d=0.15:pix_th=0.04', ...(a ? ['-af', 'silencedetect=n=-50dB:d=0.35,ebur128=peak=true'] : []), '-f', 'null', '-');
const all = (re) => [...log.matchAll(re)].map((m) => m.slice(1).map(Number));
const starts = all(/freeze_start: ([\d.]+)/g).flat(), lens = all(/freeze_duration: ([\d.]+)/g).flat(); starts.forEach((s, i) => warn(`The picture stands still from ${s.toFixed(1)} s${lens[i] ? ` for ${lens[i].toFixed(1)} s` : ' to the end'}. Add drift.`));
all(/black_start:([\d.]+) black_end:([\d.]+)/g).forEach(([s, e]) => { if (s > 0.6 && e < len - 0.3) warn(`Black from ${s.toFixed(1)} to ${e.toFixed(1)} s.`); if (s < 0.1 && e > 0.8) warn(`It opens on ${e.toFixed(1)} s of black.`); });
all(/silence_start: ([\d.]+)/g).flat().forEach((s) => { if (s > 0.4 && s < len - 1) warn(`The sound drops out at ${s.toFixed(1)} s.`); });
if (a) { const loud = +log.match(/I:\s+(-?[\d.]+) LUFS(?![\s\S]*I:\s+-?[\d.]+ LUFS)/)?.[1], peak = +log.match(/Peak:\s+(-?[\d.]+) dBFS/)?.[1]; console.log(`Loudness ${loud} LUFS, true peak ${peak} dBFS`); if (loud < -17 || loud > -13) warn(`Loudness is ${loud} LUFS; aim for about -15.`); if (peak > -0.5) warn(`True peak ${peak} dBFS may clip.`); }

// Can each effect be heard over the music? Compares the two stems in the 0.35 s after every time in times.json.
const stem = (n) => { const f = path.join(root, 'public', `${SHORT ? 'short' : 'film'}-${n}.wav`); if (!existsSync(f)) return null; const b = readFileSync(f); return new Int16Array(b.buffer.slice(b.byteOffset + 44, b.byteOffset + b.length - ((b.length - 44) % 2))); };
const m = stem('music'), x = stem('fx'); if (m && x) { const db = (s, t) => { let e = 0, n = 0; for (let i = Math.floor(t * 48000) * 2; i < Math.floor((t + 0.35) * 48000) * 2 && i < s.length; i++) { e += s[i] ** 2; n++; } return 10 * Math.log10((e / Math.max(1, n)) / 32768 ** 2 + 1e-9); };
  const place = (t) => { if (!SHORT) return t; const g = CUTS.segments.find(([, from, l]) => t >= from - 0.01 && t < from + l - 0.02); return g ? g[0] + t - g[1] : null; };
  console.log('\nEffects against music (dB; from about -10 up is clearly heard):'); for (const [k, val] of Object.entries(T)) { if (k === 'bpm' || k === 'duration') continue; [].concat(val).forEach((t, i) => { const p = place(t); if (p === null || p > want) return; const e = db(x, p), d = e - db(m, p), name = k + (Array.isArray(val) ? i + 1 : ''); if (e < -70) console.log(`  ${name.padEnd(14)} ${p.toFixed(1).padStart(5)} s   no effect here`); else { console.log(`  ${name.padEnd(14)} ${p.toFixed(1).padStart(5)} s   ${d.toFixed(0).padStart(4)}`); if (d < -12) warn(`The effect at ${name} (${p.toFixed(1)} s) is ${Math.round(-d)} dB under the music.`); } }); } }
else console.log('No stems in public/. Run: npm run sound');

const cols = v.width > v.height ? 6 : 10, w = v.width > v.height ? 320 : 200; ff('-i', file, '-vf', `fps=2,scale=${w}:-2,tile=${cols}x${Math.ceil(len * 2 / cols)}`, '-frames:v', '1', '-q:v', '3', `${base}-sheet.jpg`); console.log(`\nLook at ${base}-sheet.jpg`);
if (SHORT) { const js = CUTS.segments.slice(1).map((g) => g[0]), sel = js.map((t) => `between(t,${(t - 0.105).toFixed(3)},${(t + 0.09).toFixed(3)})`).join('+'); ff('-i', file, '-vf', `fps=30,select='${sel}',scale=230:-2,tile=6x${js.length}`, '-frames:v', '1', '-q:v', '3', `${base}-joins.jpg`); console.log(`Look at ${base}-joins.jpg: one row for each join`); }
console.log(notes.length ? '\nFix or explain:\n' + notes.map((n) => '  - ' + n).join('\n') : '\nNothing to fix.');
