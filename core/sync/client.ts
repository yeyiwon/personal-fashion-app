// YEIWON CORE · Sync · client engine: local edits are recorded immediately (works offline), a queue pushes them
// with exponential backoff, pulls advance a cursor. The status it reports is only what actually happened — no
// progress numbers are invented.
import { createClock, encode } from './clock';
import { key, mergePulled, type Conflict, type SyncRecord } from './protocol';

export type SyncStatus = { state: 'local-only' } | { state: 'idle'; lastSync: string | null; pending: number } | { state: 'syncing'; pending: number }
  | { state: 'offline'; pending: number; retryAt: number } | { state: 'error'; pending: number; message: string; retryAt: number } | { state: 'signed-out' };
export interface Transport {
  push(records: SyncRecord[]): Promise<{ results: { key: string; result: string; rev: string }[] }>;
  pull(after: number): Promise<{ records: SyncRecord[]; cursor: number; more: boolean }>;
}
export class TransportError extends Error { constructor(message: string, readonly kind: 'offline' | 'auth' | 'server' | 'client') { super(message); } }

export function createSyncClient(device: string, opts: { now?: () => number; backoffMs?: number[] } = {}) {
  const now = opts.now ?? Date.now, backoff = opts.backoffMs ?? [2000, 5000, 15000, 60000, 300000];
  const clock = createClock(device, now);
  const records = new Map<string, SyncRecord>(), dirty = new Set<string>(), conflicts: Conflict[] = [];
  let cursor = 0, failures = 0, lastSync: string | null = null, status: SyncStatus = { state: 'idle', lastSync: null, pending: 0 };
  const set = (s: SyncStatus) => { status = s; };
  return {
    edit(kind: string, id: string, body: unknown, deleted = false) {
      const k = kind + '#' + id, prev = records.get(k);
      const rec: SyncRecord = { kind, id, rev: encode(clock.tick()), base: dirty.has(k) ? prev?.base ?? null : prev?.rev ?? null, ...(deleted ? { deleted: true } : { body }) };
      records.set(k, rec); dirty.add(k); if (status.state === 'idle') set({ state: 'idle', lastSync, pending: dirty.size });
      return rec;
    },
    get: (kind: string, id: string) => { const r = records.get(kind + '#' + id); return r && !r.deleted ? r.body : undefined; },
    all: () => [...records.values()].filter(r => !r.deleted),
    status: () => status, conflicts: () => conflicts.slice(), pending: () => dirty.size,
    /** One sync round: push dirty records, then pull until caught up. Safe to call repeatedly (idempotent). */
    async sync(t: Transport) {
      set({ state: 'syncing', pending: dirty.size });
      try {
        const batch = [...dirty].slice(0, 100).map(k => records.get(k)!);
        if (batch.length) {
          const { results } = await t.push(batch);
          for (const r of results) {
            const mine = records.get(r.key);
            if (!mine) continue;
            if (r.result === 'applied' || r.result === 'duplicate' || r.result === 'conflict_won') { if (mine.rev === r.rev) { dirty.delete(r.key); records.set(r.key, { ...mine, base: null }); } }
            else if (r.result === 'conflict_kept_server') dirty.delete(r.key); // the server's version comes back on pull; mine is in the server's conflict list
          }
        }
        for (let more = true; more;) {
          const p = await t.pull(cursor);
          for (const r of p.records) clockObserve(r);
          const m = mergePulled(records, dirty, p.records); conflicts.push(...m.conflicts);
          cursor = p.cursor; more = p.more;
        }
        failures = 0; lastSync = new Date(now()).toISOString();
        set({ state: 'idle', lastSync, pending: dirty.size });
      } catch (e) {
        const wait = backoff[Math.min(failures++, backoff.length - 1)]!;
        if (e instanceof TransportError && e.kind === 'auth') set({ state: 'signed-out' });
        else if (e instanceof TransportError && e.kind === 'offline') set({ state: 'offline', pending: dirty.size, retryAt: now() + wait });
        else set({ state: 'error', pending: dirty.size, message: e instanceof Error ? e.message : String(e), retryAt: now() + wait });
      }
      return status;
    },
    debugKey: key,
  };
  function clockObserve(r: SyncRecord) { const [t, c, ...d] = r.rev.split(':'); clock.observe({ t: Number(t), c: Number(c), d: d.join(':') }); }
}
