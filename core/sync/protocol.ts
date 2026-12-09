// YEIWON CORE · Sync · record protocol (CORE: no product imports).
// Every syncable thing is a record { kind, id, rev, base, deleted, body }. `rev` is the HLC stamp of the edit,
// `base` the rev it was edited from. The server accepts a push only when `base` equals its current rev
// (optimistic concurrency, like a DynamoDB conditional write). When two devices edited the same base, the later
// stamp wins and the losing version is KEPT as a conflict for the person to look at — nothing is silently lost.
// Deletes are tombstones (deleted: true) so they propagate; they are purged only after every device has pulled.
import { compare, decode, encode } from './clock';

export interface SyncRecord<B = unknown> { kind: string; id: string; rev: string; base: string | null; deleted?: boolean; body?: B; bytes?: number }
export interface Conflict<B = unknown> { kind: string; id: string; kept: SyncRecord<B>; other: SyncRecord<B>; at: string }
export const key = (r: Pick<SyncRecord, 'kind' | 'id'>) => r.kind + '#' + r.id;
export const newer = (a: SyncRecord, b: SyncRecord) => compare(decode(a.rev), decode(b.rev)) > 0;

/** Server-side decision for one pushed record against the stored one. */
export function decide(stored: SyncRecord | undefined, incoming: SyncRecord): { result: 'applied' | 'duplicate' | 'conflict'; winner: SyncRecord; loser?: SyncRecord } {
  if (stored && stored.rev === incoming.rev) return { result: 'duplicate', winner: stored };          // retry of a push that already landed
  if (!stored || stored.rev === incoming.base) return { result: 'applied', winner: incoming };        // clean fast-forward
  // concurrent edit: deterministic winner by stamp; the other side is preserved as a conflict
  return newer(incoming, stored) ? { result: 'conflict', winner: incoming, loser: stored } : { result: 'conflict', winner: stored, loser: incoming };
}

/** Client-side: apply pulled records to local state. Local records not yet pushed (dirty) that collide are conflicts. */
export function mergePulled<B>(local: Map<string, SyncRecord<B>>, dirty: Set<string>, pulled: readonly SyncRecord<B>[], at = new Date().toISOString()) {
  const conflicts: Conflict<B>[] = []; const changed: string[] = [];
  for (const r of pulled) {
    const k = key(r), mine = local.get(k);
    if (mine && mine.rev === r.rev) continue;
    if (mine && dirty.has(k) && mine.base !== r.rev) {
      // both changed: keep the newer, remember the other; the dirty flag stays if mine is kept (it must still be pushed)
      const keepMine = newer(mine, r);
      conflicts.push({ kind: r.kind, id: r.id, kept: keepMine ? mine : r, other: keepMine ? r : mine, at });
      if (keepMine) { local.set(k, { ...mine, base: r.rev }); continue; }
      dirty.delete(k);
    }
    if (mine && dirty.has(k) && mine.base === r.rev) continue; // server echo of my own base: my edit is still ahead
    local.set(k, r); changed.push(k);
  }
  return { changed, conflicts };
}
export { encode, decode };
