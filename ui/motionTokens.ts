/** One set of numbers for every gesture and reveal, so screens respond the same way.
 *  Distances in CSS px, velocities in px/ms. */
export const DISMISS={distance:64,velocity:.65,minFlick:28} as const;
/** Ease-out for things that arrive or open (no overshoot). */
export const EASE_OUT=[.22,1,.36,1] as const;
/** Step between items that appear in order; capped so long lists never feel slow. */
export const STAGGER={step:.03,max:8} as const;
