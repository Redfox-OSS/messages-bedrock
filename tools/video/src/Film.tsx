import React from 'react';
import {AbsoluteFill, Audio, Img, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {T, clamp, hit, inOut, lerp, loadFonts, outCubic, outExpo, ramp, smooth, toFilm} from './util';
import {theme as C} from './theme';
import {Move, Stage, cam, camera} from './camera';
import {Phone} from './Phone';
import {Line, Lines} from './Lines';
import {Pen} from './Pen';
loadFonts();
// One red pen. It strikes INTERNET out of the app's real manifest line, then marks up the app itself, and at the end draws its icon.
const MOVES: Move[] = [
  [-1, 1, cam(180, 390, 1.5, {rx: 30, rz: -14, sy: 1900})],
  [T.phone - 0.5, 1.3, cam(180, 330, 1.95, {ry: -10, rx: 4}), cam(180, 350, 2.05, {ry: 3})],
  [T.codes - 0.1, 0.9, cam(150, 600, 2.45, {ry: 8}), cam(140, 615, 2.6, {ry: 2})],
  [T.chat - 0.2, 0.9, cam(180, 470, 1.85, {ry: -9, rx: 3}), cam(180, 500, 1.95, {ry: -2})],
  [T.search - 0.1, 0.9, cam(180, 640, 2.35, {ry: 8}), cam(180, 640, 2.5, {ry: 2})],
  [T.later - 0.1, 0.8, cam(200, 640, 2.2, {ry: -8}), cam(190, 610, 2.3, {ry: -3})],
  [T.queued, 0.8, cam(180, 250, 2.2, {ry: 6}), cam(180, 250, 2.28, {ry: 2})],
  [T.stars, 0.9, cam(180, 340, 2.2, {ry: -8, rx: 3}), cam(180, 330, 2.35, {ry: 2})],
  [T.cut[0] - 0.55, 0.6, cam(180, 390, 1.7, {rx: 20, rz: 10, sy: 2100})],
];
const LINES: Line[] = [[T.phone + 0.4, T.codes - 0.25, ['Your texts are', 'already here.']], [T.codes + 0.25, T.chat - 0.25, ['Codes, ready', 'to copy.']], [T.chat + 0.25, T.search - 0.25, ['A calm place', 'to text back.']], [T.search + 0.25, T.later - 0.25, ['Find it by', 'half a word.']], [T.later + 0.25, T.stars - 0.25, ['Write it now,', 'send it later.']], [T.stars + 0.25, T.cut[0] - 0.4, ['Keep the ones', 'that matter.']]];
const SHORT_LINES: Line[] = [[4.15, 7.75, ['Codes, ready', 'to copy.']], [8.15, 11.6, ['Write it now,', 'send it later.']]];

const Shot: React.FC<{src: string; o?: number; dx?: number}> = ({src, o = 1, dx = 0}) => o <= 0 ? null : <Img src={staticFile(src + '.png')} style={{position: 'absolute', left: dx, top: 0, width: 360, height: 780, opacity: o}} />;
/** A strip of a real screenshot, so a bubble or a sheet can move on its own. */
const Strip: React.FC<{src: string; y: number; h: number; style?: React.CSSProperties; r?: number}> = ({src, y, h, style, r = 0}) => <div style={{position: 'absolute', left: 0, top: y, width: 360, height: h, overflow: 'hidden', borderRadius: r, ...style}}><Img src={staticFile(src + '.png')} style={{position: 'absolute', left: 0, top: -y, width: 360, height: 780}} /></div>;
const BUBBLES: [number, number, boolean][] = [[300, 70, false], [370, 89, true], [459, 70, false], [529, 69, true], [598, 92, false]];
const press = (t: number, at: number) => hit(t, at, 7) * ramp(t, at, at + 0.05);
const Tap: React.FC<{t: number; at: number; x: number; y: number}> = ({t, at, x, y}) => { const p = ramp(t, at - 0.18, at + 0.45); return p <= 0 || p >= 1 ? null : <div style={{position: 'absolute', left: x - 22, top: y - 22, width: 44, height: 44, borderRadius: 22, background: 'rgba(255,255,255,.35)', opacity: Math.sin(p * Math.PI), transform: `scale(${1.25 - 0.4 * smooth(p)})`}} />; };

const Screen: React.FC<{t: number; tall?: boolean}> = ({t, tall}) => {
  const push = (at: number) => outExpo(ramp(t, at, at + 0.55)), open = push(T.codes), chat = push(T.chat), sheet = outExpo(ramp(t, T.sheet, T.sheet + 0.6)) * (1 - inOut(ramp(t, T.pick + 0.72, T.pick + 1.02)));
  const key = T.keys.filter((k) => t >= k).length, pane = (p: number, children: React.ReactNode) => p > 0 && <div style={{position: 'absolute', inset: 0, transform: `translateX(${(1 - p) * 360}px)`, background: '#111112', boxShadow: '-10px 0 40px rgba(0,0,0,.5)'}}>{children}</div>;
  return <div style={{position: 'absolute', inset: 0, background: '#111112'}}>
    {t < T.codes + 0.7 && <Shot src="inbox3" />}
    {t < T.chat + 0.7 && pane(open, <><Shot src="otp" /><Strip src="otp" y={648} h={42} style={{transformOrigin: '94px 21px', transform: `scale(${1 - 0.06 * press(t, T.copy)})`, filter: `brightness(${1 + 0.9 * press(t, T.copy)})`}} /><Tap t={t} at={T.copy} x={140} y={668} /></>)}
    {t < T.search + 0.6 && pane(chat, <><Shot src="th" /><div style={{position: 'absolute', left: 0, top: 298, width: 360, height: 392, background: '#111112'}} />{BUBBLES.map(([y, h, mine], i) => { const p = outExpo(ramp(t, T.bubbles[i], T.bubbles[i] + 0.5)); return <Strip key={i} src="th" y={y} h={h} style={{opacity: clamp(p * 2), transformOrigin: mine ? '100% 100%' : '0% 100%', transform: `translateY(${(1 - p) * 26}px) scale(${0.86 + 0.14 * p})`}} />; })}</>)}
    {t >= T.search - 0.05 && t < T.later + 0.6 && <div style={{position: 'absolute', inset: 0, opacity: smooth(ramp(t, T.search - 0.05, T.search + 0.3))}}><Shot src={`s${key}`} /></div>}
    {t >= T.later - 0.05 && t < T.stars + 0.6 && <div style={{position: 'absolute', inset: 0, opacity: tall ? 1 : smooth(ramp(t, T.later - 0.05, T.later + 0.3))}}><Shot src="compose" /><Tap t={t} at={T.hold + 0.2} x={315} y={722} />
      <div style={{position: 'absolute', inset: 0, background: '#000', opacity: 0.55 * sheet}} /><Strip src="schedule" y={455} h={325} style={{transform: `translateY(${(1 - sheet) * 340}px)`}} /><Tap t={t} at={T.pick + 0.45} x={150} y={605} />
      {t >= T.queued - 0.05 && <div style={{position: 'absolute', inset: 0, opacity: smooth(ramp(t, T.queued - 0.05, T.queued + 0.25))}}><Shot src="scheduled" /></div>}</div>}
    {t >= T.stars - 0.05 && <div style={{position: 'absolute', inset: 0, opacity: smooth(ramp(t, T.stars - 0.05, T.stars + 0.3))}}><Shot src="starred" /></div>}
  </div>;
};
/** The pen's marks on the phone, in dp, on top of the glass. */
const Marks: React.FC<{t: number}> = ({t}) => { const m = (at: number, len: number, d: string, off: number, w = 4.2) => t >= at && t < off + 0.3 && <Pen t={t} at={at} len={len} d={d} w={w} off={off} box={[0, 0, 360, 780]} style={{position: 'absolute', left: 0, top: 0, width: 360, height: 780}} />; return <>
  {m(T.circle, 0.6, 'M146 645C92 639 18 642 10 667s44 28 92 27 86-6 84-28-56-27-112-21', T.chat - 0.2)}
  {m(T.match, 0.35, 'M188 646.5C196 644.5 203 646 211 644.5', T.later - 0.2, 2.6)}
  {m(T.pick, 0.4, 'M176 586C120 580 26 584 22 606s62 26 122 24 86-8 84-28-52-23-100-19', T.pick + 0.52)}
  {m(T.star, 0.7, 'M303 238L308.500 249.500L321 251L311.800 259.500L314.200 272L303 266L291.800 272L294.200 259.500L285 251L297.500 249.500Z', T.cut[0] - 0.5, 3.4)}</>; };

const Word: React.FC<{t: number; tall?: boolean}> = ({t, tall}) => { if (t > T.phone + 0.6) return null; const code = '<uses-permission android:name="android.permission.', n = Math.floor(ramp(t, T.type, T.word - 0.15) * code.length), go = inOut(ramp(t, T.phone - 0.45, T.phone + 0.25)), W = tall ? 1080 : 1920, size = tall ? 222 : 392, left = tall ? 48 : 88, small = tall ? 30 : 46, shake = hit(t, T.strike, 9) * Math.sin(t * 90) * 7, push = 1 + 0.045 * ramp(t, T.word, T.phone); return (
  <AbsoluteFill style={{transform: `translate(${shake}px, ${(tall ? 120 : 0) - go * (tall ? 1600 : 1200)}px) scale(${push})`}}>
    {!tall && <div style={{position: 'absolute', left: 96, top: 120, fontFamily: C.font, fontWeight: 600, fontSize: 92, letterSpacing: '-.04em', color: C.text}}>{'Any app can ask for this.'.split(' ').map((w, i) => { const p = outExpo(ramp(t, 0.5 + i * 0.08, 1.2 + i * 0.08)) * (1 - ramp(t, T.strike, T.strike + 0.12)); return <span key={i} style={{display: 'inline-block', marginRight: '.24em', opacity: p, transform: `translateY(${(1 - p) * 34}px)`}}>{w}</span>; })}</div>}
    <div style={{position: 'absolute', left: tall ? 56 : 96, top: tall ? 210 : 120, fontFamily: C.font, fontWeight: 600, fontSize: tall ? 108 : 92, lineHeight: 1.05, letterSpacing: '-.04em', color: C.text}}>{(tall ? ['This SMS app', 'can’t go online.'] : ['This SMS app can’t go online.']).map((r, j) => <div key={r}>{r.split(' ').map((w, i) => { const p = outExpo(ramp(t, T.strike + 0.35 + (i + j * 3) * 0.07, T.strike + 1.05 + (i + j * 3) * 0.07)); return <span key={i} style={{display: 'inline-block', marginRight: '.24em', opacity: p, transform: `translateY(${(1 - p) * 34}px)`}}>{w}</span>; })}</div>)}</div>
    <div style={{position: 'absolute', left: left + 8, top: tall ? 560 : 400, fontFamily: C.mono, fontSize: small, letterSpacing: '-.03em', color: C.dim, whiteSpace: 'pre'}}>{tall ? '<uses-permission android:name="…' : code.slice(0, n)}{t < T.word && Math.floor(t * 4) % 2 === 0 && <span style={{background: C.text, color: C.text}}>|</span>}</div>
    <div style={{position: 'absolute', left, top: tall ? 600 : 446, fontFamily: C.mono, fontWeight: 600, fontSize: size, lineHeight: 1.05, letterSpacing: '-.05em', color: C.text, whiteSpace: 'nowrap'}}>{'INTERNET'.split('').map((ch, i) => { const p = outCubic(ramp(t, T.word + i * 0.125, T.word + i * 0.125 + 0.14)); return <span key={i} style={{display: 'inline-block', opacity: p > 0 ? 1 : 0, transform: `scale(${1.5 - 0.5 * p})`, transformOrigin: '50% 80%'}}>{ch}</span>; })}
      <Pen wipe t={t} at={T.strike - 0.06} len={0.42} w={tall ? 24 : 36} box={[0, 0, 1000, 220]} style={{position: 'absolute', left: '-2.5%', top: 0, width: '105%', height: '100%'}} d="M8 136C120 120 214 126 330 112S560 122 668 104s214 6 322-20" /></div>
    <div style={{position: 'absolute', left: left + 8, top: tall ? 850 : 872, fontFamily: C.mono, fontSize: small, letterSpacing: '-.03em', color: C.dim, opacity: outCubic(ramp(t, T.strike + 0.5, T.strike + 0.9))}}>" <span style={{color: C.red, fontWeight: 500}}>tools:node="remove"</span> /&gt;</div>
  </AbsoluteFill>); };

const CUT = ['ADS', 'ACCOUNTS', 'ANALYTICS', 'INTERNET'];
const Cuts: React.FC<{t: number; tall?: boolean}> = ({t, tall}) => { if (t < T.cut[0] - 0.02 || t > T.draw + 0.35) return null; const size = tall ? 176 : 212, row = size * 1.06, out = inOut(ramp(t, T.draw - 0.15, T.draw + 0.3)); return <AbsoluteFill style={{justifyContent: 'center', paddingLeft: tall ? 60 : 180, opacity: 1 - out, transform: `scale(${1 - 0.12 * out})`}}>{CUT.map((w, i) => { const at = T.cut[i], p = outExpo(ramp(t, at, at + 0.35)); return <div key={w} style={{position: 'relative', width: 'max-content', height: row, fontFamily: C.mono, fontWeight: 600, fontSize: size, lineHeight: `${row}px`, letterSpacing: '-.05em', color: C.text, opacity: clamp(p * 2), transform: `translateX(${(1 - p) * -70}px)`}}>{w}<Pen wipe t={t} at={at + 0.44} len={0.24} w={tall ? 17 : 22} box={[0, 0, 1000, 220]} style={{position: 'absolute', left: '-3%', top: 0, width: '105%', height: '100%'}} d={i % 2 ? 'M6 104C200 124 420 96 640 116S880 100 994 122' : 'M6 126C180 104 390 128 560 108s290 10 434-14'} /></div>; })}</AbsoluteFill>; };

const BUBBLE = 'M36 69V51A12 12 0 0 1 48 39H60A12 12 0 0 1 72 51V57A12 12 0 0 1 60 69H36';
const End: React.FC<{t: number; end: number; tall?: boolean}> = ({t, end, tall}) => { if (t < T.draw) return null; const k = outExpo(ramp(t, T.logo - 0.35, T.logo + 0.35)), up = inOut(ramp(t, T.logo - 0.4, T.logo + 0.2)), S = lerp(tall ? 760 : 700, tall ? 230 : 220, up), cy = lerp(0.5, tall ? 0.33 : 0.29, up), rise = (i: number): React.CSSProperties => { const p = outExpo(ramp(t, T.logo + i * 0.12, T.logo + i * 0.12 + 0.8)); return {opacity: clamp(p * 1.4), transform: `translateY(${(1 - p) * 34}px)`, textAlign: 'center'}; }; const breathe = 1 + 0.012 * Math.sin((t - T.logo) * 2.2) * k, push = 1 + 0.009 * Math.max(0, t - T.logo); return <AbsoluteFill style={{transform: `scale(${push})`, transformOrigin: '50% 45%'}}>
  <div style={{position: 'absolute', left: '50%', top: `${cy * 100}%`, width: S, height: S, marginLeft: -S / 2, marginTop: -S / 2, transform: `scale(${breathe})`}}>
    <div style={{position: 'absolute', inset: 0, borderRadius: '24%', opacity: k, transform: `scale(${0.6 + 0.4 * k})`, background: 'radial-gradient(circle at 8% 3%, #4E9CEA 0%, rgba(78,156,234,.75) 60%, rgba(78,156,234,0) 120%), radial-gradient(circle at 114% 114%, #2440A8 0%, rgba(36,64,168,.75) 50%, rgba(36,64,168,0) 100%), #2F62B8', boxShadow: '0 30px 70px rgba(10,42,134,.3)'}} />
    {[[BUBBLE, T.draw, 0.75], ['M47 51.5H61', T.draw + 0.75, 0.16], ['M47 58.5H55', T.draw + 0.95, 0.14]].map(([d, at, len], i) => <React.Fragment key={i}>{k < 1 && <Pen t={t} at={at as number} len={len as number} d={d as string} w={4.25} box={[18, 18, 72, 72]} style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}} />}{k > 0 && <div style={{position: 'absolute', inset: 0, opacity: k}}><Pen t={99} at={0} len={0.1} d={d as string} w={4.25} color="#F3F2EF" box={[18, 18, 72, 72]} style={{width: '100%', height: '100%'}} /></div>}</React.Fragment>)}</div>
  <AbsoluteFill style={{top: tall ? '46%' : '47%', bottom: 'auto', alignItems: 'center', fontFamily: C.font, color: C.text, fontWeight: 600}}>
    <div style={{...rise(1), fontSize: tall ? 168 : 168, lineHeight: 1.04, letterSpacing: '-.045em', position: 'relative'}}>{C.name}</div>
    <div style={{...rise(2), position: 'relative', fontSize: tall ? 50 : 50, letterSpacing: '-.025em', marginTop: 26, fontWeight: 500}}>{C.line}<Pen wipe t={t} at={T.logo + 0.95} len={0.45} w={9} box={[0, 0, 1000, 60]} style={{position: 'absolute', left: '-1%', width: '102%', top: '92%', height: 26}} d="M4 30C180 14 330 36 520 24S850 12 996 22" /></div>
    <div style={{...rise(4), fontSize: 32, marginTop: 54, color: C.dim, fontWeight: 500}}>{C.small}</div></AbsoluteFill>
  <AbsoluteFill style={{inset: -40, background: '#fff', opacity: smooth(ramp(t, end - 0.5, end - 0.03))}} /></AbsoluteFill>; };

export const Film: React.FC<{tall?: boolean; bare?: boolean}> = ({tall, bare}) => {
  const {durationInFrames, fps} = useVideoConfig(), own = useCurrentFrame() / fps, t = tall ? toFilm(own) : own, end = tall ? toFilm(durationInFrames / fps) : T.duration, c = camera(MOVES, T.cut[0], t);
  if (tall) { c.sx = 540; c.sy = c.sy > 900 ? c.sy + 200 : 860; c.s = Math.min(c.s, 2.55); }
  const drift = 6 * Math.sin(t * 0.8); // the paper is never quite still
  return <AbsoluteFill style={{background: C.stage, overflow: 'hidden'}}>
    {!bare && <Audio src={staticFile(tall ? 'short.m4a' : 'film.m4a')} />}
    <AbsoluteFill style={{background: `radial-gradient(60% 70% at ${tall ? 50 : 70}% ${tall ? 66 : 54}%, ${C.deep}, #fff 100%)`, opacity: smooth(ramp(t, T.phone, T.phone + 0.8)) * (1 - smooth(ramp(t, T.cut[0] - 0.4, T.cut[0])))}} />
    <Word t={t} tall={tall} />
    {t > T.phone - 0.5 && t < T.cut[0] + 0.1 && <Stage c={c} w={360} h={780} ><div style={{position: 'absolute', left: 4, top: 30, width: 352, height: 760, borderRadius: 60, transform: 'translateZ(-14px)', boxShadow: '0 40px 90px rgba(10,42,134,.38), 0 8px 24px rgba(10,42,134,.25)'}} /><Phone awake={1} above={<Marks t={t} />}><Screen t={t} tall={tall} /></Phone></Stage>}
    {tall && t > T.phone && t < T.cut[0] && <AbsoluteFill style={{background: 'linear-gradient(180deg, #fff 0%, #fff 22.4%, rgba(255,255,255,0) 23.2%)'}} />}
    {!bare && <Lines t={tall ? own : t} lines={tall ? SHORT_LINES : LINES} tall={tall} />}
    <AbsoluteFill style={{transform: `translateY(${drift}px)`}}><Cuts t={t} tall={tall} /><End t={t} end={end} tall={tall} /></AbsoluteFill>
  </AbsoluteFill>;
};
