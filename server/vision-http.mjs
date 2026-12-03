export function reply(res, code, value) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(value));
}
export function sameOrigin(req) {
  try {
    return new URL(req.headers.origin).host === req.headers.host;
  } catch {
    return false;
  }
}
export async function readBody(req, limit) {
  if (!(req.headers['content-type'] || '').startsWith('application/json'))
    throw Error('JSON 요청이 필요해요.');
  if (Number(req.headers['content-length']) > limit)
    throw Error('요청이 너무 커요.');
  if (req.body !== undefined) {
    const data =
      typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    if (Buffer.byteLength(data) > limit) throw Error('요청이 너무 커요.');
    return JSON.parse(data);
  }
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > limit) throw Error('요청이 너무 커요.');
    parts.push(Buffer.from(part));
  }
  return JSON.parse(Buffer.concat(parts).toString());
}
