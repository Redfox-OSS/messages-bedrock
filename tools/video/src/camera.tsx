import React from 'react';
import {AbsoluteFill} from 'remotion';
import {inOut, lerp, ramp} from './util';
/** The point on the subject (x, y in dp) held at (sx, sy) on the frame, at `s` pixels per dp, turned by rx, ry, rz degrees. */
export type Cam = {x: number; y: number; s: number; rx: number; ry: number; rz: number; sx: number; sy: number};
export const cam = (x: number, y: number, s: number, o: Partial<Cam> = {}): Cam => ({x, y, s, rx: 0, ry: 0, rz: 0, sx: 1345, sy: 540, ...o});
const blend = (a: Cam, b: Cam, k: number): Cam => ({x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), s: Math.exp(lerp(Math.log(a.s), Math.log(b.s), k)), rx: lerp(a.rx, b.rx, k), ry: lerp(a.ry, b.ry, k), rz: lerp(a.rz, b.rz, k), sx: lerp(a.sx, b.sx, k), sy: lerp(a.sy, b.sy, k)});
/** [start, length, where to, where it drifts until the next move]. Give every hold a drift: a still camera looks like a slide. */
export type Move = [number, number, Cam, Cam?];
export function camera(moves: Move[], end: number, t: number): Cam {
  let c = moves[0][2];
  moves.forEach(([at, len, to, drift], i) => { if (t < at) return; const next = moves[i + 1]?.[0] ?? end; c = blend(c, drift ? blend(to, drift, ramp(t, at + len * 0.5, next + 1)) : to, inOut(ramp(t, at, at + len))); });
  return c;
}
/** Lays the subject out at 3x, so close-ups up to s = 3 or so stay sharp. Children are in dp. */
export const Stage: React.FC<{c: Cam; w: number; h: number; opacity?: number; shake?: number; children: React.ReactNode}> = ({c, w, h, opacity = 1, shake = 0, children}) => (
  <AbsoluteFill style={{perspective: 2600, perspectiveOrigin: `${c.sx}px ${c.sy}px`, opacity}}>
    <div style={{position: 'absolute', left: c.sx, top: c.sy + shake, width: 0, height: 0, transformStyle: 'preserve-3d', transform: `rotateX(${c.rx}deg) rotateY(${c.ry}deg) rotateZ(${c.rz}deg) scale3d(${c.s / 3},${c.s / 3},${c.s / 3})`}}>
      {/* zoom scales left and top too, so these stay in dp */}
      <div style={{position: 'absolute', left: -c.x, top: -c.y, width: w, height: h, zoom: 3, transformStyle: 'preserve-3d'} as React.CSSProperties}>{children}</div>
    </div>
  </AbsoluteFill>);
