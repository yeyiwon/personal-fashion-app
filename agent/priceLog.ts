// BELLO · price observations kept on this device (PRODUCT wiring of core/product/price).
// Only prices a seller page actually showed are recorded, with the time that page was read.
import { addObservation, type PriceObservation } from '../core/product/price';
import { identityKey } from '../core/product/entity';

const KEY = 'bello.prices.v1';
export function readPrices(): PriceObservation[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
/** From an /api/product response: one observation per option that carried a price. */
export function recordProductPrices(data: { url?: string; brand?: string; vendor?: string; checkedAt?: string; options?: { label?: string; sku?: string; price?: number | null; currency?: string; stock?: string }[] }) {
  if (!data.url || !Array.isArray(data.options)) return [];
  const skus = [...new Set(data.options.map(o => o.sku).filter(Boolean))];
  const productKey = identityKey({ url: data.url, brand: data.brand || data.vendor, sku: skus.length === 1 ? skus[0] : '' });
  if (!productKey) return [];
  const seller = new URL(data.url).hostname.replace(/^www\./, '');
  let log = readPrices();
  for (const o of data.options) {
    if (typeof o.price !== 'number' || !Number.isFinite(o.price) || !o.currency) continue;
    log = addObservation(log, { productKey, seller, kind: data.options.length > 1 ? 'option' : 'list', amount: o.price, currency: o.currency, shipping: null, coupon: null,
      option: data.options.length > 1 ? (o.label ?? null) : null, stock: o.stock === 'in' || o.stock === 'out' ? o.stock : 'unknown', checkedAt: data.checkedAt ?? new Date().toISOString(), source: 'api/product', url: data.url });
  }
  try { localStorage.setItem(KEY, JSON.stringify(log)); } catch { /* storage full: observation not kept */ }
  return log;
}
export const productKeyOf = (g: { product?: { url?: string; sku?: string }; brand?: string | null }) => identityKey({ url: g.product?.url, brand: g.brand ?? undefined, sku: g.product?.sku });
