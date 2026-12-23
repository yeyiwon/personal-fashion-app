// BELLO · deterministic checks on an agent run before anything reaches the screen (PRODUCT rules
// over the CORE validator). The model's own report is never trusted: ids, pins, ownership, dates,
// packing and prices are checked against the records, and false claims are rewritten.
import { validateResult, claimsWithoutAction, type Issue } from '../core/agent/executor';
import type { AgentContext, Executed, Proposal, ToolBlock } from './llm/tools';

/** Says the look on screen was changed. */
const DONE_EDIT = /(바꿨|바꿔\s*(뒀|놨)|뺐|빼\s*(뒀|놨)|없앴|없애고|더했|추가했|고정했|걸쳤|돌려\s*(놨|놓았|뒀)|되돌려\s*(놨|뒀)|마무리했|완성했|(교체해|바꿔|적용해|넣어)\s*드릴게)/;
/** Says how many pieces the wardrobe holds. */
const COUNTED = /(옷장|갖고|가지고|보유).{0,16}\d+\s*[벌개]/;

export interface RunView { text: string; proposal: Proposal | null; blocks: ToolBlock[]; actions: Executed[] }

export function verifyRun(run: RunView, ctx: AgentContext) {
  const byId = new Map(ctx.garments.map(g => [g.id, g]));
  const ok = (name: string) => run.actions.some(a => a.call.name === name && a.result.ok);
  const checks = [
    (r: RunView): Issue[] => !r.proposal ? [] : [
      ...r.proposal.ids.filter(id => !byId.has(id)).map(id => ({ code: 'unknown_garment', message: `옷장에 없는 옷(${id})`, severity: 'block' as const })),
      ...r.proposal.ids.filter(id => byId.has(id) && (byId.get(id)!.ownership ?? 'owned') !== 'owned').map(id => ({ code: 'not_owned', message: `${byId.get(id)!.name}은(는) 아직 갖고 있지 않은 옷`, severity: 'block' as const })),
      ...ctx.pins.filter(p => ctx.current.includes(p) && !r.proposal!.ids.includes(p)).map(p => ({ code: 'pin_dropped', message: `고정한 ${byId.get(p)?.name ?? p}이(가) 빠짐`, severity: 'block' as const })),
    ],
    (r: RunView): Issue[] => r.blocks.flatMap(b => {
      if (b.type !== 'trip-plan' || !ctx.trip) return [];
      const days = (b.days as { date: string }[]).map(d => d.date);
      const out = days.filter(d => !ctx.trip!.days.includes(d));
      const ids = (b.packing as { id: string }[]).map(p => p.id);
      return [...out.map(d => ({ code: 'bad_date', message: `여행 기간 밖의 날짜 ${d}`, severity: 'block' as const })),
        ...(new Set(ids).size !== ids.length ? [{ code: 'packing_duplicate', message: '준비물 중복', severity: 'block' as const }] : [])];
    }),
    // A price in the answer must come from a tool result that carried one.
    (r: RunView): Issue[] => {
      const priced = r.actions.some(a => a.result.ok && /"(price|amount)":\s*\{?"?(amount)?"?:?\s*\d/.test(JSON.stringify(a.result.data ?? {})));
      return /\d[\d,]*\s*원|\$\s*\d/.test(r.text) && !priced ? [{ code: 'unverified_price', message: '확인되지 않은 가격', severity: 'fix' as const }] : [];
    },
    (r: RunView): Issue[] => claimsWithoutAction(r.text, [
      { pattern: /저장(?:했|해\s*뒀|해\s*두었|되었|됐|완료)/, done: ok('save_outfit'), message: '저장하지 않았는데 저장했다고 말함' },
      { pattern: /(?:날짜에|일차에|여행에)\s*\S*\s*적용(?:했|됐|되었|완료)/, done: ok('apply_outfit_to_trip'), message: '적용하지 않았는데 적용했다고 말함' },
      { pattern: DONE_EDIT, done: !!r.proposal || ok('undo_action'), message: '코디를 바꾸지 않았는데 바꿨다고 말함' },
      { pattern: COUNTED, done: r.actions.some(a => a.result.ok), message: '옷장을 확인하지 않고 수를 말함' },
      { pattern: /되돌렸|원래대로\s*돌렸/, done: ok('undo_action'), message: '되돌리지 않았는데 되돌렸다고 말함' },
      { pattern: /(?:삭제|지웠)/, done: false, message: '삭제는 에이전트가 하지 않음' },
    ]),
  ];
  const result = validateResult(run, checks);
  let text = run.text, proposal = run.proposal, blocks = run.blocks;
  const has = (code: string) => result.issues.some(i => i.code === code);
  if (has('unknown_garment') || has('not_owned') || has('pin_dropped')) { proposal = null; blocks = blocks.filter(b => b.type !== 'outfit'); text = '조건에 맞는 코디를 확인하지 못했어요. 고정한 옷과 갖고 있는 옷만으로 다시 골라 볼게요.'; }
  if (has('bad_date') || has('packing_duplicate')) blocks = blocks.filter(b => b.type !== 'trip-plan');
  if (has('unverified_price')) text = text.replace(/[^.!?\n]*(\d[\d,]*\s*원|\$\s*\d)[^.!?\n]*[.!?]?/g, '').trim() + '\n가격은 확인된 정보가 없어요.';
  if (has('false_claim')) {
    if (!ok('save_outfit') && /저장(?:했|해\s*뒀|해\s*두었|되었|됐|완료)/.test(text)) text = '저장은 아직 하지 않았어요. 화면에서 저장을 눌러 주세요.';
    else if (/삭제|지웠/.test(text) && !/하지 않|않아요|못/.test(text)) text = '삭제는 대화로 하지 않아요. 해당 화면에서 직접 해 주세요.';
    else if (!ok('apply_outfit_to_trip') && /적용(?:했|됐|되었|완료)/.test(text)) text = '여행 날짜에는 아직 적용하지 않았어요. 아래 버튼으로 확인해 주세요.';
    else if (!proposal && !ok('undo_action') && DONE_EDIT.test(text)) text = '아직 코디를 바꾸지 않았어요. 바꿀 옷 이름을 넣어서 다시 말해 주세요.';
    else if (!run.actions.some(a => a.result.ok) && COUNTED.test(text)) text = '옷장을 확인하지 못했어요. 찾는 옷을 다시 말해 주세요.';
    else if (!ok('undo_action')) text = text.replace(/되돌렸[^.!?\n]*[.!?]?/g, '').trim() || '아직 되돌리지 않았어요.';
  }
  return { text: text.trim(), proposal, blocks, issues: result.issues };
}
