// TEST DOUBLE — not a model. An OpenAI-compatible /chat/completions endpoint that streams fixed tokens slowly,
// so the lab can check that streaming passes through the API and nginx without being buffered.
// Only started with `--profile lab`. Real local models: Ollama/llama.cpp on the Mac (see docs).
import http from 'node:http';
const words = '오늘은 크롭 트렌치에 블랙 스커트를 맞춰 보세요 .'.split(' ');
http.createServer(async (req, res) => {
  if (!req.url.endsWith('/chat/completions')) { res.writeHead(404); return res.end(); }
  for await (const _ of req) { /* drain */ }
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  for (const w of words) {
    res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: w + ' ' } }] })}\n\n`);
    await new Promise(r => setTimeout(r, 300));
  }
  res.end('data: [DONE]\n\n');
}).listen(9000, '0.0.0.0', () => console.log('llm-stub :9000'));
