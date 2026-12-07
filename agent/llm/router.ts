// Hybrid model router (docs/ai/llm-step03.md). The app never depends on one model: each runtime
// is a profile with capabilities, cost and consent; the router picks the first available one in
// priority order and otherwise returns null, which the UI shows as the limited rule mode.
import type { ChatMessage, ModelAdapter } from './contract';

export type RuntimeKind = 'device-native' | 'mac-local' | 'browser' | 'external' | 'rules';
export interface ModelProfile {
  kind: RuntimeKind;
  adapter: ModelAdapter;
  /** what the runtime can do; the router skips profiles that cannot serve a request */
  capabilities: { tools: boolean; streaming: boolean; contextTokens: number };
  /** free runs only; metered runtimes are never chosen without a separate approval */
  cost: 'free' | 'metered';
  /** personal data leaves the device: only with the person's explicit consent */
  external: boolean;
  priority: number;
}
export interface RouterOptions {
  /** the person allowed sending the minimum wardrobe context to an external model */
  externalConsent: boolean;
  /** never set by default; there is no automatic paid fallback */
  allowMetered?: boolean;
  now?: () => number;
}
export interface Selection { profile: ModelProfile; probeMs: number }

const OK_TTL = 60_000, FAIL_TTL = 15_000;

export class ModelRouter {
  private cache = new Map<string, { ok: boolean; at: number }>();
  constructor(readonly profiles: ModelProfile[], private options: RouterOptions) {}
  private now() { return (this.options.now ?? Date.now)(); }
  eligible(need: { tools: boolean } = { tools: true }) {
    return [...this.profiles].sort((a, b) => a.priority - b.priority).filter(p =>
      p.kind !== 'rules' && (!p.external || this.options.externalConsent) && (p.cost === 'free' || this.options.allowMetered === true)
      && (!need.tools || p.capabilities.tools));
  }
  /** Checks availability (cached) and returns the first usable runtime, or null for rule mode. */
  async select(signal: AbortSignal, need: { tools: boolean } = { tools: true }): Promise<Selection | null> {
    const started = this.now();
    for (const p of this.eligible(need)) {
      signal.throwIfAborted();
      const hit = this.cache.get(p.adapter.id);
      let ok = hit && this.now() - hit.at < (hit.ok ? OK_TTL : FAIL_TTL) ? hit.ok : undefined;
      if (ok === undefined) {
        try { ok = await p.adapter.available(AbortSignal.any([signal, AbortSignal.timeout(4000)])); } catch { ok = false; }
        signal.throwIfAborted();
        this.cache.set(p.adapter.id, { ok, at: this.now() });
      }
      if (ok) return { profile: p, probeMs: this.now() - started };
    }
    return null;
  }
  /** A runtime failed mid-request: skip it until its cache entry expires. */
  markFailed(id: string) { this.cache.set(id, { ok: false, at: this.now() }); }
  status() {
    return this.profiles.map(p => ({ id: p.adapter.id, label: p.adapter.label, kind: p.kind, external: p.external, cost: p.cost,
      eligible: this.eligible({ tools: false }).includes(p), available: this.cache.get(p.adapter.id)?.ok ?? null }));
  }
}

// ---------------------------------------------------------------- context length
/** Rough token estimate: Hangul syllables are close to one token each, other text about 3.5 chars per token. */
export function estimateTokens(text: string) {
  let hangul = 0;
  for (const ch of text) if (ch >= '가' && ch <= '힣') hangul++;
  return Math.ceil(hangul * 0.9 + (text.length - hangul) / 3.5);
}
/** Keeps the newest turns that fit; a tool result is never kept without the call that asked for it. */
export function trimHistory(messages: ChatMessage[], budget: number) {
  const out: ChatMessage[] = [];
  let used = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]!;
    const cost = estimateTokens(m.content) + 8;
    if (used + cost > budget) break;
    out.unshift(m); used += cost;
  }
  while (out[0]?.role === 'tool' || out[0]?.role === 'assistant') out.shift();
  return out;
}

// ---------------------------------------------------------------- usage log (developer view)
export interface UsageEntry {
  at: number; model: string; kind: RuntimeKind | 'rules-mode'; ms: number; firstTextMs: number | null;
  inputTokens: number; outputTokens: number; tools: string[]; ok: boolean; error?: string;
  /** known cost in USD; 0 for local and free runtimes, null when it cannot be known */
  costUSD: number | null;
}
const LOG_KEY = 'bello.ai.usage', LOG_MAX = 200;
export function logUsage(entry: UsageEntry, storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage) {
  if (!storage) return;
  try {
    const rows = JSON.parse(storage.getItem(LOG_KEY) ?? '[]') as UsageEntry[];
    rows.push(entry);
    storage.setItem(LOG_KEY, JSON.stringify(rows.slice(-LOG_MAX)));
  } catch { /* the log is optional */ }
}
export function readUsage(storage: Pick<Storage, 'getItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): UsageEntry[] {
  try { return JSON.parse(storage?.getItem(LOG_KEY) ?? '[]'); } catch { return []; }
}
