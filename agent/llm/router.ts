// Hybrid model router (docs/ai/llm-step03.md). The app never depends on one model: each runtime
// is a profile with capabilities, cost and consent; the router picks the first available one in
// priority order and otherwise returns null, which the UI shows as the limited rule mode.
import type { ChatMessage, ModelAdapter } from './contract';

import { RuntimeRouter, type RouterOptions, type RuntimeKind, type RuntimeProfile } from '../../inference/runtimeRouter';
export type { RouterOptions, RuntimeKind };
export interface ModelProfile extends RuntimeProfile<ModelAdapter> {
  /** what the runtime can do; the router skips profiles that cannot serve a request */
  capabilities: { tools: boolean; streaming: boolean; contextTokens: number };
}
export interface Selection { profile: ModelProfile; probeMs: number }

/** Language-model routing on the shared runtime policy (inference/runtimeRouter.ts). */
export class ModelRouter extends RuntimeRouter<ModelProfile> {
  eligible(need: { tools: boolean } = { tools: true }) {
    return this.allowed(p => !need.tools || p.capabilities.tools);
  }
  /** Checks availability (cached) and returns the first usable runtime, or null for rule mode. */
  select(signal: AbortSignal, need: { tools: boolean } = { tools: true }): Promise<Selection | null> {
    return this.pick(signal, p => !need.tools || p.capabilities.tools);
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
