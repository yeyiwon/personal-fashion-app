import { AgentError, type ChatMessage, type ModelAdapter, type ToolCall } from './contract';
import { ToolRegistry, toolSpecs, type AgentContext, type Executed, type Proposal } from './tools';

export type AgentEvent =
  | { type: 'text'; delta: string }
  | { type: 'tool'; name: string; ok: boolean; code?: string }
  | { type: 'fallback'; from: string; to: string; reason: string };

export interface AgentRun {
  text: string;
  /** verified look the UI may apply; null when no tool produced one */
  proposal: Proposal | null;
  actions: Executed[];
  model: string;
  fellBack?: string;
  steps: number;
}

export interface AgentOptions {
  adapter: ModelAdapter;
  /** used when the adapter is unavailable, times out or keeps producing invalid calls */
  fallback?: ModelAdapter;
  ctx: AgentContext;
  request: string;
  history?: ChatMessage[];
  signal: AbortSignal;
  /** one model turn */
  turnTimeoutMs?: number;
  /** whole request */
  totalTimeoutMs?: number;
  maxSteps?: number;
  onEvent?: (e: AgentEvent) => void;
}

export const SYSTEM_PROMPT = `너는 BELLO의 개인 스타일리스트다. 한국어로 짧게 답한다.
- 옷과 코디는 반드시 도구로만 다룬다. 도구 결과에 없는 옷 이름이나 id를 지어내지 않는다.
- 옷 id는 search_wardrobe 또는 recommend_outfit 결과에 나온 것만 쓴다.
- 고정한 옷은 바꾸거나 빼지 않는다.
- 저장은 save_outfit으로만 하며, needs_approval이 오면 저장하지 말고 사용자에게 화면에서 승인해 달라고 말한다. 승인 없이 저장했다고 말하지 않는다.
- 옷과 관계없는 요청에는 도구를 쓰지 말고 할 수 있는 일을 짧게 안내한다.`;

function context(ctx: AgentContext) {
  const look = ctx.current.flatMap(id => ctx.garments.find(g => g.id === id) ?? []);
  const pins = ctx.pins.flatMap(id => ctx.garments.find(g => g.id === id)?.name ?? []);
  return `현재 코디: ${look.length ? look.map(g => `${g.name}(${g.id})`).join(', ') : '없음'}\n고정한 옷: ${pins.join(', ') || '없음'}\n상황: ${ctx.conditions.occasion} · 날씨 ${ctx.conditions.weather}`;
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) + '…' : s);

async function attempt(o: AgentOptions, adapter: ModelAdapter, deadline: AbortSignal): Promise<AgentRun> {
  const registry = new ToolRegistry(o.ctx);
  const messages: ChatMessage[] = [...(o.history ?? []).slice(-8), { role: 'user', content: o.request }];
  const maxSteps = o.maxSteps ?? 5;
  let text = '', rejectedInRow = 0;
  for (let step = 1; step <= maxSteps; step++) {
    const turn = AbortSignal.any([o.signal, deadline, AbortSignal.timeout(o.turnTimeoutMs ?? 20000)]);
    const calls: ToolCall[] = [];
    text = '';
    try {
      for await (const e of adapter.run({ system: SYSTEM_PROMPT + '\n\n' + context(o.ctx), messages, tools: toolSpecs }, turn)) {
        turn.throwIfAborted();
        if (e.type === 'text') { text += e.delta; o.onEvent?.({ type: 'text', delta: e.delta }); }
        else if (e.type === 'tool_call') calls.push(e.call);
      }
    } catch (error) {
      if (o.signal.aborted) throw new AgentError('cancelled', '요청을 취소했어요.');
      if (turn.aborted) throw new AgentError('timeout', '모델 응답 시간이 초과됐어요.');
      throw error instanceof AgentError ? error : new AgentError('unavailable', '모델을 실행하지 못했어요.');
    }
    if (!calls.length) return finish(text, registry, adapter, step);
    if (calls.length > 4) throw new AgentError('bad_output', '한 번에 너무 많은 도구를 요청했어요.');
    messages.push({ role: 'assistant', content: text, toolCalls: calls });
    let rejected = 0;
    for (const call of calls) {
      o.signal.throwIfAborted();
      const result = await registry.execute(call);
      o.onEvent?.({ type: 'tool', name: call.name, ok: result.ok, code: result.ok ? undefined : result.code });
      if (!result.ok && result.code !== 'needs_approval' && result.code !== 'no_result') rejected++;
      messages.push({ role: 'tool', name: call.name, toolCallId: call.id, content: clip(JSON.stringify(result), 6000) });
    }
    rejectedInRow = rejected === calls.length ? rejectedInRow + 1 : 0;
    // Error recovery: the model gets the validation errors back once; a second fully rejected turn stops it.
    if (rejectedInRow >= 2) throw new AgentError('tool_rejected', '모델이 잘못된 옷이나 조건을 반복해서 요청했어요.');
  }
  throw new AgentError('step_limit', '도구 호출 단계가 너무 많아요.');
}

function finish(text: string, registry: ToolRegistry, adapter: ModelAdapter, steps: number): AgentRun {
  let answer = text.trim();
  const saved = registry.log.some(x => x.call.name === 'save_outfit' && x.result.ok);
  // Language guard: the model may not claim a write that did not happen.
  if (!saved && /저장(?:했|해\s*뒀|해\s*두었|되었|됐|완료)/.test(answer)) answer = '저장은 아직 하지 않았어요. 화면에서 저장을 눌러 주세요.';
  if (!answer && registry.proposal) answer = '코디를 준비했어요.';
  return { text: answer, proposal: registry.proposal, actions: registry.log, model: adapter.label, steps };
}

/** Runs one request. Model failures fall back to the rule planner; cancellation never does. */
export async function runAgent(o: AgentOptions): Promise<AgentRun> {
  const deadline = AbortSignal.timeout(o.totalTimeoutMs ?? 45000);
  try {
    if (!(await o.adapter.available(AbortSignal.any([o.signal, deadline])))) throw new AgentError('unavailable', `${o.adapter.label}을(를) 사용할 수 없어요.`);
    return await attempt(o, o.adapter, deadline);
  } catch (error) {
    if (o.signal.aborted) throw new AgentError('cancelled', '요청을 취소했어요.');
    const e = error instanceof AgentError ? error : new AgentError('unavailable', String(error));
    if (e.code === 'cancelled' || e.code === 'not_local' || !o.fallback || o.fallback === o.adapter) throw e;
    o.onEvent?.({ type: 'fallback', from: o.adapter.label, to: o.fallback.label, reason: e.code });
    const run = await attempt(o, o.fallback, AbortSignal.timeout(o.totalTimeoutMs ?? 45000));
    return { ...run, fellBack: e.code };
  }
}
