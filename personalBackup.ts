// Personalization in the wardrobe backup (STEP 04): stated memories, their metadata, inferred-taste
// inputs and corrections. Body measurements and photos are not part of this section.
// Restore merges and never overwrites: lists are unioned, maps keep the values already on this device.
export const PERSONAL_KEYS = ['agent.notes', 'agent.omittedMemories', 'agent.memoryMeta', 'agent.favorites', 'agent.manual',
  'look.wear', 'look.feedback', 'look.preferences', 'taste.events', 'taste.suppressed',
  'look.plans', 'look.journeys', 'look-layouts', 'purchase.candidates', 'laundry'] as const;
type Key = (typeof PERSONAL_KEYS)[number];
export type PersonalSection = Partial<Record<Key, unknown>>;

const MAX_BYTES = 10 * 1024 * 1024; // everything a browser's localStorage can hold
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
  // A trip or wishlist row edited on this device keeps its own version.
  const id = (x: unknown) => (x as { id?: unknown } | null)?.id;
  return [...base, ...incoming.filter(x => !base.some(y => (id(x) !== undefined && id(x) === id(y)) || same(x, y)))];
}
function keepExisting(current: unknown, incoming: unknown) {
  const base = current && typeof current === 'object' && !Array.isArray(current) ? current as Record<string, unknown> : {};
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return base;
  return { ...incoming as Record<string, unknown>, ...base };
}

type WearRecord = {id:string; date:string; garmentIds:string[]};
type BackupSection = PersonalSection & {'look.wear'?: WearRecord[]};

export function validatePersonal(section: unknown): BackupSection | undefined {
  if (section == null) return;
  if (typeof section !== 'object' || Array.isArray(section))
    throw Error('개인화 백업 형식을 확인해 주세요.');
  if (JSON.stringify(section).length > MAX_BYTES) throw Error('개인화 데이터가 너무 커서 복원하지 않았어요.');
  const data=section as BackupSection;
  const wear=data['look.wear'];
  if (wear!==undefined && (!Array.isArray(wear) || wear.some(row=>
    !row || typeof row.id!=='string' || !row.id || typeof row.date!=='string' ||
    !Array.isArray(row.garmentIds) || row.garmentIds.some(id=>typeof id!=='string'||!id))))
    throw Error('착용 기록이 손상되어 복원을 취소했어요.');
  return data;
}

function mergeWear(current: unknown, incoming: WearRecord[]) {
  if (current!==null && !Array.isArray(current)) throw Error('기기 착용 기록을 확인해 주세요.');
  const rows: WearRecord[]=Array.isArray(current)?[...current]:[];
  const ids=new Set(rows.map(row=>row?.id));
  for(const row of incoming){
    if(ids.has(row.id))continue;
    ids.add(row.id);
    rows.push(row);
  }
  return rows;
}

/** Validates the section's shape and merges it into this device's scoped storage. Returns keys changed. */
export function restorePersonal(section: unknown, prefix: string, mode: string, storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage) {
  const data=validatePersonal(section);
  if(!data)return [];
  const changed: Key[] = [];
  for (const key of PERSONAL_KEYS) {
    const incoming = data[key];
    if (incoming === undefined) continue;
    const k = storageKey(prefix, mode, key);
    const current:unknown=JSON.parse(storage.getItem(k) ?? 'null');
    const merged = key==='look.wear' ? mergeWear(current,data['look.wear']!) : Array.isArray(incoming) ? union(current, incoming) : keepExisting(current, incoming);
    if (!same(merged, current)) { storage.setItem(k, JSON.stringify(merged)); changed.push(key); }
  }
  return changed;
}
