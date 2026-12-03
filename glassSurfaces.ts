import { design,inFrame } from './design/runtime';
import {
  finishes,
  opticalSettings,
  surfaceDefaults,
  finishOf,
  type SurfaceRole,
  type Finish,
} from './glassMaterial';

// Backdrop SVG filters operate on the live compositor backdrop in Chromium.
// Other engines keep the native diffusion path. DOM content never enters a canvas.
const ns = 'http://www.w3.org/2000/svg';
function element(name: string, attrs: Record<string, string> = {}) {
  const node = document.createElementNS(ns, name);
  for (const [key, value] of Object.entries(attrs))
    node.setAttribute(key, value);
  return node;
}
function normalMap(ratio: number, depth: number, power: number) {
  const canvas = document.createElement('canvas');
  canvas.height = 64;
  canvas.width = Math.round(64 * ratio);
  const ctx = canvas.getContext('2d')!,
    w = canvas.width,
    h = canvas.height,
    im = ctx.createImageData(w, h);
  const radius = h * 0.48;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - w / 2,
        py = y + 0.5 - h / 2;
      const qx = Math.abs(px) - w / 2 + radius,
        qy = Math.abs(py) - h / 2 + radius;
      const ax = Math.max(qx, 0),
        ay = Math.max(qy, 0),
        n = Math.hypot(ax, ay);
      const dist = n + Math.min(Math.max(qx, qy), 0) - radius;
      const rim = Math.pow(Math.max(0, Math.min(1, 1 + dist / depth)), power);
      const nx = (n ? ax / n : Number(qx > qy)) * Math.sign(px),
        ny = (n ? ay / n : Number(qy >= qx)) * Math.sign(py);
      const i = 4 * (x + w * y);
      im.data.set([128 - 126 * rim * nx, 128 - 126 * rim * ny, Math.round(255 * Math.max(0, Math.min(1, -dist / depth - 0.45))), 255], i);
    }
  ctx.putImageData(im, 0, 0);
  return canvas.toDataURL();
}
export function installGlassSurfaces() {
  const svg = element('svg', {
    'aria-hidden': 'true',
    width: '0',
    height: '0',
  });
  svg.style.cssText = 'position:absolute;pointer-events:none;overflow:hidden';
  const defs = element('defs');
  svg.append(defs);
  document.body.append(svg);
  const supported =
    /Chrome\/|Chromium\/|Edg\//.test(navigator.userAgent) &&
    CSS.supports('backdrop-filter', 'url("#bello-clear")');
  document.documentElement.dataset.backdrop = supported
    ? 'displacement'
    : 'diffusion';
  const surfaces = (Object.keys(finishes) as Finish[]).map((finish) => {
    const filter = element('filter', {
      id: 'bello-' + finish,
      x: '0%',
      y: '0%',
      width: '100%',
      height: '100%',
      'color-interpolation-filters': 'sRGB',
    });
    const map = element('feImage', {
      x: '0%',
      y: '0%',
      width: '100%',
      height: '100%',
      preserveAspectRatio: 'none',
      result: 'normal',
    });
    const displace = element('feDisplacementMap', {
      in: 'SourceGraphic',
      in2: 'normal',
      result: 'refracted',
      xChannelSelector: 'R',
      yChannelSelector: 'G',
    });
    const blur = element('feGaussianBlur', { in: 'refracted', result: 'scattered', edgeMode: 'duplicate' });
    // Blue stores distance from the rim. Use it as an alpha mask to keep
    // the refracting edge sharp while mixing diffuse light into the interior.
    const mask = element('feColorMatrix', { in: 'normal', type: 'matrix', result: 'frost-mask' });
    const inside = element('feComposite', { in: 'scattered', in2: 'frost-mask', operator: 'in', result: 'interior' });
    const composite = element('feComposite', { in: 'interior', in2: 'refracted', operator: 'over' });
    filter.append(map, displace, blur, mask, inside, composite);
    defs.append(filter);
    return { map, displace, blur, mask, finish, key: '' };
  });
  function update() {
    // Product controls use the same normal map as the optical editor. Its travel range is 0–40 px.
    const material=inFrame?design:{...design,refraction:40*.60,reflection:38};

    const root = document.documentElement.style;
    for (const s of surfaces) {
      const opt = opticalSettings(material, s.finish);
      const key = [opt.depth, opt.power].join('-');
      if (supported && key !== s.key) {
        s.map.setAttribute(
          'href',
          normalMap(
            s.finish === 'active' ? 1.35 : 4.1,
            opt.depth * 1.5,
            opt.power,
          ),
        );
        s.key = key;
      }
      s.displace.setAttribute('scale', String(2 * opt.travel));
      s.blur.setAttribute(
        'stdDeviation',
        String(opt.blur + opt.rough * 3),
      );
      const rim = finishes[s.finish].clearRim;
      s.mask.setAttribute('values', '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 ' +
        (rim * opt.scatter) + ' 0 ' + ((1 - rim) * opt.scatter));
      root.setProperty(
        '--g-' + s.finish + '-blur',
        ((opt.blur + opt.rough * 3) * opt.scatter).toFixed(2) + 'px',
      );
      root.setProperty(
        '--g-' + s.finish + '-fill',
        String(opt.veil * (0.29 + finishes[s.finish].diffusion)),
      );
    }
    for (const role of Object.keys(surfaceDefaults) as SurfaceRole[]) {
      const finish = finishOf(design, role);
      root.setProperty('--' + role + '-back', 'var(--' + finish + '-back)');
      root.setProperty('--' + role + '-fill', 'var(--g-' + finish + '-fill)');
    }
    root.setProperty(
      '--g-edge',
      String(0.1 + design.fresnel / 600 + material.reflection / 750),
    );
    root.setProperty('--g-highlight', String(0.12 + design.highlight / 310));
    root.setProperty('--g-shadow', String(design.shadow / 150));
  }
  update();
  window.addEventListener('bello-design-change', update);
}
