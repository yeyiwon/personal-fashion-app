// BELLO runtime · Postgres access, schema and the sync store adapter.
// One small schema owned by this service. Migrations are additive (CREATE ... IF NOT EXISTS), so a restart
// never drops data; anything destructive must be a separate, reviewed step.
import pg from 'pg';
import type { Change, SyncStore } from '../../core/sync/server';
import type { SyncRecord } from '../../core/sync/protocol';

export type Pool = pg.Pool;

export function connect(url = process.env.DATABASE_URL) {
  if (!url) throw new Error('DATABASE_URL is not set');
  // Small pool: one person, two processes. Timeouts so a dead database fails fast instead of hanging requests.
  const pool = new pg.Pool({ connectionString: url, max: Number(process.env.DB_POOL_MAX ?? 5), connectionTimeoutMillis: 3000, idleTimeoutMillis: 30000, statement_timeout: 10000 });
  // An idle client whose server went away emits 'error' on the pool. Unhandled, that kills the process;
  // handled, the next query just gets a fresh connection (or fails, which /readyz reports).
  pool.on('error', e => console.log(JSON.stringify({ ev: 'db.idle_error', error: e.message })));
  return pool;
}

export async function migrate(db: Pool) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS sync_records (
      usr text NOT NULL, k text NOT NULL, rev text NOT NULL, rec jsonb NOT NULL,
      PRIMARY KEY (usr, k));
    CREATE TABLE IF NOT EXISTS sync_changes (
      usr text NOT NULL, seq bigint NOT NULL, rec jsonb NOT NULL, PRIMARY KEY (usr, seq));
    CREATE TABLE IF NOT EXISTS sync_seq (usr text PRIMARY KEY, seq bigint NOT NULL);
    CREATE TABLE IF NOT EXISTS sync_conflicts (
      id bigserial PRIMARY KEY, usr text NOT NULL, kept jsonb NOT NULL, other jsonb NOT NULL, at timestamptz NOT NULL);
    CREATE TABLE IF NOT EXISTS jobs (
      id uuid PRIMARY KEY, kind text NOT NULL, payload jsonb NOT NULL,
      state text NOT NULL DEFAULT 'queued',            -- queued | running | done | failed | dead | cancel_requested | cancelled
      idem text UNIQUE,                                 -- idempotency key: the same request never creates two jobs
      attempts int NOT NULL DEFAULT 0, max_attempts int NOT NULL DEFAULT 3,
      run_at timestamptz NOT NULL DEFAULT now(), lease_until timestamptz, worker text,
      progress jsonb, result jsonb, error text,
      created timestamptz NOT NULL DEFAULT now(), updated timestamptz NOT NULL DEFAULT now());
    CREATE INDEX IF NOT EXISTS jobs_ready ON jobs (run_at) WHERE state = 'queued';
    CREATE TABLE IF NOT EXISTS workers (id text PRIMARY KEY, seen timestamptz NOT NULL, running int NOT NULL DEFAULT 0);
  `);
}

/** SyncStore on Postgres: the record write and its change-log entry commit in one transaction. */
export function pgStore(db: Pool): SyncStore {
  return {
    async get(user, k) {
      const r = await db.query('SELECT rec FROM sync_records WHERE usr=$1 AND k=$2', [user, k]);
      return r.rows[0]?.rec as SyncRecord | undefined;
    },
    async commit(user, rec, expected) {
      const c = await db.connect();
      try {
        await c.query('BEGIN');
        const k = rec.kind + '#' + rec.id;
        const w = expected === null
          ? await c.query('INSERT INTO sync_records (usr,k,rev,rec) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [user, k, rec.rev, rec])
          : await c.query('UPDATE sync_records SET rev=$3, rec=$4 WHERE usr=$1 AND k=$2 AND rev=$5', [user, k, rec.rev, rec, expected]);
        if (w.rowCount !== 1) { await c.query('ROLLBACK'); return null; }
        const s = await c.query('INSERT INTO sync_seq (usr,seq) VALUES ($1,1) ON CONFLICT (usr) DO UPDATE SET seq = sync_seq.seq + 1 RETURNING seq', [user]);
        const seq = Number(s.rows[0].seq);
        await c.query('INSERT INTO sync_changes (usr,seq,rec) VALUES ($1,$2,$3)', [user, seq, rec]);
        await c.query('COMMIT');
        return seq;
      } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
    },
    async changes(user, after, limit) {
      const r = await db.query('SELECT seq, rec FROM sync_changes WHERE usr=$1 AND seq>$2 ORDER BY seq LIMIT $3', [user, after, limit]);
      return r.rows.map(x => ({ seq: Number(x.seq), record: x.rec })) as Change[];
    },
    async conflict(user, c) {
      await db.query('INSERT INTO sync_conflicts (usr,kept,other,at) VALUES ($1,$2,$3,$4)', [user, c.kept, c.other, c.at]);
    },
  };
}
