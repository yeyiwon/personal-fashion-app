import { lab } from './lookEngine';
import { deltaE2000 } from './colorScience';
import type { Garment } from './domain';
export const swatches = [
  ['블랙', '#202020', '무채색'],
  ['차콜', '#46484b', '무채색'],
  ['그레이', '#838489', '무채색'],
  ['멜란지 그레이', '#b2b1b0', '무채색'],
  ['실버', '#cbcdd0', '무채색'],
  ['화이트', '#f8f8f6', '무채색'],
  ['아이보리', '#f1ead7', '뉴트럴'],
  ['크림', '#eee0bb', '뉴트럴'],
  ['베이지', '#c7b49b', '뉴트럴'],
  ['오트밀', '#d1c7b3', '뉴트럴'],
  ['샌드', '#d5bea1', '뉴트럴'],
  ['올리브', '#616942', '그린'],
  ['와인', '#4f1f2c', '레드'],
  ['카멜', '#b68e61', '브라운'],
  ['모카', '#846a5b', '브라운'],
  ['브라운', '#574135', '브라운'],
  ['카키', '#838365', '그린'],
  ['그린', '#477453', '그린'],
  ['네이비', '#293347', '블루'],
  ['데님 블루', '#536a83', '블루'],
  ['페일 민트', '#d7ece1', '그린'],
  ['민트', '#a6d7bb', '그린'],
  ['아이스 민트', '#e3f3eb', '그린'],
  ['더스티 민트', '#92b8ad', '그린'],
  ['세이지', '#a4ad90', '그린'],
  ['더스티 로즈', '#b79b9c', '핑크'],
  ['라이트 블루', '#abc5d6', '블루'],
  ['버건디', '#773e4c', '레드'],
  ['로즈', '#bd8795', '핑크'],
  ['레드', '#bb3238', '레드'],
  ['버터 옐로', '#e6d18a', '옐로'],
  ['라벤더 미스트', '#ede6f7', '퍼플'],
  ['페일 라벤더', '#decfea', '퍼플'],
  ['파우더 핑크', '#f1dce3', '핑크'],
  ['아이스 블루', '#dceaf3', '블루'],
  ['슬레이트 블루', '#879ab0', '블루'],
  ['라일락', '#ac95b2', '퍼플'],
  ['오렌지', '#d28c53', '오렌지'],
  // STEP 05: vivid and deep colors the palette lacked, so a bright green or cobalt is no longer named
  // after the nearest pale swatch (docs/ai/on-device-vision.md, scripts/color/naming-eval.mjs).
  ['비비드 그린', '#2f9a45', '그린'],
  ['에메랄드', '#127a62', '그린'],
  ['포레스트 그린', '#2f5a3a', '그린'],
  ['코발트 블루', '#2852b4', '블루'],
  ['스카이 블루', '#8cc0e3', '블루'],
  ['틸', '#1e6e72', '블루'],
  ['옐로', '#e8c43a', '옐로'],
  ['머스타드', '#c49a2d', '옐로'],
  ['퍼플', '#5f3a87', '퍼플'],
  ['핫 핑크', '#d4497f', '핑크'],
  ['테라코타', '#a9532e', '오렌지'],
].map(([name, hex, group]) => ({ name, hex, group, lab: lab(hex) }));
export const VIVID_SWATCHES = ['비비드 그린', '에메랄드', '포레스트 그린', '코발트 블루', '스카이 블루', '틸', '옐로', '머스타드', '퍼플', '핫 핑크', '테라코타'];
// Additional measured dark values are aliases of existing fashion names. They do
// not add duplicate swatches to the user's palette or modify the stored colour.
const shadowSwatches = [
  {name:'브라운',hex:'#35251f'},
  {name:'네이비',hex:'#1c2230'},
  {name:'와인',hex:'#3a1721'},
].map(({name,hex})=>({swatch:swatches.find(s=>s.name===name)!,hex}));

// Swatch naming uses CIEDE2000 (STEP 05, measured in scripts/color/naming-eval.mjs and
// scripts/color/score-palette.mjs: it tied or beat CIE76, OKLab and a hue-weighted distance).
const named = new Map<string, (typeof swatches)[number]>();
function nearestSwatch(hex: string) {
  const key = hex.toLowerCase();
  const hit = named.get(key);
  if (hit) return { swatch: hit, distance: deltaE2000(hex, hit.hex) };
  let best = swatches[0]!, bestD = Infinity;
  for (const s of swatches) { const d = deltaE2000(hex, s.hex); if (d < bestD) { bestD = d; best = s; } }
  if (named.size > 2000) named.clear();
  named.set(key, best);
  return { swatch: best, distance: bestD };
}
export function fashionColor(hex: string, garment?: Pick<Garment, 'name' | 'material'>) {
  const c = lab(hex);
  if (garment && c.chroma < 12 && c.light > 48 && /실버|은색|스털링|스테인리스|silver/i.test(garment.name+' '+(garment.material??''))) {
    return swatches.find(s=>s.name==='실버')!;
  }
  // Small blue/purple casts are common in nominally white cloth under daylight.
  if(c.light>=84 && c.chroma<=7 && c.b<4 && !swatches.some(s=>s.hex.toLowerCase()===hex.toLowerCase())){
    return swatches.find(s=>s.name==='화이트')!;
  }
  const { swatch: closest, distance: best } = nearestSwatch(hex);
  if(c.light>32 || c.chroma<4)return closest;
  let result=closest,bestD=best;
  for(const alias of shadowSwatches){
    const delta=deltaE2000(hex,alias.hex);
    if(delta<bestD){result=alias.swatch;bestD=delta;}
  }
  return result;
}

export function rankedGarmentColors<T extends Pick<Garment,'name'|'material'|'color'>>(items:readonly T[]){
  const tones=new Map<string,{item:T;count:number}>();
  for(const item of items){
    const name=fashionColor(item.color,item).name;
    const tone=tones.get(name);
    if(tone)tone.count++;
    else tones.set(name,{item,count:1});
  }
  return [...tones.values()].sort((a,b)=>b.count-a.count);
}

// Prefer the more specific name in phrases such as 멜란지 그레이.
const everyday:[RegExp,string][]=[[/검은색?|검정색?|까만색?/g,'블랙'],[/하얀색?|흰색?/g,'화이트'],[/회색/g,'그레이'],[/남색/g,'네이비'],[/갈색/g,'브라운'],
  [/빨간색?|빨강색?/g,'레드'],[/파란색?|파랑색?/g,'블루'],[/초록색?/g,'그린'],[/노란색?|노랑색?/g,'옐로'],[/분홍색?/g,'핑크'],[/보라색?/g,'퍼플'],[/주황색?/g,'오렌지']];
/** 검정, 빨간색… written with the color names the wardrobe uses. */
export const everydayColors=(text:string)=>everyday.reduce((s,[word,name])=>s.replace(word,name),text);

export function namedOutfitColor(text:string) {
  const question=everydayColors(text);
  return swatches.reduce<(typeof swatches)[number] | undefined>((best,swatch)=>
    question.includes(swatch.name) && (!best || swatch.name.length>best.name.length)?swatch:best,undefined);
}

type SearchableGarment = Pick<Garment,'name'|'color'|'material'|'brand'|'season'|'style'|'purchase'> & {category:string};
export function matchesGarment(g: SearchableGarment, query: string) {
  const tone = g.color ? fashionColor(g.color,g) : undefined;
  const text = [
    g.name,
    g.category,
    g.category==='기타'?'소품 액세서리':'',
    tone?.name,
    tone?.group,
    g.material,
    g.brand,
    g.season,
    g.style,
    g.purchase?.shop,
  ]
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase('ko');
  return query
    .trim()
    .toLocaleLowerCase('ko')
    .split(/\s+/)
    .every((word) => text.includes(word));
}

/** Use the same fashion vocabulary for the wardrobe, analysis and profile. */
export function wardrobeColors<T extends Garment>(garments: readonly T[]) {
  const groups = new Map<string, {name:string;hex:string;items:T[]}>();
  for (const item of garments) {
    const tone = fashionColor(item.color,item);
    const group = groups.get(tone.name);
    if (group) group.items.push(item);
    else groups.set(tone.name,{name:tone.name,hex:item.color,items:[item]});
  }
  return [...groups.values()].sort((a,b)=>b.items.length-a.items.length || a.name.localeCompare(b.name,'ko'));
}
