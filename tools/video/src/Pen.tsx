import React from 'react';
import {inOut, ramp, smooth} from './util';
import {theme} from './theme';
/** One stroke of the red pen, drawn from `at` over `len` seconds. `wipe` is for strokes that run left to right in a stretched box: their
 *  width stays even. The others are traced along the path, so their box must keep its proportions; `w` is then in the box's units. */
export const Pen: React.FC<{t: number; at: number; len: number; d: string; w: number; box: [number, number, number, number]; style?: React.CSSProperties; color?: string; off?: number; wipe?: boolean}> = ({t, at, len, d, w, box, style, color = theme.red, off, wipe}) => {
  const p = smooth(ramp(t, at, at + len)); if (p <= 0) return null;
  return <svg viewBox={box.join(' ')} preserveAspectRatio={wipe ? 'none' : 'xMidYMid meet'} style={{overflow: 'visible', ...style, opacity: off ? 1 - inOut(ramp(t, off, off + 0.25)) : 1, clipPath: wipe ? `inset(-40% ${103 - p * 108}% -40% -5%)` : undefined}}><path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" {...(wipe ? {vectorEffect: 'non-scaling-stroke'} : {pathLength: 1, strokeDasharray: '1 2', strokeDashoffset: 1 - p})} /></svg>;
};
