// BELLO runtime · one image, two roles (modular monolith):
//   node server.mjs api     → HTTP API (sync, jobs, weather/product/shopping, consented LLM proxy, health)
//   node server.mjs worker  → job worker (agent runs, lab drills)
// Both read config from the environment only; secrets come from files (*_FILE) so they never sit in `docker inspect`.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { connect, migrate, pgStore } from './db';
import { enqueue, getJob, cancel, counts, startWorker } from './jobs';
import { kinds, labKinds } from './kinds';
import { makeHandler } from '../../infra/lambda/sync/handler';
import weather from '../../api/weather.js';
import product from '../../api/product.js';
import shopping from '../../api/shopping.js';
import llm from '../../api/llm/[...route].js';

const env = (k: string, d?: string) => {
  const f = process.env[k + '_FILE'];
  if (f) return fs.readFileSync(f, 'utf8').trim();
  return process.env[k] ?? d;
};
const log = (l: object) => console.log(JSON.stringify({ t: new Date().toISOString(), ...l }));
const role = process.argv[2] ?? 'api';
const lab = process.env.JOBS_LAB === '1';
const all = lab ? { ...kinds, ...labKinds } : kinds;

// HS256 access tokens, same shape as the AWS path's Cognito claims (sub). Secret from SYNC_JWT_SECRET(_FILE).
const secret = env('SYNC_JWT_SECRET');
function verify(t: string | undefined) {
  if (!secret || !t) return null;
  const [h, p, s] = t.split('.'); if (!s) return null;
  const exp = crypto.createHmac('sha256', secret).update(h + '.' + p).digest(), got = Buffer.from(s, 'base64url');
  if (got.length !== exp.length || !crypto.timingSafeEqual(got, exp)) return null;
  const c = JSON.parse(Buffer.from(p, 'base64url').toString());
  return c.exp > Date.now() / 1000 ? c as { sub: string } : null;
}

async function readJson(req: http.IncomingMessage, max = 256 * 1024) {
  let size = 0; const parts: Buffer[] = [];
  for await (const ch of req) { size += ch.length; if (size > max) throw Object.assign(new Error('too large'), { status: 413 }); parts.push(ch); }
  return JSON.parse(Buffer.concat(parts).toString() || '{}');
}
const send = (res: http.ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(body));
};

async function main() {
  const db = connect(env('DATABASE_URL'));
  // The database may start after us (or be briefly down): retry instead of crash-looping.
  for (let i = 1; ; i++) {
    try { await migrate(db); break; } catch (e) {
      log({ ev: 'db.wait', attempt: i, error: (e as Error).message });
      if (i >= 30) throw e; await new Promise(r => setTimeout(r, Math.min(5000, 500 * i)));
    }
  }

  if (role === 'worker') {
    const w = startWorker(db, all, { concurrency: Number(process.env.WORKER_CONCURRENCY ?? 2), log });
    const stop = async (sig: string) => { log({ ev: 'signal', sig }); await w.stop(Number(process.env.SHUTDOWN_GRACE_MS ?? 8000)); await db.end(); process.exit(0); };
    process.once('SIGTERM', () => void stop('SIGTERM')); process.once('SIGINT', () => void stop('SIGINT'));
    return;
  }

  const sync = makeHandler(pgStore(db), l => log({ ev: 'sync', ...l }));
  let inflight = 0, draining = false;
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://x'), path = url.pathname, t0 = Date.now();
    inflight++; res.on('close', () => { inflight--; log({ ev: 'http', m: req.method, path, status: res.statusCode, ms: Date.now() - t0 }); });
    try {
      if (path === '/healthz') return send(res, 200, { ok: true });                       // liveness: the process answers
      if (path === '/readyz') {                                                            // readiness: can do real work
        if (draining) return send(res, 503, { ready: false, reason: 'draining' });
        try { await db.query('SELECT 1'); return send(res, 200, { ready: true }); } catch { return send(res, 503, { ready: false, reason: 'database' }); }
      }
      if (path === '/api/runtime') {                                                       // what the app's status chip reads
        const out: Record<string, unknown> = { api: 'up', lab };
        try {
          await db.query('SELECT 1'); out.database = 'up'; out.jobs = await counts(db);
          const w = await db.query(`SELECT count(*)::int AS n, coalesce(sum(running),0)::int AS busy FROM workers WHERE seen > now() - interval '10 seconds'`);
          out.workers = w.rows[0];
        } catch { out.database = 'down'; }
        out.llm = process.env.LLM_BASE_URL ? 'configured' : 'off';
        return send(res, 200, out);
      }
      if (path.startsWith('/sync/')) {
        const claims = verify((req.headers.authorization ?? '').replace(/^Bearer /, ''));
        const body = req.method === 'POST' ? JSON.stringify(await readJson(req, 6 * 1024 * 1024)) : null;
        const out = await sync({ rawPath: path, requestContext: { http: { method: req.method! }, requestId: crypto.randomUUID(), ...(claims ? { authorizer: { jwt: { claims: claims as never } } } : {}) }, queryStringParameters: Object.fromEntries(url.searchParams), body });
        res.writeHead(out.statusCode, out.headers); return res.end(out.body);
      }
      if (path === '/jobs' && req.method === 'POST') {
        const b = await readJson(req);
        if (!all[b.kind]) return send(res, 400, { error: 'unknown kind' });
        const { job, created } = await enqueue(db, b.kind, b.payload ?? {}, { idem: typeof b.idem === 'string' ? b.idem.slice(0, 200) : undefined, maxAttempts: all[b.kind].maxAttempts });
        return send(res, created ? 202 : 200, { id: job.id, state: job.state, created });
      }
      const m = path.match(/^\/jobs\/([0-9a-f-]{36})(\/cancel)?$/);
      if (m && req.method === 'GET' && !m[2]) { const j = await getJob(db, m[1]); return j ? send(res, 200, j) : send(res, 404, { error: 'not found' }); }
      if (m && req.method === 'POST' && m[2]) { const s = await cancel(db, m[1]); return s ? send(res, 200, { state: s }) : send(res, 409, { error: 'not cancellable' }); }
      if (path === '/api/weather') return weather(req, res);
      if (path === '/api/product') return product(req, res);
      if (path === '/api/shopping') return shopping(req, res);
      if (path.startsWith('/api/llm/')) return llm(req, res);
      return send(res, 404, { error: 'not found' });
    } catch (e) {
      const status = (e as { status?: number }).status ?? (e instanceof SyntaxError ? 400 : 500);
      if (status === 500) log({ ev: 'http.error', path, error: (e as Error).message });
      if (!res.headersSent) send(res, status, { error: status === 500 ? 'internal error' : (e as Error).message });
    }
  });
  server.keepAliveTimeout = 65000; server.headersTimeout = 66000;   // longer than the proxy's keepalive so the proxy closes first
  const port = Number(process.env.PORT ?? 8080);
  server.listen(port, '0.0.0.0', () => log({ ev: 'api.listen', port, lab }));

  const stop = (sig: string) => {
    // Graceful: fail readiness first, stop taking new connections, let in-flight requests finish (bounded).
    log({ ev: 'signal', sig, inflight }); draining = true;
    server.close(); server.closeIdleConnections();
    const until = Date.now() + Number(process.env.SHUTDOWN_GRACE_MS ?? 8000);
    const wait = setInterval(async () => {
      if (inflight === 0 || Date.now() > until) { clearInterval(wait); await db.end().catch(() => {}); log({ ev: 'api.stopped', left: inflight }); process.exit(0); }
    }, 100);
  };
  process.once('SIGTERM', () => stop('SIGTERM')); process.once('SIGINT', () => stop('SIGINT'));
}

main().catch(e => { log({ ev: 'fatal', error: (e as Error).message }); process.exit(1); });
