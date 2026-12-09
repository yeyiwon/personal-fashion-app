// Living Atelier · real data selectors (wear history, co-occurrence, composition). No invented numbers.
import type { StudioGarment } from '../studio';
import type { Outfit } from '../domain';
import type { WearEntry, OutfitPlan } from '../styleJournal';

export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export function wearStats(id: string, entries: readonly WearEntry[]) {
  const days = [...new Set(entries.filter(e => e.garmentIds.includes(id)).map(e => e.date))].sort();
  return { count: days.length, last: days.at(-1) ?? null };
}
/** Pieces seen together with `id` in wear records and saved looks, most frequent first. */
export function companions(id: string, entries: readonly WearEntry[], outfits: readonly Outfit[], garments: readonly StudioGarment[], limit = 6) {
  const n = new Map<string, number>();
  const add = (ids: readonly string[], w: number) => { if (!ids.includes(id)) return; for (const x of ids) if (x !== id) n.set(x, (n.get(x) ?? 0) + w); };
  for (const e of entries) add(e.garmentIds, 2);
  for (const o of outfits) add(o.garmentIds ?? [], 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([x]) => garments.find(g => g.id === x)).filter((g): g is StudioGarment => !!g).slice(0, limit);
}
export const shortDate = (d: string) => { const [, m, day] = d.split('-'); return `${Number(m)}월 ${Number(day)}일`; };
export function composition<T>(items: readonly T[], key: (t: T) => string) {
  const m = new Map<string, number>(); for (const t of items) m.set(key(t), (m.get(key(t)) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
}
export function addWear(entries: WearEntry[], date: string, ids: string[]): WearEntry[] {
  const i = entries.findIndex(e => e.date === date);
  if (i < 0) return [...entries, { id: 'w-' + date + '-' + Math.random().toString(36).slice(2, 7), date, name: '', note: '', garmentIds: [...new Set(ids)] }];
  const e = entries[i]!; return entries.map((x, k) => (k === i ? { ...e, garmentIds: [...new Set([...e.garmentIds, ...ids])] } : x));
}
export type { WearEntry, OutfitPlan };

/** TEST FIXTURE ONLY: `?agent-preview=sample&living-stress=120` multiplies the sample wardrobe in memory (never
 * stored) so layouts and frame rates can be checked with 100+ pieces. Copies get a shifted colour and a number. */
export function stress<T extends { id: string; name: string; color?: string }>(list: T[]): T[] {
  const q = new URLSearchParams(location.search), n = Number(q.get('living-stress'));
  if (!n || q.get('agent-preview') !== 'sample' || list.length >= n) return list;
  const out = [...list];
  for (let k = 1; out.length < n; k++) for (const g of list) { if (out.length >= n) break;
    const c = g.color && /^#[0-9a-f]{6}$/i.test(g.color) ? '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, parseInt(g.color!.slice(i, i + 2), 16) + ((k * 37 + i * 11) % 60) - 30)).toString(16).padStart(2, '0')).join('') : g.color;
    out.push({ ...g, id: `${g.id}~${k}`, name: `${g.name} ${k + 1}`, color: c }); }
  return out;
}
