// YEIWON CORE · Sync · hybrid logical clock (CORE). Orders edits across devices even when wall clocks drift:
// a stamp is (wall ms, counter, device). Comparing two stamps is a total order.
export interface Stamp { t: number; c: number; d: string }
export const compare = (a: Stamp, b: Stamp) => a.t - b.t || a.c - b.c || (a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
export const encode = (s: Stamp) => `${String(s.t).padStart(15, '0')}:${String(s.c).padStart(5, '0')}:${s.d}`;
export function decode(x: string): Stamp { const [t, c, ...d] = x.split(':'); return { t: Number(t), c: Number(c), d: d.join(':') }; }
export function createClock(device: string, now: () => number = Date.now) {
  let last: Stamp = { t: 0, c: 0, d: device };
  return {
    /** A stamp for a local edit. */
    tick(): Stamp { const t = Math.max(now(), last.t); last = { t, c: t === last.t ? last.c + 1 : 0, d: device }; return last; },
    /** Fold in a stamp seen from elsewhere so later local edits order after it. */
    observe(r: Stamp) { const t = Math.max(now(), last.t, r.t); last = { t, c: t === last.t && t === r.t ? Math.max(last.c, r.c) + 1 : t === last.t ? last.c + 1 : t === r.t ? r.c + 1 : 0, d: device }; },
    peek: () => last,
  };
}
