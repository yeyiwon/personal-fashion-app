// Personalization in the wardrobe backup (STEP 04): stated memories, their metadata, inferred-taste
// inputs and corrections. Body measurements and photos are not part of this section.
// Restore merges and never overwrites: lists are unioned, maps keep the values already on this device.
export const PERSONAL_KEYS = ['agent.notes', 'agent.omittedMemories', 'agent.memoryMeta', 'agent.favorites', 'agent.manual',
  'look.wear', 'look.feedback', 'look.preferences', 'taste.events', 'taste.suppressed'] as const;
type Key = (typeof PERSONAL_KEYS)[number];
export type PersonalSection = Partial<Record<Key, unknown>>;

const MAX_BYTES = 2 * 1024 * 1024;
const storageKey = (prefix: string, mode: string, key: string) => prefix + mode + '.' + key;

export function collectPersonal(prefix: string, mode: string, storage: Pick<Storage, 'getItem'> = localStorage): PersonalSection {
  const out: PersonalSection = {};
  for (const key of PERSONAL_KEYS) {
    const raw = storage.getItem(storageKey(prefix, mode, key));
    if (raw === null) continue;
    try { out[key] = JSON.parse(raw); } catch { /* skip unreadable entries */ }
  }
  return out;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
function union(current: unknown, incoming: unknown) {
  const base = Array.isArray(current) ? current : [];
  if (!Array.isArray(incoming)) return base;
  return [...base, ...incoming.filter(x => !base.some(y => same(x, y)))];
}
function keepExisting(current: unknown, incoming: unknown) {
  const base = current && typeof current === 'object' && !Array.isArray(current) ? current as Record<string, unknown> : {};
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return base;
  return { ...incoming as Record<string, unknown>, ...base };
}

/** Validates the section's shape and merges it into this device's scoped storage. Returns keys changed. */
export function restorePersonal(section: unknown, prefix: string, mode: string, storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage) {
  if (!section || typeof section !== 'object' || Array.isArray(section)) return [];
  if (JSON.stringify(section).length > MAX_BYTES) throw Error('개인화 데이터가 너무 커서 복원하지 않았어요.');
  const changed: Key[] = [];
  for (const key of PERSONAL_KEYS) {
    const incoming = (section as Record<string, unknown>)[key];
    if (incoming === undefined) continue;
    const k = storageKey(prefix, mode, key);
    let current: unknown;
    try { current = JSON.parse(storage.getItem(k) ?? 'null'); } catch { current = null; }
    const merged = Array.isArray(incoming) ? union(current, incoming) : keepExisting(current, incoming);
    if (!same(merged, current)) { storage.setItem(k, JSON.stringify(merged)); changed.push(key); }
  }
  return changed;
}
