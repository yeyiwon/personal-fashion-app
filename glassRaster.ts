// CPU fallback for browsers without a WebGL2 context. Samples only the regions
// behind the interface from the same garment scene used by the GPU renderer.
import { opticalSettings } from './glassMaterial';
import type { Design } from './design/tokens';
import type { Drop, Rect } from './spaceLiquid';

const sat = (v: number) => Math.min(1, Math.max(0, v));
export function rasterGlass(
  dest: CanvasRenderingContext2D,
  scene: CanvasRenderingContext2D,
  rects: Rect[],
  drops: Drop[],
  merge: number,
  d: Design,
  scale: number,
  cloth: Float32Array,
) {
  const opt = opticalSettings(d);
  dest.clearRect(0, 0, dest.canvas.width, dest.canvas.height);
  for (const rect of rects) {
    const x0 = Math.floor(rect.x * scale),
      y0 = Math.floor(rect.y * scale);
    const w = Math.min(scene.canvas.width - x0, Math.ceil(rect.w * scale)),
      h = Math.min(scene.canvas.height - y0, Math.ceil(rect.h * scale));
    if (w < 2 || h < 2) continue;
    const src = scene.getImageData(x0, y0, w, h).data,
      result = dest.createImageData(w, h);
    const field = new Float32Array(w * h).fill(1000),
      frost = new Float32Array(w * h),
      dye = new Float32Array(w * h);
    for (const b of drops) {
      if (b.weight < 0.01 || b.lens) continue;
      const hx = b.hx * b.weight,
        hy = b.hy * b.weight,
        r = Math.min(hx, hy, b.radius),
        cs = Math.cos(b.angle ?? 0),
        sn = Math.sin(b.angle ?? 0);
      const tx = b.x * scale - x0,
        ty = b.y * scale - y0;
      const ex = (Math.abs(cs) * hx + Math.abs(sn) * hy + merge + 2) * scale,
        ey = (Math.abs(sn) * hx + Math.abs(cs) * hy + merge + 2) * scale;
      for (
        let y = Math.max(0, Math.floor(ty - ey));
        y < Math.min(h, Math.ceil(ty + ey));
        y++
      ) {
        for (
          let x = Math.max(0, Math.floor(tx - ex));
          x < Math.min(w, Math.ceil(tx + ex));
          x++
        ) {
          const i = y * w + x,
            ux = (x + 0.5 - tx) / scale,
            uy = (y + 0.5 - ty) / scale;
          const ax = Math.abs(ux * cs + uy * sn) - hx + r,
            ay = Math.abs(-ux * sn + uy * cs) - hy + r;
          const sd =
            Math.sqrt(Math.max(0, ax) ** 2 + Math.max(0, ay) ** 2) +
            Math.min(Math.max(ax, ay), 0) -
            r +
            (1 - b.weight) * 12;
          const old = field[i],
            k = Math.max(0, merge - Math.abs(old - sd));
          field[i] = Math.min(old, sd) - (k * k) / (4 * merge);
          if (sd < old) {
            frost[i] = b.frost * (b.clearRim ? sat(-sd / (opt.depth * 1.5)) : 1);
            dye[i] = b.dye;
          }
        }
      }
    }
    const pixel = (x: number, y: number) =>
      4 *
      (Math.min(w - 1, Math.max(0, Math.round(x))) +
        w * Math.min(h - 1, Math.max(0, Math.round(y))));
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x,
          v = field[i],
          aa = sat(0.5 - v * scale);
        if (!aa) continue;
        const dx = field[i + 1] - field[i - 1],
          dy = field[i + w] - field[i - w],
          norm = Math.sqrt(dx * dx + dy * dy) || 1;
        const nx = dx / norm,
          ny = dy / norm;
        const rim = sat(1 + v / opt.depth) ** opt.power;
        const bend = -opt.travel * rim * scale,
          sx = x + nx * bend,
          sy = y + ny * bend;
        const spread = opt.split * rim * scale * 0.32,
          rad = (d.blur + opt.rough * 3) * scale;
        const red = pixel(sx - nx * spread, sy - ny * spread),
          green = pixel(sx, sy),
          blue = pixel(sx + nx * spread, sy + ny * spread);
        const l = pixel(sx - rad, sy),
          rr = pixel(sx + rad, sy),
          u = pixel(sx, sy - rad),
          dn = pixel(sx, sy + rad);
        const light = -(nx * 0.48 + ny * 0.87),
          edge = sat(1 - Math.abs(v + 0.65) / 1.4);
        const grazing = opt.f0 + (1 - opt.f0) * rim ** 5;
        const spec =
          (opt.reflection * Math.max(light, 0) * 0.65 + opt.fresnel * grazing) *
            rim +
          opt.edge * edge * Math.max(light, 0) * 0.52;
        const veil = opt.veil * (0.14 + frost[i] * 0.6);
        for (let c = 0; c < 3; c++) {
          const sharp = src[(c === 0 ? red : c === 1 ? green : blue) + c];
          const scattered = (src[l + c] + src[rr + c] + src[u + c] + src[dn + c]) / 4;
          const sample = sharp + (scattered - sharp) * sat(frost[i] * d.frost / 100);
          const tint = sample + (cloth[c] * 255 - sample) * dye[i] * 0.4;
          const color = tint + (252 - tint) * veil;
          result.data[4 * i + c] =
            color +
            (255 - color) * Math.min(0.9, spec) -
            edge * Math.max(-light, 0) * 55;
        }
        result.data[4 * i + 3] = Math.round(aa * 255);
      }
    dest.putImageData(result, x0, y0);
  }
}
