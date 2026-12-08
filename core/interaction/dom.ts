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

// ---- FLIP for a set of keyed children (month ↔ week, list reorder). Interruptible: rects are read from
// the current *visual* position, running animations are cancelled, and removed children leave a fading
// ghost so nothing pops. The container's height is animated too, so content below follows continuously.
const ghosts = new WeakMap<Element, HTMLElement[]>();
export function flipChildren(container: HTMLElement | null, selector: string, change: () => void,
  o: { key?: (el: HTMLElement) => string; anchor?: string; ms?: number; easing?: string } = {}) {
  if (!container || reduced() || typeof container.animate !== 'function') { change(); return; }
  const key = o.key ?? ((el: HTMLElement) => el.dataset.flip ?? '');
  const ms = o.ms ?? 420, easing = o.easing ?? 'cubic-bezier(.3,.7,.2,1)';
  for (const g of ghosts.get(container) ?? []) g.remove();
  const before = new Map<string, { r: DOMRect; el: HTMLElement }>();
  for (const el of container.querySelectorAll<HTMLElement>(selector)) before.set(key(el), { r: el.getBoundingClientRect(), el });
  const h0 = container.getBoundingClientRect().height;
  for (const a of container.getAnimations({ subtree: true })) if ((a as Animation & { id: string }).id === 'flip') a.cancel();
  flushSync(change);
  const h1 = container.getBoundingClientRect().height;
  const after = [...container.querySelectorAll<HTMLElement>(selector)];
  const anchor = o.anchor ? after.find(el => key(el) === o.anchor) : undefined;
  const anchorBefore = o.anchor ? before.get(o.anchor)?.r : undefined;
  const ar = anchor?.getBoundingClientRect();
  const dyAnchor = ar && anchorBefore ? anchorBefore.top - ar.top : 0;
  const mark = (a: Animation) => { (a as Animation & { id: string }).id = 'flip'; return a; };
  for (const el of after) {
    const k = key(el), b = before.get(k)?.r, r = el.getBoundingClientRect();
    if (b) {
      const dx = b.left - r.left, dy = b.top - r.top;
      if (Math.abs(dx) + Math.abs(dy) > .5) mark(el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: ms, easing }));
    } else {
      // New children grow out of the anchor's old row, staggered by distance from it.
      const dist = ar ? Math.abs(r.top - ar.top) : 0;
      mark(el.animate([{ opacity: 0, transform: `translateY(${dyAnchor ? Math.sign(r.top - (ar?.top ?? 0)) * -10 : 6}px) scale(.96)` }, { opacity: 1, transform: 'none' }],
        { duration: ms * .8, delay: Math.min(140, dist * .35), easing, fill: 'backwards' }));
    }
  }
  const gone = [...before].filter(([k]) => !after.some(el => key(el) === k));
  const made: HTMLElement[] = [];
  for (const [, { r, el }] of gone) {
    const g = el.cloneNode(true) as HTMLElement;
    g.setAttribute('aria-hidden', 'true'); g.removeAttribute('data-flip'); g.removeAttribute('data-day');
    Object.assign(g.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', margin: '0', pointerEvents: 'none', zIndex: '3' });
    document.body.appendChild(g); made.push(g);
    const toward = ar ? (ar.top - r.top) * .35 : 0;
    const a = g.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateY(${toward}px) scale(.94)` }], { duration: ms * .55, easing, fill: 'forwards' });
    a.onfinish = a.oncancel = () => g.remove();
  }
  ghosts.set(container, made);
  if (Math.abs(h1 - h0) > 1) mark(container.animate([{ height: h0 + 'px', overflow: 'clip' }, { height: h1 + 'px', overflow: 'clip' }], { duration: ms, easing }));
}
