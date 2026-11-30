// 유리 조작부의 움직임. 아래의 작은 알약, 그 안의 두꺼운 유리(렌즈), 알약에서 떨어져 나오는 저장 방울, 왼쪽 위 메뉴 방울.
// 알약은 옷장을 열면 넓고 높은 서랍으로 자란다. 모두 한 셰이더가 그리는 덩어리라 서로 이어지고 끊어지며,
// 글자와 버튼은 그 위에 놓인 DOM이다.
import { Liquid, type Drop, type Rect } from './spaceLiquid';
import { TRAY_H } from './spaceEngine';

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

export const MENU_W = 236;

export interface HudParts {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  dock: HTMLElement;
  keep: HTMLElement;
  panel: HTMLElement;
  tabs: HTMLElement;
}
export interface HudEvents {
  // 렌즈를 미는 동안: 가까이(0)에서 옷장(1)까지
  scrub: (v: number) => void;
  end: (v: number) => void;
  // 다 열린 서랍의 좌우와 막대의 윗선(화면 좌표)
  tray: (bar: { x0: number; x1: number; top: number }) => void;
  paint: (ctx: CanvasRenderingContext2D, rects: Rect[]) => void;
}

export class Hud {
  private liquid: Liquid;
  private W = 390;
  private H = 844;
  private top = 0;
  private bar = { x: 195, y: 800, small: 104, wide: 181 };
  private open = 0;
  // 렌즈
  private v = 0;
  private vel = 0;
  private outside = 0;
  private target = 0;
  private dragging = false;
  private moved = false;
  private downX = 0;
  private downV = 0;
  private grow = 0;
  // 옷을 들고 있을 때 막대는 옷장으로 넣는 자리가 된다.
  private carry = 0;
  private carryGoal = 0;
  private over = 0;
  private overGoal = 0;
  // 저장 방울
  private save = 0;
  private saveV = 0;
  private saveGoal = 0;
  private pulse = 0;
  // 메뉴
  private mw = 44;
  private mh = 44;
  private mwV = 0;
  private mhV = 0;
  private menuOpen = false;
  private menuH = 330;

  private raf = 0;
  private last = 0;
  private asked = false;
  private observer: ResizeObserver;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private parts: HudParts,
    private events: HudEvents,
  ) {
    this.liquid = new Liquid(parts.canvas);
    if (!this.liquid.ok) parts.root.classList.add('no-gl');
    const dock = parts.dock;
    dock.addEventListener('pointerdown', this.down);
    dock.addEventListener('pointermove', this.move);
    dock.addEventListener('pointerup', this.up);
    dock.addEventListener('pointercancel', this.up);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(parts.root);
    this.resize();
  }
  destroy() {
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    const dock = this.parts.dock;
    dock.removeEventListener('pointerdown', this.down);
    dock.removeEventListener('pointermove', this.move);
    dock.removeEventListener('pointerup', this.up);
    dock.removeEventListener('pointercancel', this.up);
  }

  private resize() {
    const root = this.parts.root,
      style = getComputedStyle(root),
      bottom = Number.parseFloat(style.paddingBottom) || 0;
    this.W = root.clientWidth;
    this.H = root.clientHeight;
    if (!this.W || !this.H) return;
    this.top = Number.parseFloat(style.paddingTop) || 0;
    this.bar.wide = Math.min(this.W - 28, 440) / 2;
    this.bar.small = Math.min(104, this.bar.wide);
    this.bar.x = this.W / 2;
    this.bar.y = this.H - bottom - 14 - 30;
    this.liquid.resize(this.W, this.H);
    this.parts.dock.style.top = (this.bar.y - 30).toFixed(1) + 'px';
    this.events.tray({
      x0: this.bar.x - this.bar.wide,
      x1: this.bar.x + this.bar.wide,
      top: this.bar.y - 30,
    });
    this.kick();
  }

  // 서랍이 열린 정도. 알약이 그만큼 서랍으로 자라고, 손이 놓여 있지 않으면 렌즈도 따라간다.
  setView(v: number) {
    this.open = clamp(v, 0, 1);
    this.outside = this.open < 0.5 ? 0 : 1;
    this.kick();
  }
  // 옷을 들었는지, 그 옷이 막대 위에 와 있는지
  setCarry(on: boolean, overBar: boolean) {
    this.carryGoal = on ? 1 : 0;
    this.overGoal = on && overBar ? 1 : 0;
    this.kick();
  }
  // 저장할 것이 생기면 방울이 막대에서 떨어져 나오고, 저장하면 한 번 물들었다 돌아간다.
  setSave(on: boolean, done: boolean) {
    this.saveGoal = on || done ? 1 : 0;
    if (done) this.pulse = 1;
    this.kick();
  }
  setMenu(open: boolean, height: number) {
    this.menuOpen = open;
    this.menuH = height;
    this.kick();
  }
  // 옷이나 바닥이 움직이면 유리 아래 그림도 바뀐다.
  kick() {
    this.asked = true;
    if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }
  }

  private hx() {
    const base = this.bar.small + (this.bar.wide - this.bar.small) * this.open;
    // 옷을 들면 알약이 넓어져 넣을 자리가 된다.
    return base + (Math.max(base, Math.min(150, this.bar.wide)) - base) * this.carry;
  }
  private down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    this.parts.dock.setPointerCapture(e.pointerId);
    this.dragging = true;
    this.moved = false;
    this.downX = e.clientX;
    this.downV = this.v;
    this.target = this.v;
    this.kick();
  };
  private move = (e: PointerEvent) => {
    if (!this.dragging) return;
    if (!this.moved && Math.abs(e.clientX - this.downX) < 6) return;
    this.moved = true;
    // 알약은 열리면서 넓어지므로, 손가락의 자리가 아니라 움직인 거리로 따라간다.
    this.target = clamp(this.downV + (e.clientX - this.downX) / 110, 0, 1);
    this.kick();
  };
  private up = (e: PointerEvent) => {
    if (!this.dragging) return;
    if (this.parts.dock.hasPointerCapture(e.pointerId))
      this.parts.dock.releasePointerCapture(e.pointerId);
    this.dragging = false;
    // 끌지 않고 눌렀으면 누른 쪽으로 간다.
    if (!this.moved && e.type === 'pointerup') {
      const rect = this.parts.root.getBoundingClientRect();
      this.target = e.clientX - rect.left < this.bar.x ? 0 : 1;
    }
    this.outside = this.target < 0.5 ? 0 : 1;
    this.events.end(this.target);
    this.kick();
  };

  private frame = (now: number) => {
    this.raf = 0;
    const dt = Math.min(0.032, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    const asked = this.asked;
    this.asked = false;
    let moving = this.dragging;
    const spring = (
      cur: number,
      vel: number,
      to: number,
      k: number,
      c: number,
    ): [number, number] => {
      if (this.reduced) return [to, 0];
      vel += (-k * (cur - to) - c * vel) * dt;
      return [cur + vel * dt, vel];
    };
    const drift = (cur: number, to: number, rate: number) =>
      this.reduced ? to : cur + (to - cur) * Math.min(1, dt * rate);

    // 렌즈: 손을 조금 늦게 따라오고, 도착하면 한 번 출렁인다.
    const goal = this.dragging && this.moved ? this.target : this.outside,
      [k, c] = this.dragging ? [700, 40] : [300, 19];
    [this.v, this.vel] = spring(this.v, this.vel, goal, k, c);
    if (this.dragging && this.moved) this.events.scrub(clamp(this.v, 0, 1));
    this.grow = drift(this.grow, this.dragging ? 1 : 0, 14);
    this.carry = drift(this.carry, this.carryGoal, 12);
    this.over = drift(this.over, this.overGoal, 12);
    [this.save, this.saveV] = spring(this.save, this.saveV, this.saveGoal, 210, 16);
    this.pulse = this.reduced ? 0 : this.pulse * Math.exp(-dt * 1.5);
    // 메뉴: 가로와 세로가 다른 빠르기로 자라 무른 덩어리처럼 늘어난다.
    const [tw, th] = this.menuOpen ? [MENU_W, this.menuH] : [44, 44],
      [kw, cw, kh, ch] = this.menuOpen ? [520, 30, 250, 20] : [640, 46, 780, 52];
    [this.mw, this.mwV] = spring(this.mw, this.mwV, tw, kw, cw);
    [this.mh, this.mhV] = spring(this.mh, this.mhV, th, kh, ch);
    if (
      Math.abs(this.v - goal) > 0.0008 ||
      Math.abs(this.vel) > 0.004 ||
      Math.abs(this.grow - (this.dragging ? 1 : 0)) > 0.01 ||
      Math.abs(this.carry - this.carryGoal) > 0.01 ||
      Math.abs(this.over - this.overGoal) > 0.01 ||
      Math.abs(this.save - this.saveGoal) > 0.002 ||
      Math.abs(this.saveV) > 0.01 ||
      this.pulse > 0.02 ||
      Math.abs(this.mw - tw) > 0.3 ||
      Math.abs(this.mh - th) > 0.3 ||
      Math.abs(this.mwV) > 4 ||
      Math.abs(this.mhV) > 4
    )
      moving = true;

    const bar = this.bar,
      hx = this.hx(),
      lifted = this.open * TRAY_H,
      top = bar.y - 30 - lifted,
      drops: Drop[] = [];
    // 알약. 옷장을 열면 위로 자라 서랍이 되고, 옷이 위에 오면 부풀고 물든다.
    drops.push({
      x: bar.x,
      y: (top + bar.y + 30) / 2 - this.over * 3,
      hx: hx + this.over * 4,
      hy: (bar.y + 30 - top) / 2 + this.over * 5,
      radius: 30 + this.over * 5,
      weight: 1,
      dye: this.over * 0.85,
      frost: 0.2 + 0.55 * this.open,
      group: 0,
    });
    // 렌즈: 빠르게 움직일수록 가는 방향으로 늘어난다.
    const speed = Math.min(0.26, Math.abs(this.vel) * 0.09),
      lhx = (hx / 2 - 5) * (1 + speed + this.grow * 0.04),
      lx = bar.x + (clamp(this.v, -0.03, 1.03) - 0.5) * hx;
    drops.push({
      x: lx,
      y: bar.y,
      hx: lhx,
      hy: (24 + this.grow * 2) / (1 + speed * 0.5),
      radius: 26,
      weight: 1 - this.carry,
      dye: 0,
      frost: 0,
      lens: true,
      group: 0,
    });
    // 저장 방울: 알약 안에서 옆으로 밀려 나와 목이 가늘어지다 떨어진다. 서랍이 열려 있으면 그 위로 솟는다.
    const s = clamp(this.save, 0, 1.2),
      sideX = bar.x + hx - 30 + s * 76,
      upX = bar.x + hx - 46,
      upY = top + 22 - s * 60,
      kx = sideX + (upX - sideX) * this.open,
      ky = bar.y + (upY - bar.y) * this.open;
    drops.push({
      x: kx,
      y: ky,
      hx: 34,
      hy: 22,
      radius: 22,
      weight: clamp(s * 1.5, 0, 1) * (1 - this.carry),
      dye: 0.5 + this.pulse * 0.5,
      frost: 0.25,
      group: 0,
    });
    // 메뉴 방울
    const open = clamp((this.mw - 44) / (MENU_W - 44), 0, 1);
    drops.push({
      x: 12 + this.mw / 2,
      y: this.top + 10 + this.mh / 2,
      hx: this.mw / 2,
      hy: this.mh / 2,
      radius: 15 + 13 * open,
      weight: 1,
      dye: 0,
      frost: 0.22 + 0.68 * open,
      group: 1,
    });
    if ((asked || moving) && this.liquid.ok) {
      this.liquid.draw(drops, this.events.paint);
      if (!this.liquid.ok) this.parts.root.classList.add('no-gl');
    }

    const { root, dock, keep, panel, tabs } = this.parts;
    root.style.setProperty('--v', clamp(this.v, 0, 1).toFixed(3));
    root.style.setProperty('--carry', this.carry.toFixed(3));
    root.style.setProperty('--lift', lifted.toFixed(1) + 'px');
    dock.style.left = (bar.x - hx).toFixed(1) + 'px';
    dock.style.width = (hx * 2).toFixed(1) + 'px';
    const shown = clamp((s - 0.55) * 2.6, 0, 1) * (1 - this.carry);
    keep.style.transform = `translate3d(${(kx - 34).toFixed(1)}px,${(ky - 22).toFixed(1)}px,0)`;
    keep.style.opacity = shown.toFixed(3);
    keep.style.pointerEvents = shown > 0.7 ? 'auto' : 'none';
    // 서랍의 자리 이름들은 서랍이 충분히 열렸을 때만 드러난다.
    const names = clamp((this.open - 0.6) * 2.5, 0, 1);
    tabs.style.left = (bar.x - bar.wide + 8).toFixed(1) + 'px';
    tabs.style.width = (bar.wide * 2 - 16).toFixed(1) + 'px';
    tabs.style.top = (top + 6).toFixed(1) + 'px';
    tabs.style.opacity = names.toFixed(3);
    tabs.style.visibility = names < 0.03 ? 'hidden' : 'visible';
    tabs.style.pointerEvents = names > 0.7 ? 'auto' : 'none';
    panel.style.width = this.mw.toFixed(1) + 'px';
    panel.style.height = this.mh.toFixed(1) + 'px';
    if (moving) this.kick();
  };
}
