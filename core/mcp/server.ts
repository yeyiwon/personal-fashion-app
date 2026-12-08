// YEIWON CORE · MCP server core (JSON-RPC 2.0, MCP tools subset: initialize, tools/list, tools/call,
// ping). Transport-agnostic: `handle(message)` takes one parsed request and returns the response.
// Authentication, permission scopes, input AND output validation and an audit log are built in.
import { check, type JsonSchema } from './schema';

export const PROTOCOL_VERSION = '2025-06-18';
export type Scope = 'read' | 'write';
export interface ServerTool<C> {
  name: string; title?: string; description: string; scope: Scope;
  inputSchema: Extract<JsonSchema, { type: 'object' }>;
  outputSchema?: Extract<JsonSchema, { type: 'object' }>;
  handler: (args: Record<string, unknown>, ctx: C) => Promise<Record<string, unknown>> | Record<string, unknown>;
}
export interface Principal { id: string; scopes: Scope[] }
export interface AuditEntry { at: string; principal: string | null; method: string; tool?: string; ok: boolean; code?: number; ms: number; argKeys?: string[] }
export interface ServerOptions<C> {
  name: string; version: string;
  tools: ServerTool<C>[];
  /** credentials from `initialize` params._meta.authorization → principal, or null to refuse */
  authenticate: (credential: unknown) => Principal | null;
  context: () => C;
  audit?: (e: AuditEntry) => void;
  now?: () => number;
}
type Req = { jsonrpc: '2.0'; id?: string | number | null; method: string; params?: Record<string, unknown> };
const err = (id: Req['id'], code: number, message: string) => ({ jsonrpc: '2.0' as const, id: id ?? null, error: { code, message } });
const ok = (id: Req['id'], result: unknown) => ({ jsonrpc: '2.0' as const, id: id ?? null, result });

export function createServer<C>(o: ServerOptions<C>) {
  let principal: Principal | null = null;
  const now = o.now ?? (() => Date.now());
  const byName = new Map(o.tools.map(t => [t.name, t]));
  const visible = () => o.tools.filter(t => principal?.scopes.includes(t.scope));
  return {
    get principal() { return principal; },
    async handle(raw: unknown): Promise<object | null> {
      const t0 = now();
      const req = raw as Req;
      const log = (e: Omit<AuditEntry, 'at' | 'principal' | 'ms'>) => o.audit?.({ at: new Date(t0).toISOString(), principal: principal?.id ?? null, ms: now() - t0, ...e });
      if (!req || req.jsonrpc !== '2.0' || typeof req.method !== 'string') { log({ method: '?', ok: false, code: -32600 }); return err(null, -32600, 'Invalid Request'); }
      if (req.id === undefined) return null; // notification (e.g. notifications/initialized)
      if (req.method === 'ping') return ok(req.id, {});
      if (req.method === 'initialize') {
        const meta = (req.params?._meta ?? {}) as Record<string, unknown>;
        principal = o.authenticate(meta.authorization);
        log({ method: 'initialize', ok: !!principal, code: principal ? undefined : -32001 });
        if (!principal) return err(req.id, -32001, '인증되지 않았습니다');
        return ok(req.id, { protocolVersion: PROTOCOL_VERSION, capabilities: { tools: { listChanged: false } }, serverInfo: { name: o.name, version: o.version } });
      }
      if (!principal) { log({ method: req.method, ok: false, code: -32001 }); return err(req.id, -32001, '먼저 인증된 initialize가 필요합니다'); }
      if (req.method === 'tools/list') {
        log({ method: 'tools/list', ok: true });
        return ok(req.id, { tools: visible().map(t => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema, ...(t.outputSchema ? { outputSchema: t.outputSchema } : {}) })) });
      }
      if (req.method === 'tools/call') {
        const name = String(req.params?.name ?? ''), args = (req.params?.arguments ?? {}) as Record<string, unknown>;
        const tool = byName.get(name);
        const argKeys = args && typeof args === 'object' ? Object.keys(args) : [];
        // A tool outside the principal's scopes does not exist for it (no capability leak).
        if (!tool || !principal.scopes.includes(tool.scope)) { log({ method: 'tools/call', tool: name, ok: false, code: -32602, argKeys }); return err(req.id, -32602, `없는 도구: ${name}`); }
        const bad = check(tool.inputSchema, args);
        if (bad) { log({ method: 'tools/call', tool: name, ok: false, code: -32602, argKeys }); return ok(req.id, { isError: true, content: [{ type: 'text', text: '입력 오류 ' + bad }] }); }
        try {
          const out = await tool.handler(args, o.context());
          const badOut = tool.outputSchema ? check(tool.outputSchema, out) : null;
          if (badOut) { log({ method: 'tools/call', tool: name, ok: false, code: -32603, argKeys }); return ok(req.id, { isError: true, content: [{ type: 'text', text: '출력 검증 실패' }] }); }
          log({ method: 'tools/call', tool: name, ok: true, argKeys });
          return ok(req.id, { content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out });
        } catch (e) {
          log({ method: 'tools/call', tool: name, ok: false, code: -32603, argKeys });
          return ok(req.id, { isError: true, content: [{ type: 'text', text: e instanceof Error ? e.message : '도구 실행 실패' }] });
        }
      }
      log({ method: req.method, ok: false, code: -32601 });
      return err(req.id, -32601, 'Method not found');
    },
  };
}
