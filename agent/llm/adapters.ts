import { readLocalIntent } from '../../stylistActions';
import { garmentTerms, match } from '../outfitAgent';
import { AgentError, type ChatMessage, type ModelAdapter, type ModelEvent, type ModelRequest, type ToolCall } from './contract';
import type { AgentContext } from './tools';

const localHosts = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
/** Personal wardrobe data never leaves the device: model endpoints must be loopback addresses. */
export function assertLocal(base: string) {
  let host = '';
  try { host = new URL(base, typeof location === 'undefined' ? 'http://127.0.0.1' : location.href).hostname; } catch { /* invalid URL */ }
  if (!localHosts.has(host)) throw new AgentError('not_local', '외부 모델 주소는 사용할 수 없어요. 이 기기에서 실행 중인 모델만 연결할 수 있어요.');
}

let seq = 0;
const callId = () => 'call_' + (++seq).toString(36);

// ---------------------------------------------------------------- rules
/**
 * Rule planner: the existing Korean intent rules, expressed as tool calls so the same registry,
 * guards and UI contract apply. It is labelled as rules, never as a language model.
 */
export function ruleAdapter(ctx: AgentContext): ModelAdapter {
  return {
    id: 'rules',
    label: '규칙 기반 (언어 모델 아님)',
    locality: 'rules',
    available: async () => true,
    async *run(req: ModelRequest): AsyncIterable<ModelEvent> {
      const results = req.messages.filter(m => m.role === 'tool');
      const lastUser = [...req.messages].reverse().find(m => m.role === 'user')?.content ?? '';
      if (results.length) {
        yield { type: 'text', delta: summarize(results) };
        yield { type: 'done', finish: 'stop' };
        return;
      }
      const calls = plan(lastUser, ctx);
      if (!calls.length) {
        yield { type: 'text', delta: '옷 찾기, 코디 추천, 옷 교체·고정, 코디 저장을 도와드릴 수 있어요. 어떤 걸 할까요?' };
        yield { type: 'done', finish: 'stop' };
        return;
      }
      for (const call of calls) yield { type: 'tool_call', call };
      yield { type: 'done', finish: 'tool_calls' };
    },
  };
}

function named(text: string, ctx: AgentContext, pool: string[]) {
  const items = pool.flatMap(id => ctx.garments.find(g => g.id === id) ?? []);
  const terms = garmentTerms(text, items).filter(t => !t.exclude);
  return items.filter(g => terms.some(t => match(g, t)));
}

export function plan(text: string, ctx: AgentContext): ToolCall[] {
  const call = (name: string, args: object): ToolCall => ({ id: callId(), name, arguments: JSON.stringify(args) });
  const current = ctx.current;
  if (/저장/.test(text) && !/저장한|저장된/.test(text)) {
    return current.length ? [call('save_outfit', { name: '대화로 고른 코디', garment_ids: current })] : [];
  }
  // "keep the pinned ones, change the rest" is a new recommendation that keeps the pins.
  if (/그대로|유지/.test(text) && /나머지|다른|바꿔|바꾸/.test(text) && current.length && !named(text, ctx, current).length)
    return [call('recommend_outfit', { request: text.slice(0, 280) })];
  if (/고정/.test(text) && current.length) {
    const unpin = /해제|풀어|풀기/.test(text);
    const targets = named(text, ctx, current);
    return targets.slice(0, 3).map(g => call('set_pin', { garment_id: g.id, pinned: !unpin }));
  }
  if (/바꿔|바꾸|교체|다른\s*걸로/.test(text) && current.length) {
    const [target] = named(text, ctx, current);
    if (target) return [call('replace_garment', { target_id: target.id })];
  }
  if (/취향|좋아하는|선호|스타일이 뭐/.test(text)) return [call('get_preferences', {})];
  const asksOutfit = /코디|입을까|입지|입을\s*옷|골라|추천|차림|룩|짜줘|입고/.test(text);
  if (!asksOutfit && /있어|찾아|보여|몇\s*벌|어디/.test(text) && garmentTerms(text, ctx.garments).length) return [call('search_wardrobe', { query: text.slice(0, 120) })];
  const tools = readLocalIntent(text);
  if (tools.includes('outfit') || /코디|입을까|입지|입을\s*옷|골라|추천|차림|룩/.test(text)) return [call('recommend_outfit', { request: text.slice(0, 280) })];
  if (/있어|찾아|보여|몇\s*벌|어디/.test(text) && garmentTerms(text, ctx.garments).length) return [call('search_wardrobe', { query: text.slice(0, 120) })];
  return [];
}

function summarize(results: ChatMessage[]) {
  const last = results.at(-1)!;
  let r: { ok: boolean; error?: string; code?: string; data?: Record<string, unknown> };
  try { r = JSON.parse(last.content); } catch { return '결과를 읽지 못했어요.'; }
  if (!r.ok) return r.code === 'needs_approval' ? '저장은 화면에서 승인해 주셔야 해요. 저장 버튼을 눌러 주세요.' : (r.error ?? '요청을 처리하지 못했어요.');
  const d = r.data ?? {};
  const names = (list: unknown) => (Array.isArray(list) ? list.map(g => (g as { name: string }).name).join(' · ') : '');
  switch (last.name) {
    case 'recommend_outfit': return '이렇게 골랐어요. ' + names(d.garments);
    case 'replace_garment': return `${(d.replaced as { name: string }).name} 대신 ${(d.with as { name: string }).name}로 바꿨어요.`;
    case 'set_pin': return `${(d.garment as { name: string }).name}${d.pinned ? '을(를) 고정했어요.' : '의 고정을 풀었어요.'}`;
    case 'save_outfit': return '코디를 저장했어요.';
    case 'search_wardrobe': return d.count ? `${d.count}벌 찾았어요. ${names(d.garments)}` : '옷장에서 찾지 못했어요.';
    case 'get_preferences': return `저장된 취향: ${[d.style, d.color, d.fit].filter(Boolean).join(' · ')}${Array.isArray(d.likes) && d.likes.length ? ' · ' + d.likes.join(', ') : ''}`;
  }
  return '처리했어요.';
}

// ---------------------------------------------------------------- local OpenAI-compatible (Ollama, llama.cpp, LM Studio)
/** Qwen and other open models served on this machine through an OpenAI-compatible endpoint. */
export function openAICompatibleAdapter(options: { base: string; model: string; label?: string; fetch?: typeof fetch }): ModelAdapter {
  assertLocal(options.base);
  const f = options.fetch ?? fetch;
  const base = options.base.replace(/\/$/, '');
  return {
    id: 'openai-compatible:' + options.model,
    label: options.label ?? `기기 언어 모델 · ${options.model}`,
    locality: 'device',
    async available(signal) {
      try { const r = await f(base + '/models', { signal: AbortSignal.any([signal, AbortSignal.timeout(2500)]) }); return r.ok; } catch { return false; }
    },
    async *run(req, signal) {
      const messages = [{ role: 'system', content: req.system }, ...req.messages.map(m =>
        m.role === 'tool' ? { role: 'tool', tool_call_id: m.toolCallId, content: m.content }
          : m.toolCalls?.length ? { role: 'assistant', content: m.content || null, tool_calls: m.toolCalls.map(c => ({ id: c.id, type: 'function', function: { name: c.name, arguments: c.arguments } })) }
          : { role: m.role, content: m.content })];
      const response = await f(base + '/chat/completions', {
        method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: options.model, stream: true, temperature: 0.2, messages,
          tools: req.tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } })) }),
      });
      if (!response.ok || !response.body) throw new AgentError('unavailable', `모델 서버 응답 ${response.status}`);
      const pending = new Map<number, ToolCall>();
      let finish: 'stop' | 'tool_calls' | 'length' = 'stop', buffer = '';
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      try {
        for (;;) {
          const part = await reader.read();
          if (part.done) break;
          buffer += part.value;
          const lines = buffer.split('\n'); buffer = lines.pop() ?? '';
          for (const line of lines) {
            const data = line.replace(/^data:\s*/, '').trim();
            if (!data || data === '[DONE]') continue;
            let chunk;
            try { chunk = JSON.parse(data); } catch { throw new AgentError('bad_output', '모델 스트림을 읽지 못했어요.'); }
            const choice = chunk.choices?.[0];
            const delta = choice?.delta ?? {};
            if (typeof delta.content === 'string' && delta.content) yield { type: 'text', delta: delta.content };
            for (const t of delta.tool_calls ?? []) {
              const index = t.index ?? 0;
              const call = pending.get(index) ?? { id: t.id ?? callId(), name: '', arguments: '' };
              if (t.function?.name) call.name += t.function.name;
              if (t.function?.arguments) call.arguments += typeof t.function.arguments === 'string' ? t.function.arguments : JSON.stringify(t.function.arguments);
              pending.set(index, call);
            }
            if (choice?.finish_reason) finish = choice.finish_reason === 'tool_calls' ? 'tool_calls' : choice.finish_reason === 'length' ? 'length' : 'stop';
          }
        }
      } finally { reader.releaseLock(); }
      for (const call of pending.values()) yield { type: 'tool_call', call };
      yield { type: 'done', finish: pending.size ? 'tool_calls' : finish };
    },
  };
}

// ---------------------------------------------------------------- Mac Foundation Models (native/StylingAgent.swift via /api/agent-model)
export function foundationModelsAdapter(options: { base?: string; fetch?: typeof fetch } = {}): ModelAdapter {
  const base = (options.base ?? '').replace(/\/$/, '');
  if (base) assertLocal(base);
  else if (typeof location !== 'undefined' && !localHosts.has(location.hostname)) throw new AgentError('not_local', 'Mac 기기 언어 모델은 이 Mac의 개발 서버에서만 실행돼요.');
  const f = options.fetch ?? fetch;
  return {
    id: 'apple-foundation-models',
    label: 'Mac 기기 언어 모델',
    locality: 'device',
    async available(signal) {
      try {
        const r = await f(base + '/api/agent-model', { signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]) });
        return r.ok && (await r.json()).available === true;
      } catch { return false; }
    },
    async *run(req, signal) {
      const response = await f(base + '/api/agent-model', {
        method: 'POST', signal,
        headers: { 'Content-Type': 'application/json', ...(base ? { Origin: base } : {}) },
        body: JSON.stringify({ system: req.system, messages: req.messages, tools: req.tools.map(t => ({ name: t.name, description: t.description, parameters: t.parameters })) }),
      });
      if (!response.ok || !response.body) throw new AgentError('unavailable', 'Mac 기기 언어 모델을 사용할 수 없어요.');
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '', finished = false;
      try {
        for (;;) {
          const part = await reader.read();
          if (part.done) break;
          buffer += part.value;
          const lines = buffer.split('\n'); buffer = lines.pop() ?? '';
          for (const line of lines) {
            if (!line.trim()) continue;
            let e;
            try { e = JSON.parse(line); } catch { throw new AgentError('bad_output', '모델 출력이 올바르지 않아요.'); }
            if (e.type === 'text' && typeof e.delta === 'string') yield { type: 'text', delta: e.delta };
            else if (e.type === 'tool_call' && typeof e.name === 'string') yield { type: 'tool_call', call: { id: callId(), name: e.name, arguments: typeof e.arguments === 'string' ? e.arguments : JSON.stringify(e.arguments ?? {}) } };
            else if (e.type === 'done') { finished = true; yield { type: 'done', finish: e.finish === 'tool_calls' ? 'tool_calls' : 'stop' }; }
            else if (e.type === 'error') throw new AgentError('unavailable', 'Mac 기기 언어 모델이 응답하지 않았어요.');
          }
        }
      } finally { reader.releaseLock(); }
      if (!finished) throw new AgentError('bad_output', '모델 응답이 중간에 끊겼어요.');
    },
  };
}
