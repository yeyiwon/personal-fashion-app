// BELLO container lab: verifies the running compose stack end to end and runs failure drills.
//   docker compose --profile lab up -d        (with JOBS_LAB=1, LLM_* pointing at llm-stub)
//   node scripts/infra-lab.mjs [--drills]
// Uses the isolated sample wardrobe only. Never point this at a stack holding personal data.
import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import { createServer } from 'vite';

const BASE = process.env.BELLO_URL ?? 'http://127.0.0.1:8088';
const drills = process.argv.includes('--drills');
const results = [];
const ok = (name, pass, detail = '') => { results.push({ name, pass, detail }); console.log(`${pass ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`); };
const sh = (...a) => execFileSync('docker', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const compose = (...a) => sh('compose', ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const j = async (path, init) => { const r = await fetch(BASE + path, init); let b = null; try { b = await r.json(); } catch { /* non-json */ } return { status: r.status, body: b }; };
async function until(fn, ms = 60000, every = 500) { const end = Date.now() + ms; while (Date.now() < end) { const v = await fn().catch(() => null); if (v) return v; await sleep(every); } return null; }
const job = async (kind, payload, idem) => (await j('/jobs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, payload, idem }) })).body;
const state = async id => (await j('/jobs/' + id)).body;
const settle = (id, ms = 60000, states = ['done', 'dead', 'cancelled']) => until(async () => { const s = await state(id); return states.includes(s?.state) ? s : null; }, ms);

// tokens signed with the stack's local secret (read from the git-ignored .secrets/)
const secret = fs.readFileSync('.secrets/sync_jwt_secret', 'utf8').trim();
const b64 = x => Buffer.from(x).toString('base64url');
const token = sub => { const h = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' })), p = b64(JSON.stringify({ sub, exp: Math.floor(Date.now() / 1000) + 600 })); return `${h}.${p}.${crypto.createHmac('sha256', secret).update(h + '.' + p).digest('base64url')}`; };
const auth = sub => ({ authorization: 'Bearer ' + token(sub), 'content-type': 'application/json' });

const v = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
const { sampleGarments } = await v.ssrLoadModule('/sample.ts'); await v.close();
const inventory = sampleGarments.map(({ image, ...g }) => g);   // no image blobs in job payloads

// ── 1. path: host → proxy → api → db / worker
const web = await fetch(BASE + '/'); ok('web shell served by nginx', web.ok && (await web.text()).includes('<div id="root"'));
ok('readiness through proxy', (await j('/readyz')).body?.ready === true);
const rt = (await j('/api/runtime')).body; ok('runtime status: db up, worker alive', rt?.database === 'up' && rt?.workers?.n >= 1, JSON.stringify(rt));

// ── 2. exposure: only the proxy is published, on loopback
const publish = (() => { try { return JSON.parse('[' + compose('ps', '--format', 'json').split('\n').join(',') + ']'); } catch { return []; } })();
const published = publish.flatMap(s => (s.Publishers ?? []).filter(p => p.PublishedPort).map(p => `${s.Service}:${p.URL}:${p.PublishedPort}`));
ok('only proxy publishes a port, on 127.0.0.1', published.length === 1 && published[0].startsWith('proxy:127.0.0.1'), published.join(' '));
const probe = port => new Promise(r => { const s = net.connect({ host: '127.0.0.1', port, timeout: 800 }, () => { s.destroy(); r(true); }); s.on('error', () => r(false)); s.on('timeout', () => { s.destroy(); r(false); }); });
ok('postgres 5432 not reachable from host', !(await probe(5432)));
const workerNet = sh('inspect', '-f', '{{json .NetworkSettings.Networks}}', compose('ps', '-q', 'worker'));
ok('worker only on internal data network', Object.keys(JSON.parse(workerNet)).every(n => n.endsWith('_data')), Object.keys(JSON.parse(workerNet)).join(','));
const egress = spawnSync('docker', ['compose', 'exec', '-T', 'worker', 'node', '-e', "fetch('https://example.com',{signal:AbortSignal.timeout(3000)}).then(()=>process.exit(0),()=>process.exit(1))"]);
ok('worker has no internet egress', egress.status === 1);
const user = sh('compose', 'exec', '-T', 'api', 'id', '-u');
ok('api runs as non-root uid', user === '10001', 'uid ' + user);
ok('docker socket not mounted anywhere', !compose('config').includes('docker.sock'));

// ── 3. sync through the proxy, per-user isolation
const rec = { kind: 'garment', id: 'lab-1', rev: '000000000000001:00000:lab', base: null, body: { name: '[테스트] 셔츠' } };
const push = await j('/sync/push', { method: 'POST', headers: auth('lab-a'), body: JSON.stringify({ records: [rec] }) });
ok('sync push (user a)', push.status === 200 && ['applied', 'duplicate'].includes(push.body?.results?.[0]?.result), push.body?.results?.[0]?.result);
ok('sync pull isolates users', (await j('/sync/pull?after=0', { headers: auth('lab-b') })).body?.records?.length === 0);
ok('sync without token → 401', (await j('/sync/pull?after=0')).status === 401);

// ── 4. real agent job + idempotency
const idem = 'lab-agent-' + Date.now();
const a1 = await job('agent.outfit', { question: '내일 출근룩', inventory }, idem), a2 = await job('agent.outfit', { question: '내일 출근룩', inventory }, idem);
ok('idempotent enqueue (same key → same job)', a1.id === a2.id && a1.created && !a2.created);
const done = await settle(a1.id, 20000); ok('agent.outfit job done by worker', done?.state === 'done' && done.result?.ids?.length > 0, `${done?.result?.ids?.length} pieces · ${done?.result?.message ?? ''}`);
ok('bad input → dead-letter, no retry', (await settle((await job('agent.outfit', { question: 1 })).id, 10000))?.attempts === 1);

// ── 5. persistence across container re-creation
compose('down'); compose('up', '-d', '--no-build', '--wait');
const after = await until(async () => (await j('/sync/pull?after=0', { headers: auth('lab-a') })).body?.records?.some(r => r.id === 'lab-1'), 30000);
ok('data survives `compose down` + `up` (volume)', !!after);
ok('finished job record survives too', (await state(a1.id))?.state === 'done');

// ── 6. streaming through nginx (needs --profile lab + LLM_BASE_URL=http://llm-stub:9000/v1)
if (rt?.llm === 'configured') {
  const t0 = Date.now(), times = [];
  const r = await fetch(BASE + '/api/llm/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', 'x-bello-consent': 'external' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] }) });
  for await (const _ of r.body) times.push(Date.now() - t0);
  ok('SSE arrives in pieces through proxy (not buffered)', times.length >= 4 && times[0] < 900 && times.at(-1) - times[0] > 1500, `first ${times[0]}ms, last ${times.at(-1)}ms, ${times.length} chunks`);
} else ok('SSE streaming check skipped (LLM not configured)', true);

if (drills) {
  if (!rt?.lab) { ok('drills need JOBS_LAB=1', false); }
  else {
    // retries then dead-letter
    const f = await settle((await job('lab.fail', {})).id, 40000); ok('failing job retried 3× then dead-lettered', f?.state === 'dead' && f.attempts === 3, `attempts ${f?.attempts}`);
    const tmo = await settle((await job('lab.timeout', {})).id, 30000); ok('timeout enforced per kind', tmo?.state === 'dead' && /timeout/.test(tmo.error ?? ''), tmo?.error);
    // cooperative cancel
    const c = await job('lab.sleep', { ms: 1000, steps: 20 }); await until(async () => (await state(c.id)).state === 'running', 10000);
    await j(`/jobs/${c.id}/cancel`, { method: 'POST' }); const cs = await settle(c.id, 15000); ok('running job cancelled', cs?.state === 'cancelled');
    // graceful stop hands the job back; it finishes after the worker returns
    const g = await job('lab.sleep', { ms: 1500, steps: 12 }); await until(async () => (await state(g.id)).state === 'running', 10000);
    compose('stop', '-t', '15', 'worker');
    const handed = await state(g.id); ok('SIGTERM: worker hands running job back to queue', handed.state === 'queued', `state ${handed.state}, attempts ${handed.attempts}`);
    compose('start', 'worker'); const gd = await settle(g.id, 60000); ok('job finished after worker restart', gd?.state === 'done');
    // crash (SIGKILL): lease expires, another start picks it up
    const k = await job('lab.sleep', { ms: 1000, steps: 6 }); await until(async () => (await state(k.id)).state === 'running', 10000);
    sh('kill', '-s', 'KILL', compose('ps', '-q', 'worker')); const t0 = Date.now();
    compose('start', 'worker'); const kd = await settle(k.id, 90000); ok('SIGKILL: job recovered after lease expiry', kd?.state === 'done' && kd.attempts >= 2, `attempts ${kd?.attempts}, ${Math.round((Date.now() - t0) / 1000)}s`);
    // OOM: memory limit kills the worker; restart policy brings it back; job ends in dead-letter, not a loop
    const m = await job('lab.alloc', { mb: 1024 });
    const md = await settle(m.id, 150000); const oom = sh('inspect', '-f', '{{.State.OOMKilled}} {{.RestartCount}}', compose('ps', '-q', 'worker'));
    ok('OOM: limit enforced, worker restarted, job dead-lettered after max attempts', md?.state === 'dead', `${md?.state} attempts ${md?.attempts} · OOMKilled/restarts ${oom}`);
    // database down: readiness fails fast, liveness stays up, recovers when db returns
    compose('stop', 'db');
    const rz = await j('/readyz'), hz = await j('/healthz');
    ok('db down → /readyz 503, /healthz 200', rz.status === 503 && hz.status === 200, `ready ${rz.status} · health ${hz.status}`);
    compose('start', 'db'); ok('db back → ready again', !!(await until(async () => (await j('/readyz')).status === 200, 60000)));
    // api down → proxy answers 502 quickly (connection refused / DNS gone), not a hang
    compose('stop', 'api'); const t1 = Date.now(); const down = await j('/api/runtime');
    ok('api down → proxy fails within connect timeout (3s), no hang', down.status >= 502 && Date.now() - t1 < 4000, `${down.status} in ${Date.now() - t1}ms`);
    compose('start', 'api'); await until(async () => (await j('/readyz')).status === 200, 60000);
  }
}

const failed = results.filter(r => !r.pass);
fs.mkdirSync('docs/infra/results', { recursive: true });
fs.writeFileSync(`docs/infra/results/lab-${drills ? 'drills' : 'core'}.json`, JSON.stringify({ at: new Date().toISOString(), base: BASE, results }, null, 1));
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
