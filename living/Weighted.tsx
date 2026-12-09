// Visual weight: a bangle drawn as large as a coat reads as a mistake. Pieces keep a size relative to the body.
import type { CSSProperties } from 'react';
import { GarmentPhoto } from '../presentation';
import type { StudioGarment } from '../studio';
export const WEIGHT: Record<string, number> = { 아우터: 1, 원피스: 1, 하의: .94, 상의: .9, 가방: .7, 신발: .6, 기타: .46 };
export function Weighted({ g }: { g: StudioGarment }) {
  return <span className="lv-w" style={{ '--k': WEIGHT[g.category] ?? .85 } as CSSProperties}><GarmentPhoto item={g} cutout /></span>;
}
