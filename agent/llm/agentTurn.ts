// One conversation turn through a real model (STEP 03). Returns null when no model is usable or
// the chosen one failed, so the caller answers in the labelled rule mode instead. Cancellation is
// never turned into a fallback. Status labels follow real events only; there is no timed progress.
import { AgentError } from './contract';
import type { ChatMessage } from './contract';
import { runAgent, type AgentRun } from './runAgent';
import { estimateTokens, logUsage, type ModelRouter, type UsageEntry } from './router';
import type { AgentContext } from './tools';

export type TurnStatus = '모델 확인 중' | '요청 이해 중' | '옷장 확인 중' | '코디 계산 중' | '기록 확인 중' | '응답 생성 중';
const READS = /^(search_wardrobe|get_garment_details|get_current_outfit|get_wishlist|get_preferences|compare_garments|analyze_purchase)$/;
const RECORDS = /^(get_saved_outfits|get_wear_history|get_trip_context|get_weather)$/;
export const statusForTool = (name: string): TurnStatus => READS.test(name) ? '옷장 확인 중' : RECORDS.test(name) ? '기록 확인 중' : '코디 계산 중';

export interface ModelTurn { run: AgentRun; source: string; kind: UsageEntry['kind'] }
export interface ModelTurnFailure { failed: string; reason: string }

export async function modelTurn(o: {
  router: ModelRouter; ctx: AgentContext; request: string; history: ChatMessage[]; signal: AbortSignal;
  onStatus: (s: TurnStatus) => void; onText: (delta: string) => void; onTool?: (name: string, ok: boolean, code?: string) => void; log?: (e: UsageEntry) => void; now?: () => number;
}): Promise<ModelTurn | ModelTurnFailure | null> {
  const now = o.now ?? (() => performance.now());
  const log = o.log ?? logUsage;
  o.onStatus('모델 확인 중');
  const selection = await o.router.select(o.signal);
  if (!selection) return null;
  const { profile } = selection;
  const started = now();
  let firstText: number | null = null, output = '';
  const tools: string[] = [];
  o.onStatus('요청 이해 중');
  try {
    const run = await runAgent({
      adapter: profile.adapter, ctx: o.ctx, request: o.request, history: o.history, signal: o.signal,
      turnTimeoutMs: profile.kind === 'external' ? 25000 : 20000, totalTimeoutMs: 45000,
      onEvent: e => {
        if (e.type === 'text') { if (firstText === null) { firstText = now() - started; o.onStatus('응답 생성 중'); } output += e.delta; o.onText(e.delta); }
        else if (e.type === 'tool_start') { tools.push(e.name); o.onStatus(statusForTool(e.name)); }
        else if (e.type === 'tool') { o.onTool?.(e.name, e.ok, e.code); o.onStatus('요청 이해 중'); }
      },
    });
    log({ at: Date.now(), model: profile.adapter.label, kind: profile.kind, ms: Math.round(now() - started), firstTextMs: firstText === null ? null : Math.round(firstText),
      inputTokens: estimateTokens(o.request) + o.history.reduce((n, m) => n + estimateTokens(m.content), 0), outputTokens: estimateTokens(run.text), tools, ok: true,
      costUSD: profile.cost === 'free' ? 0 : null });
    return { run, source: profile.adapter.label, kind: profile.kind };
  } catch (error) {
    if (o.signal.aborted) throw new AgentError('cancelled', '요청을 취소했어요.');
    const e = error instanceof AgentError ? error : new AgentError('unavailable', String(error));
    o.router.markFailed(profile.adapter.id);
    log({ at: Date.now(), model: profile.adapter.label, kind: profile.kind, ms: Math.round(now() - started), firstTextMs: firstText, inputTokens: estimateTokens(o.request),
      outputTokens: estimateTokens(output), tools, ok: false, error: e.code, costUSD: profile.cost === 'free' ? 0 : null });
    return { failed: profile.adapter.label, reason: e.code };
  }
}
