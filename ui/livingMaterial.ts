import {useSyncExternalStore} from 'react';
import {spring} from 'motion';

// Product timings are shared across surfaces. They never gate data or keyboard input.
export const livingMaterial = {
  characterInterval: 20,
  initialBlur: 1.5,
  revealDuration: 550,
  dateTravel: 360,
  dateStretch: 1.025,
  surfaceTravel: 625,
  sheetTravel: 450,
  surfaceElasticity: .75,
  colorTravel: 600,
  light: .95,
  organic: .65,
} as const;

// Elasticity 40 keeps one visible overshoot within a half-second gesture.
export const lensSpring={type:"spring",stiffness:405,damping:33-20*.40,mass:.9} as const;
export const lightParallax=.46;
// The navigation lens is more elastic than ordinary controls.
export const dockLensSpring={...lensSpring,damping:33-20*.59} as const;
export const softEase=[.2,.75,.25,1] as const;
export const softTransition={duration:.36,ease:softEase} as const;
export const softTiming='cubic-bezier(.2,.75,.25,1)';

export const surfaceSpring = {
  type: 'spring', duration: livingMaterial.surfaceTravel / 1000,
  bounce: livingMaterial.surfaceElasticity * .12,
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
