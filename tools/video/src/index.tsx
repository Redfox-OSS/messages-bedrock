import React from 'react';
import {Composition, registerRoot} from 'remotion';
import {Film} from './Film';
import {CUTS, FPS, T} from './util';
const frames = (s: number) => Math.round(s * FPS);
registerRoot(() => <>
  <Composition id="Film" component={Film} durationInFrames={frames(T.duration)} fps={FPS} width={1920} height={1080} defaultProps={{}} />
  <Composition id="Short" component={Film} durationInFrames={frames(CUTS.duration)} fps={FPS} width={1080} height={1350} defaultProps={{tall: true}} />
</>);
