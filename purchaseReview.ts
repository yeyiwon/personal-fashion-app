export function productLinkDetails(value: string) {
  try {
    const url = new URL(value);
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password
    )
      return null;
    const named =
      url.searchParams.get('product_name') ?? url.searchParams.get('goodsName');
    const slug = decodeURIComponent(url.pathname)
      .split('/')
      .filter(Boolean)
      .reverse()
      .find(
        (part) =>
          /[가-힣]/.test(part) || /^[a-z]+(?:[-_][a-z]+){2,}/i.test(part),
      );
    return {
      shop: url.hostname.replace(/^www\./, ''),
      name: (named ?? slug ?? '').replace(/[-_]+/g, ' ').slice(0, 80),
    };
  } catch {
    return null;
  }
}
export function receiptDetails(text: string) {
  const lines = text
    .split(/[\r\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  function field(prefix: RegExp) {
    const index = lines.findIndex((line) => prefix.test(line));
    if (index === -1) return '';
    return (
      lines[index].replace(prefix, '').trim() ||
      lines[index + 1] ||
      ''
    ).slice(0, 80);
  }
  const amount = field(/^(?:결제\s*금액|상품\s*금액|판매가)\s*[:：]?\s*/).match(
    /^[₩￦]?\s*([\d,]+)\s*원?$/,
  );
  return {
    name: field(/^(?:상품명|제품명)\s*[:：]?\s*/),
    shop: field(/^(?:판매처|판매자|쇼핑몰)\s*[:：]?\s*/),
    price: amount?.[1].replaceAll(',', '') ?? '',
  };
}

// Only attach a price when both the item and its currency are identifiable.
export function receiptItems(text:string, isGarmentName?:(name:string)=>boolean) {
  const lines=text.normalize('NFKC').split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
  const nameField=/^(?:상품\s*명|제품\s*명|product\s*name|item\s*name)\s*[:：]?\s*/i;
  const amountField=/^(?:상품\s*금액|판매가|단가|unit\s*price|item\s*price)\s*[:：]?\s*/i;
  const shopField=/^(?:판매처|판매자|쇼핑몰|merchant|seller)\s*[:：]?\s*/i;
  const isField=(line:string)=>nameField.test(line)||amountField.test(line)||shopField.test(line)||/^(?:주문|배송|결제|합계|총액|total)/i.test(line);
  function valueAt(i:number,prefix:RegExp){
    const rest=lines[i].replace(prefix,'').trim();
    return rest || (lines[i+1]&&!isField(lines[i+1])?lines[i+1]:'');
  }
  const shopLine=lines.findIndex(line=>shopField.test(line));
  const shop=shopLine<0?'':valueAt(shopLine,shopField).slice(0,100);
  const items:{name:string;shop:string;price:number|null}[]=[];
  for(let i=0;i<lines.length;i++){
    if(nameField.test(lines[i])){
      const name=valueAt(i,nameField).slice(0,80);
      if(name)items.push({name,shop,price:null});
    }else if(items.length&&amountField.test(lines[i])){
      const raw=valueAt(i,amountField);
      if(!/(?:[₩￦원]|KRW)/i.test(raw))continue;
      const value=raw.match(/^(?:[₩￦]|KRW)?\s*(\d{1,3}(?:,\d{3})+|\d+)\s*(?:원|KRW)?$/i);
      if(value&&Number(value[1].replaceAll(',',''))<=9999999999)items[items.length-1].price=Number(value[1].replaceAll(',',''));
    }
  }
  if(!items.length&&isGarmentName){
    // Some order screens put a garment title and its won amount on a single line.
    // Require both signals so a delivery address or basket total never becomes a product.
    for(const line of lines){
      if(isField(line)||/주소|연락처|쿠폰|할인|배송|합계|총액|@|https?:/i.test(line))continue;
      const row=line.match(/^(.{2,80}?)\s+(?:[₩￦]\s*([\d,]+)|([\d,]+)\s*원)$/);
      if(!row||!isGarmentName(row[1]))continue;
      const amount=row[2]||row[3];
      if(!/^(?:\d{1,3}(?:,\d{3})+|\d+)$/.test(amount))continue;
      const price=Number(amount.replaceAll(',',''));
      if(price<=9999999999)items.push({name:row[1].trim(),shop,price});
    }
  }
  return items;
}
