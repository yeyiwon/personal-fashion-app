import {useSyncExternalStore} from 'react';
import {spring} from 'motion';

// Product timings are shared across surfaces. They never gate data or keyboard input.
export const livingMaterial = {
  characterInterval: 20,
  initialBlur: 0,
  revealDuration: 260,
  dateTravel: 360,
  dateStretch: 1.025,
  surfaceTravel: 625,
  sheetTravel: 450,
  surfaceElasticity: .75,
  colorTravel: 600,
  light: .95,
  organic: .65,
} as const;

// Liquid (2026-12): a lens that glides and settles in one soft breath. Damping ratio ≈ .83, so it arrives
// with a barely visible settle instead of a hard stop or a bounce.
export const lensSpring={type:"spring",stiffness:320,damping:28,mass:.9} as const;
export const lightParallax=.46;
// The navigation lens moves like every other lens (was more elastic: damping 21).
export const dockLensSpring=lensSpring;
export const softEase=[.2,.75,.25,1] as const;
export const softTransition={duration:.36,ease:softEase} as const;
export const softTiming='cubic-bezier(.2,.75,.25,1)';

export const surfaceSpring = {
  type: 'spring', duration: livingMaterial.surfaceTravel / 1000,
  bounce: .08,   // surfaces settle softly, never spring back visibly
} as const;

export const sheetResizeTransition = 'height ' + spring({
  duration: livingMaterial.sheetTravel,
  bounce: surfaceSpring.bounce,
  keyframes: [0, 1],
}).toString();

// Motion's hook snapshots the preference at mount. Navigation also follows live OS changes.
const reducedQuery='(prefers-reduced-motion: reduce)';
function subscribeMotion(change:()=>void){
  const preference=matchMedia(reducedQuery);
  preference.addEventListener('change',change);
  return ()=>preference.removeEventListener('change',change);
}
export function useSystemReducedMotion(){
  return useSyncExternalStore(subscribeMotion,()=>matchMedia(reducedQuery).matches,()=>true);
}
