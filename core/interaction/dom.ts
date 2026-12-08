// YEIWON CORE · DOM interaction helpers: object flight, shared-element transition, number roll.
// All are interruptible, keep the real element in the layout (only a visual clone moves), and fall
// back to an instant state change under prefers-reduced-motion or without browser support.
import { flushSync } from 'react-dom';
import { arc } from './physics';

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const flights = new Set<Animation>();

/** A visual copy of `from` travels along an arc into `to`, shrinking to its size; `to` then pulses once. */
export function fly(from: Element | null, to: Element | null, o: { lift?: number; ms?: number; onLand?: () => void } = {}) {
  if (!from || !to || reduced() || typeof (from as HTMLElement).animate !== 'function') { o.onLand?.(); return null; }
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  if (!a.width || !b.width) { o.onLand?.(); return null; }
  const ghost = from.cloneNode(true) as HTMLElement;
  ghost.removeAttribute('id'); ghost.setAttribute('aria-hidden', 'true');
  Object.assign(ghost.style, { position: 'fixed', left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px', margin: '0', zIndex: '2147483000', pointerEvents: 'none', transformOrigin: '0 0', viewTransitionName: 'none' });
  document.body.appendChild(ghost);
  const scale = Math.min(b.width / a.width, b.height / a.height);
  const end = { x: b.left + (b.width - a.width * scale) / 2, y: b.top + (b.height - a.height * scale) / 2 };
  const path = arc({ x: a.left, y: a.top }, end, o.lift ?? Math.min(140, Math.abs(a.top - end.y) * 0.35 + 40));
  const anim = ghost.animate(path.map(p => ({ transform: `translate(${p.x - a.left}px,${p.y - a.top}px) scale(${1 + (scale - 1) * p.t})`, opacity: p.t > 0.92 ? 1 - (p.t - 0.92) / 0.08 : 1 })),
    { duration: o.ms ?? 520, easing: 'cubic-bezier(.3,.6,.25,1)', fill: 'forwards' });
  flights.add(anim);
  const land = () => { flights.delete(anim); ghost.remove(); o.onLand?.(); pulse(to); };
  anim.onfinish = land; anim.oncancel = () => { flights.delete(anim); ghost.remove(); o.onLand?.(); };
  return anim;
}
/** Finish every running flight now (e.g. before navigating away) — no orphaned clones. */
export function settleFlights() { for (const a of [...flights]) a.finish(); }
export function pulse(el: Element | null, scale = 1.08) {
  if (!el || reduced() || typeof (el as HTMLElement).animate !== 'function') return;
  (el as HTMLElement).animate([{ transform: 'scale(1)' }, { transform: `scale(${scale})` }, { transform: 'scale(1)' }], { duration: 320, easing: 'cubic-bezier(.3,.7,.3,1)' });
}

// ---- Shared element across a state change (View Transition API; Safari 18+, Chrome 111+).
let pending: string | null = null;
/** The name a destination should wear on its next render (read once by the target). */
export const takeSharedName = () => { const n = pending; return n; };
export function sharedTransition(from: HTMLElement | null, name: string, change: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
  if (!from || !doc.startViewTransition || reduced()) { change(); return; }
  const safe = name.replace(/[^a-zA-Z0-9_-]/g, '_');
  from.style.viewTransitionName = safe; pending = safe;
  const t = doc.startViewTransition(() => { from.style.viewTransitionName = ''; flushSync(change); });
  t.finished.finally(() => { pending = null; document.querySelectorAll<HTMLElement>(`[style*="${safe}"]`).forEach(el => { el.style.viewTransitionName = ''; }); });
}
/** Several elements at once (selected garments → workspace pieces): names are `prefix-id`. */
export function sharedGroup(pairs: { el: HTMLElement | null; id: string }[], prefix: string, change: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
  const live = pairs.filter(p => p.el);
  if (!live.length || !doc.startViewTransition || reduced()) { change(); return; }
  const name = (id: string) => (prefix + '-' + id).replace(/[^a-zA-Z0-9_-]/g, '_');
  for (const p of live) p.el!.style.viewTransitionName = name(p.id);
  groupNames = new Set(live.map(p => name(p.id)));
  const t = doc.startViewTransition(() => { for (const p of live) p.el!.style.viewTransitionName = ''; flushSync(change); });
  t.finished.finally(() => { groupNames = new Set(); });
}
let groupNames = new Set<string>();
/** Destination side: the name for `prefix-id` while a group transition is running, else undefined. */
export const groupName = (prefix: string, id: string) => { const n = (prefix + '-' + id).replace(/[^a-zA-Z0-9_-]/g, '_'); return groupNames.has(n) ? n : undefined; };
