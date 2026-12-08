// Local-first learning dataset. One IndexedDB database per wardrobe (personal and sample never mix),
// separate from the wardrobe database so the learning log can be reset without touching garments.
// Sessions and events are keyed by id: writing the same event twice keeps one copy (deduplication).
import { SCHEMA_VERSION, type LearningEvent, type LearningSession } from './contract';
import type { ModelEntry } from './registry';

export interface LearningBackend {
  put(store: 'sessions' | 'events' | 'models' | 'meta', value: object): Promise<boolean>; // false = already there (events) or failed
  all<T>(store: 'sessions' | 'events' | 'models' | 'meta'): Promise<T[]>;
  clear(store: 'sessions' | 'events' | 'models' | 'meta'): Promise<void>;
  delete(store: 'models', key: string): Promise<void>;
}

const KEYS = { sessions: 'sessionId', events: 'eventId', models: 'key', meta: 'id' } as const;

export function memoryBackend(): LearningBackend {
  const data = { sessions: new Map(), events: new Map(), models: new Map(), meta: new Map() } as Record<keyof typeof KEYS, Map<string, object>>;
  return {
    async put(store, value) {
      const key = (value as Record<string, string>)[KEYS[store]]!;
      if (store === 'events' && data.events.has(key)) return false;
      data[store].set(key, structuredClone(value)); return true;
    },
    async all<T>(store: keyof typeof KEYS) { return [...data[store].values()].map(v => structuredClone(v) as T); },
    async clear(store) { data[store].clear(); },
    async delete(store, key) { data[store].delete(key); },
  };
}

export function indexedDbBackend(name: string): LearningBackend {
  let db: Promise<IDBDatabase> | undefined;
  const open = () => db ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      d.createObjectStore('sessions', { keyPath: 'sessionId' });
      d.createObjectStore('events', { keyPath: 'eventId' }).createIndex('sessionId', 'sessionId');
      d.createObjectStore('models', { keyPath: 'key' });
      d.createObjectStore('meta', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const tx = async <T>(store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>) => {
    const d = await open();
    return new Promise<T>((resolve, reject) => {
      const t = d.transaction(store, mode), r = run(t.objectStore(store));
      t.oncomplete = () => resolve(r.result); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error);
    });
  };
  return {
    async put(store, value) {
      if (store === 'events') {
        // add() fails on an existing key: that is the deduplication, not an error.
        try { await tx(store, 'readwrite', s => s.add(value)); return true; } catch { return false; }
      }
      await tx(store, 'readwrite', s => s.put(value)); return true;
    },
    all: <T>(store: string) => tx<T[]>(store, 'readonly', s => s.getAll() as IDBRequest<T[]>),
    async clear(store) { await tx(store, 'readwrite', s => s.clear()); },
    async delete(store, key) { await tx(store, 'readwrite', s => s.delete(key)); },
  };
}

export interface Dataset { schemaVersion: number; exportedAt: string; wardrobe: string; sessions: LearningSession[]; events: LearningEvent[] }

export interface IntegrityReport {
  sessions: number; events: number; ok: boolean;
  orphanEvents: number; unknownCandidates: number; badFeatureLength: number; futureSchema: number; badTimestamps: number;
}
export function checkIntegrity(sessions: LearningSession[], events: LearningEvent[], featureLength: number): IntegrityReport {
  const byId = new Map(sessions.map(s => [s.sessionId, s]));
  let orphan = 0, unknown = 0, length = 0, future = 0, time = 0;
  for (const s of sessions) {
    if (s.schemaVersion > SCHEMA_VERSION) future++;
    if (Number.isNaN(Date.parse(s.createdAt))) time++;
    for (const c of s.candidates) if (c.features.length !== featureLength) length++;
  }
  for (const e of events) {
    if (e.schemaVersion > SCHEMA_VERSION) future++;
    if (Number.isNaN(Date.parse(e.at))) time++;
    const s = byId.get(e.sessionId);
    if (!s) { orphan++; continue; }
    if (e.candidateId && !s.candidates.some(c => c.candidateId === e.candidateId)) unknown++;
  }
  return { sessions: sessions.length, events: events.length, ok: !orphan && !unknown && !length && !future && !time,
    orphanEvents: orphan, unknownCandidates: unknown, badFeatureLength: length, futureSchema: future, badTimestamps: time };
}

/** Merge an exported dataset (e.g. moving from the web app to the iOS app). Existing records win; nothing is deleted. */
export async function importDataset(backend: LearningBackend, data: unknown) {
  const d = data as Partial<Dataset>;
  if (!d || typeof d !== 'object' || !Array.isArray(d.sessions) || !Array.isArray(d.events)) throw Error('학습 데이터 파일이 아니에요.');
  if ((d.schemaVersion ?? 0) > SCHEMA_VERSION) throw Error('더 새로운 버전에서 만든 학습 데이터예요.');
  const have = new Set((await backend.all<LearningSession>('sessions')).map(s => s.sessionId));
  let sessions = 0, events = 0;
  for (const s of d.sessions) if (s?.sessionId && !have.has(s.sessionId)) { await backend.put('sessions', s); sessions++; }
  for (const e of d.events) if (e?.eventId && await backend.put('events', e)) events++;
  return { sessions, events };
}

export async function readDataset(backend: LearningBackend, wardrobe: string): Promise<Dataset> {
  const [sessions, events] = await Promise.all([backend.all<LearningSession>('sessions'), backend.all<LearningEvent>('events')]);
  sessions.sort((a, b) => a.createdAt.localeCompare(b.createdAt)); events.sort((a, b) => a.at.localeCompare(b.at));
  return { schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), wardrobe, sessions, events };
}

export type { ModelEntry };
