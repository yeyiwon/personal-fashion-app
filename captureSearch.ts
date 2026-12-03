// Preserve the spelling printed on the label. The buyer confirms the retailer and option.
export function labelQueries(text: string): string[] {
  const lines = text.normalize('NFKC').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const labelled: string[] = [];
  const codes: string[] = [];
  const names: string[] = [];
  for (const line of lines) {
    const field = line.match(/^(?:SKU|style(?:\s*(?:no\.?|number|code))?|model(?:\s*(?:no\.?|number))?|품번|상품\s*번호|모델명)(?:\s*[:#：-]\s*|\s+)([a-z\d][a-z\d._-]{3,39})\b/i);
    if (field && /\d/.test(field[1]!)) { labelled.push(field[1]!); continue; }
    if (/^(?:RN|CA|UPC|EAN|TEL)\b|^(?:전화|제조년월)/i.test(line)) continue;
    for (const word of line.match(/[a-z\d][a-z\d._-]{3,39}/gi) ?? []) {
      if (/\d/.test(word) && (/[a-z]/i.test(word) || /^\d{2,}(?:-\d{2,})+$/.test(word))) codes.push(word);
    }
    if (/^(?:SKU|품번|STYLE\s*NO|MODEL\s*NO)\b/i.test(line)) continue;
    if (/[a-z]{3}|[가-힣]{2}|^\d{6,9}$/i.test(line)) names.push(line.replace(/^(?:brand|브랜드)\s*[:：]\s*/i, '').slice(0,70));
  }
  const seen = new Set<string>();
  return [...labelled,...codes,...names].filter(value => {
    const key = value.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0,6);
}

export function matchingOption<T extends {id:string; sku:string}>(options:T[], link:string, query:string):T|undefined {
  const variant = new URL(link).searchParams.get('variant');
  if (variant) return options.find(option => option.id === variant);
  const matches = options.filter(option => option.sku && option.sku.toLowerCase() === query.trim().toLowerCase());
  if (matches.length === 1) return matches[0];
  return options.length === 1 ? options[0] : undefined;
}

interface SearchHit {title:string; type?:string}

// Keep the retailer's order inside each group; an apparel match is not proof of identity.
export function orderCandidates<T extends SearchHit>(hits:T[], classify:(text:string)=>string|undefined, preferred:string):T[] {
  function score(hit:SearchHit) {
    const kind=classify([hit.type,hit.title].join(' '));
    if(preferred && kind===preferred)return 2;
    return kind ? 1 : 0;
  }
  return [...hits].sort((first,second)=>score(second)-score(first));
}

// A title can suggest a display swatch. Only the seller's option field is saved as variant color.
const basicColors:Record<string,string> = {
  black:'블랙',white:'화이트',navy:'네이비',grey:'그레이',gray:'그레이',ivory:'아이보리',
  beige:'베이지',brown:'브라운',green:'그린',silver:'실버',khaki:'카키',cream:'크림',red:'레드',
};
export function catalogSwatch(option:string,title:string,names:readonly string[]):string|undefined {
  const colorName=(token:string)=>Object.hasOwn(basicColors,token.toLowerCase())?basicColors[token.toLowerCase()]:names.find(name=>name===token);
  if(option.trim())return colorName(option.trim());
  const words=title.trim().split(/[^\p{L}\d]+/u).filter(Boolean);
  const last=colorName(words.at(-1)??'');
  if(last && words.filter(word=>colorName(word)).length===1)return last;
}

export const garmentTypes=[
  {name:'티셔츠',term:'t-shirt',pattern:/티셔츠|반팔티|\bt[ -]?shirts?\b|\btees?\b/i},
  {name:'재킷',term:'jacket',pattern:/재킷|자켓|점퍼|블레이저|\b(?:jackets?|blazers?)\b/i},
  {name:'니트',term:'sweater',pattern:/니트|스웨터|풀오버|\b(?:sweaters?|pullovers?|knitwear)\b/i},
  {name:'후디',term:'hoodie',pattern:/후드|후디|\bhood(?:ie|ed sweatshirt)s?\b/i},
  {name:'셔츠',term:'shirt',pattern:/셔츠|\bshirts?\b/i},
  {name:'운동화',term:'sneakers',pattern:/스니커|운동화|\b(?:sneakers?|trainers?|chuck taylors?)\b/i},
  {name:'부츠',term:'boots',pattern:/부츠|\bboots?\b/i},
  {name:'토트백',term:'tote bag',pattern:/토트|\btote(?:s|bags?)?\b/i},
  {name:'백팩',term:'backpack',pattern:/백팩|배낭|\b(?:backpacks?|rucksacks?)\b/i},
  {name:'캡',term:'cap',pattern:/야구모자|볼캡|\bcaps?\b/i},
  {name:'목걸이',term:'necklace',pattern:/목걸이|\bnecklaces?\b/i},
] as const;
export function garmentType(text:string){return garmentTypes.find(t=>t.pattern.test(text.replace(/_/g,' ')))?.term??'';}

// Offer a correction only for supported merchant names observed in the catalogue.
// Do not normalize product numbers, URLs or arbitrary brands into an existing item.
export function brandCorrection(raw:string){
  const clean=raw.toLowerCase().trim();
  if(/^vi[ck]ipedia$|^wi[ck]l?pedia$/.test(clean))return 'Wikipedia';
  return '';
}
export interface SearchClues {type?:string;query?:string;color?:string;imageDistances?:ReadonlyMap<string,number>}
interface MerchantHit extends SearchHit {shop?:string;brand?:string;sku?:string;url?:string}
export function evidenceRank<T extends MerchantHit>(items:T[],classify:(s:string)=>string|undefined,group:string,clues:SearchClues){
  const chosen=clues.type || garmentType(clues.query??'');
  const query=clues.query?.toLowerCase().trim();
  function score(hit:T){
    const details=[hit.title,hit.type].join(' ');
    const type=garmentType(details),kind=classify(details);
    const text=[hit.title,hit.brand].join(' ').toLowerCase();
    // A retailer's SKU is stronger evidence than an inferred type. Display still requires confirmation.
    const sku=query && hit.sku?.toLowerCase()===query;
    const brand=query && query.length>=3 && text.includes(query);
    const color=clues.color && text.split(/[^\p{L}\d]+/u).some(t=>t===clues.color||basicColors[t]===clues.color);
    const distance=hit.url?clues.imageDistances?.get(hit.url):undefined;
    const image=distance===undefined?0:3*Math.max(0,1-2*distance);
    return image+(sku?100:0)+(chosen&&type===chosen?30:0)+(chosen&&type&&type!==chosen?-12:0)
      +(group&&kind===group?8:0)+(kind?2:0)+(brand?4:0)+(color?1:0);
  }
  return [...items].sort((a,b)=>score(b)-score(a));
}
