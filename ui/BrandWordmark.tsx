import { inFrame, useHomeDesign } from '../design/runtime';

export function BrandWordmark() {
  const { wordmarkCase } = useHomeDesign();
  const lower = !inFrame || wordmarkCase === 'lower';
  return <span className="brand-word" data-case={lower ? 'lower' : 'upper'} data-product-mark={!inFrame || undefined}>{lower ? 'bello' : 'BELLO'}</span>;
}
