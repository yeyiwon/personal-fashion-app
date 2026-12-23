import {walkingRequest} from '../wearComfort.ts';
import {canWear,unavailable} from "../availability.ts";
import type { StyleMemory } from '../outfitHarmony';
import type { Garment } from '../domain';
import { everydayColors, matchesGarment, namedOutfitColor, swatches } from '../fashionColors';
import { arrange, lab, lookShortfall, type Conditions } from '../lookEngine';

export type ToolCall = {
  name: 'search_wardrobe' | 'recommend_outfit' | 'verify_outfit';
  count: number;
};
export type OutfitMemory = {
  fit?:string;
  style: string;
  color: string;
  signals: Record<string, number>;
  /** Stated taste, wear dates and corrections for the look engine (lookEngine.StyleMemory). */
  memory?: StyleMemory;
};
const vocabulary = [
  ['셔츠', '셔츠'],
  ['블라우스', '블라우스'],
  ['재킷', '재킷|자켓|블레이저'],
  ['가디건', '가디건|카디건'],
  ['원피스', '원피스|드레스'],
  ['바지', '(?<!청)바지|팬츠|슬랙스|트라우저'],
  ['스커트', '스커트|치마'],
  ['청바지', '청바지|진청|데님 팬츠'],
  ['트렌치', '트렌치(?:\\s*코트)?'],
  ['코트', '코트'],
  ['폴로', '폴로'],
  ['슬링백', '슬링백'],
  ['봄버', '봄버'],
  ['스카프', '스카프|머플러'],
  ['부츠', '부츠'],
  ['운동화', '운동화|스니커즈?'],
  ['가방', '가방|백팩'],
  ['니트', '니트'],
  ['후드', '후드티?'],
  ['패딩', '패딩'],
  ['로퍼', '로퍼'],
  ['아우터', '아우터|겉옷'],
  ['신발', '신발'],
  ['상의', '상의'],
  ['하의', '하의'],
  ['티셔츠', '티셔츠|반팔티'],
] as const;
const equivalents: Record<string, string[]> = {
  재킷: ['재킷', '자켓', '블레이저'],
  가디건: ['가디건', '카디건'],
  바지: ['팬츠', '트라우저', '슬랙스', '바지', '진'],
  청바지: ['청바지', '진', '데님 팬츠'],
  운동화: ['운동화', '스니커'],
  원피스: ['원피스', '드레스'],
  스커트: ['치마', '스커트'],
  가방: ['가방', '백팩'],
};
export type Term = { value: string; exclude: boolean; color?: string };
export function garmentTerms(text: string, garments: Garment[]): Term[] {
  const question = everydayColors(text);
  const words = [
    ...garments
      .filter((g) => g.name.trim().length > 1 && question.includes(g.name))
      .map((g) => [g.name, g.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')]),
    ...vocabulary,
  ];
  const hits = words
    .flatMap(([value, pattern]) =>
      Array.from(question.matchAll(new RegExp(pattern, 'gu')), (m) => ({
        value,
        start: m.index!,
        end: m.index! + m[0].length,
      })),
    )
    .sort((a, b) => a.start - b.start || b.end - a.end);
  let end = -1;
  const distinct = hits.filter((h) => {
    if (h.start < end) return false;
    end = h.end;
    return true;
  });
  const result: Term[] = [];
  for (let i = distinct.length - 1; i >= 0; i--) {
    const h = distinct[i];
    const after = question.slice(h.end, distinct[i + 1]?.start);
    const negated =
      /^\s*(?:은|는|을|를|이|가)?\s*(?:빼|제외|말고|없이|싫)/.test(after);
    const joined = /^\s*(?:랑|이랑|과|와|하고|,|및)\s*$/.test(after);
    const prefix = question.slice(0, h.start).trimEnd();
    const color = swatches.find((s) => prefix.endsWith(s.name))?.name ?? swatches.find((s) => prefix.endsWith(s.group))?.group;
    result.unshift({
      value: h.value,
      color,
      exclude: negated || (joined && !!result[0]?.exclude),
    });
  }
  return result;
}
export function match(g: Garment, t: Term) {
  if (t.color && !matchesGarment(g, t.color)) return false;
  return (equivalents[t.value] ?? [t.value]).some((word) =>
    matchesGarment(g, word),
  );
}
export const wardrobeTools = {
  search_wardrobe(wardrobe: Garment[], terms: Term[]) {
    const excluded = terms.filter((t) => t.exclude);
    return wardrobe.filter(
      (g) => canWear(g) && !excluded.some((t) => match(g, t)),
    );
  },
  recommend_outfit(
    items: Garment[],
    conditions: Conditions,
    options: OutfitMemory & { locked: string[]; walking?: boolean; useWeather?: boolean },
  ) {
    return arrange(items, conditions, options).map((g) => g.id);
  },
  verify_outfit(ids: string[], items: Garment[], locked: string[]) {
    const byId = new Map(items.filter(canWear).map((g) => [g.id, g]));
    const categories = new Set(ids.map((id) => byId.get(id)?.category));
    return (
      ids.length > 0 &&
      ids.length === new Set(ids).size &&
      ids.every((id) => byId.has(id)) &&
      locked.every((id) => ids.includes(id)) &&
      (categories.has('원피스') ||
        (categories.has('상의') && categories.has('하의')))
    );
  },
};
export function executeOutfit(
  question: string,
  inventory: Garment[],
  conditions: Conditions,
  memory: OutfitMemory,
  context: { anchorId?: string; useWeather?: boolean; lockedIds?:string[] } = {},
) {
  const terms = garmentTerms(question, inventory);
  const calls: ToolCall[] = [];
  const pool = wardrobeTools.search_wardrobe(inventory, terms);
  calls.push({ name: 'search_wardrobe', count: pool.length });
  const miss = (message: string) => ({ ids: [] as string[], calls, message });
  const blocked=inventory.find(g=>(context.lockedIds?.includes(g.id)||context.anchorId===g.id)&&!canWear(g))
  if(blocked)return miss(blocked.name+' · '+unavailable(blocked)+'. 다른 옷을 고정하거나 옷 상태를 확인해 주세요.')
  if (!pool.length)
    return miss(
      '조건에 맞는 옷이 없어요. 옷장을 확인하거나 제외 조건을 바꿔 주세요.',
    );
  const color = namedOutfitColor(question);
  const anchor = pool.find(g => g.id === context.anchorId);
  if (context.anchorId && !anchor) return miss('기준 옷이 요청 조건에 맞지 않아요. 기준 옷이나 제외 조건을 바꿔 주세요.');
  const locked=[...new Set([...(context.lockedIds??[]),...(anchor?[anchor.id]:[])])];
  if(locked.some(id=>!pool.some(g=>g.id===id)))return miss('고정한 옷과 제외 조건이 겹쳐요. 고정을 해제하거나 요청을 바꿔 주세요.');
  for (const term of terms.filter((t) => !t.exclude)) {
    const candidates = pool.filter((g) => match(g, term));
    // Several garments can share a word (a slingback shoe and a slingback bag): prefer the one
    // whose other name words the request also used.
    const overlap = (g: Garment) => g.name.split(/\s+/).filter(w => w.length > 1 && question.includes(w)).length;
    const candidate = candidates.find(g => locked.includes(g.id)) ?? [...candidates].sort((a, b) => overlap(b) - overlap(a))[0];
    if (!candidate)
      return miss(
        '옷장에서 ‘' +
          [term.color, term.value].filter(Boolean).join(' ') +
          '’에 맞는 옷을 찾지 못했어요.',
      );
    if (!locked.includes(candidate.id)) locked.push(candidate.id);
  }
  const fixedCategories = locked.map(id=>pool.find(g=>g.id===id)?.category);
  if(new Set(fixedCategories).size!==fixedCategories.length || (fixedCategories.includes('원피스') && fixedCategories.some(c=>c==='상의'||c==='하의'))) {
    return miss('함께 고정한 옷의 자리가 겹쳐요. 같은 자리에 입을 옷 중 한 벌의 고정을 풀어 주세요.');
  }
  const ids = wardrobeTools.recommend_outfit(pool, conditions, {
    ...memory,
    walking: walkingRequest(question),
    useWeather: context.useWeather,
    color: color?.hex ?? memory.color,
    locked,
  });
  calls.push({ name: 'recommend_outfit', count: ids.length });
  const valid = wardrobeTools.verify_outfit(ids, pool, locked);
  calls.push({ name: 'verify_outfit', count: valid ? ids.length : 0 });
  if (valid) return { ids, calls, message: '' };
  // Say which required part is missing instead of inventing a piece.
  const short = lookShortfall(inventory, { locked, exclude: inventory.filter(g => !pool.includes(g)).map(g => g.id) });
  return miss(short.length ? `코디를 완성할 수 없어요. ${short.join(', ')}.` : '이 조건으로 완성할 수 있는 조합이 없어요. 옷 종류나 포함 조건을 확인해 주세요.');
}

// Contextual edits keep untouched garment IDs. A response is emitted only after the inventory has been checked.
export function reviseOutfit(question:string, inventory:Garment[], current:string[], pins:string[], attachedId?:string) {
  const lighter=/밝게|밝은|밝도록|더\s*밝/.test(question);
  const feminine=/여성스(?:럽|러)|페미닌/.test(question);
  const keep=/그대로|고정|유지/.test(question) && /나머지|다른|바꿔|바꾸/.test(question);
  const bag=/가방|백팩/.test(question) && /이\s*코디|어울리|추천해/.test(question);
  const shuffle=/다른\s*코디|다시\s*추천|다른\s*느낌/.test(question);
  const pinOnly=!keep&&/고정(?:해|해줘|해 줘|할게)|고정\s*해제/.test(question);
  const replaceOne=/(?:교체|바꿔|바꾸)/.test(question)&&/(?:만|이 옷|선택한 옷)/.test(question);
  if(!current.length || (!feminine && !replaceOne && !lighter && !keep && !bag && !shuffle && !pinOnly))return null;
  const items=current.flatMap(id=>inventory.find(g=>g.id===id)??[]);
  const pool=wardrobeTools.search_wardrobe(inventory,[]);
  const locked=new Set(pins.filter(id=>current.includes(id)));
  const subjects=garmentTerms(question,items).filter(t=>!t.exclude);
  const attached=items.find(g=>g.id===attachedId);
  if(replaceOne){
    const clauses=question.split(/(?:그대로\s*(?:두고|두면서|놓고)|고정하고|유지하고)\s*/);
    if(keep && clauses.length===1)return {ids:current,message:'유지할 옷과 교체할 옷을 각각 알려 주세요.'};
    if(clauses.length>1){
      const preserve=garmentTerms(clauses[0],items).filter(t=>!t.exclude);
      const targets=preserve.length?preserve.map(t=>items.filter(g=>match(g,t))):[attached?[attached]:[]];
      if(targets.some(list=>list.length!==1))return {ids:current,message:'그대로 둘 옷 한 벌을 지정해 주세요.'};
      targets.forEach(list=>locked.add(list[0].id));
    }
    const terms=garmentTerms(clauses.at(-1)!,items).filter(t=>!t.exclude);
    const named=items.filter(g=>terms.some(term=>match(g,term)));
    const target=named.length===1?named[0]:!terms.length?attached:undefined;
    if(!target)return {ids:current,message:'교체할 옷 한 벌을 선택해 주세요.'};
    if(locked.has(target.id))return {ids:current,message:target.name+'의 고정을 먼저 풀어 주세요.'};
    const next=pool.find(g=>g.category===target.category&&!current.includes(g.id));
    if(!next)return {ids:current,message:'교체할 같은 분류의 의류가 없어요.'};
    return {ids:current.map(id=>id===target.id?next.id:id),pins:[...locked],message:'교체했어요. '+target.name+' → '+next.name};
  }
  if(keep || pinOnly) {
    const targets=subjects.length?items.filter(g=>subjects.some(term=>match(g,term))):attached?[attached]:[];
    if(!targets.length && (subjects.length>0 || !locked.size))return {ids:current,message:'그대로 둘 옷을 코디에서 눌러 고정해 주세요.'};
    if(pinOnly && !targets.length)return {ids:current,message:'고정할 옷을 코디에서 선택해 주세요.'};
    targets.forEach(g=>{if(/고정\s*해제/.test(question))locked.delete(g.id);else locked.add(g.id);});
    if(pinOnly)return {ids:current,pins:[...locked],message:(/해제/.test(question)?'고정을 풀었어요. ':'고정했어요. ')+targets.map(g=>g.name).join(' · ')};
  }
  if(bag && items.some(g=>g.category==='가방'&&locked.has(g.id)))return {ids:current,message:'현재 가방이 고정되어 있어요.'};
  const mean=items.reduce((s,g)=>s+lab(g.color).light,0)/items.length;
  const score=(g:Garment)=>bag ? -Math.abs(lab(g.color).light-mean) : lighter ? lab(g.color).light : 0;
  const chosen=new Set(current);
  function alternative(g:Garment){
    if(locked.has(g.id) || (bag && g.category!=='가방'))return g;
    const candidates=pool.filter(a=>a.category===g.category && !chosen.has(a.id) && (!feminine || /페미닌|여성스러|플레어|레이스|플리츠|러플/.test([a.style,a.name].join(' '))) && (!lighter || lab(a.color).light>lab(g.color).light+3));
    const replacement=candidates.sort((a,b)=>score(b)-score(a))[0];
    if(replacement)chosen.add(replacement.id);
    return replacement??g;
  }
  const next=items.map(alternative);
  if(bag && !items.some(g=>g.category==='가방')){
    const extra=pool.filter(g=>g.category==='가방').sort((a,b)=>score(b)-score(a))[0];
    if(extra)next.push(extra);
  }
  const ids=next.map(g=>g.id);
  const changed=next.filter(g=>!current.includes(g.id));
  if(!changed.length || !wardrobeTools.verify_outfit(ids,pool,[...locked]))return {ids:current,message:feminine?'등록된 스타일과 상품명에서 요청에 맞는 교체 후보를 찾지 못했어요.':bag?'현재 옷장에서 교체할 수 있는 다른 가방을 찾지 못했어요.':'고정한 옷과 현재 옷장에서는 요청에 맞는 다른 조합이 없어요.'};
  return {ids,pins:keep?[...locked]:undefined,message:changed.map(g=>g.name).join(' · ')+(bag?'을 코디에 맞췄어요.':'으로 바꿨어요.')};
}
