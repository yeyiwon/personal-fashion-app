// YEIWON CORE · Sync · reference server logic over a storage adapter. The same function runs in the local dev
// server (memory adapter) and in a Lambda (DynamoDB adapter): only the adapter changes.
import { decide, key, type SyncRecord } from './protocol';

export interface Change { seq: number; record: SyncRecord }
export interface SyncStore {
  get(user: string, k: string): Promise<SyncRecord | undefined>;
  /** Atomically: conditional write of the record (only if the stored rev still equals `expected`; null = must not
   *  exist) AND its change-log entry. Returns the log sequence number, or null when the condition failed. A record
   *  without a log entry would never reach other devices, so the two must not be separable. */
  commit(user: string, rec: SyncRecord, expected: string | null): Promise<number | null>;
  changes(user: string, after: number, limit: number): Promise<Change[]>;
  conflict(user: string, c: { kept: SyncRecord; other: SyncRecord; at: string }): Promise<void>;
}
export const LIMITS = { batch: 100, recordBytes: 64 * 1024 };

export async function push(store: SyncStore, user: string, records: readonly SyncRecord[], now = new Date().toISOString()) {
  if (records.length > LIMITS.batch) throw Object.assign(Error('batch too large'), { status: 413 });
  const results: { key: string; result: string; rev: string }[] = [];
  for (const r of records) {
    if (!r.kind || !r.id || !r.rev) throw Object.assign(Error('invalid record'), { status: 400 });
    if (JSON.stringify(r.body ?? null).length > LIMITS.recordBytes) { results.push({ key: key(r), result: 'too_large', rev: r.rev }); continue; }
    for (let attempt = 0; attempt < 3; attempt++) {                       // conditional write races → re-read and decide again
      const stored = await store.get(user, key(r)), d = decide(stored, r);
      if (d.result === 'duplicate') { results.push({ key: key(r), result: 'duplicate', rev: d.winner.rev }); break; }
      if (d.winner === stored) { await store.conflict(user, { kept: stored!, other: r, at: now }); results.push({ key: key(r), result: 'conflict_kept_server', rev: stored!.rev }); break; }
      if (await store.commit(user, d.winner, stored?.rev ?? null) !== null) {
        if (d.loser) await store.conflict(user, { kept: d.winner, other: d.loser, at: now });
        results.push({ key: key(r), result: d.result === 'conflict' ? 'conflict_won' : 'applied', rev: d.winner.rev }); break;
      }
      if (attempt === 2) results.push({ key: key(r), result: 'retry_later', rev: r.rev });
    }
  }
  return { results };
}
export async function pull(store: SyncStore, user: string, after: number, limit = 200) {
  const changes = await store.changes(user, after, Math.min(limit, 500));
  // a record may appear several times in the log; send only its latest state
  const latest = new Map<string, Change>(); for (const c of changes) latest.set(key(c.record), c);
  return { records: [...latest.values()].sort((a, b) => a.seq - b.seq).map(c => c.record), cursor: changes.at(-1)?.seq ?? after, more: changes.length === Math.min(limit, 500) };
}

/** In-memory adapter (tests, local dev server). Users are fully separated maps. */
export function memoryStore(): SyncStore & { dump(user: string): Map<string, SyncRecord>; conflicts(user: string): unknown[] } {
  const data = new Map<string, Map<string, SyncRecord>>(), logs = new Map<string, Change[]>(), conf = new Map<string, unknown[]>();
  const u = <T>(m: Map<string, T>, user: string, make: () => T) => m.get(user) ?? m.set(user, make()).get(user)!;
  return {
    async get(user, k) { return u(data, user, () => new Map()).get(k); },
    async commit(user, rec, expected) {
      const m = u(data, user, () => new Map()), cur = m.get(key(rec)); if ((cur?.rev ?? null) !== expected) return null;
      m.set(key(rec), rec); const l = u(logs, user, () => []); const seq = (l.at(-1)?.seq ?? 0) + 1; l.push({ seq, record: rec }); return seq;
    },
    async changes(user, after, limit) { return u(logs, user, () => []).filter(c => c.seq > after).slice(0, limit); },
    async conflict(user, c) { u(conf, user, () => []).push(c); },
    dump: user => u(data, user, () => new Map()),
    conflicts: user => u(conf, user, () => []),
  };
}
