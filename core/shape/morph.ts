// YEIWON CORE · Shape · interruptible morph of a set of rounded rects: every edge (x, width, …) is its own
// spring (core/interaction/physics), so a new target mid-flight keeps position AND velocity. Pure state; the
// caller drives it from requestAnimationFrame and renders the resulting field.
import { springStep, SPRINGS, type SpringConfig } from '../interaction/physics';
import type { RoundRect } from './sdf';
type Key = 'cx' | 'cy' | 'hx' | 'hy' | 'r' | 'weight';
const KEYS: Key[] = ['cx', 'cy', 'hx', 'hy', 'r', 'weight'];
export interface MorphState { cur: Record<string, Record<Key, number>>; vel: Record<string, Record<Key, number>>; target: Record<string, Record<Key, number>> }
const full = (s: RoundRect): Record<Key, number> => ({ cx: s.cx, cy: s.cy, hx: s.hx, hy: s.hy, r: s.r, weight: s.weight ?? 1 });
export function createMorph(shapes: Record<string, RoundRect>): MorphState {
  const cur: MorphState['cur'] = {}, vel: MorphState['vel'] = {}, target: MorphState['target'] = {};
  for (const [k, s] of Object.entries(shapes)) { cur[k] = full(s); target[k] = full(s); vel[k] = { cx: 0, cy: 0, hx: 0, hy: 0, r: 0, weight: 0 }; }
  return { cur, vel, target };
}
/** Set new targets (any time). A shape that is new starts from `from` (e.g. its neighbour) or from itself at weight 0. */
export function retarget(m: MorphState, shapes: Record<string, RoundRect>, from?: (key: string) => RoundRect | undefined) {
  for (const [k, s] of Object.entries(shapes)) {
    if (!m.cur[k]) { const o = from?.(k) ?? { ...s, weight: 0 }; m.cur[k] = full({ ...o, weight: o.weight ?? 0 }); m.vel[k] = { cx: 0, cy: 0, hx: 0, hy: 0, r: 0, weight: 0 }; }
    m.target[k] = full(s);
  }
  return m;
}
/** Advance dt seconds. Returns true while anything still moves. */
export function step(m: MorphState, dt: number, c: SpringConfig = SPRINGS.snap) {
  let moving = false;
  for (const k of Object.keys(m.target)) for (const p of KEYS) {
    const t = m.target[k]![p], { x, v } = springStep(m.cur[k]![p], m.vel[k]![p], t, dt, c);
    if (Math.abs(x - t) < .05 && Math.abs(v) < .5) { m.cur[k]![p] = t; m.vel[k]![p] = 0; } else { m.cur[k]![p] = x; m.vel[k]![p] = v; moving = true; }
  }
  return moving;
}
export const snapshot = (m: MorphState): Record<string, RoundRect> => Object.fromEntries(Object.entries(m.cur).map(([k, s]) => [k, { ...s }]));
export function settle(m: MorphState) { for (const k of Object.keys(m.target)) { m.cur[k] = { ...m.target[k]! }; m.vel[k] = { cx: 0, cy: 0, hx: 0, hy: 0, r: 0, weight: 0 }; } }
