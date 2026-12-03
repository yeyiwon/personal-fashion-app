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
