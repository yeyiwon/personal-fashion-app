// YEIWON CORE · Interaction physics (no DOM, no product imports).
// Springs integrate position and velocity so a gesture can be released mid-motion and a running
// animation can be retargeted without a jump (interruptible). Rubber-banding gives resistance past
// an edge; projection decides where a flick would come to rest.

export interface SpringConfig { stiffness: number; damping: number; mass: number }
export const SPRINGS = {
  /** settles quickly without overshoot — controls that change shape */
  snap: { stiffness: 520, damping: 44, mass: 1 },
  /** a little give — objects released by a finger */
  release: { stiffness: 340, damping: 24, mass: 1 },
  /** visible overshoot — shapes that bloom out of one another and settle with a small bounce */
  bloom: { stiffness: 420, damping: 22, mass: 1 },
} satisfies Record<string, SpringConfig>;

/** One semi-implicit Euler step (stable for UI stiffness at 60–120 Hz). */
export function springStep(x: number, v: number, target: number, dt: number, c: SpringConfig = SPRINGS.release) {
  const a = (-c.stiffness * (x - target) - c.damping * v) / c.mass;
  const nv = v + a * dt;
  return { x: x + nv * dt, v: nv };
}
/** Samples a spring from x0 (with initial velocity v0) until it rests; used for WAAPI keyframes. */
export function springKeyframes(x0: number, target: number, v0 = 0, c: SpringConfig = SPRINGS.release, fps = 60, maxMs = 1200) {
  const out: number[] = [x0]; let x = x0, v = v0; const dt = 1 / fps;
  for (let t = 0; t < maxMs / 1000; t += dt) {
    ({ x, v } = springStep(x, v, target, dt, c));
    out.push(x);
    if (Math.abs(x - target) < 0.25 && Math.abs(v) < 2) break;
  }
  out[out.length - 1] = target;
  return out;
}
/** Resistance past a limit: the further you pull, the less it moves (iOS-like, constant 0.55). */
export function rubberband(offset: number, limit: number, c = 0.55) {
  if (Math.abs(offset) <= limit) return offset;
  const over = Math.abs(offset) - limit, sign = Math.sign(offset);
  return sign * (limit + (1 - 1 / ((over * c) / Math.max(1, limit) + 1)) * Math.max(1, limit));
}
/** Where a flick would come to rest with exponential deceleration (UIScrollView normal rate). */
export const project = (v: number, rate = 0.998) => (v / 1000) * rate / (1 - rate);
/** Choose a snap point from position + projected momentum. */
export function snapTo(points: number[], x: number, v = 0) {
  const p = x + project(v);
  return points.reduce((best, s) => (Math.abs(s - p) < Math.abs(best - p) ? s : best), points[0]);
}
/** Quadratic Bézier arc between two points, lifted by `lift` px at the middle (flights). */
export function arc(from: { x: number; y: number }, to: { x: number; y: number }, lift: number, steps = 24) {
  const c = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - lift };
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps, u = 1 - t;
    return { x: u * u * from.x + 2 * u * t * c.x + t * t * to.x, y: u * u * from.y + 2 * u * t * c.y + t * t * to.y, t };
  });
}
