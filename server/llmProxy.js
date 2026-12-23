// Consented external model proxy (docs/ai/llm-step03.md).
// Off unless the server has LLM_MODEL. By default it calls Vercel AI Gateway with the deployment's own
// short-lived identity token, so no key is stored; LLM_BASE_URL + LLM_API_KEY point it elsewhere.
// Nothing secret reaches the client. Requests must carry the consent header the app sends only after the person agreed.
// Served by api/llm/models.js and api/llm/chat/completions.js (plain files, so routing does not depend on catch-all support).
// No retries to another provider, no paid fallback, and nothing is logged except size and timing.
const MAX_BODY = 64 * 1024;
const MAX_OUTPUT = 1200, PER_MINUTE = 30;
const GATEWAY = 'https://ai-gateway.vercel.sh/v1';
const config = req => {
  const model = process.env.LLM_MODEL, base = (process.env.LLM_BASE_URL || GATEWAY).replace(/\/$/, '');
  const gateway = base === GATEWAY;
  // The identity token is only ever sent to the gateway itself.
  const key = process.env.LLM_API_KEY || (gateway && req.headers['x-vercel-oidc-token']);
  return model && key ? { base, key, model, gateway, tier: process.env.LLM_TIER || 'unknown' } : null;
};
// shortcut: counted per server instance, move to a shared counter when more than one person uses the app.
let recent = [];
const tooMany = now => { recent = recent.filter(t => now - t < 60_000); if (recent.length >= PER_MINUTE) return true; recent.push(now); return false; };
async function body(req) {
  let size = 0; const parts = [];
  for await (const chunk of req) { size += chunk.length; if (size > MAX_BODY) throw Object.assign(new Error('too large'), { status: 413 }); parts.push(chunk); }
  return JSON.parse(Buffer.concat(parts).toString('utf8') || '{}');
}
export default async function handler(req, res) {
  const reply = (status, data) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(data)); };
  const c = config(req);
  const path = new URL(req.url || '/', 'http://localhost').pathname;
  if (req.method === 'GET' && path.endsWith('/models')) return reply(200, c ? { available: true, model: c.model, tier: c.tier } : { available: false });
  if (!c) return reply(503, { error: '외부 모델이 설정되지 않았어요.' });
  if (req.headers['x-bello-consent'] !== 'external') return reply(403, { error: '외부 모델 사용 동의가 필요해요.' });
  if (req.method !== 'POST' || !path.endsWith('/chat/completions')) return reply(404, { error: '없는 경로예요.' });
  if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return reply(403, { error: '이 앱에서 보낸 요청만 받아요.' });
  if (tooMany(Date.now())) return reply(429, { error: '잠시 후 다시 시도해 주세요.' });
  let payload;
  try { payload = await body(req); } catch (e) { return reply(e.status || 400, { error: '요청을 읽지 못했어요.' }); }
  if (!Array.isArray(payload.messages) || !payload.messages.length) return reply(400, { error: '요청을 읽지 못했어요.' });
  const started = Date.now();
  const gone = new AbortController();
  res.on?.('close', () => gone.abort());
  // Only the fields the app uses are forwarded; the server decides the model.
  const upstream = await fetch(c.base + '/chat/completions', {
    method: 'POST', signal: AbortSignal.any([gone.signal, AbortSignal.timeout(45000)]),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + c.key },
    body: JSON.stringify({ model: c.model, stream: true, max_tokens: MAX_OUTPUT, messages: payload.messages, tools: payload.tools, stream_options: { include_usage: true },
      reasoning_effort: 'none',
      ...(c.gateway ? { providerOptions: { gateway: { disallowPromptTraining: true } } } : {}) }),
  }).catch(() => null);
  if (!upstream || !upstream.ok || !upstream.body) {
    console.log(JSON.stringify({ route: 'llm', ok: false, status: upstream?.status ?? 0, ms: Date.now() - started }));
    return upstream?.status === 429 || upstream?.status === 402 ? reply(429, { error: '사용 한도에 도달했어요.' }) : reply(502, { error: '외부 모델이 응답하지 않았어요.' });
  }
  res.statusCode = 200; res.setHeader('Content-Type', 'text/event-stream; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  let bytes = 0, ok = true;
  try { for await (const chunk of upstream.body) { bytes += chunk.length; res.write(chunk); } } catch { ok = false; }
  res.end();
  console.log(JSON.stringify({ route: 'llm', ok, ms: Date.now() - started, bytes }));
}
