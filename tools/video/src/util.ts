import {continueRender, delayRender, staticFile} from 'remotion';
import T from './times.json';
import CUTS from './cuts.json';
import {theme} from './theme';
export {T, CUTS};
export const FPS = 60;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ramp = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
export const smooth = (x: number) => x * x * (3 - 2 * x);
export const outCubic = (x: number) => 1 - (1 - clamp(x)) ** 3;
/** Things arriving: fast, then settling. */
export const outExpo = (x: number) => (x >= 1 ? 1 : 1 - 2 ** (-10 * clamp(x)));
/** Camera moves: slow away, slow in. */
export const inOut = (x: number) => { x = clamp(x); return x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2; };
/** Mixes hex or rgb() colours, so mixes can be nested. */
export const mix = (a: string, b: string, t: number) => { const p = (h: string) => (h[0] === '#' ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) : h.match(/\d+/g)!.map(Number)); const x = p(a), y = p(b); return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i], t))).join(',')})`; };
/** Strength of a hit that lands at `at` and dies away: flashes, shakes, slosh. */
export const hit = (t: number, at: number, decay = 5) => (t >= at ? Math.exp(-(t - at) * decay) : 0);
/** The same number for the same input on every render. Never use Math.random or Date in a film. */
export const noise = (n: number) => { const s = Math.sin(n * 12.9898) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
/** Anything that adds up over time (waves, particles, momentum) is stepped once, frame by frame, and then looked up. */
export function simulate<S>(seconds: number, step: (t: number, dt: number) => S): (t: number) => S { const rows: S[] = []; for (let f = 0; f <= seconds * FPS; f++) rows.push(step(f / FPS, 1 / FPS)); return (t) => rows[clamp(Math.round(t * FPS), 0, rows.length - 1)]; }
/** Short cut time to film time. */
export const toFilm = (s: number) => { const g = [...CUTS.segments].reverse().find(([at]) => s >= at)!; return g[1] + (s - g[0]); };
let started = false;
export function loadFonts() {
  if (started || !theme.fontFile || typeof document === 'undefined') return; started = true;
  const h = delayRender('font');
  Promise.all([new FontFace('Product', `url(${staticFile(theme.fontFile)})`, {weight: '400 900'}).load(), new FontFace('Mono', `url(${staticFile('jetbrains-mono-latin-wght-normal.woff2')})`, {weight: '100 800'}).load()]).then((f) => { f.forEach((x) => document.fonts.add(x)); continueRender(h); });
}
