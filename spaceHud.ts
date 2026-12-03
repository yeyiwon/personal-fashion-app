import { finishes, finishOf } from './glassMaterial';
import { fissionPose } from './homeCommands';
// 유리 조작부의 움직임. 아래의 작은 알약, 그 안의 두꺼운 유리(렌즈), 알약에서 떨어져 나오는 저장 방울, 왼쪽 위 메뉴 방울.
// 알약은 옷장을 열면 넓고 높은 서랍으로 자란다. 모두 한 셰이더가 그리는 덩어리라 서로 이어지고 끊어지며,
// 글자와 버튼은 그 위에 놓인 DOM이다.
import { Liquid, type Drop, type Rect } from './spaceLiquid';
import { design, styled } from './design/runtime';

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

const MENU_W = 375;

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
  private menuRight = 12;
  private controlsSpan = 110;
  private menuWidth = MENU_W;
  private bar = { x: 195, y: 800, small: 104, wide: 181 };
  private open = 0;
  // 렌즈
  private v = 0;
  private vel = 0;
  private outside = 0;
  private target = 0;
  private pressing = 0;
  private dragging = false;
  private moved = false;
  private pointer: number | null = null;
  private lastMove = {y:0,t:0};
  private swipeSpeed = 0;
  private cellPositions: {x:number;y:number}[] = [];
  private downX = 0;
  private downY = 0;
  private downV = 0;
  // 옷을 들고 있을 때 막대는 옷장으로 넣는 자리가 된다.
  private carry = 0;
  private carryGoal = 0;
  private over = 0;
  private overGoal = 0;
  // 저장 방울
  private save = 0;
  private saveV = 0;
  private saveGoal = 0;
  private saveReady = false;
  private pulse = 0;
  // 메뉴
  private mw = 92;
  private links: HTMLElement[];
  private mh = 44;
  private mwV = 0;
  private mhV = 0;
  private menuOpen = false;
  private menuH = 330;

  private sample: { track: string; value: number } | null = null;
  seek(track: string, value: number) {
    this.sample = { track, value };
    this.kick();
  }
  releaseSample() {
    this.sample = null;
    this.kick();
  }
  private raf = 0;
  private last = 0;
  private asked = false;
  private observer: ResizeObserver;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private parts: HudParts,
    private events: HudEvents,
  ) {
    this.links = Array.from(
      parts.panel.querySelectorAll<HTMLElement>('.command-field a'),
    );
    this.liquid = new Liquid(parts.canvas);
    parts.root.dataset.renderer = this.liquid.renderer;
    if (!this.liquid.ok) parts.root.classList.add('no-gl');
    const dock = parts.dock;
    dock.addEventListener('pointerdown', this.down);
    dock.addEventListener('pointermove', this.move);
    dock.addEventListener('pointerup', this.up);
    dock.addEventListener('pointercancel', this.up);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(parts.root);
    const nav = parts.root.parentElement?.querySelector('.studio-dock');
    if (nav) this.observer.observe(nav);
    this.resize();
  }
  destroy() {
    cancelAnimationFrame(this.raf);
    this.liquid.destroy();
    this.observer.disconnect();
    const dock = this.parts.dock;
    dock.removeEventListener('pointerdown', this.down);
    dock.removeEventListener('pointermove', this.move);
    dock.removeEventListener('pointerup', this.up);
    dock.removeEventListener('pointercancel', this.up);
  }

  resize() {
    const root = this.parts.root,
      style = getComputedStyle(root),
      bottom = Number.parseFloat(style.paddingBottom) || 0;
    this.W = root.clientWidth;
    this.H = root.clientHeight;
    if (!this.W || !this.H) return;
    this.top = Number.parseFloat(style.paddingTop) || 0;
    const left = Number.parseFloat(style.paddingLeft) || 0;
    const right = Number.parseFloat(style.paddingRight) || 0;
    this.menuRight = 12 + right + (root.hasAttribute('data-agent-home') ? 44 : 0);
    this.menuWidth = Math.min(MENU_W, this.W - this.menuRight - left - 12);
    this.bar.wide =
      Math.min(
        this.W - 2 * design.drawerWidth - 2 * Math.max(left, right),
        440,
      ) / 2;
    const rail = root.parentElement?.querySelector('.studio-dock')?.getBoundingClientRect();
    const railTop = rail?.height ? rail.top - root.getBoundingClientRect().top : this.H - bottom - 62;
    this.bar.small = Math.min(design.handleWidth / 2, this.W * .17);
    this.controlsSpan = Math.min((rail?.width ?? 300) * .36, this.W / 2 - 53);
    this.bar.x = this.W / 2;
    this.bar.y = railTop - design.controlGap - 22;
    root.style.setProperty('--shuffle-x', (this.bar.x - this.controlsSpan + design.shuffleX) + 'px');
    root.style.setProperty('--drawer-foot', (this.H - this.bar.y - 22) + 'px');
    root.style.setProperty('--drawer-half', this.bar.small + 'px');
    this.liquid.resize(this.W, this.H);
    this.parts.dock.style.top = (this.bar.y - 24).toFixed(1) + 'px';
    this.events.tray({
      x0: this.bar.x - this.bar.wide,
      x1: this.bar.x + this.bar.wide,
      top: this.bar.y - 24,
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
  setCarry(on: boolean, overBar: boolean, cloth?: string) {
    if (cloth) this.liquid.setCloth(cloth);
    this.carryGoal = on ? 1 : 0;
    this.overGoal = on && overBar ? 1 : 0;
    this.kick();
  }
  // 저장할 것이 생기면 방울이 막대에서 떨어져 나오고, 저장하면 한 번 물들었다 돌아간다.
  setSave(on: boolean, done: boolean) {
    this.saveGoal = on || done ? 1 : 0;
    if (!this.saveReady) {
      this.save = this.saveGoal;
      this.saveReady = true;
    }
    if (done) this.pulse = 1;
    this.kick();
  }
  setMenu(open: boolean, height: number) {
    this.links = Array.from(this.parts.panel.querySelectorAll<HTMLElement>('.command-field a'));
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
    return (
      base + (Math.max(base, Math.min(150, this.bar.wide)) - base) * this.carry
    );
  }
  private down = (e: PointerEvent) => {
    if (!e.isPrimary || e.button !== 0 || this.pointer !== null) return;
    e.preventDefault();
    this.pointer = e.pointerId;
    this.lastMove = { y: e.clientY, t: e.timeStamp };
    this.parts.dock.setPointerCapture(e.pointerId);
    this.dragging = true;
    this.moved = false;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.downV = this.v;
    this.target = this.v;
    this.kick();
  };
  private move = (e: PointerEvent) => {
    if (!this.dragging || e.pointerId!==this.pointer) return;
    const dx = e.clientX - this.downX,
      dy = this.downY - e.clientY;
    const delta = Math.abs(dy) > Math.abs(dx) ? dy : dx;
    this.swipeSpeed=clamp((this.lastMove.y-e.clientY)/Math.max(8,e.timeStamp-this.lastMove.t),-2.5,2.5);
    this.lastMove={y:e.clientY,t:e.timeStamp};
    if (!this.moved && Math.abs(delta) < 6) return;
    this.moved = true;
    // 알약은 열리면서 넓어지므로, 손가락의 자리가 아니라 움직인 거리로 따라간다.
    this.target = clamp(this.downV + delta / 110, 0, 1);
    this.kick();
  };
  private up = (e: PointerEvent) => {
    if (!this.dragging || e.pointerId!==this.pointer) return;
    if (this.parts.dock.hasPointerCapture(e.pointerId)) this.parts.dock.releasePointerCapture(e.pointerId);
    this.pointer = null;
    this.dragging = false;
    if (e.type === 'pointercancel') this.target = Math.round(this.downV);
    else if (!this.moved) this.target = this.downV < 0.5 ? 1 : 0;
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
      const stiffness = (k * design.stiffness) / 190,
        loss = (c * design.damping) / 22;
      const damping =
        loss * design.overshoot +
        2 * Math.sqrt(stiffness * design.mass) * (1 - design.overshoot);
      const steps = styled ? Math.ceil(dt * 120) : 1,
        h = dt / steps;
      for (let i = 0; i < steps; i++) {
        vel += ((-stiffness * (cur - to) - damping * vel) * h) / design.mass;
        cur += vel * h;
      }
      return [cur, vel];
    };
    const drift = (cur: number, to: number, rate: number) =>
      this.reduced ? to : cur + (to - cur) * Math.min(1, dt * rate);

    // 렌즈: 손을 조금 늦게 따라오고, 도착하면 한 번 출렁인다.
    const goal = this.dragging && this.moved ? this.target : this.outside,
      [k, c] = this.dragging ? [700, 40] : [300, 19];
    [this.v, this.vel] = spring(this.v, this.vel, goal, k, c);
    if (this.dragging && this.moved) this.events.scrub(clamp(this.v, 0, 1));
    this.carry = drift(this.carry, this.carryGoal, 12);
    this.over = drift(this.over, this.overGoal, 12);
    [this.save, this.saveV] = spring(
      this.save,
      this.saveV,
      this.saveGoal,
      210 * design.splitSpeed,
      16 * Math.sqrt(design.splitSpeed),
    );
    this.pulse = this.reduced ? 0 : this.pulse * Math.exp(-dt * 1.5);
    // 메뉴: 가로와 세로가 다른 빠르기로 자라 무른 덩어리처럼 늘어난다.
    const [tw, th] = this.menuOpen
        ? [this.menuWidth, Math.min(this.menuH, this.H - this.top - 64)]
        : [92, 44],
      [kw, cw, kh, ch] = this.menuOpen ? [68, 15, 100, 20] : [108, 20, 145, 25];
    [this.mw, this.mwV] = spring(this.mw, this.mwV, tw, kw, cw);
    [this.mh, this.mhV] = spring(this.mh, this.mhV, th, kh, ch);
    if (this.sample?.track === 'menu') {
      const v = this.sample.value;
      this.mw = 92 + (this.menuWidth - 92) * v;
      this.mh = 44 + (this.menuH - 44) * v;
      this.mwV = this.mhV = 0;
    }
    if (this.sample?.track === 'save') {
      this.save = this.sample.value;
      this.saveV = 0;
    }
    if (
      Math.abs(this.v - goal) > 0.0008 ||
      Math.abs(this.vel) > 0.004 ||
      Math.abs(this.carry - this.carryGoal) > 0.01 ||
      Math.abs(this.over - this.overGoal) > 0.01 ||
      (this.sample?.track !== 'save' &&
        Math.abs(this.save - this.saveGoal) > 0.002) ||
      Math.abs(this.saveV) > 0.01 ||
      this.pulse > 0.02 ||
      (this.sample?.track !== 'menu' && Math.abs(this.mw - tw) > 0.3) ||
      (this.sample?.track !== 'menu' && Math.abs(this.mh - th) > 0.3) ||
      Math.abs(this.mwV) > 4 ||
      Math.abs(this.mhV) > 4
    )
      moving = true;

    this.pressing = drift(this.pressing, this.dragging ? 1 : 0, 18);
    if (Math.abs(this.pressing - (this.dragging ? 1 : 0)) > 0.01) moving = true;
    const bar = this.bar,
      hx = this.hx(),
      lifted = this.open * design.drawerHeight,
      top = bar.y - 24 - lifted,
      drops: Drop[] = [];
    const centerX = bar.x + design.handleX * (1 - this.open);
    const material = finishes[finishOf(design, 'dock')];
    this.swipeSpeed*=Math.exp(-dt*8);
    const stretch=this.reduced?0:Math.abs(this.swipeSpeed)*2.5;
    const handle: Drop = { x: centerX, y: bar.y, hx: bar.small + this.over * 8,
      hy: 16 + this.over * 3, radius: 17, weight: 1, dye: this.over * .7,
      clearRim: material.clearRim, frost: material.diffusion * .55, group: 0 };
    const inlineDrawer = this.parts.root.hasAttribute('data-agent-home');
    drops.push({ ...handle, hx: handle.hx + stretch, hy: handle.hy - stretch * .25,
      weight: inlineDrawer ? Math.max(this.open, this.carry) : 1 });
    // The drawer grows upwards from the handle. Its lower edge never reaches the rail.
    if (lifted > .15) {
      const bottom = bar.y - 3;
      const edge = bar.y - 16 - lifted - this.open * 8;
      drops.push({ ...handle, x: centerX, y: (edge + bottom) / 2,
        hx, hy: (bottom - edge) / 2, radius: design.curve, frost: material.diffusion, group: 0 });
    }
    const s = clamp(this.save, 0, 1);
    const kx = bar.x + this.controlsSpan + design.saveX - (1 - s) * design.split;
    const ky = bar.y;
    // A fingertip rests on each satellite. Optical size stays smaller than its touch target.
    const radius = inlineDrawer ? 21 : 17;
    drops.push({...handle,x:bar.x-this.controlsSpan+design.shuffleX,y:ky,hx:radius,hy:radius,radius,weight:1-this.open,group:2});
    drops.push({ ...handle, x: kx, y: ky, hx: radius, hy: radius, radius,
      weight: s * (1 - this.carry), frost: .30, dye: this.pulse * .6, group: 2 });
    // 메뉴 방울
    const open = clamp((this.mw - 92) / (this.menuWidth - 92), 0, 1);
    this.parts.root.style.setProperty('--scene-blur', (open * design.menuBlur).toFixed(2) + 'px');
    this.parts.root.style.setProperty('--scene-light', (1 + open * design.menuLight / 100).toFixed(3));
    const keyX = this.W - this.menuRight - 22,
      keyY = this.top + design.logoY + 22;
    const glassDrop = (x: number, y: number, r: number, w = 1): Drop => ({
      x: keyX + x,
      y: keyY + y,
      hx: r,
      hy: r,
      radius: r,
      weight: w,
      dye: 0,
      frost: finishes[finishOf(design, 'menu')].diffusion,
      clearRim: finishes[finishOf(design, 'menu')].clearRim,
      group: 1,
    });
    if (this.parts.root.hasAttribute('data-empty')) drops.length = 0;
    drops.push(glassDrop(0, 0, 21.5, inlineDrawer ? open : 1));
    const poses = fissionPose(open, design, this.W);
    poses.slice(0, this.links.length).forEach((p, i) => {
      const origin = poses[p.parent] ?? { x: 0, y: 0, radius: 21.5, growth: 1 };
      const dx = p.x - origin.x,
        dy = p.y - origin.y,
        len = Math.hypot(dx, dy);
      const neck =
        (1 - clamp((p.phase - 0.3) / 0.4, 0, 1)) * Math.min(1, p.phase * 5);
      if (neck > 0.015 && len > 2) {
        const r = neck * (3 + design.join * 0.29);
        const bridge = glassDrop((origin.x + p.x) / 2, (origin.y + p.y) / 2, r);
        bridge.hx = len * 0.49;
        bridge.angle = Math.atan2(dy, dx);
        drops.push(bridge);
      }
      const cell=glassDrop(p.x,p.y,p.radius,p.growth);
      const previous=this.cellPositions[i]??{x:p.x,y:p.y};
      const vx=p.x-previous.x,vy=p.y-previous.y;
      const deform=this.reduced?0:Math.min(.24,Math.hypot(vx,vy)/Math.max(.008,dt)/1800);
      cell.angle=Math.atan2(vy,vx);
      cell.hx*=1+deform;
      cell.hy/=1+deform;
      this.cellPositions[i]={x:p.x,y:p.y};
      drops.push(cell);
      const link = this.links[i];
      if (link) {
        link.style.setProperty('--cmd-x', p.x.toFixed(2) + 'px');
        link.style.setProperty('--cmd-y', p.y.toFixed(2) + 'px');
        link.style.setProperty('--cmd-size', (2 * p.radius).toFixed(2) + 'px');
        link.style.setProperty('--caption-alpha',String(clamp((p.phase-.73-design.delay/4000-i*design.stagger/16000)*6,0,1)));
        link.style.opacity = String(
          clamp(
            (p.phase -
              0.29 -
              design.delay / 2500 -
              (i * design.stagger) / 9000) *
              2.9,
            0,
            1,
          ),
        );
        link.style.pointerEvents =
          this.menuOpen && p.phase > 0.66 ? 'auto' : 'none';
      }
    });
    const visibleGlass=!inlineDrawer || this.open>.01 || this.carry>.01 || open>.01;
    if ((asked || moving) && this.liquid.ok && visibleGlass) {
      this.liquid.draw(drops, this.events.paint, design.join);
      if (!this.liquid.ok) this.parts.root.classList.add('no-gl');
    }

    const { root, dock, keep, panel, tabs } = this.parts;
    root.style.setProperty('--carry', this.carry.toFixed(3));
    root.style.setProperty('--lift', lifted.toFixed(1) + 'px');
    const hitWidth = Math.min(design.handleWidth, bar.small * 2);
    dock.style.left = (centerX - hitWidth / 2).toFixed(1) + 'px';
    dock.style.width = hitWidth.toFixed(1) + 'px';
    const shown = clamp((s - 0.55) * 2.6, 0, 1) * (1 - this.carry);
    keep.style.transform = `translate3d(${(kx - 22).toFixed(1)}px,${(ky - 22).toFixed(1)}px,0)`;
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
