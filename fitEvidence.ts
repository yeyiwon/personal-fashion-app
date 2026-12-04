/** Garment measurements. The method is part of the field, including its landmarks. */
export const measureNames = {
  chestFlat: '가슴 단면 · 겨드랑이선', chestRound: '가슴둘레 · 겨드랑이선',
  hemFlat: '밑단 단면', hemRound: '밑단둘레',
  waistFlat: '허리밴드 단면', waistRound: '허리밴드 둘레',
  hipFlat:'엉덩이 최대폭 단면', hipRound:'엉덩이 최대둘레', thighFlat:'허벅지 단면 · 가랑이선', thighRound:'허벅지 둘레 · 가랑이선',
  riseFront:'앞밑위 · 가랑이에서 허리 상단', riseBack:'뒷밑위 · 가랑이에서 허리 상단',
  shoulder: '어깨너비 · 양 끝 솔기', sleeve: '소매길이 · 어깨선부터',
  sleeveCenter: '소매길이 · 뒷목 중심부터', back: '총장 · 뒷목 중심부터',
  length: '총장 · 측정 시작점 미표기', inseam: '인심 · 가랑이 안쪽부터',
  legOpeningFlat:'바짓단 한쪽 단면',legOpeningRound:'바짓단 한쪽 둘레',skirtLength:'스커트 기장 · 허리밴드 상단부터',
  bootShaft:'부츠 목 높이 · 밑창 위부터',bootTopOuter:'부츠 목 윗부분 외측 둘레',
  armholeFlat: '암홀 직선 · 어깨 끝에서 겨드랑이',
} as const;
export type Measure = keyof typeof measureNames;
export type Unit = 'cm' | 'in';
export type SizeRow = {size:string; values:Partial<Record<Measure,number>>};
export interface SizeChart {
  productUrl:string;
  sourceUrl:string;
  unit:Unit;
  rows:SizeRow[];
}
export interface FitFields {sizeChart?:SizeChart; selectedSize?:string}
type CatalogProduct = {url:string; sizeChart?:unknown; options?:readonly {id:string;size?:string}[]};

function safeUrl(input:unknown){
  if(typeof input!=='string' || input.length>2048)return '';
  try{const u=new URL(input);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}
}
export function validChart(input:unknown, productUrl:string):SizeChart|undefined {
  if(!input || typeof input!=='object')return;
  const c=input as Partial<SizeChart>;
  if(!safeUrl(productUrl)||safeUrl(c.productUrl)!==safeUrl(productUrl)||!safeUrl(c.sourceUrl)||
      (c.unit!=='cm'&&c.unit!=='in')||!Array.isArray(c.rows)||!c.rows.length||c.rows.length>60)return;
  const rows:SizeRow[]=[];
  const sizes=new Set<string>();
  for(const r of c.rows){
    if(!r || typeof r.size!=='string'||!r.size.trim()||r.size.length>50||sizes.has(r.size)||!r.values||typeof r.values!=='object')return;
    const values:SizeRow['values']={};
    for(const [k,v] of Object.entries(r.values)){
      if(!Object.hasOwn(measureNames,k)||typeof v!=='number'||!Number.isFinite(v)||v<=0||v*(c.unit==='in'?2.54:1)>400)return;
      values[k as Measure]=v;
    }
    if(!Object.keys(values).length)return;
    rows.push({size:r.size,values});sizes.add(r.size);
  }
  return {productUrl,sourceUrl:safeUrl(c.sourceUrl),unit:c.unit,rows};
}
export function productFitFields(product:CatalogProduct,optionId?:string):FitFields {
  const sizeChart=validChart(product.sizeChart,product.url);
  const size=product.options?.find(o=>o.id===optionId)?.size;
  return {...(sizeChart?{sizeChart}:{}),...(typeof size==='string' && size.trim() && size.length<=50?{selectedSize:size}:{})};
}
export type MeasuredRow = SizeRow & {unit:Unit; sourceUrl?:string};
export function measuredRow(chart:SizeChart|undefined,size:string|undefined):MeasuredRow|undefined {
  const row=chart?.rows.find(r=>r.size===size);
  return chart && row ? {...row,unit:chart.unit,sourceUrl:chart.sourceUrl}:undefined;
}
const flatKeys={chestFlat:'chestRound',waistFlat:'waistRound',hemFlat:'hemRound',hipFlat:'hipRound',thighFlat:'thighRound',legOpeningFlat:'legOpeningRound'} as const;
function inCm(row:MeasuredRow){
  const out:SizeRow['values']={};
  for(const [key,n] of Object.entries(row.values)){
    const isFlat=Object.hasOwn(flatKeys,key);
    const dest=isFlat?flatKeys[key as keyof typeof flatKeys]:key as Measure;
    // Two entries for one landmark cannot be silently preferred.
    if(dest in out){out[dest]=undefined;continue;}
    out[dest]=n*(row.unit==='cm'?1:2.54)*(isFlat?2:1);
  }
  return out;
}
export function compareFit(candidate:MeasuredRow,reference:MeasuredRow){
  const a=inCm(candidate),b=inCm(reference);
  return (Object.keys(a) as Measure[]).flatMap(key=>{
    if(key==='length' && (!candidate.sourceUrl || candidate.sourceUrl!==reference.sourceUrl))return [];
    const left=a[key],right=b[key];
    return left===undefined||right===undefined?[]:[{key,candidateCm:left,referenceCm:right,deltaCm:left-right}];
  });
}
export const cm=(v:number)=>new Intl.NumberFormat('ko-KR',{maximumFractionDigits:1}).format(v);

/** Rank only rows sharing the same comparable landmarks. Each landmark counts once. */
export function closestSizes(rows:readonly MeasuredRow[],reference:MeasuredRow){
  if(rows.length<2)return;
  const compared=rows.map(row=>({size:row.size,diffs:compareFit(row,reference)}));
  const shared=compared[0].diffs.map(d=>d.key).filter(key=>compared.every(c=>c.diffs.some(d=>d.key===key)));
  if(!shared.length)return;
  const scored=compared.map(c=>({size:c.size,mean:c.diffs.filter(d=>shared.includes(d.key)).reduce((sum,d)=>sum+Math.abs(d.deltaCm),0)/shared.length}));
  const min=Math.min(...scored.map(s=>s.mean));
  return {sizes:scored.filter(s=>Math.abs(s.mean-min)<1e-8).map(s=>s.size),measures:shared};
}

export function lowerLayerNotes(bottom:MeasuredRow,shoe:MeasuredRow){
  const lower=inCm(bottom),boot=inCm(shoe),notes:string[]=[];
  if(lower.legOpeningRound!==undefined && boot.bootTopOuter!==undefined){
    const gap=lower.legOpeningRound-boot.bootTopOuter;
    notes.push(gap>0?'바짓단 한쪽 둘레가 부츠 목 바깥둘레보다 '+cm(gap)+' cm 커요. 부츠 위로 내려 입을 때 원단 두께와 걸리는 부분을 확인해 보세요.':gap<0?'바짓단 한쪽 둘레가 부츠 목 바깥둘레보다 '+cm(-gap)+' cm 작아 밑단이 부츠 위에 걸릴 수 있어요.':'바짓단과 부츠 목 바깥둘레가 같아 원단 두께와 겹치는 부분을 확인해 보세요.');
  }
  if(lower.skirtLength!==undefined && boot.bootShaft!==undefined){
    notes.push('스커트 기장은 허리밴드부터 '+cm(lower.skirtLength)+' cm, 부츠 목은 밑창 위부터 '+cm(boot.bootShaft)+' cm예요. 실제로 함께 입은 뒤 밑단이 부츠 목을 덮는지 확인해 보세요.');
  }
  return notes;
}
