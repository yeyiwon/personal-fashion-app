import { AgentError, type ChatMessage, type ModelAdapter, type ToolCall } from './contract';
import { ToolRegistry, toolSpecs, type AgentContext, type Executed, type Proposal, type ToolBlock } from './tools';
import { trimHistory } from './router';
import { verifyRun } from '../verifyRun';

export type AgentEvent =
  | { type: 'text'; delta: string }
  | { type: 'tool_start'; name: string }
  | { type: 'tool'; name: string; ok: boolean; code?: string }
  | { type: 'fallback'; from: string; to: string; reason: string };

export interface AgentRun {
  text: string;
  /** verified look the UI may apply; null when no tool produced one */
  proposal: Proposal | null;
  /** display blocks from verified tool results */
  blocks: ToolBlock[];
  actions: Executed[];
  model: string;
  fellBack?: string;
  steps: number;
  /** what deterministic verification found and corrected */
  issues?: { code: string; message: string; severity: string }[];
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
  /** token budget for earlier turns (Context Builder) */
  historyTokens?: number;
  onEvent?: (e: AgentEvent) => void;
}

export const SYSTEM_PROMPT = `너는 bello다. 사용자의 옷장을 함께 보는, 말이 잘 통하는 스타일리스트 친구다.
- 자연스러운 한국어 구어체로 1~3문장, 짧고 따뜻하게 말한다. 같은 문장이나 형식을 되풀이하지 않는다. 시스템 안내문처럼 말하지 않는다.
- 기분, 피곤함, 그냥 이야기하고 싶다는 말에는 도구 없이 대화로 답한다. 옷이나 코디 이야기로 억지로 돌리지 않는다.
- 사용자의 옷, 코디, 착장 기록, 저장 코디, 여행, 위시리스트, 날씨, 취향은 도구로 확인한 사실만 말한다. 옷 이름, id, 가격, 기록, 기억을 지어내지 않는다.
- 옷 id는 도구 결과에 나온 것만 쓴다. "이 옷", "이거"는 get_current_outfit의 selected나 현재 코디를 가리킨다.
- 고정한 옷은 바꾸거나 빼지 않는다. 코디에서 빼는 것(remove_garment_from_outfit)은 옷장에서 지우는 것이 아니다. 옷장 삭제는 할 수 없다고 말한다.
- 저장(save_outfit)과 여행 적용(apply_outfit_to_trip)은 사용자가 화면에서 승인해야 한다. needs_approval이 오면 화면의 버튼으로 확인해 달라고 말하고, 했다고 말하지 않는다.
- 취향·기억은 brief와 get_style_profile·recall_memory로 확인한다. (추정)은 "~해 보여요"처럼 말하고, 사용자가 말한 취향이 추정보다 우선한다.
- 이미 대화에 나온 정보는 다시 묻지 않는다. 필요한 정보가 정말 없을 때만 한 가지를 묻는다.`;

/** Context builder: a short always-on brief. Everything else is retrieved through read tools on demand. */
export function contextBrief(ctx: AgentContext) {
  const name = (id: string) => ctx.garments.find(g => g.id === id)?.name;
  const look = ctx.current.flatMap(id => name(id) ? [`${name(id)}(${id})`] : []);
  const pins = ctx.pins.flatMap(id => name(id) ?? []);
  const lines = [
    `화면: ${ctx.work?.label ?? '알 수 없음'}`,
    ctx.work?.selectionId && name(ctx.work.selectionId) ? `선택한 옷: ${name(ctx.work.selectionId)}(${ctx.work.selectionId})` : '',
    `현재 코디: ${look.length ? look.join(', ') : '없음'}`,
    `고정한 옷: ${pins.join(', ') || '없음'}`,
    ctx.trip ? `여행: ${ctx.trip.destination} ${ctx.trip.start}~${ctx.trip.end}, 보고 있는 날짜 ${ctx.trip.date}` : '',
    `상황: ${ctx.conditions.occasion} · 날씨 ${ctx.weather ? ctx.weather.label : '확인 안 됨'}`,
    ctx.briefMemories?.length ? '관련 기억 (추정 표시는 사실로 말하지 말 것):\n' + ctx.briefMemories.join('\n') : '',
  ];
  return lines.filter(Boolean).join('\n');
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) + '…' : s);

async function attempt(o: AgentOptions, adapter: ModelAdapter, deadline: AbortSignal): Promise<AgentRun> {
  const registry = new ToolRegistry(o.ctx);
  const messages: ChatMessage[] = [...trimHistory((o.history ?? []).slice(-12), o.historyTokens ?? 1200), { role: 'user', content: o.request }];
  const maxSteps = o.maxSteps ?? 5;
  let text = '', rejectedInRow = 0;
  for (let step = 1; step <= maxSteps; step++) {
    const turn = AbortSignal.any([o.signal, deadline, AbortSignal.timeout(o.turnTimeoutMs ?? 20000)]);
    const calls: ToolCall[] = [];
    text = '';
    try {
      for await (const e of adapter.run({ system: SYSTEM_PROMPT + '\n\n' + contextBrief(o.ctx), messages, tools: toolSpecs }, turn)) {
        turn.throwIfAborted();
        if (e.type === 'text') { text += e.delta; o.onEvent?.({ type: 'text', delta: e.delta }); }
        else if (e.type === 'tool_call') calls.push(e.call);
      }
    } catch (error) {
      if (o.signal.aborted) throw new AgentError('cancelled', '요청을 취소했어요.');
      if (turn.aborted) throw new AgentError('timeout', '모델 응답 시간이 초과됐어요.');
      throw error instanceof AgentError ? error : new AgentError('unavailable', '모델을 실행하지 못했어요.');
    }
    if (!calls.length) return finish(text, registry, adapter, step, o.ctx);
    if (calls.length > 4) throw new AgentError('bad_output', '한 번에 너무 많은 도구를 요청했어요.');
    messages.push({ role: 'assistant', content: text, toolCalls: calls });
    let rejected = 0;
    for (const call of calls) {
      o.signal.throwIfAborted();
      o.onEvent?.({ type: 'tool_start', name: call.name });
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

function finish(text: string, registry: ToolRegistry, adapter: ModelAdapter, steps: number, ctx: AgentContext): AgentRun {
  let answer = text.trim();
  const saved = registry.log.some(x => x.call.name === 'save_outfit' && x.result.ok);
  // Language guard: the model may not claim a write that did not happen.
  if (!saved && /저장(?:했|해\s*뒀|해\s*두었|되었|됐|완료)/.test(answer)) answer = '저장은 아직 하지 않았어요. 화면에서 저장을 눌러 주세요.';
  const applied = registry.log.some(x => x.call.name === 'apply_outfit_to_trip' && x.result.ok);
  if (!applied && registry.log.some(x => x.call.name === 'apply_outfit_to_trip') && /적용(?:했|됐|되었|완료)/.test(answer)) answer = '여행 날짜에는 아직 적용하지 않았어요. 아래 버튼으로 확인해 주세요.';
  if (!answer && registry.proposal) answer = '코디를 준비했어요.';
  // Deterministic verification against the records (agent/verifyRun.ts); the model's claims are not trusted.
  const v = verifyRun({ text: answer, proposal: registry.proposal, blocks: registry.blocks, actions: registry.log }, ctx);
  return { text: v.text, proposal: v.proposal, blocks: v.blocks, actions: registry.log, model: adapter.label, steps, issues: v.issues };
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
