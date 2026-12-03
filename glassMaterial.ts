import type { Design } from './design/tokens';

export const finishes = {
  clear:   { diffusion: 0.04, clearRim: 0, thickness: 1, reflection: 1 },
  frosted: { diffusion: 0.94, clearRim: 0, thickness: 0.85, reflection: 0.74 },
  hybrid:  { diffusion: 0.73, clearRim: 1, thickness: 1.18, reflection: 1.08 },
  active:  { diffusion: 0.16, clearRim: 1, thickness: 1.2, reflection: 1.12 },
} as const;
export type Finish = keyof typeof finishes;
export const surfaceDefaults = {
  menu: 'clear', dock: 'hybrid', rail: 'hybrid', tabs: 'active',
  calendar: 'hybrid', search: 'frosted', sheet: 'frosted',
} as const;
export const surfaceNames = {
  menu: '홈 메뉴 방울', dock: '옷장 서랍', rail: '공통 하단바', tabs: '선택한 하단 탭',
  calendar: '선택한 날짜', search: '검색 입력', sheet: '시트',
} as const;
export type SurfaceRole = keyof typeof surfaceDefaults;
export function finishOf(d: Design, role: SurfaceRole): Finish {
  const value = d.finishes?.[role];
  return value === 'soft' ? 'frosted' : value ?? surfaceDefaults[role];
}
export function opticalSettings(d: Design, finish: Finish = 'clear') {
  const f = finishes[finish];
  return {
    travel: d.refraction * (1 - 1 / d.ior), depth: d.thickness * f.thickness,
    rough: d.roughness / 100, power: d.curvature, reflection: d.reflection / 100 * f.reflection,
    edge: d.highlight / 100, fresnel: d.fresnel / 100, split: d.dispersion,
    veil: d.veil / 100, blur: d.blur, scatter: (d.frost ?? 78) / 100 * f.diffusion,
    f0: ((d.ior - 1) / (d.ior + 1)) ** 2,
  };
}
