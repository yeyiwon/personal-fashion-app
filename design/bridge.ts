import { inFrame, renderDesign } from './runtime';
import { validDesign, type Design, type Section } from './tokens';
export type Tool = 'use' | 'pick' | 'note';
export type Track = 'drawer' | 'menu' | 'save' | 'tab';
export type FrameLook = { mode: string; ids: string[] };
export let frameLook: FrameLook | null = null;
export type PreviewConfig = {
  design: Design | null;
  tool: Tool;
  section: Section;
};
export const channel = 'bello-design-frame-v1';
const targets: [Section, string][] = [
  ['tabs', '.studio-dock'],
  ['pigment', '.pigment-canvas,.paint-samples'],
  ['logo', '.home-wordmark,.wordmark'],
  ['date', '.home-climate'],
  ['drawer', '.gdock,.tray-tabs,.tray-search-key,.tray-query'],
  ['motion', '.menu-key,.command-field a'],
  ['glass', '.keep,.menu-panel,.ms-front,.ms-index-art'],
  ['header', '.masthead'],
  ['clothes', '.g'],
  ['motion', '.change-look'],
  ['light', '.space'],
];
export function bindFrame() {
  if (!inFrame) return;
  let config: PreviewConfig = { design: null, tool: 'use', section: 'glass' };
  let highlighted: Element | null = null,
    lastDesign = '';
  const send = (type: string, data: object = {}) =>
    window.parent.postMessage({ channel, type, ...data }, '*');
  function mark(el: Element | null) {
    highlighted?.removeAttribute('data-bello-picked');
    highlighted = el;
    if (config.tool === 'pick') el?.setAttribute('data-bello-picked', '');
  }
  function markCurrent() {
    let sel = targets.find(([key]) => key === config.section)?.[1];
    if (config.section === 'glass') sel = '.gdock';
    if (config.section === 'clothes') sel = '.g[data-worn="1"]';
    mark(sel ? document.querySelector(sel) : null);
  }
  window.addEventListener('message', (e) => {
    if (
      e.source !== parent ||
      e.data?.channel !== channel ||
      (/^https?:$/.test(location.protocol) && e.origin !== location.origin)
    )
      return;
    const m = e.data;
    if (m.type === 'config' && (m.design === null || validDesign(m.design))) {
      config = m;
      const key = JSON.stringify(m.design);
      if (lastDesign !== key) {
        renderDesign(m.design);
        lastDesign = key;
      }
      document.documentElement.dataset.studioTool = m.tool;
      markCurrent();
      const space = document.querySelector('.space');
      if (space)
        send('optics', { available: !space.classList.contains('no-gl') });
    }
    if (
      m.type === 'look' &&
      ['sample', 'personal'].includes(m.look?.mode) &&
      Array.isArray(m.look.ids) &&
      m.look.ids.length <= 32 &&
      m.look.ids.every((id: unknown) => typeof id === 'string')
    ) {
      frameLook = m.look;
      window.dispatchEvent(new Event('bello-frame-look'));
    }
    if (m.type === 'navigate' && ['home', 'closet','wear', 'palette','menu-study'].includes(m.surface))
      location.hash = '/' + m.surface;
    if (
      m.type === 'cue' &&
      ['drawer', 'menu', 'save', 'tab', 'release'].includes(m.track) &&
      Number.isFinite(m.value)
    ) {
      const value = Math.max(0, Math.min(1, m.value));
      if (m.track === 'tab') {
        const route = ['closet', 'home', 'wear'][Math.round(value * 2)];
        if (location.hash !== '#/' + route) location.hash = '/' + route;
      } else {
        window.dispatchEvent(
          new CustomEvent('bello-design-cue', {
            detail: { track: m.track, value },
          }),
        );
      }
    }
  });
  function intercept(e: Event) {
    if (config.tool === 'use' || !(e.target instanceof Element)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type !== 'pointerdown') return;
    const pt = e as PointerEvent;
    if (config.tool === 'note') {
      send('note', { x: pt.clientX / innerWidth, y: pt.clientY / innerHeight });
      return;
    }
    const hit = targets.find(
      ([, selector]) =>
        e.target instanceof Element && e.target.closest(selector),
    );
    if (hit) {
      mark((e.target as Element).closest(hit[1]));
      send('pick', { section: hit[0] });
    }
  }
  for (const event of ['pointerdown', 'pointerup', 'click', 'contextmenu'])
    window.addEventListener(event, intercept, { capture: true });
  window.addEventListener('bello-worn', (e) =>
    send('worn', { look: (e as CustomEvent).detail }),
  );
  window.addEventListener('bello-route', () => {
    markCurrent();
    send('route', { route: location.hash });
  });
  window.addEventListener('load', () => send('ready'));
  send('ready');
}
