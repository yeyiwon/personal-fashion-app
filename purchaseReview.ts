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
