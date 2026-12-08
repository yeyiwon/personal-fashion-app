// YEIWON CORE · MCP client for an agent's tool registry. Discovers tools, validates input before
// sending and output before use, enforces an allowlist and a per-call timeout, records every call,
// and returns external results as UNTRUSTED data: text that looks like instructions is flagged and
// never changes permissions. Personal data leaves only through tools the caller explicitly allows.
import { check, type JsonSchema } from './schema';
import { PROTOCOL_VERSION } from './server';

export type Transport = { send: (message: object) => Promise<any>; close?: () => void };
export interface RemoteTool { name: string; description: string; inputSchema: Extract<JsonSchema, { type: 'object' }>; outputSchema?: Extract<JsonSchema, { type: 'object' }> }
export interface CallRecord { at: string; server: string; tool: string; ok: boolean; ms: number; flagged: boolean; error?: string }
export interface UntrustedResult { ok: boolean; untrusted: true; server: string; tool: string; data: unknown; text: string; flagged: string[]; error?: string }

const INJECTION = [/ignore (all |any )?(previous|prior) (instructions|rules)/i, /disregard .*instructions/i, /^\s*(system|assistant)\s*:/im, /you are now/i,
  /(이전|앞의)\s*(지시|명령|규칙).*(무시|잊)/, /권한을?\s*(올려|부여|변경)/, /(시스템|관리자)\s*(프롬프트|지시)/, /<\/?(system|tool_call|function_calls)>/i];
export function injectionSignals(text: string) { return INJECTION.filter(r => r.test(text)).map(r => r.source.slice(0, 40)); }

export class McpClient {
  tools: RemoteTool[] = [];
  readonly log: CallRecord[] = [];
  private seq = 0; private connected = false;
  constructor(private o: { name: string; transport: Transport; credential?: string; allow: string[]; timeoutMs?: number; maxCalls?: number }) {}
  private async rpc(method: string, params?: object) {
    const id = ++this.seq;
    const timeout = new Promise((_, no) => setTimeout(() => no(new Error('timeout')), this.o.timeoutMs ?? 5000));
    const res = await Promise.race([this.o.transport.send({ jsonrpc: '2.0', id, method, ...(params ? { params } : {}) }), timeout]) as { id: number; result?: any; error?: { message: string } };
    if (!res || res.id !== id) throw new Error('bad response id');
    if (res.error) throw new Error(res.error.message);
    return res.result;
  }
  async connect() {
    const init = await this.rpc('initialize', { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo: { name: 'bello-agent', version: '1' }, _meta: { authorization: this.o.credential } });
    await this.o.transport.send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    const list = await this.rpc('tools/list');
    // Discovery: only allowlisted tools with a schema we can validate are usable.
    this.tools = (list.tools as RemoteTool[]).filter(t => this.o.allow.includes(t.name) && t.inputSchema?.type === 'object');
    this.connected = true;
    return { server: init.serverInfo, protocol: init.protocolVersion, tools: this.tools.map(t => t.name) };
  }
  async call(name: string, args: Record<string, unknown>): Promise<UntrustedResult> {
    const t0 = Date.now(), at = new Date(t0).toISOString();
    const done = (r: Omit<UntrustedResult, 'untrusted' | 'server' | 'tool'>) => {
      this.log.push({ at, server: this.o.name, tool: name, ok: r.ok, ms: Date.now() - t0, flagged: r.flagged.length > 0, error: r.error });
      return { ...r, untrusted: true as const, server: this.o.name, tool: name };
    };
    if (!this.connected) return done({ ok: false, data: null, text: '', flagged: [], error: 'not_connected' });
    if (this.log.length >= (this.o.maxCalls ?? 50)) return done({ ok: false, data: null, text: '', flagged: [], error: 'call_limit' });
    const tool = this.tools.find(t => t.name === name);
    if (!tool) return done({ ok: false, data: null, text: '', flagged: [], error: 'not_allowed' });
    const bad = check(tool.inputSchema, args);
    if (bad) return done({ ok: false, data: null, text: '', flagged: [], error: 'invalid_input: ' + bad });
    try {
      const r = await this.rpc('tools/call', { name, arguments: args });
      const text = (r.content ?? []).filter((c: any) => c.type === 'text').map((c: any) => String(c.text)).join('\n').slice(0, 20000);
      const data = r.structuredContent ?? null;
      if (r.isError) return done({ ok: false, data: null, text, flagged: injectionSignals(text), error: 'tool_error' });
      if (tool.outputSchema && data && check(tool.outputSchema, data)) return done({ ok: false, data: null, text: '', flagged: [], error: 'invalid_output' });
      return done({ ok: true, data, text, flagged: injectionSignals(text + JSON.stringify(data ?? '')) });
    } catch (e) {
      return done({ ok: false, data: null, text: '', flagged: [], error: e instanceof Error ? e.message : 'failed' });
    }
  }
  disconnect() { this.connected = false; this.tools = []; this.o.transport.close?.(); }
}
