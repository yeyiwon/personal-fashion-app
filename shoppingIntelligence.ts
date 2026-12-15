import {canWear} from "./availability.ts";
import {compareFit,measuredRow,measureNames,cm,type MeasuredRow} from './fitEvidence';
import type {Garment, Outfit} from './domain';
import {executeOutfit, wardrobeTools, type OutfitMemory} from './agent/outfitAgent';
import {stylingMemories} from './agent/declaredTaste';
import {catalogSwatch, garmentTypes} from './captureSearch';
import {fashionColor, swatches} from './fashionColors';
import {wearDays30} from "./dailyLooks.ts";
import {affinity, firstConditions, suggestions, type Conditions} from './lookEngine';
import {recurringFormula, styleSources} from './styleEvidence';
import type {WearEntry} from './styleJournal';

export interface ShoppingContext {
  request?: string;
  conditions?: Conditions;
  useWeather?: boolean;
  pins?: string[];
  personalize?: boolean;
  learn?: boolean;
  preferences?: {style?:string; color?:string; fit?:string};
  wear?: WearEntry[];
  outfits?: Outfit[];
  favorites?: string[][];
  manual?: Record<string,number>;
  notes?: string[];
  omitted?: string[];
  today?: string;
  expectedWears?: number;
  /** Measured by visualProduct.visualDistance against this specific candidate. */
  visualDistances?: Record<string,number>;
  /** Confirmed color labels offered on this exact product page. */
  availableColors?: string[];
  measured?:Record<string,MeasuredRow>;
}
export interface ShoppingMatch {
  id:string;
  kind:'duplicate'|'similar'|'overlap';
  reasons:string[];
  differences:string[];
}
type ShoppingLook = {ids:string[];message:string;fitNote?:string};
type Verdict = {kind:'skip'|'hold'|'consider';title:string;reason:string};
type Money = {amount:number;currency:string};
export interface PurchaseCoverage {
  checked:number;
  replaceable:number;
  substituteId?:string;
  wornDays?:number;
  summary:string;
}
export interface ShoppingAnalysis {
  coverage:PurchaseCoverage;
  matches:ShoppingMatch[];
  comparisons:{withItem:ShoppingLook; substitute?:ShoppingLook}[];
  missing:string[];
  simulations:ShoppingLook[];
  alternatives:ShoppingLook[];
  simulated:ShoppingLook;
  alternative:ShoppingLook;
  verdict:Verdict;
  price?:Money & {source:string};
  costPerWear?:Money & {wears:number};
  otherColors:string[];
  formula?:string;
  declared:string[];
  styleReasons:string[];
  gaps:string[];
}

const clean=(text?:string)=>text?.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase()??'';
const validHex=(text?:string):text is string=>!!text && /^#[0-9a-f]{6}$/i.test(text);
const owned=(g:Garment)=>!g.ownership || g.ownership==='owned';
const confirmed=(g:Garment)=>g.product?.match==='confirmed'?g.product:undefined;
export function shoppingTone(g:Garment){
  const option=confirmed(g)?.colorName;
  if(option){
    const fromName=catalogSwatch(option,'',swatches.map(s=>s.name));
    if(fromName)return fromName;
    if(validHex(option))return fashionColor(option,g).name;
  }
  // The storage fallback for a missing photo/colour is a display placeholder.
  if(!validHex(g.color)||(g.photoUnavailable && !g.colorLocked && clean(g.color)==='#a8aab0'))return '';
  return fashionColor(g.color,g).name;
}
function source(g:Garment){
  const evidence=confirmed(g);
  if(!evidence?.url)return;
  try{
    const url=new URL(evidence.url);
    if(url.protocol!=='https:' || url.username || url.password)return;
    const option=url.searchParams.get('variant')??'';
    const tracking=[...url.searchParams.keys()].filter(key=>/^utm_|^(?:variant|fbclid|gclid)$/i.test(key));
    for(const key of tracking)url.searchParams.delete(key);
    url.searchParams.sort();
    const path=url.pathname.replace(/\/$/,'');
    return {seller:url.origin,page:path||url.search?url.origin+path+url.search:'',option};
  }catch{return;}
}

const garmentKinds:[string,RegExp][]=[
  ['셔츠형 아우터',/셔츠형\s*아우터|셔츠\s*재킷|shacket/i],
  ['카디건',/카디건|가디건|cardigan/i],['청바지',/청바지|데님\s*(팬츠|진|바지)|(?:스트레이트|스키니|인디고)\s*진|\bjeans?\b/i],
  ['슬랙스',/슬랙스|트라우저|\b(?:trousers|slacks)\b/i],['스커트',/스커트|치마|\bskirts?\b/i],
  ['팬츠',/팬츠|바지|\bpants\b/i],['드레스',/원피스|드레스|\bdress(?:es)?\b/i],
  ['로퍼',/로퍼|\bloafers?\b/i],['코트',/코트|트렌치|\bcoats?\b/i],['패딩',/패딩|다운\s*점퍼|\bpuffers?\b/i],
  ['슬리브리스',/슬리브리스|민소매|탱크톱|\btank tops?\b/i],['폴로',/폴로|\bpolos?\b/i],
  ...garmentTypes.map((g):[string,RegExp]=>[g.name,g.pattern]),
];
type Vocabulary = readonly (readonly [string,RegExp])[];
const shapes:Vocabulary=[
  ['오버핏',/오버\s*(핏|사이즈)|oversiz/i],['슬림핏',/슬림(?:\s*핏)?|\bslim\b/i],
  ['레귤러핏',/레귤러\s*핏|regular fit/i],['크롭',/크롭|cropp?ed/i],['와이드',/와이드|wide[ -]leg/i],
  ['스트레이트',/스트레이트|straight/i],['플레어',/플레어|flared?/i],['미디',/미디|\bmidi\b/i],['맥시',/맥시|\bmaxi\b/i],
];
const patterns:Vocabulary=[
  ['스트라이프',/스트라이프|줄무늬|strip(e|ed)/i],['체크',/체크|체커|plaid|check(?:ed)?/i],['무지',/무지|솔리드|\bsolid\b/i],
  ['플로럴',/꽃무늬|플로럴|플라워|floral/i],['도트',/도트|땡땡이|polka/i],
];
const fibers:Vocabulary=[
  ['울',/메리노|모직|(?:^|[\s·/(])울(?:$|[\s·/)\d]|혼방|코트|니트|팬츠|재킷|소재)|\bwool\b|merino/i],['코튼',/코튼|면(?:\s|화|혼방|\d|$)|cotton/i],
  ['리넨',/리넨|린넨|linen/i],['실크',/실크|silk/i],['가죽',/가죽|leather/i],
  ['나일론',/나일론|nylon/i],['폴리에스터',/폴리에(?:스터|스테르)|polyester/i],['데님',/데님|denim/i],
];
const seasons:Vocabulary=[['사계절',/사계절|all.seasons?/i],['봄',/봄|spring/i],['여름',/여름|summer/i],['가을',/가을|autumn|fall/i],['겨울',/겨울|winter/i]];
const uses:Vocabulary=[['출근',/출근|오피스|비즈니스|office|business/i],['여행',/여행|트래블|travel/i],
  ['일상',/일상|데일리|daily/i],['운동',/운동용|러닝|트레이닝|헬스|workout|running/i],['격식',/격식|포멀|예식|formal/i]];
const tags=(text:string,words:Vocabulary)=>words.filter(([,pattern])=>pattern.test(text)).map(([name])=>name);
function attributes(g:Garment){
  const name=[g.name,confirmed(g)?.title].filter(Boolean).join(' ');
  const description=[name,g.style].filter(Boolean).join(' ');
  const material=g.material?.trim();
  const extracted=tags(material||name,fibers);
  return {kind:garmentKinds.find(([,pattern])=>pattern.test(name))?.[0],tone:shoppingTone(g),shape:tags(description,shapes),
    pattern:tags(description,patterns),material:extracted.length?extracted:material?[clean(material)]:[],
    season:tags(g.season??'',seasons),use:tags(description,uses)};
}
function evidencePair(a:Garment,b:Garment){
  const x=confirmed(a),y=confirmed(b),xs=source(a),ys=source(b);
  const seller=!!xs && xs.seller===ys?.seller;
  const page=seller && !!xs?.page && xs.page===ys?.page;
  const one=clean(x?.sku),two=clean(y?.sku);
  const sku=seller && !!one && one===two;
  const vx=clean(x?.variant),vy=clean(y?.variant);
  const generic=/^(?:상품 페이지 옵션|상품 페이지 표기|default title|default|기본)$/;
  const variant=!!vx && vx===vy && !generic.test(vx);
  const option=!!xs?.option && xs.option===ys?.option;
  const normalizeColor=(v?:string)=>clean(v && (catalogSwatch(v,'',swatches.map(s=>s.name))||v));
  const cx=normalizeColor(x?.colorName),cy=normalizeColor(y?.colorName);
  const differences:string[]=[];
  if(seller&&one&&two&&one!==two)differences.push('품번이 달라요 ('+x!.sku+' / '+y!.sku+').');
  if(x?.selectedSize && y?.selectedSize && clean(x.selectedSize)!==clean(y.selectedSize))differences.push('선택한 사이즈가 달라요 ('+x.selectedSize+' / '+y.selectedSize+').');
  if(vx&&vy&&vx!==vy)differences.push('판매 옵션이 달라요 ('+x!.variant+' / '+y!.variant+').');
  if(cx&&cy&&cx!==cy)differences.push('판매처 색상 옵션이 달라요 ('+x!.colorName+' / '+y!.colorName+').');
  if(page&&xs?.option&&ys?.option&&!option)differences.push('상품 링크에 지정된 옵션 번호가 달라요.');
  const duplicate=!differences.length && (sku || (page && (variant||option)));
  return {page,sku,variant,option,duplicate,differences};
}

/** Compare concrete wardrobe records. Shared category on its own is insufficient. */
export function compareShoppingItems(candidate:Garment,item:Garment,visualDistance?:number):ShoppingMatch|undefined{
  if(candidate.id===item.id || !owned(item) || candidate.category!==item.category)return;
  const a=attributes(candidate),b=attributes(item),identity=evidencePair(candidate,item);
  const reasons:string[]=[],differences=[...identity.differences];
  const sameBrand=!!clean(candidate.brand)&&clean(candidate.brand)===clean(item.brand);
  const brandCode=sameBrand&&!!clean(confirmed(candidate)?.sku)&&clean(confirmed(candidate)?.sku)===clean(confirmed(item)?.sku);
  if(sameBrand)reasons.push('등록한 브랜드가 '+candidate.brand+'로 같아요.');
  if(brandCode&&!identity.sku)reasons.push('두 판매처에 같은 품번이 기재돼 있어요.');
  if(identity.sku)reasons.push('같은 판매처의 확인된 품번 '+confirmed(candidate)!.sku+'예요.');
  if(identity.page)reasons.push('확인된 판매처 상품 페이지가 같아요.');
  if(identity.page&&(identity.variant||identity.option))reasons.push('선택한 판매 옵션이 같아요.');
  const before=measuredRow(confirmed(item)?.sizeChart,confirmed(item)?.selectedSize);
  const after=measuredRow(confirmed(candidate)?.sizeChart,confirmed(candidate)?.selectedSize);
  const physical=before&&after?compareFit(after,before):[];
  for(const d of physical.slice(0,2)){
    if(Math.abs(d.deltaCm)<.01)reasons.push(measureNames[d.key]+' 실측이 '+cm(d.candidateCm)+' cm로 같아요.');
    else differences.push('후보의 '+measureNames[d.key]+' 실측이 '+cm(Math.abs(d.deltaCm))+' cm '+(d.deltaCm>0?'커요.':'작아요.'));
  }
  const sameRole=!!a.kind && a.kind===b.kind;
  if(sameRole)reasons.push('두 옷 모두 '+a.kind+'예요.');
  else if(a.kind && b.kind)differences.push('의류 종류가 달라요 ('+a.kind+' / '+b.kind+').');
  let visualTraits=0;
  const both=(label:string,x:string[],y:string[])=>{
    const shared=x.filter(value=>y.includes(value));
    if(shared.length)reasons.push(label+'에 '+shared.join(' · ')+' 표기가 겹쳐요.');
    if(x.length && y.length && (x.some(v=>!y.includes(v))||y.some(v=>!x.includes(v))))
      differences.push(label+' 표기가 달라요 ('+x.join(' · ')+' / '+y.join(' · ')+').');
    return shared.length>0;
  };
  if(a.tone && b.tone){
    if(a.tone===b.tone){visualTraits++;reasons.push('대표색이 '+a.tone+' 계열이에요.');}
    else differences.push('대표색이 달라요 ('+a.tone+' / '+b.tone+').');
  }
  for(const [label,key] of [['핏·기장','shape'],['패턴','pattern'],['소재','material']] as const){
    if(both(label,a[key],b[key]))visualTraits++;
  }
  const sameUse=both('용도',a.use,b.use);
  both('계절',a.season,b.season);
  // Coarse colour histogram and luminance layout, never an identity or semantic model score.
  const closePhoto=visualDistance!==undefined && Number.isFinite(visualDistance) && visualDistance>=-1e-12 && visualDistance<=0.12;
  if(closePhoto)reasons.push('두 사진의 색 분포와 밝기 배치가 가까워요.');
  const similar=identity.page || identity.sku || brandCode || (sameRole && (visualTraits>0||closePhoto)) ||
    ((!a.kind || !b.kind) && (visualTraits>=2 || (closePhoto&&visualTraits>0)));
  const kind=identity.duplicate?'duplicate':similar?'similar':sameRole||sameUse?'overlap':undefined;
  return kind?{id:item.id,kind,reasons,differences}:undefined;
}

function shoppingMemory(candidate:Garment,items:Garment[],context:ShoppingContext){
  const personalize=context.personalize!==false;
  const learn=personalize && context.learn===true;
  const prefs=personalize?context.preferences:undefined;
  const omitted=new Set(context.omitted);
  const declaredNotes=personalize?stylingMemories((context.notes??[]).filter(note=>!omitted.has(note))):[];
  const wear=learn && context.today?(context.wear??[]).filter(e=>/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&e.date<=context.today!):[];
  const favorites=(context.favorites??[]).filter(ids=>!omitted.has('look:'+ids.join('/'))).map(garmentIds=>({garmentIds}));
  const signals=learn?affinity([...(context.outfits??[]),...favorites],wear):{};
  const formula=learn && context.today?recurringFormula(styleSources(items.filter(owned).map(g=>shoppingTone(g)?g:{...g,color:''}),wear,[],{},context.today).worn):undefined;
  // Novel styling requests may override habitual choices without rewriting the profile.
  const explore=/새로운|색다른|평소와\s*다른|다른\s*스타일/.test(context.request??'');
  const requested=context.request??'';
  const explicitStyle=requested.match(/미니멀|캐주얼|클래식/)?.[0];
  const explicitFit=tags(requested,shapes)[0];
  const requestedColor=swatches.filter(s=>requested.includes(s.name)).sort((a,b)=>b.name.length-a.name.length)[0]?.hex;
  for(const item of items){
    if(explore)delete signals[item.id];
    if(learn && !explore){
      const manual=context.manual?.[item.id];
      if(manual && Number.isFinite(manual))signals[item.id]=(signals[item.id]??0)+manual;
      if(formula && (formula.colors.includes(shoppingTone(item)) || formula.materials.includes(item.material?.trim()??'')))
        signals[item.id]=(signals[item.id]??0)+2;
    }
    const description=[item.name,item.style,shoppingTone(item)].join(' ');
    for(const note of declaredNotes){
      if(note.terms.some(t=>description.includes(t) && !requested.includes(t)) && (!explore || note.avoid)){
        signals[item.id]=(signals[item.id]??0)+(note.avoid?-18:8);
      }
    }
  }
  const personalColor=validHex(prefs?.color)?prefs.color:'';
  const memory:OutfitMemory={signals,style:explicitStyle||(!explore && prefs?.style)||'',
    fit:explicitFit||(!explore && prefs?.fit)||undefined,color:requestedColor||(!explore && personalColor)||''};
  const declared=[prefs?.style,prefs?.fit,personalColor?fashionColor(personalColor).name:undefined,
    ...declaredNotes.map(n=>n.terms.join(' · ')+(n.avoid?' 제외':' 선호'))].filter((s):s is string=>!!s);
  const styleReasons:string[]=[];
  const candidateTone=shoppingTone(candidate);
  if(personalColor && candidateTone){
    const preferred=fashionColor(personalColor).name;
    styleReasons.push(candidateTone===preferred?'직접 고른 '+preferred+' 계열과 후보 색이 같아요.':'직접 고른 색은 '+preferred+', 후보의 대표색은 '+candidateTone+'예요.');
  }
  const description=[candidate.name,candidate.style,candidateTone].join(' ');
  for(const declared of [prefs?.fit,prefs?.style]){
    if(declared && description.includes(declared))styleReasons.push('후보의 표기에 직접 고른 '+declared+'이 있어요.');
  }
  for(const note of declaredNotes){
    const matched=note.terms.filter(t=>description.includes(t));
    if(matched.length)styleReasons.push('후보에 '+(note.avoid?'피하고 싶다고 한 ':'선호한다고 한 ')+matched.join(' · ')+' 표기가 있어요.');
  }
  if(formula&&!explore && (formula.colors.includes(candidateTone)||formula.materials.includes(candidate.material?.trim()??'')))
    styleReasons.push('착장 '+formula.days+'일에 반복된 '+formula.label+'의 한 요소가 후보와 겹쳐요.');
  return {memory,styleReasons,declared:[...new Set(declared)],formula:formula && !explore?formula.label+' · 착장 '+formula.days+'일':undefined};
}

function requestedValue<T extends string>(question:string,rules:readonly (readonly [T,RegExp])[]){
  let latest=-1,value:T|undefined;
  for(const [label,pattern] of rules){
    for(const match of question.matchAll(pattern)){
      const index=match.index??0;
      const after=question.slice(index+match[0].length);
      if(index<latest || /^\s*(?:용|날씨|날|때|은|는|이|가|에|이용)?\s*(?:말고|아닌|아니|제외)/.test(after))continue;
      latest=index;value=label;
    }
  }
  return value;
}

function requestedConditions(context:ShoppingContext){
  const question=context.request??'';
  const previous=context.conditions??firstConditions;
  const occasion=requestedValue<Conditions['occasion']>(question,[
    ['일상',/일상|데일리|동네\s*산책/g],['출근',/출근|오피스|사무실|면접|회의/g],
    ['데이트',/데이트|소개팅/g],['여행',/여행|출장|공항|나들이/g],
  ]);
  const climate=requestedValue<Conditions['weather']>(question,[
    ['비·눈',/비·눈|비\s*오[는면]|비가\s*(?:오|올)|눈\s*오[는면]|눈이\s*(?:오|올)|장마/g],
    ['추움',/추움|추운|춥|한파|쌀쌀|겨울(?:에|철|\s*여행)/g],
    ['따뜻함',/따뜻|더운|덥|무더위|폭염|여름(?:에|철|\s*여행)/g],['선선함',/선선/g],
  ]);
  const ignoreWeather=/날씨(?:는|를|와|에)?\s*(?:무시|상관\s*없이|관계\s*없이|반영하지|빼고)/.test(question);
  return {conditions:{occasion:occasion??previous.occasion,weather:climate??previous.weather},
    useWeather:!ignoreWeather && (!!climate || (context.useWeather===true && !!context.conditions))};
}

function layerEvidence(look:ShoppingLook,items:Map<string,Garment>,measured?:Record<string,MeasuredRow>){
  const pieces=look.ids.flatMap(id=>items.get(id)??[]);
  const outer=pieces.find(g=>g.category==='아우터'),inner=pieces.find(g=>g.category==='상의'||g.category==='원피스');
  const measurement=(g:Garment)=>measured?.[g.id]??measuredRow(confirmed(g)?.sizeChart,confirmed(g)?.selectedSize);
  if(!outer||!inner)return {risk:0};
  const a=measurement(outer),b=measurement(inner);
  if(!a||!b)return {risk:0};
  const chest=compareFit(a,b).find(d=>d.key==='chestRound');
  if(!chest||chest.deltaCm>0)return {risk:0};
  return {risk:1,note:outer.name+'의 가슴둘레가 '+inner.name+'보다 '+(chest.deltaCm<0?cm(-chest.deltaCm)+' cm 작아요.':'크지 않아요.')+' 여밈과 겹쳐 입을 여유를 확인해 주세요.'};
}

function verifiedLooks(pool:Garment[],context:ShoppingContext,memory:OutfitMemory,pins:string[],anchorId?:string){
  const conditions=context.conditions??firstConditions;
  const locked=[...new Set([...pins,...(anchorId?[anchorId]:[])])];
  const useWeather=context.useWeather===true && !!context.conditions;
  const result=executeOutfit('',pool,conditions,memory,{lockedIds:pins,anchorId,useWeather});
  if(!result.ids.length)return {best:{ids:[],message:result.message},all:[]};
  const best={ids:result.ids,message:''};
  const all=[best];
  // Alternatives must keep the verified outfit structure. Excluding unavailable and
  // locked-out slots also bounds variation searches when the closet has many dresses or tops.
  const chosen=new Set(result.ids),fixed=new Set(locked);
  const slots=new Map(pool.filter(g=>chosen.has(g.id)).map(g=>[g.category,fixed.has(g.id)?g.id:'']));
  const eligible=pool.filter(g=>canWear(g) && slots.has(g.category) && (!slots.get(g.category)||slots.get(g.category)===g.id));
  for(const variant of suggestions(eligible,conditions,{...memory,locked,useWeather})){
    const ids=variant.map(i=>i.id);
    if(all.some(look=>look.ids.length===ids.length && ids.every(id=>look.ids.includes(id))))continue;
    if(wardrobeTools.verify_outfit(ids,pool,locked))all.push({ids,message:''});
  }
  const items=new Map(pool.map(g=>[g.id,g]));
  const ranked=all.map(look=>({look,fit:layerEvidence(look,items,context.measured)}))
    .sort((a,b)=>a.fit.risk-b.fit.risk).map(({look,fit})=>({...look,fitNote:fit.note}));
  return {best:ranked[0],all:ranked};
}

function priceOf(candidate:Garment):ShoppingAnalysis['price']{
  if(candidate.price!=null && Number.isSafeInteger(candidate.price) && candidate.price>=0)
    return {amount:candidate.price,currency:'KRW',source:'등록한 가격'};
  const p=confirmed(candidate);
  const currency=p?.currency?.trim().toUpperCase();
  if(p?.listedPrice!=null && Number.isFinite(p.listedPrice) && p.listedPrice>=0 && currency && /^[A-Z]{3}$/.test(currency))
    return {amount:p.listedPrice,currency,source:'저장한 판매처 표시 가격'};
}
function additionalColors(candidate:Garment,records:readonly Garment[],available:string[]=[]){
  const page=source(candidate)?.page;
  const current=clean(confirmed(candidate)?.colorName);
  if(!page || !current)return [];
  const colors=new Set<string>();
  const alreadyOwned=new Set(records.filter(owned).filter(g=>g.category===candidate.category).map(shoppingTone).filter(Boolean));
  for(const option of available){
    const name=catalogSwatch(option,'',swatches.map(s=>s.name))||(validHex(option)?fashionColor(option).name:'');
    if(name && clean(option)!==current && name!==shoppingTone(candidate) && !alreadyOwned.has(name))colors.add(option.trim());
  }
  for(const item of records){
    const option=confirmed(item)?.colorName?.trim();
    if(item.id===candidate.id || item.ownership!=='candidate' || item.category!==candidate.category ||
      source(item)?.page!==page || !option || clean(option)===current || shoppingTone(item)===shoppingTone(candidate))continue;
    if(shoppingTone(item) && !alreadyOwned.has(shoppingTone(item)))colors.add(option);
  }
  return [...colors];
}
// Count only verified swaps that preserve every other item in a displayed look.
function purchaseCoverage(pairs:ShoppingAnalysis['comparisons'],wardrobe:Garment[],context:ShoppingContext):PurchaseCoverage{
  const checked=pairs.length;
  const counts=new Map<string,number>();
  let replaceable=0;
  for(const pair of pairs){
    const id=pair.substitute?.ids.find(id=>!pair.withItem.ids.includes(id));
    if(id){counts.set(id,(counts.get(id)??0)+1);replaceable++;}
  }
  const substituteId=[...counts].sort((a,b)=>b[1]-a[1])[0]?.[0];
  const item=wardrobe.find(g=>g.id===substituteId);
  let summary=!checked?'':replaceable
    ? '확인한 '+checked+'개 조합'+(checked===replaceable?' 모두':' 중 '+replaceable+'개는')+' 내 옷만으로 완성할 수 있어요.'
    : '확인한 '+checked+'개 조합에서 같은 구성으로 대신 입을 유사품을 찾지 못했어요.';
  let wornDays:number|undefined;
  if(item&&context.personalize!==false&&context.learn&&context.today&&/^\d{4}-\d{2}-\d{2}$/.test(context.today)){
    const days=wearDays30(context.wear??[],context.today);
    if(wardrobe.some(g=>days.has(g.id))){
      wornDays=days.get(item.id)?.size??0;
      summary+=' '+item.name+' · 최근 30일 착용 기록 '+wornDays+'일.';
    }
  }
  return {checked,replaceable,substituteId,wornDays,summary};
}

function decide(candidate:Garment,inventory:Garment[],matches:ShoppingMatch[],simulated:ShoppingLook,alternative:ShoppingLook,otherColors:string[],coverage:PurchaseCoverage):Verdict{
  const identical=matches.find(m=>m.kind==='duplicate');
  if(identical){
    const item=inventory.find(g=>g.id===identical.id)!;
    if(item.condition==='수선 필요')return {kind:'hold',title:'보유한 옷의 상태 확인',reason:item.name+'와 상품 정보가 같고, 보유한 옷은 수선이 필요해요.'};
    return {kind:'skip',title:'이미 보유한 상품',reason:item.name+'와 확인된 상품 정보가 같아요. '+identical.reasons[0]};
  }
  if(!simulated.ids.length)return {kind:'hold',title:'판단할 근거가 더 필요해요',reason:simulated.message};
  if(simulated.fitNote)return {kind:'hold',title:'겹쳐 입을 여유를 확인해 보세요',reason:simulated.fitNote};
  const replacement=matches.find(m=>m.id===coverage.substituteId);
  if(replacement){
    const item=inventory.find(g=>g.id===replacement.id)!;
    if(otherColors.length)return {kind:'hold',title:'다른 색상도 비교해 보세요',reason:item.name+'로 비슷한 역할을 채울 수 있어요. 같은 상품에서 확인한 다른 색상은 '+otherColors.join(' · ')+'예요.'};
    if(coverage.replaceable<coverage.checked)return {kind:'hold',title:'일부 조합만 대체할 수 있어요',reason:item.name+'로 바꾸기 어려운 조합을 먼저 확인해 보세요.'};
    const functionalDifference=replacement.differences.find(s=>/^(계절|용도|핏·기장|소재) 표기/.test(s));
    if(functionalDifference)return {kind:'consider',title:'활용할 상황에 따라 고려',reason:item.name+'로도 코디할 수 있어요. '+functionalDifference};
    if(candidate.product?.method==='photo'&&!confirmed(candidate))return {kind:'hold',title:'비슷한 옷부터 입어 보세요',reason:'내 옷장에 비슷한 옷이 있어요. ‘'+item.name+'’의 소재와 핏을 비교해 보세요.'};
    return {kind:'skip',title:'보유한 옷으로 대체 가능',reason:item.name+'로도 코디를 구성할 수 있어요. '+replacement.reasons[0]};
  }
  if(matches.some(m=>m.kind==='similar'))return {kind:'hold',title:'비슷한 옷을 먼저 확인해 보세요',reason:'지금 같은 구성으로 바꿀 수 있는지는 확인되지 않았어요.'};
  if(matches.some(m=>m.kind==='overlap'))return {kind:'hold',title:'용도가 겹치는 옷이 있어요',reason:'같은 용도만으로는 이 상품을 대신할 수 있다고 보기 어려워요.'};
  if(inventory.some(g=>g.category===candidate.category)&&!inventory.some(g=>g.category===candidate.category&&g.condition==='착용 중'&&canWear(g)))
    return {kind:'hold',title:'보유한 옷의 상태 확인',reason:'지금 입기 어려운 옷이 있어요. 다시 입을 수 있는지 먼저 확인해 보세요.'};
  if(!inventory.some(g=>g.category===candidate.category))
    return {kind:'consider',title:'옷장에 더할 이유가 있어요',reason:'현재 착용 가능한 '+candidate.category+' 항목이 없고, 이 후보는 보유한 옷과 함께 코디할 수 있어요.'};
  return {kind:'consider',title:'활용할 상황에 따라 고려',reason:'이 후보를 넣은 코디가 가능해요. '+(alternative.ids.length?'현재 옷만으로 만든 코디와 비교해 보세요.':'구매 전 함께 입을 옷과 활용할 상황을 확인해 보세요.')};
}

export function analyzeShopping(candidate:Garment,inventory:readonly Garment[],context:ShoppingContext={}):ShoppingAnalysis{
  const wardrobe=[...new Map(inventory.filter(g=>g.id!==candidate.id&&owned(g)).map(g=>[g.id,g])).values()];
  const rank={duplicate:0,similar:1,overlap:2};
  const matches=wardrobe.flatMap(item=>compareShoppingItems(candidate,item,context.visualDistances?.[item.id])??[])
    .sort((a,b)=>rank[a.kind]-rank[b.kind] || b.reasons.length-a.reasons.length || a.id.localeCompare(b.id));
  const pool=[...wardrobe,candidate];
  const {memory,declared,formula,styleReasons}=shoppingMemory(candidate,pool,context);
  const pins=[...new Set(context.pins??[])];
  const requested={...requestedConditions(context),measured:context.measured};
  const wearable=wardrobe.filter(g=>g.condition==='착용 중' && canWear(g));
  const sim=verifiedLooks([...wearable,candidate],requested,memory,pins,candidate.id);
  // A single dress is wearable, but doesn't demonstrate pairing with an owned item.
  if(sim.best.ids.length===1){
    sim.best={ids:[],message:'후보와 함께 입을 보유 의류를 추가하면 코디를 확인할 수 있어요.'};
    sim.all=[];
  }
  const ownedPins=pins.filter(id=>id!==candidate.id);
  const pinnedSlot=wardrobe.find(g=>ownedPins.includes(g.id)&&g.category===candidate.category);
  const swap=matches.map(m=>wardrobe.find(g=>g.id===m.id)!).find(g=>g.condition==='착용 중' && canWear(g) && (!pinnedSlot || pinnedSlot.id===g.id));
  let alt=verifiedLooks(wearable,requested,memory,ownedPins,swap?.id);
  if(swap && !alt.best.ids.length)alt=verifiedLooks(wearable,requested,memory,ownedPins);
  // Compare the same companions, without treating the generator's shortlist as exhaustive.
  const available=new Map(wearable.map(g=>[g.id,g]));
  const substitutes=matches.filter(m=>m.kind!=='overlap' && available.has(m.id));
  const comparisons=sim.all.map(withItem=>{
    for(const match of substitutes){
      const ids=withItem.ids.map(id=>id===candidate.id?match.id:id);
      if(!wardrobeTools.verify_outfit(ids,wearable,ownedPins))continue;
      const fit=layerEvidence({ids,message:''},available,context.measured);
      if(!fit.risk)return {withItem,substitute:{ids,message:''}};
    }
    return {withItem};
  });
  const categories=new Set([...wearable,candidate].map(g=>g.category));
  const missing=categories.has('원피스')?[]:(['상의','하의'] as const).filter(c=>!categories.has(c));
  const price=priceOf(candidate);
  const wears=context.expectedWears;
  const costPerWear=price && wears!==undefined && Number.isSafeInteger(wears) && wears>0?
    {amount:price.amount/wears,currency:price.currency,wears}:undefined;
  const gaps:string[]=[];
  if(!wardrobe.length)gaps.push('비교할 보유 의류가 없어요.');
  if(!confirmed(candidate))gaps.push(candidate.product?.match==='reference'?'참고 상품 링크만 있어 동일 상품·옵션 확인이 필요해요.':'판매처 상품과 선택 옵션을 확인하면 동일 상품을 구분할 수 있어요.');
  if(!shoppingTone(candidate))gaps.push('후보의 대표색을 확인하면 배색을 비교할 수 있어요.');
  if(!price)gaps.push('가격과 통화를 확인하면 예상 착용당 비용을 계산할 수 있어요.');
  const otherColors=additionalColors(candidate,inventory,context.availableColors);
  const coverage=purchaseCoverage(comparisons,wardrobe,context);
  const verdict=decide(candidate,wardrobe,matches,sim.best,alt.best,otherColors,coverage);
  return {coverage,comparisons,missing,matches,simulated:sim.best,alternative:alt.best,simulations:sim.all,alternatives:alt.all,verdict,price,costPerWear,otherColors,formula,declared,styleReasons,gaps};
}

// ---------------------------------------------------------------- STEP 04: purchase fit summary for the agent and answer blocks
export interface PurchaseFit {
  /** owned pieces of the same category */
  sameCategory: number;
  /** no owned piece of this category yet */
  fillsGap: boolean;
  duplicates: string[];
  similar: string[];
  season: string | null;
  /** stated taste that mentions the candidate (likes / avoids) */
  stated: { likes: string[]; avoids: string[] };
  /** inferred color/style lean for the candidate; null without enough evidence */
  inferred: number | null;
  /** looks verified with owned pieces: an estimate of use, not a record */
  expectedLooks: number;
  verdict: Verdict;
  /** only a price confirmed on the product page */
  price?: Money & { source: string };
  notes: string[];
}
export function purchaseFit(candidate:Garment,inventory:readonly Garment[],context:ShoppingContext&{inferredLean?:number|null}={}):PurchaseFit{
  const a=analyzeShopping(candidate,inventory,context);
  const ownedSame=inventory.filter(g=>owned(g)&&g.id!==candidate.id&&g.category===candidate.category);
  const name=(id:string)=>inventory.find(g=>g.id===id)?.name??'';
  const stated=stylingMemories((context.notes??[]).filter(n=>!(context.omitted??[]).includes(n)));
  const hay=[candidate.name,candidate.material??'',candidate.style??'',fashionColor(candidate.color,candidate).name].join(' ');
  const likes=stated.filter(r=>!r.avoid&&r.terms.some(t=>hay.includes(t))).flatMap(r=>r.terms);
  const avoids=stated.filter(r=>r.avoid&&r.terms.some(t=>hay.includes(t))).flatMap(r=>r.terms);
  const expectedLooks=a.simulations.length;
  const notes=[
    ownedSame.length?`같은 ${candidate.category}를 ${ownedSame.length}벌 갖고 있어요`:`보유한 ${candidate.category}가 없어 빈 자리를 채워요`,
    ...(a.matches.filter(m=>m.kind==='duplicate').length?[`${a.matches.filter(m=>m.kind==='duplicate').map(m=>name(m.id)).join(', ')}와 거의 같아요`]:[]),
    ...(avoids.length?[`${[...new Set(avoids)].join(', ')}는 피하고 싶다고 하셨어요`]:likes.length?[`${[...new Set(likes)].join(', ')}를 좋아한다고 하셨어요`]:[]),
    expectedLooks?'예상 활용도 · 지금 옷과 가능한 코디 '+expectedLooks+'개':'함께 입을 코디를 아직 만들지 못했어요',
    ...(a.coverage.summary?[a.coverage.summary]:[]),
    ...(candidate.season?[`${candidate.season}용`]:[]),
    ...(a.price?[]:['가격은 확인되지 않았어요']),
  ];
  return {sameCategory:ownedSame.length,fillsGap:!ownedSame.length,duplicates:a.matches.filter(m=>m.kind==='duplicate').map(m=>m.id),similar:a.matches.filter(m=>m.kind==='similar').map(m=>m.id),
    season:candidate.season??null,stated:{likes:[...new Set(likes)],avoids:[...new Set(avoids)]},inferred:context.inferredLean??null,expectedLooks,verdict:a.verdict,price:a.price,notes};
}

/** What is actually known about a purchase candidate. Anything not backed by a saved source is `known:false` (shown as 미확인), never guessed. */
export interface PurchaseFact {label:string;value:string;known:boolean}
export function purchaseFacts(candidate:Garment,price?:ShoppingAnalysis['price']):PurchaseFact[]{
  const p=candidate.product;
  const product:PurchaseFact=p?.match==='confirmed'?{label:'상품',value:'판매처 링크로 확인',known:true}
    :p?.match==='reference'?{label:'상품',value:'비슷한 상품 참고 · 같은 상품인지 미확인',known:false}
    :{label:'상품',value:'미확인',known:false};
  const fmt=(m:Money)=>m.currency==='KRW'?m.amount.toLocaleString('ko-KR')+'원':m.amount.toLocaleString('en-US')+' '+m.currency;
  const priceFact:PurchaseFact=price?{label:'가격',value:fmt(price)+' · '+price.source,known:true}:{label:'가격',value:'미확인',known:false};
  const option=confirmed(candidate)?.colorName;
  const tone=shoppingTone(candidate);
  const color:PurchaseFact=option?{label:'색상',value:option+' · 판매처 옵션',known:true}
    :candidate.colorLocked&&tone?{label:'색상',value:tone+' · 직접 지정',known:true}
    :tone?{label:'색상',value:tone+' · 판매처 옵션 미확인',known:false}:{label:'색상',value:'미확인',known:false};
  const material:PurchaseFact=candidate.material?.trim()?{label:'소재',value:candidate.material.trim(),known:true}:{label:'소재',value:'미확인',known:false};
  const size:PurchaseFact=p?.sizeChart?.rows?.length?{label:'실측',value:'사이즈 '+p.sizeChart.rows.length+'개 실측표',known:true}:{label:'실측',value:'미확인',known:false};
  return [product,priceFact,color,material,size];
}
