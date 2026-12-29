import React from 'react';
// A plain phone with real thickness: 360 x 780 dp of screen in a 380 x 800 body. No maker's marks.
export const Phone: React.FC<{awake: number; children: React.ReactNode; above?: React.ReactNode; below?: React.ReactNode}> = ({awake, children, above, below}) => (
  <div style={{position: 'absolute', left: -10, top: -10, width: 380, height: 800, transformStyle: 'preserve-3d'}}>
    <div style={{position: 'absolute', left: 10, top: 0, transformStyle: 'preserve-3d'}}>{below}</div>
    {Array.from({length: 13}, (_, i) => <div key={i} style={{position: 'absolute', inset: i % 12 ? 0 : 0.8, borderRadius: 54, transform: `translateZ(${-i * 0.85}px)`, background: i === 0 ? '#0a0a0b' : i === 1 ? '#8b918d' : i > 10 ? '#3f4442' : '#5b615e'}} />)}
    <div style={{position: 'absolute', inset: 0, borderRadius: 54, boxShadow: 'inset 0 0 0 1.5px #9aa19d, inset 0 0 0 3px #2a2c2b', background: '#060607', transform: 'translateZ(.4px)'}} />
    <div style={{position: 'absolute', left: 10, top: 10, width: 360, height: 780, borderRadius: 44, overflow: 'hidden', background: '#050506', transform: 'translateZ(.8px)'}}>
      <div style={{position: 'absolute', inset: 0, opacity: awake}}>{children}</div>
      <div style={{position: 'absolute', left: 174, top: 11, width: 12, height: 12, borderRadius: 6, background: '#000', boxShadow: 'inset 0 0 0 1.5px #17181a'}} />
      <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(115deg, rgba(255,255,255,.13) 0%, rgba(255,255,255,.03) 32%, rgba(255,255,255,0) 33%)', opacity: 1 - awake * 0.85}} />
    </div>
    {/* things that step out of the screen, such as a notification */}
    <div style={{position: 'absolute', left: 10, top: 10, transformStyle: 'preserve-3d', transform: 'translateZ(2px)'}}>{above}</div>
  </div>);
