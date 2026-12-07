// Consented external model proxy (docs/ai/llm-step03.md).
// Off unless the server has LLM_BASE_URL, LLM_API_KEY and LLM_MODEL. The key never reaches the
// client. Requests must carry the consent header the app sends only after the person agreed.
// No retries to another provider, no paid fallback, and nothing is logged except size and timing.
const MAX_BODY = 64 * 1024;
const config = () => {
  const base = process.env.LLM_BASE_URL, key = process.env.LLM_API_KEY, model = process.env.LLM_MODEL;
  return base && key && model ? { base: base.replace(/\/$/, ''), key, model, tier: process.env.LLM_TIER || 'unknown' } : null;
};
async function body(req) {
  let size = 0; const parts = [];
  for await (const chunk of req) { size += chunk.length; if (size > MAX_BODY) throw Object.assign(new Error('too large'), { status: 413 }); parts.push(chunk); }
  return JSON.parse(Buffer.concat(parts).toString('utf8') || '{}');
}
export default async function handler(req, res) {
  const reply = (status, data) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(data)); };
  const c = config();
  const path = new URL(req.url || '/', 'http://localhost').pathname;
  if (req.method === 'GET' && path.endsWith('/models')) return reply(200, c ? { available: true, model: c.model, tier: c.tier } : { available: false });
  if (!c) return reply(503, { error: '외부 모델이 설정되지 않았어요.' });
  if (req.headers['x-bello-consent'] !== 'external') return reply(403, { error: '외부 모델 사용 동의가 필요해요.' });
  if (req.method !== 'POST' || !path.endsWith('/chat/completions')) return reply(404, { error: '없는 경로예요.' });
  let payload;
  try { payload = await body(req); } catch (e) { return reply(e.status || 400, { error: '요청을 읽지 못했어요.' }); }
  const started = Date.now();
  // Only the fields the app uses are forwarded; the server decides the model.
  const upstream = await fetch(c.base + '/chat/completions', {
    method: 'POST', signal: AbortSignal.timeout(45000),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + c.key },
    body: JSON.stringify({ model: c.model, stream: true, temperature: 0.3, messages: payload.messages, tools: payload.tools, stream_options: { include_usage: true } }),
  }).catch(() => null);
  if (!upstream || !upstream.ok || !upstream.body) {
    console.log(JSON.stringify({ route: 'llm', ok: false, status: upstream?.status ?? 0, ms: Date.now() - started }));
    return reply(502, { error: '외부 모델이 응답하지 않았어요.' });
  }
  res.statusCode = 200; res.setHeader('Content-Type', 'text/event-stream; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
  let bytes = 0;
  for await (const chunk of upstream.body) { bytes += chunk.length; res.write(chunk); }
  res.end();
  console.log(JSON.stringify({ route: 'llm', ok: true, ms: Date.now() - started, bytes }));
}
