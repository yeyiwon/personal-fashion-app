// YEIWON CORE · Product entity normalization + evidence tracking (no fashion vocabulary).
// Every field carries where it came from and when it was checked. A value nobody confirmed stays
// `null` with status 'unverified' — it is never filled with a guess.

export type EvidenceSource = 'json-ld' | 'open-graph' | 'storefront' | 'page' | 'ocr' | 'user' | 'receipt' | 'vision';
export interface Evidence<T> { value: T | null; source: EvidenceSource | null; checkedAt: string | null; status: 'confirmed' | 'inferred' | 'unverified' }
export const unverified = <T>(): Evidence<T> => ({ value: null, source: null, checkedAt: null, status: 'unverified' });
export const confirmed = <T>(value: T | null | undefined, source: EvidenceSource, checkedAt: string): Evidence<T> =>
  value === null || value === undefined || (typeof value === 'string' && !value.trim()) ? unverified<T>() : { value, source, checkedAt, status: 'confirmed' };
/** Computed (vision color, text classifier): kept apart from what a seller or the person stated. */
export const inferred = <T>(value: T | null | undefined, source: EvidenceSource, checkedAt: string): Evidence<T> =>
  value === null || value === undefined ? unverified<T>() : { value, source, checkedAt, status: 'inferred' };

export interface ProductEntity {
  key: string;
  url: Evidence<string>;
  title: Evidence<string>;
  brand: Evidence<string>;
  sku: Evidence<string>;
  category: Evidence<string>;
  color: Evidence<string>;
  material: Evidence<string>;
  pattern: Evidence<string>;
  silhouette: Evidence<string>;
  options: { label: string; sku: string | null; color: string | null; size: string | null; price: number | null; currency: string | null }[];
  sizes: string[];
  listPrice: Evidence<{ amount: number; currency: string }>;
  salePrice: Evidence<{ amount: number; currency: string }>;
  images: { url: string; alt: string }[];
  checkedAt: string;
}

/** Brand: case and spacing folded, common legal suffixes removed. */
export const normalizeBrand = (s?: string | null) => (s ?? '').normalize('NFKC').toLowerCase().replace(/\b(inc|co|ltd|corp)\.?$/g, '').replace(/[\s._-]+/g, '').trim();
/** Style codes: letters/digits only, upper-case (DX1234-001 ≡ dx1234 001). Too short to identify → empty. */
export function normalizeSku(s?: string | null) { const v = (s ?? '').normalize('NFKC').toUpperCase().replace(/[^0-9A-Z]/g, ''); return v.length >= 4 ? v : ''; }
/** Canonical product page: https, host lower-case, no query/hash/trailing slash. */
export function canonicalUrl(u?: string | null) {
  try { const x = new URL(u ?? ''); if (x.protocol !== 'https:') return ''; return x.origin.toLowerCase() + x.pathname.replace(/\/+$/, ''); } catch { return ''; }
}
/** One identity per product: brand+sku when both are known, else the canonical page. */
export function identityKey(p: { url?: string | null; brand?: string | null; sku?: string | null }) {
  const b = normalizeBrand(p.brand), s = normalizeSku(p.sku);
  return b && s ? 'sku:' + b + ':' + s : canonicalUrl(p.url) ? 'url:' + canonicalUrl(p.url) : '';
}
/** Prices like "129,000원", "₩129000", "$42.50" → number + currency; anything else → null. */
export function parsePrice(text: unknown, fallbackCurrency = 'KRW'): { amount: number; currency: string } | null {
  if (typeof text === 'number') return Number.isFinite(text) && text >= 0 ? { amount: text, currency: fallbackCurrency } : null;
  if (typeof text !== 'string') return null;
  const t = text.replace(/\s/g, '');
  const m = t.match(/^(₩|\$|€|£|KRW|USD|EUR|JPY|¥)?([0-9][0-9,]*(?:\.[0-9]{1,2})?)(원|KRW|USD|EUR|JPY)?$/i);
  if (!m) return null;
  const amount = Number(m[2].replace(/,/g, ''));
  const sym = (m[1] ?? m[3] ?? '').toUpperCase();
  const currency = sym === '₩' || sym === '원' || sym === 'KRW' ? 'KRW' : sym === '$' || sym === 'USD' ? 'USD' : sym === '€' || sym === 'EUR' ? 'EUR' : sym === '£' ? 'GBP' : sym === '¥' || sym === 'JPY' ? 'JPY' : fallbackCurrency;
  return Number.isFinite(amount) ? { amount, currency } : null;
}

/** Size suffixes on per-variant SKUs (…36, …-M, …XL) → the shared style code, when at least 6 characters are common. */
export function styleCode(skus: string[]) {
  const n = [...new Set(skus.map(normalizeSku).filter(Boolean))];
  if (n.length <= 1) return n[0] ?? '';
  let p = n[0];
  for (const s of n) while (!s.startsWith(p)) p = p.slice(0, -1);
  // Drop a trailing partial size token (e.g. "2311WJNCC3" from 36/38 → keep letters before digits of the size).
  return p.length >= 6 ? p.replace(/\d$/, m => (n.every(s => /\d{2}$/.test(s)) ? '' : m)) : '';
}
/** Material from free text: Korean "소재: …" or English fibre percentages ("100% organic cotton"). */
export function materialFromText(text?: string | null) {
  const t = (text ?? '').replace(/\s+/g, ' ');
  const ko = t.match(/(?:소재|혼용률|원단)\s*[:：]\s*([^.。\n]{3,80})/);
  if (ko) return ko[1].trim();
  const en = t.match(/\b(\d{1,3}%\s*(?:organic |recycled |merino |lambs?wool |virgin )?(?:cotton|wool|linen|silk|cashmere|nylon|polyester|viscose|leather|cowhide|alpaca|mohair)[^.]{0,40})/i);
  if (en) return en[1].trim();
  const hide = t.match(/\b(\d+(?:\.\d+)?-oz\.?\s*(?:cowhide|leather|suede))/i);
  return hide ? hide[1].trim() : '';
}

/** Raw catalog/extraction output (any connector) → entity with per-field evidence. */
export interface RawProduct {
  url?: string; title?: string; brand?: string; vendor?: string; sku?: string; type?: string; category?: string; color?: string; material?: string;
  pattern?: string; silhouette?: string; description?: string;
  images?: { url: string; alt?: string }[];
  options?: { label?: string; sku?: string; color?: string; size?: string; price?: number | null; currency?: string; compareAtPrice?: number | null }[];
  price?: unknown; salePrice?: unknown; currency?: string;
}
export function normalizeProduct(raw: RawProduct, source: EvidenceSource, checkedAt = new Date().toISOString()): ProductEntity {
  const opts = (raw.options ?? []).slice(0, 250).map(o => ({ label: (o.label ?? '').trim(), sku: normalizeSku(o.sku) || null, color: o.color?.trim() || null, size: o.size?.trim() || null,
    price: typeof o.price === 'number' && Number.isFinite(o.price) ? o.price : null, currency: o.currency?.trim() || null }));
  // A page number reported as "sku" (29CM) identifies the page, not the style; it is not a style code.
  const pageId = (() => { try { return new URL(raw.url ?? '').pathname.split('/').filter(Boolean).pop() ?? ''; } catch { return ''; } })();
  const notPage = (x: string | null | undefined) => (x && normalizeSku(x) !== normalizeSku(pageId) ? x : '');
  const sku = normalizeSku(notPage(raw.sku)) || styleCode(opts.map(o => notPage(o.sku)).filter(Boolean));
  const prices = opts.filter(o => o.price !== null).map(o => ({ amount: o.price!, currency: o.currency ?? raw.currency ?? 'KRW' }));
  // One list price only when all options agree; differing option prices stay per option.
  const one = prices.length && prices.every(p => p.amount === prices[0].amount && p.currency === prices[0].currency) ? prices[0] : null;
  const list = parsePrice(raw.price, raw.currency) ?? one;
  const sale = parsePrice(raw.salePrice, raw.currency);
  const brand = raw.brand ?? raw.vendor;
  const colors = [...new Set(opts.map(o => o.color).filter(Boolean))];
  return {
    key: identityKey({ url: raw.url, brand, sku }),
    url: confirmed(canonicalUrl(raw.url) || null, source, checkedAt),
    title: confirmed(raw.title?.trim(), source, checkedAt),
    brand: confirmed(brand?.trim(), source, checkedAt),
    sku: confirmed(sku || null, source, checkedAt),
    category: confirmed((raw.category ?? raw.type)?.trim(), source, checkedAt),
    color: confirmed(raw.color?.trim() || (colors.length === 1 ? colors[0] : null), source, checkedAt),
    // Material stated by the seller in the description counts as the seller's statement (same source).
    material: confirmed(raw.material?.trim() || materialFromText(raw.description) || null, source, checkedAt),
    pattern: confirmed(raw.pattern?.trim(), source, checkedAt),
    silhouette: confirmed(raw.silhouette?.trim(), source, checkedAt),
    options: opts,
    sizes: [...new Set(opts.map(o => o.size).filter((s): s is string => !!s))],
    listPrice: list ? { value: list, source, checkedAt, status: 'confirmed' } : unverified(),
    // A sale price is only a sale when it is lower than a confirmed list price.
    salePrice: sale && list && sale.currency === list.currency && sale.amount < list.amount ? { value: sale, source, checkedAt, status: 'confirmed' } : unverified(),
    images: (raw.images ?? []).filter(i => /^https:\/\//.test(i.url)).slice(0, 40).map(i => ({ url: i.url, alt: i.alt ?? '' })),
    checkedAt,
  };
}
/** A person's correction always wins and is recorded as such. */
export function correct<T>(field: Evidence<T>, value: T | null, at = new Date().toISOString()): Evidence<T> {
  return value === null ? unverified<T>() : { value, source: 'user', checkedAt: at, status: 'confirmed' };
}
/** Share of fields known, for extraction evaluation (not shown as a quality score). */
export function coverage(p: ProductEntity) {
  const fields = [p.title, p.brand, p.sku, p.category, p.color, p.material, p.listPrice, p.url];
  return fields.filter(f => f.status !== 'unverified').length / fields.length;
}
