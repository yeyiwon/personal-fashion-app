// A development server bound to loopback may write only the tracked design file.
import { readFile, writeFile, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
export function attachDesignApproval(server) {
  const file = resolve(server.config.root, 'design/approved.json');
  let tail = Promise.resolve();
  server.middlewares.use('/__bello_design', (req, res) => {
    const send = (status, body) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(body));
    };
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(
      req.socket.remoteAddress,
    );
    if (!local)
      return send(403, { error: '로컬 개발 서버에서만 적용할 수 있어요.' });
    if (req.method === 'GET')
      return readFile(file, 'utf8')
        .then((s) => send(200, JSON.parse(s)))
        .catch(() => send(500, { error: '현재 설정을 읽을 수 없어요.' }));
    if (
      req.method !== 'POST' ||
      req.headers.origin !== 'http://' + req.headers.host ||
      req.headers['content-type'] !== 'application/json'
    )
      return send(403, { error: '개발 서버의 에디터에서 적용해 주세요.' });
    let body = '';
    req.on('data', (c) => {
      if (body.length <= 24000) body += c;
    });
    req.on('end', () => {
      tail = tail
        .then(async () => {
          if (body.length > 24000)
            return send(413, { error: '설정이 너무 커요.' });
          let request;
          try {
            request = JSON.parse(body);
          } catch {
            return send(400, { error: '설정 형식 오류' });
          }
          const { validDesign } =
            await server.ssrLoadModule('/design/tokens.ts');
          const current = JSON.parse(await readFile(file, 'utf8'));
          if (JSON.stringify(request.expected) !== JSON.stringify(current))
            return send(409, {
              error: '다른 창에서 적용한 디자인이 있어요. 새로고침해 주세요.',
            });
          if (
            request.restore ? !current.canRestore : !validDesign(request.design)
          )
            return send(400, { error: '적용할 설정을 확인해 주세요.' });
          const next = {
            version: 1,
            current: request.restore ? current.previous : request.design,
            previous: current.current,
            canRestore: true,
          };
          await writeFile(file + '.tmp', JSON.stringify(next, null, 2) + '\n');
          await rename(file + '.tmp', file);
          send(200, next);
        })
        .catch(() =>
          send(500, { error: '프로젝트 설정을 저장하지 못했어요.' }),
        );
    });
  });
}
