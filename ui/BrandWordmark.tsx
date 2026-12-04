import { inFrame, useHomeDesign } from '../design/runtime';

export function BrandWordmark() {
  const { wordmarkCase } = useHomeDesign();
  if (!inFrame) return <svg className="product-wordmark" viewBox="80 82 165 72" role="img" aria-label="bello" width="65" height="28">
    <image href="/brand/wordmark.svg" width="320" height="235"/>
  </svg>;
  const lower = wordmarkCase === 'lower';
  return <span className="brand-word" data-case={lower ? 'lower' : 'upper'}>{lower ? 'bello' : 'BELLO'}</span>;
}
