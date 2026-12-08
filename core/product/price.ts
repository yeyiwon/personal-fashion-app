// YEIWON CORE · Price observations. Only observations of the same product identity are compared;
// a similar product's price never enters the comparison. Old or unchecked prices are labelled.

export type PriceKind = 'list' | 'sale' | 'option';
export interface PriceObservation {
  productKey: string;
  seller: string;
  kind: PriceKind;
  amount: number;
  currency: string;
  /** null = not stated by the source (not 0) */
  shipping: number | null;
  /** a condition the person must meet (membership, card); never folded into the price */
  coupon: string | null;
  option: string | null;
  stock: 'in' | 'out' | 'unknown';
  checkedAt: string;
  source: string;
  url: string;
}
export type Freshness = 'fresh' | 'stale' | 'expired';
/** < 24h fresh, < 7d stale (shown with its date), older expired (not used for "cheapest"). */
export function freshness(checkedAt: string, now = Date.now()): Freshness {
  const age = now - Date.parse(checkedAt);
  return !Number.isFinite(age) ? 'expired' : age < 864e5 ? 'fresh' : age < 7 * 864e5 ? 'stale' : 'expired';
}

export function addObservation(log: PriceObservation[], o: PriceObservation, keep = 200) {
  // The same seller/kind/option/amount checked again just moves its time forward.
  const same = (x: PriceObservation) => x.productKey === o.productKey && x.seller === o.seller && x.kind === o.kind && x.option === o.option;
  const last = [...log].reverse().find(same);
  if (last && last.amount === o.amount && last.currency === o.currency && last.shipping === o.shipping && last.stock === o.stock)
    return log.map(x => (x === last ? { ...x, checkedAt: o.checkedAt } : x));
  return [...log, o].slice(-keep);
}

export interface PriceComparison {
  productKey: string;
  offers: (PriceObservation & { freshness: Freshness; total: number | null })[];
  /** cheapest current offer by total (price + known shipping); null when nothing usable */
  cheapest: (PriceObservation & { total: number }) | null;
  /** why something was left out of "cheapest" */
  notes: string[];
  /** points over time for one seller (list/sale only) */
  history: { seller: string; points: { at: string; amount: number }[] }[];
}
export function comparePrices(log: readonly PriceObservation[], productKey: string, now = Date.now()): PriceComparison {
  const mine = log.filter(o => o.productKey === productKey);
  // Latest observation per seller/kind/option.
  const latest = new Map<string, PriceObservation>();
  for (const o of mine) { const k = o.seller + '|' + o.kind + '|' + (o.option ?? ''); const p = latest.get(k); if (!p || p.checkedAt < o.checkedAt) latest.set(k, o); }
  const offers = [...latest.values()].map(o => ({ ...o, freshness: freshness(o.checkedAt, now), total: o.shipping === null ? null : o.amount + o.shipping }));
  const notes: string[] = [];
  const currencies = new Set(offers.map(o => o.currency));
  if (currencies.size > 1) notes.push('통화가 다른 가격은 환산하지 않고 따로 표시');
  const usable = offers.filter(o => o.freshness !== 'expired' && o.stock !== 'out' && o.currency === offers[0]?.currency);
  if (offers.some(o => o.freshness === 'expired')) notes.push('7일 넘은 가격은 최저가 비교에서 제외');
  if (offers.some(o => o.stock === 'out')) notes.push('품절로 확인된 판매처 제외');
  if (usable.some(o => o.shipping === null)) notes.push('배송비가 확인되지 않은 판매처는 상품가만 비교');
  const ranked = usable.map(o => ({ ...o, total: o.total ?? o.amount })).sort((a, b) => a.total - b.total);
  const history = [...new Set(mine.filter(o => o.kind !== 'option').map(o => o.seller))].map(seller => ({
    seller, points: mine.filter(o => o.seller === seller && o.kind !== 'option').sort((a, b) => a.checkedAt.localeCompare(b.checkedAt)).map(o => ({ at: o.checkedAt, amount: o.amount })),
  }));
  return { productKey, offers, cheapest: ranked[0] ?? null, notes, history };
}
