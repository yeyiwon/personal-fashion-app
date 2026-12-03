import { useSyncExternalStore } from 'react';
import shipped from './approved.json';
import {
  base, presets, type Variant,
  emptyApproval,
  validApproval,
  type Approval,
  type Design,
} from './tokens';
import './product.css';
export const studioEnabled =
  import.meta.env.DEV || import.meta.env.VITE_BELLO_DESIGN_STUDIO === '1';
// Only the portable menu review and explicitly opened development previews use fixtures.
export const menuReview = studioEnabled && (
  (window as Window & { belloMenuReview?: boolean }).belloMenuReview === true ||
  new URLSearchParams(location.search).has('menu-review')
);
export const inFrame =
  studioEnabled &&
  window.parent !== window &&
  (new URLSearchParams(location.search).has('studio-frame') ||
    window.name.startsWith('bello-studio-frame-'));
export const approvalKey = 'bello.design.approval.v1';
export function readApproval(): Approval {
  if (studioEnabled && !import.meta.env.DEV) {
    try {
      const a = JSON.parse(localStorage.getItem(approvalKey) ?? 'null');
      if (validApproval(a)) return a;
    } catch {}
  }
  return validApproval(shipped) ? shipped : emptyApproval;
}
export let design: Design = base;
const subscribe = (refresh: () => void) => {
  window.addEventListener('bello-design-change', refresh);
  return () => window.removeEventListener('bello-design-change', refresh);
};

export function useHomeDesign() {
  return useSyncExternalStore(subscribe, () => design);
}

export let styled = false;
export function renderDesign(d: Design | null) {
  design = { ...base, ...d };
  styled = !!d;
  const root = document.documentElement;
  root.toggleAttribute('data-bello-design', !!d);
  if (d) {
    const fonts = {
      sans: "'Pretendard Variable', sans-serif",
      serif: "Instrument, 'AppleMyungjo', Georgia, serif",
      system: 'system-ui, sans-serif',
    };
    for (const [k, v] of Object.entries(design))
      root.style.setProperty('--bd-' + k, String(v));
    root.style.setProperty('--bd-family', fonts[d.font]);
    root.style.setProperty('--bd-curve', String(d.curve));
    root.style.setProperty(
      '--bd-ease',
      {
        spring: 'cubic-bezier(.25,1.13,.34,1)',
        smooth: 'cubic-bezier(.22,.75,.28,1)',
        linear: 'linear',
      }[d.easing],
    );
    root.dataset.dateAlign = d.dateAlign;
    root.dataset.tabStyle = d.tabStyle;
  } else {
    for (const k of [...Object.keys(base), 'family', 'ease']) root.style.removeProperty('--bd-' + k);
    delete root.dataset.dateAlign;
    delete root.dataset.tabStyle;
  }
  window.dispatchEvent(new Event('bello-design-change'));
}
const previewVariant = new URLSearchParams(location.search).get('variant');
const previewDesign = studioEnabled && previewVariant && Object.hasOwn(presets,previewVariant)
  ? presets[previewVariant as Variant] : null;
renderDesign(previewDesign ?? readApproval().current);
window.addEventListener('storage', (e) => {
  if (!inFrame && e.key === approvalKey) renderDesign(readApproval().current);
});
