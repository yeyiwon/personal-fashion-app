// BELLO · Sync API handler for API Gateway HTTP API (payload v2) → Lambda. Same code runs in the local dev server.
// Identity comes ONLY from the authorizer's verified JWT claims (Cognito user pool in AWS, a local HS256 verifier
// in development) — never from the request body — so one user can never read or write another user's records.
import { pull, push, type SyncStore } from '../../../core/sync/server';

export interface HttpEvent {
  rawPath: string; requestContext: { http: { method: string }; authorizer?: { jwt?: { claims?: Record<string, string> } }; requestId?: string };
  queryStringParameters?: Record<string, string | undefined>; body?: string | null; isBase64Encoded?: boolean;
}
const json = (statusCode: number, body: unknown) => ({ statusCode, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(body) });

export function makeHandler(store: SyncStore, log: (line: Record<string, unknown>) => void = l => console.log(JSON.stringify(l))) {
  return async (event: HttpEvent) => {
    const t0 = Date.now(), method = event.requestContext.http.method, path = event.rawPath;
    const user = event.requestContext.authorizer?.jwt?.claims?.sub;
    const done = (status: number, body: unknown, extra: Record<string, unknown> = {}) => {
      // structured log without personal content: no record bodies, no ids of garments, only counts and timings
      log({ route: method + ' ' + path, status, ms: Date.now() - t0, req: event.requestContext.requestId, ...extra }); return json(status, body);
    };
    if (!user) return done(401, { error: 'unauthenticated' });
    try {
      if (method === 'POST' && path === '/sync/push') {
        const raw = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body ?? '';
        if (raw.length > 6 * 1024 * 1024) return done(413, { error: 'payload too large' });
        const parsed = JSON.parse(raw || '{}') as { records?: unknown };
        if (!Array.isArray(parsed.records)) return done(400, { error: 'records[] required' });
        const r = await push(store, user, parsed.records as never);
        return done(200, r, { pushed: r.results.length, conflicts: r.results.filter(x => x.result.startsWith('conflict')).length });
      }
      if (method === 'GET' && path === '/sync/pull') {
        const after = Number(event.queryStringParameters?.after ?? 0);
        if (!Number.isInteger(after) || after < 0) return done(400, { error: 'after must be a non-negative integer' });
        const r = await pull(store, user, after);
        return done(200, r, { pulled: r.records.length });
      }
      if (method === 'GET' && path === '/health') return done(200, { ok: true });
      return done(404, { error: 'not found' });
    } catch (e) {
      const status = (e as { status?: number }).status ?? (e instanceof SyntaxError ? 400 : 500);
      return done(status, { error: status === 500 ? 'internal error' : (e as Error).message });
    }
  };
}
