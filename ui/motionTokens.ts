/** One set of numbers for every gesture and reveal, so screens respond the same way.
 *  CSS uses the same values as custom properties in ui/brand.css (--motion-*, --recede);
 *  keep the two in step. Distances in CSS px, velocities in px/ms, durations in seconds (Motion). */
export {SPRINGS} from '../core/interaction/physics';

export const DISMISS={distance:64,velocity:.65,minFlick:28} as const;
/** Ease-out for things that arrive or open (no overshoot). */
export const EASE_OUT=[.22,1,.36,1] as const;
/** Ease-in for things that leave. */
export const EASE_IN=[.4,0,1,1] as const;
/** Step between items that appear in order; capped so long lists never feel slow. */
export const STAGGER={step:.03,max:8} as const;
/** Mirrors --motion-press/state/reveal/release/space/exit. Small state changes never bounce;
 *  only spatial moves (an object released by a finger) settle with a spring. */
export const DURATION={press:.12,exit:.16,state:.22,reveal:.32,release:.34,space:.52} as const;
