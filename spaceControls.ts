// 코디 공간의 조작부. 줄과 구슬 두 가지 물체로만 만든다.
// 줄은 당기면 늘어나고 놓으면 튕기며, 구슬은 줄 위를 미끄러진다. 위치는 매 프레임 직접 써서 손끝을 그대로 따른다.

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

export type CordState = 'idle' | 'held' | 'armed';

// 위에서 내려온 줄. 아래로 당겼다 놓으면 일이 일어난다.
export class Cord {
  private pts: { x: number; y: number; px: number; py: number }[] = [];
  private readonly count = 14;
  private ax = 0;
  private ay = -14;
  private len = 0;
  private lenGoal = 0;
  private lenV = 0;
  private stretch = 0;
  private stretchV = 0;
  private grabbed = false;
  private target = { x: 0, y: 0 };
  private offset = { x: 0, y: 0 };
  private state: CordState = 'idle';
  private raf = 0;
  private last = 0;
  private carry = 0;
  private placed = false;

  constructor(
    private path: SVGPathElement,
    private bead: SVGGElement,
    private key: HTMLElement,
    private events: {
      pull: () => void;
      state: (state: CordState) => void;
      // 줄이 늘어난 정도(0~1)
      tension: (amount: number) => void;
    },
  ) {
    key.addEventListener('pointerdown', this.down);
    key.addEventListener('pointermove', this.move);
    key.addEventListener('pointerup', this.up);
    key.addEventListener('pointercancel', this.up);
  }
  destroy() {
    cancelAnimationFrame(this.raf);
    this.key.removeEventListener('pointerdown', this.down);
    this.key.removeEventListener('pointermove', this.move);
    this.key.removeEventListener('pointerup', this.up);
    this.key.removeEventListener('pointercancel', this.up);
  }

  // 줄이 매달린 가로 위치와, 가만히 있을 때 구슬이 놓이는 높이
  place(x: number, restY: number) {
    const shift = x - this.ax;
    this.ax = x;
    this.lenGoal = restY - this.ay;
    if (!this.placed) {
      this.placed = true;
      this.len = this.lenGoal;
      this.pts = Array.from({ length: this.count }, (_, i) => {
        const y = this.ay + (this.len * i) / (this.count - 1);
        return { x, y, px: x, py: y };
      });
      // 처음 한 번 살짝 흔들려, 당길 수 있는 물체임을 알린다.
      if (!still()) this.pts[this.count - 1].px = x + 0.4;
    } else
      for (const p of this.pts) {
        p.x += shift;
        p.px += shift;
      }
    if (still()) this.settle();
    this.kick();
  }
  // 공간이 움직이면 매달린 줄도 따라 흔들린다.
  nudge(push: number) {
    if (still() || this.grabbed || !this.placed) return;
    const last = this.count - 1;
    this.pts.forEach((p, i) => {
      p.px += clamp(push, -2.4, 2.4) * (i / last) ** 2;
    });
    this.kick();
  }
  // 키보드로 눌렀을 때: 한 번 당겨진 것처럼 튕긴다.
  tug() {
    if (!still()) {
      this.stretch = 34;
      this.stretchV = 0;
    }
    this.kick();
  }

  private settle() {
    this.len = this.lenGoal;
    this.stretch = this.stretchV = this.lenV = 0;
    this.pts.forEach((p, i) => {
      p.x = p.px = this.ax;
      p.y = p.py = this.ay + (this.len * i) / (this.count - 1);
    });
  }
  private setState(state: CordState) {
    if (state === this.state) return;
    this.state = state;
    this.bead.dataset.state = state;
    this.events.state(state);
  }
  private local(e: PointerEvent) {
    const rect = (this.path.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  private down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    this.key.setPointerCapture(e.pointerId);
    const p = this.local(e),
      end = this.pts[this.count - 1];
    this.grabbed = true;
    this.offset = { x: end.x - p.x, y: end.y - p.y };
    this.target = { x: end.x, y: end.y };
    this.setState('held');
    this.kick();
  };
  private move = (e: PointerEvent) => {
    if (!this.grabbed) return;
    const p = this.local(e);
    let dx = p.x + this.offset.x - this.ax,
      dy = p.y + this.offset.y - this.ay;
    const dist = Math.hypot(dx, dy) || 1;
    // 줄 길이를 넘어서면 고무줄처럼 점점 뻑뻑해진다.
    if (dist > this.len) {
      const give = 130,
        reach = this.len + give * (1 - Math.exp(-(dist - this.len) / give));
      dx *= reach / dist;
      dy *= reach / dist;
    }
    this.target = { x: this.ax + dx, y: this.ay + dy };
    this.kick();
  };
  private up = (e: PointerEvent) => {
    if (!this.grabbed) return;
    if (this.key.hasPointerCapture(e.pointerId))
      this.key.releasePointerCapture(e.pointerId);
    this.grabbed = false;
    const fire = this.state === 'armed' && e.type === 'pointerup';
    const end = this.pts[this.count - 1];
    end.px = end.x;
    end.py = end.y;
    this.setState('idle');
    this.events.tension(0);
    if (still()) this.settle();
    if (fire) this.events.pull();
    this.kick();
  };

  private kick() {
    if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }
  }
  private frame = (now: number) => {
    this.raf = 0;
    this.carry += Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const h = 1 / 120;
    let speed = 0;
    while (this.carry >= h) {
      this.carry -= h;
      speed = this.step(h);
    }
    this.draw();
    const resting =
      !this.grabbed &&
      speed < 0.012 &&
      Math.abs(this.stretch) < 0.15 &&
      Math.abs(this.stretchV) < 2 &&
      Math.abs(this.len - this.lenGoal) < 0.3;
    if (!resting && !(still() && !this.grabbed)) this.kick();
  };
  private step(h: number) {
    const last = this.count - 1;
    this.lenV += (-170 * (this.len - this.lenGoal) - 24 * this.lenV) * h;
    this.len += this.lenV * h;
    if (this.grabbed) {
      const dist = Math.hypot(this.target.x - this.ax, this.target.y - this.ay);
      this.stretch = Math.max(0, dist - this.len);
      this.stretchV = 0;
      this.setState(this.stretch > 46 ? 'armed' : 'held');
      this.events.tension(Math.min(1, this.stretch / 90));
    } else {
      // 놓으면 늘어났던 줄이 되돌아가며 구슬이 튀어 오른다.
      this.stretchV += (-620 * this.stretch - 15 * this.stretchV) * h;
      this.stretch += this.stretchV * h;
    }
    let speed = 0;
    for (let i = 1; i <= last; i++) {
      const p = this.pts[i];
      if (i === last && this.grabbed) {
        p.px = p.x;
        p.py = p.y;
        p.x = this.target.x;
        p.y = this.target.y;
        continue;
      }
      const vx = (p.x - p.px) * 0.984,
        vy = (p.y - p.py) * 0.984;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + 2400 * h * h * (i === last ? 1.5 : 1);
      speed = Math.max(speed, Math.abs(vx) + Math.abs(vy));
    }
    const seg = Math.max(2, (this.len + this.stretch) / last);
    for (let pass = 0; pass < 12; pass++) {
      this.pts[0].x = this.ax;
      this.pts[0].y = this.ay;
      for (let i = 0; i < last; i++) {
        const a = this.pts[i],
          b = this.pts[i + 1],
          dx = b.x - a.x,
          dy = b.y - a.y,
          d = Math.hypot(dx, dy) || 0.0001,
          diff = (d - seg) / d;
        // 양 끝이 붙들려 있으면 그쪽은 움직이지 않는다. 구슬은 줄보다 무거워서 덜 끌려간다.
        const aFixed = i === 0,
          bFixed = i + 1 === last && this.grabbed,
          wb = bFixed ? 0 : aFixed ? 1 : i + 1 === last ? 0.22 : 0.5,
          wa = aFixed ? 0 : bFixed ? 1 : 1 - wb;
        a.x += dx * diff * wa;
        a.y += dy * diff * wa;
        b.x -= dx * diff * wb;
        b.y -= dy * diff * wb;
      }
    }
    return speed;
  }
  private draw() {
    const pts = this.pts,
      last = this.count - 1;
    let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < last; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2,
        my = (pts[i].y + pts[i + 1].y) / 2;
      d += `Q${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
    }
    const end = pts[last],
      prev = pts[last - 1];
    d += `L${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
    this.path.setAttribute('d', d);
    const lean =
      (Math.atan2(end.x - prev.x, end.y - prev.y) * -180) / Math.PI;
    this.bead.setAttribute(
      'transform',
      `translate(${end.x.toFixed(1)} ${end.y.toFixed(1)}) rotate(${lean.toFixed(1)})`,
    );
    this.key.style.transform = `translate3d(${(end.x - 30).toFixed(1)}px,${(end.y - 34).toFixed(1)}px,0)`;
  }
}

// 가로로 놓인 줄과 그 위의 구슬. 구슬을 밀면 공간이 따라 움직인다.
export class Rail {
  private width = 0;
  private v = 0;
  private vel = 0;
  private outside = 0;
  private target = 0;
  private bend = 0;
  private bendV = 0;
  private bendGoal = 0;
  private dragging = false;
  private raf = 0;
  private last = 0;
  private observer: ResizeObserver;
  private readonly r = 14;
  private readonly mid = 24;

  constructor(
    private el: HTMLElement,
    private done: SVGPathElement,
    private rest: SVGPathElement,
    private bead: HTMLElement,
    private events: { scrub: (v: number) => void; end: (v: number) => void },
  ) {
    el.addEventListener('pointerdown', this.down);
    el.addEventListener('pointermove', this.move);
    el.addEventListener('pointerup', this.up);
    el.addEventListener('pointercancel', this.up);
    this.observer = new ResizeObserver(() => {
      this.width = el.clientWidth;
      this.draw();
    });
    this.observer.observe(el);
    this.width = el.clientWidth;
    this.draw();
  }
  destroy() {
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    this.el.removeEventListener('pointerdown', this.down);
    this.el.removeEventListener('pointermove', this.move);
    this.el.removeEventListener('pointerup', this.up);
    this.el.removeEventListener('pointercancel', this.up);
  }
  // 공간이 다른 이유로 움직였을 때(탭, 두 손가락) 구슬이 따라간다.
  set(v: number) {
    this.outside = clamp(v, 0, 1);
    if (!this.dragging) this.kick();
  }

  private at(e: PointerEvent) {
    const rect = this.el.getBoundingClientRect(),
      span = Math.max(1, rect.width - this.r * 2);
    return {
      v: clamp((e.clientX - rect.left - this.r) / span, 0, 1),
      off: e.clientY - rect.top - this.mid,
    };
  }
  private down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    this.el.setPointerCapture(e.pointerId);
    this.dragging = true;
    this.el.dataset.held = '1';
    const p = this.at(e);
    this.target = p.v;
    this.bendGoal = clamp(p.off * 0.5, -14, 14);
    this.kick();
  };
  private move = (e: PointerEvent) => {
    if (!this.dragging) return;
    const p = this.at(e);
    this.target = p.v;
    this.bendGoal = clamp(p.off * 0.5, -14, 14);
    this.kick();
  };
  private up = (e: PointerEvent) => {
    if (!this.dragging) return;
    if (this.el.hasPointerCapture(e.pointerId))
      this.el.releasePointerCapture(e.pointerId);
    this.dragging = false;
    delete this.el.dataset.held;
    this.bendGoal = 0;
    this.outside = this.target < 0.5 ? 0 : 1;
    this.events.end(this.target);
    this.kick();
  };

  private kick() {
    if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }
  }
  private frame = (now: number) => {
    this.raf = 0;
    const dt = Math.min(0.032, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    const goal = this.dragging ? this.target : this.outside;
    if (still()) {
      this.v = goal;
      this.vel = this.bendV = 0;
      this.bend = this.bendGoal;
    } else {
      // 손을 조금 늦게 따라오고, 도착하면 한 번 출렁인다.
      const [k, c] = this.dragging ? [760, 40] : [330, 19];
      this.vel += (-k * (this.v - goal) - c * this.vel) * dt;
      this.v += this.vel * dt;
      this.bendV += (-540 * (this.bend - this.bendGoal) - 12 * this.bendV) * dt;
      this.bend += this.bendV * dt;
    }
    if (this.dragging) this.events.scrub(clamp(this.v, 0, 1));
    this.draw();
    const moving =
      this.dragging ||
      Math.abs(this.v - goal) > 0.0008 ||
      Math.abs(this.vel) > 0.004 ||
      Math.abs(this.bend - this.bendGoal) > 0.08 ||
      Math.abs(this.bendV) > 1.5;
    if (moving && !(still() && !this.dragging)) this.kick();
    else if (still() && this.dragging) this.kick();
  };
  private draw() {
    const w = this.width;
    if (!w) return;
    const span = w - this.r * 2,
      x = this.r + clamp(this.v, -0.04, 1.04) * span,
      y = this.mid + this.bend,
      curve = this.mid + this.bend * 0.7;
    this.done.setAttribute(
      'd',
      `M0 ${this.mid}Q${(x / 2).toFixed(1)} ${curve.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`,
    );
    this.rest.setAttribute(
      'd',
      `M${x.toFixed(1)} ${y.toFixed(1)}Q${((x + w) / 2).toFixed(1)} ${curve.toFixed(1)} ${w} ${this.mid}`,
    );
    // 빠르게 움직일수록 가는 방향으로 늘어난다.
    const stretch = 1 + Math.min(0.38, (Math.abs(this.vel) * span) / 1500),
      grow = this.dragging ? 1.14 : 1;
    this.bead.style.transform = `translate3d(${(x - this.r).toFixed(1)}px,${(y - this.r).toFixed(1)}px,0) scale(${(stretch * grow).toFixed(3)},${(grow / stretch).toFixed(3)})`;
  }
}
