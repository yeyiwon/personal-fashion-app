// BELLO runtime · durable job queue on Postgres (YEIWON CORE candidate: nothing here knows about clothes).
// Guarantees: a job runs at most once at a time (row lease + SKIP LOCKED), survives worker/container restarts
// (an expired lease makes it claimable again), retries with backoff up to max_attempts, then parks in 'dead'
// (dead-letter) instead of retrying forever. Enqueue is idempotent by key. Cancellation is cooperative.
import { randomUUID } from 'node:crypto';
import type { Pool } from './db';

export type JobState = 'queued' | 'running' | 'done' | 'failed' | 'dead' | 'cancel_requested' | 'cancelled';
export interface Job { id: string; kind: string; payload: unknown; state: JobState; attempts: number; max_attempts: number; progress: unknown; result: unknown; error: string | null; created: string; updated: string }
export interface Ctx { signal: AbortSignal; progress(p: Record<string, unknown>): Promise<void>; attempt: number }
export type Handler = (payload: any, ctx: Ctx) => Promise<unknown>;
export interface KindSpec { run: Handler; timeoutMs: number; maxAttempts?: number }

export class PermanentError extends Error {}   // bad input: retrying cannot help → straight to dead-letter

export async function enqueue(db: Pool, kind: string, payload: unknown, opts: { idem?: string; maxAttempts?: number } = {}) {
  const r = await db.query(
    `INSERT INTO jobs (id, kind, payload, idem, max_attempts) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (idem) DO UPDATE SET idem = EXCLUDED.idem RETURNING *, (xmax = 0) AS created_now`,
    [randomUUID(), kind, payload, opts.idem ?? null, opts.maxAttempts ?? 3]);
  if (r.rows[0].created_now) await db.query(`SELECT pg_notify('bello_jobs', $1)`, [kind]);   // wake idle workers now
  return { job: r.rows[0] as Job, created: r.rows[0].created_now as boolean };
}
export const getJob = async (db: Pool, id: string) => (await db.query('SELECT * FROM jobs WHERE id=$1', [id])).rows[0] as Job | undefined;
export async function cancel(db: Pool, id: string) {
  const r = await db.query(`UPDATE jobs SET state = CASE WHEN state='queued' THEN 'cancelled' ELSE 'cancel_requested' END, updated=now()
    WHERE id=$1 AND state IN ('queued','running') RETURNING state`, [id]);
  return r.rows[0]?.state as JobState | undefined;
}
export async function counts(db: Pool) {
  const r = await db.query(`SELECT state, count(*)::int AS n FROM jobs GROUP BY state`);
  return Object.fromEntries(r.rows.map(x => [x.state, x.n])) as Record<string, number>;
}

const LEASE_S = 30;
const backoff = (attempt: number) => Math.min(60, 2 ** attempt);   // 2s, 4s, 8s … seconds

export function startWorker(db: Pool, kinds: Record<string, KindSpec>, opts: { id?: string; concurrency?: number; pollMs?: number; log?: (l: object) => void } = {}) {
  const id = opts.id ?? `w-${process.pid}-${randomUUID().slice(0, 6)}`, limit = opts.concurrency ?? 2, log = opts.log ?? (l => console.log(JSON.stringify(l)));
  const running = new Map<string, AbortController>();
  let stopping = false, timer: NodeJS.Timeout | undefined, ticking = false, again = false;

  async function reap() {
    // Poison-job guard: a job whose worker died on its last allowed attempt (crash, OOM) would otherwise be
    // re-claimed forever, crashing every worker that takes it. Park it in the dead-letter state instead.
    const r = await db.query(`UPDATE jobs SET state='dead', error='worker lost during final attempt (crash or out of memory)', lease_until=NULL, updated=now()
      WHERE state IN ('running','cancel_requested') AND lease_until < now() AND attempts >= max_attempts RETURNING id, kind`);
    for (const j of r.rows) log({ ev: 'job.dead_lettered', id: j.id, kind: j.kind, reason: 'lease_expired_max_attempts' });
  }
  async function claim() {
    // Ready jobs, plus running jobs whose lease ran out (their worker died) — that is the recovery path.
    const r = await db.query(`UPDATE jobs SET state='running', attempts=attempts+1, worker=$1, lease_until=now() + make_interval(secs => $2), updated=now()
      WHERE id = (SELECT id FROM jobs WHERE kind = ANY($3) AND ((state='queued' AND run_at<=now()) OR (state='running' AND lease_until<now()))
                  ORDER BY run_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`, [id, LEASE_S, Object.keys(kinds)]);
    return r.rows[0] as (Job & { kind: string }) | undefined;
  }
  async function finish(job: Job, patch: string, args: unknown[]) {
    // Guarded by worker id: if the lease was lost and someone else took the job, this write does nothing.
    await db.query(`UPDATE jobs SET ${patch}, lease_until=NULL, updated=now() WHERE id=$1 AND worker=$2`, [job.id, id, ...args]);
  }
  async function run(job: Job) {
    const spec = kinds[job.kind]!, ac = new AbortController(); running.set(job.id, ac);
    const t0 = Date.now(), timeout = setTimeout(() => ac.abort(new Error('timeout')), spec.timeoutMs);
    // Heartbeat: extend the lease and pick up cancel requests.
    const beat = setInterval(async () => {
      const r = await db.query(`UPDATE jobs SET lease_until=now() + make_interval(secs => $3) WHERE id=$1 AND worker=$2 RETURNING state`, [job.id, id, LEASE_S]).catch(() => null);
      if (r?.rows[0]?.state === 'cancel_requested') ac.abort(new Error('cancelled'));
    }, 5000);
    try {
      const result = await Promise.race([
        spec.run(job.payload, { signal: ac.signal, attempt: job.attempts, progress: p => finish(job, 'progress=$3', [p]).then(() => db.query('UPDATE jobs SET worker=$2 WHERE id=$1', [job.id, id])).then(() => {}) }),
        new Promise((_, no) => ac.signal.addEventListener('abort', () => no(ac.signal.reason), { once: true })),
      ]);
      await finish(job, `state='done', result=$3, error=NULL`, [result ?? null]);
      log({ ev: 'job.done', id: job.id, kind: job.kind, ms: Date.now() - t0, attempt: job.attempts });
    } catch (e) {
      const msg = (e as Error).message;
      if (msg === 'cancelled') await finish(job, `state='cancelled', error='cancelled'`, []);
      else if (msg === 'shutdown') await finish(job, `state='queued', attempts=attempts-1, worker=NULL`, []);   // handed back, not a failure
      else if (e instanceof PermanentError || job.attempts >= (spec.maxAttempts ?? job.max_attempts)) await finish(job, `state='dead', error=$3`, [msg.slice(0, 500)]);
      else await finish(job, `state='queued', error=$3, run_at=now() + make_interval(secs => $4)`, [msg.slice(0, 500), backoff(job.attempts)]);
      log({ ev: 'job.error', id: job.id, kind: job.kind, attempt: job.attempts, error: msg.slice(0, 120) });
    } finally { clearTimeout(timeout); clearInterval(beat); running.delete(job.id); if (!stopping) void tick(); }
  }
  async function tick() {
    if (stopping) return;
    if (ticking) { again = true; return; }          // one poll loop only; a wake-up during a poll re-runs it once
    ticking = true; clearTimeout(timer);
    try {
      await db.query(`INSERT INTO workers (id, seen, running) VALUES ($1, now(), $2) ON CONFLICT (id) DO UPDATE SET seen=now(), running=$2`, [id, running.size]);
      await reap();
      while (!stopping && running.size < limit) { const j = await claim(); if (!j) break; void run(j); }
    } catch (e) { log({ ev: 'worker.poll_error', error: (e as Error).message }); }
    ticking = false;
    if (again && !stopping) { again = false; return void tick(); }
    timer = setTimeout(tick, opts.pollMs ?? 1000);
  }
  void tick();
  // LISTEN/NOTIFY: a new job wakes the worker immediately; polling stays as the fallback (and the recovery path).
  void (async () => {
    try {
      const c = await db.connect();
      c.on('notification', () => { if (!stopping && running.size < limit) void tick(); });
      c.on('error', () => {});
      await c.query('LISTEN bello_jobs');
    } catch (e) { log({ ev: 'worker.listen_error', error: (e as Error).message }); }
  })();
  log({ ev: 'worker.start', id, concurrency: limit, kinds: Object.keys(kinds) });
  return {
    id, running,
    /** Stop claiming; give running jobs `graceMs` to finish, then hand them back to the queue. */
    async stop(graceMs = 8000) {
      stopping = true; clearTimeout(timer);
      const until = Date.now() + graceMs;
      while (running.size && Date.now() < until) await new Promise(r => setTimeout(r, 100));
      for (const ac of running.values()) ac.abort(new Error('shutdown'));
      while (running.size) await new Promise(r => setTimeout(r, 50));
      await db.query('DELETE FROM workers WHERE id=$1', [id]).catch(() => {});
      log({ ev: 'worker.stop', id });
    },
  };
}
