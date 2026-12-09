// Circular hanging rail — geometry and garment physics, no DOM, no BELLO types (YEIWON CORE candidate).
//
// Geometry: a ring of radius R seen from slightly above. Item i sits at angle a = (i - offset) · step, wrapped so the
// ring never ends. Its anchor (the hook) is at (R·sin a, 0, R·cos a − R): the front piece at z = 0, the rest curving
// away. A garment hangs radially, so its plane turns with the ring (rotateY = a): the front one faces you, the ones
// at the sides are seen edge-on — what makes a rack read as a rack and not a carousel.
// The rail itself is drawn by projecting the same ring through the same perspective, so hooks sit ON the rail.
//
// Physics: each hanger is a damped pendulum hanging from its hook. The rail's angular acceleration pushes the
// pendulum the other way (inertia), so pieces lag when you start turning, swing past when you stop, and settle.

export interface RailGeom { R: number; step: number; perspective: number; originX: number; originY: number; railY: number }

/** Signed distance of item i from the front, wrapped into (−n/2, n/2]. */
export function wrapDelta(i: number, offset: number, n: number) {
  let d = (i - offset) % n; if (d > n / 2) d -= n; if (d <= -n / 2) d += n; return d;
}
export function anchor(d: number, g: RailGeom) {
  const a = d * g.step * Math.PI / 180;
  return { a, x: g.R * Math.sin(a), z: g.R * Math.cos(a) - g.R };
}
/** Screen position of a 3D point under CSS `perspective` with the given perspective-origin. */
export function project(x: number, y: number, z: number, g: RailGeom) {
  const k = g.perspective / (g.perspective - z);
  return { x: g.originX + (x - 0) * k, y: g.originY + (y - g.originY) * k, k };
}
/** SVG path of the visible part of the rail (front arc, ±limit degrees), in stage pixels. */
export function railPath(g: RailGeom, limitDeg = 110, segments = 48) {
  let d = '';
  for (let s = 0; s <= segments; s++) {
    const t = (-limitDeg + (2 * limitDeg * s) / segments) * Math.PI / 180;
    const p = project(g.R * Math.sin(t), g.railY, g.R * Math.cos(t) - g.R, g);
    d += (s ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1);
  }
  return d;
}

export interface Swing { th: number; w: number }
/** One step of a damped pendulum driven by the rail's acceleration (deg/s²). Returns the angle in degrees. */
export function swingStep(s: Swing, railAcc: number, dt: number, o = { k: 38, c: 3.4, gain: .0045, max: 18 }) {
  const acc = -o.k * s.th - o.c * s.w - railAcc * o.gain;
  s.w += acc * dt; s.th += s.w * dt;
  if (s.th > o.max) { s.th = o.max; s.w *= -.3; } else if (s.th < -o.max) { s.th = -o.max; s.w *= -.3; }
  return s.th;
}
