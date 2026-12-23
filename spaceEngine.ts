import {flatLay} from './ui/flatLay';
import { composeLayout, silhouette, type Pose, type Silhouette } from './outfitLayout';
import { design, styled } from './design/runtime';
// 코디 공간의 움직임. 화면 가운데에는 늘 오늘의 코디가 같은 크기로 놓이고, 옷장은 아래 유리 서랍 안에 있다.
// 옷은 처음부터 끝까지 같은 DOM 요소 하나이며, 입고 벗는 것은 그 요소가 코디와 서랍 사이를 오가는 일이다.

export type Slot = 'outer' | 'top' | 'bottom' | 'shoes' | 'bag' | 'etc';
export type Mode = 'near' | 'closet';
export interface SpaceItem {
  id: string;
  category: string;
  color: string;
}
export interface SpaceEvents {
  manualWear?: (id:string)=>void;
  inspect?: (id: string) => boolean;
  worn: (ids: string[]) => void;
  mode: (mode: Mode) => void;
  hold: (id: string | null) => void;
  // 서랍이 열려 있을 때 보고 있는 자리
  focus: (slot: Slot | null) => void;
  // 서랍이 열린 정도(0~1)
  view: (v: number) => void;
  // 손에 든 옷이 코디 위에 있는지(들고 있지 않으면 null), 그리고 아래 유리 위에 와 있는지
  over: (inside: boolean | null, shelf: boolean) => void;
  // 한 프레임을 그릴 때마다. 유리 아래 그림을 다시 읽으라는 신호
  tick: () => void;
}

const slotOf: Record<string, Slot> = {
  아우터: 'outer',
  상의: 'top',
  원피스: 'top',
  하의: 'bottom',
  신발: 'shoes',
  가방: 'bag',
  기타: 'etc',
};
export const slotName: Record<Slot, string> = {
  outer: '겉옷',
  top: '상의',
  bottom: '하의',
  shoes: '신발',
  bag: '가방',
  etc: '액세서리',
};
export const slotOrder: Slot[] = ['outer', 'top', 'bottom', 'shoes', 'bag', 'etc'];
const depth: Record<Slot, number> = {
  outer: 1,
  bottom: 2,
  top: 3,
  shoes: 4,
  bag: 5,
  etc: 5,
};
// 입었을 때의 크기(평면 단위 = 가까이 볼 때의 CSS px)
const boxes: Record<Slot | 'dress', [number, number]> = {
  outer: [264, 270],
  top: [226, 214],
  dress: [226, 452],
  bottom: [180, 252],
  shoes: [136, 76],
  bag: [112, 128],
  etc: [76, 76],
};
const FIGURE_TOP = -400,
  FIGURE_BOTTOM = 292,
  // 화면 아래쪽에 조작부가 놓이는 띠의 높이
  BAND = 130;
// 서랍: 열리는 높이, 자리 이름 줄, 옷 한 칸의 너비
const TRAY_TABS = 44,
  CELL = 90;

interface Body {
  id: string;
  slot: Slot;
  dress: boolean;
  color: string;
  el: HTMLElement;
  shape?: Silhouette;
  category: string;
  aspect: number;
  w: number;
  h: number;
  worn: boolean;
  x: number;
  y: number;
  s: number;
  r: number;
  vx: number;
  vy: number;
  vs: number;
  vr: number;
  alpha: number;
  shownAlpha: number;
  shown: string;
  img?: HTMLImageElement | null;
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

function lab(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const v = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const f = (v: number) =>
    v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
  const x = f((r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047),
    y = f(r * 0.2126729 + g * 0.7151522 + b * 0.072175),
    z = f((r * 0.0193339 + g * 0.119192 + b * 0.9503041) / 1.08883);
  const a = 500 * (x - y),
    blue = 200 * (y - z);
  return {
    light: 116 * y - 16,
    chroma: Math.hypot(a, blue),
    hue: Math.atan2(blue, a),
  };
}
// 톤온톤 점수: 색상이 가깝거나 무채색이고, 밝기 차가 적당히 나는 조합을 높게 본다(lookEngine의 기본 식과 같다).
function toneScore(candidate: string, base: string) {
  const c = lab(candidate),
    b = lab(base),
    hue =
      Math.abs(Math.atan2(Math.sin(c.hue - b.hue), Math.cos(c.hue - b.hue))) /
      Math.PI;
  return (
    100 -
    hue * Math.min(c.chroma, b.chroma) * 2.2 -
    Math.abs(c.chroma - b.chroma) * 0.7 -
    Math.abs(Math.abs(c.light - b.light) - 25) * 0.22
  );
}

export class Space {
  private bodies: Body[] = [];
  private byId = new Map<string, Body>();
  private floorCtx: CanvasRenderingContext2D | null;
  private W = 390;
  private H = 844;
  private yc = 357;
  private dpr = 1;
  private nearS = 1;
  private cam = { x: 0, y: -54, s: 1, vy: 0, vs: 0 };
  private painted = '';
  // 서랍
  private open = 0;
  private openV = 0;
  private openGoal = 0;
  private scrubbing = false;
  private category: Slot = 'top';
  private scroll = 0;
  private scrollV = 0;
  private bar = { x0: 14, x1: 376, top: 770 };
  private shownView = -1;
  private mode: Mode = 'near';

  private held: Body | null = null;
  private grab = { x: 0, y: 0 };
  private hover: boolean | null = null;
  private hoverShelf = false;
  private tension = 0;
  private pointers = new Map<number, { x: number; y: number }>();
  private press: {
    id: number;
    x: number;
    y: number;
    gid: string | null;
    kind: 'pending' | 'drag' | 'scroll' | 'none';
    inTray: boolean;
    scroll: number;
    lastX: number;
    lastT: number;
  } | null = null;
  private raf = 0;
  private last = 0;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private timers: number[] = [];
  private observer: ResizeObserver;


  constructor(
    private root: HTMLElement,
    private canvas: HTMLCanvasElement,
    private events: SpaceEvents,
  ) {
    this.floorCtx = canvas.getContext('2d');
    root.addEventListener('pointerdown', this.down);
    root.addEventListener('pointermove', this.move);
    root.addEventListener('pointerup', this.up);
    root.addEventListener('pointercancel', this.up);
    root.addEventListener('wheel', this.wheel, { passive: false });
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(root);
    void document.fonts?.ready.then(() => {
      this.painted = '';
      this.kick();
    });
    this.resize();
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.timers.forEach((t) => window.clearTimeout(t));
    this.observer.disconnect();
    this.root.removeEventListener('pointerdown', this.down);
    this.root.removeEventListener('pointermove', this.move);
    this.root.removeEventListener('pointerup', this.up);
    this.root.removeEventListener('pointercancel', this.up);
    this.root.removeEventListener('wheel', this.wheel);
  }

  // ---- 구성 ----
  setItems(items: SpaceItem[], els: Map<string, HTMLElement>, wornIds: string[], keepSelection = false) {
    const previous = this.byId;
    this.bodies = [];
    this.byId = new Map();
    for (const item of items) {
      const el = els.get(item.id),
        slot = slotOf[item.category];
      if (!el || !slot) continue;
      const old = previous.get(item.id);
      const body: Body = old
        ? { ...old, el, slot, category:item.category, dress:item.category==='원피스', color:item.color }
        : {
            id: item.id,
            slot,
            dress: item.category === '원피스',
            color: item.color,
            el,
            category: item.category,
            aspect: 0.8,
            w: 1,
            h: 1,
            worn: false,
            x: 0,
            y: 0,
            s: 0.3,
            r: 0,
            vx: 0,
            vy: 0,
            vs: 0,
            vr: 0,
            alpha: 0,
            shownAlpha: -1,
            shown: '',
          };
      const photo = el.querySelector('img');
      if (photo?.naturalWidth && photo.naturalHeight) {
        body.shape = silhouette(photo);
        body.aspect = photo.naturalWidth / photo.naturalHeight;
      }
      this.size(body);
      this.bodies.push(body);
      this.byId.set(body.id, body);
    }
    for (const body of this.bodies) {
      if (!previous.has(body.id)) {
        const a = this.rest(body);
        body.x = a.x;
        body.y = a.y;
      }
      body.worn = false;
    }
    // 저장된 코디를 자리 규칙에 맞춰 다시 입힌다(같은 자리에 둘이 오면 뒤의 것이 남는다).
    for (const id of wornIds) {
      const body = this.byId.get(id);
      if (body) {
        if (keepSelection) body.worn = true;
        else this.place(body);
      }
    }
    for (const body of this.bodies) this.mark(body);
    if (this.reduced) for (const body of this.bodies) this.snap(body);
    this.emitWorn();
    this.kick();
  }

  setAspect(id: string, aspect: number) {
    const body = this.byId.get(id);
    if (!body || !Number.isFinite(aspect) || aspect <= 0) return;
    body.aspect = aspect;
    const img = body.el.querySelector('img');
    if (img?.naturalWidth) body.shape = silhouette(img);
    this.size(body);
    this.reflow();
    this.kick();
  }

  // 아래 유리 막대가 놓인 자리. 서랍은 그 위로 열린다(화면 좌표).
  setTray(bar: { x0: number; x1: number; top: number }) {
    this.bar = bar;
    this.kick();
  }

  private size(body: Body) {
    const [bw, bh] = boxes[body.dress ? 'dress' : body.slot];
    if (body.aspect > bw / bh) {
      body.w = bw;
      body.h = bw / body.aspect;
    } else {
      body.h = bh;
      body.w = bh * body.aspect;
    }
    body.el.style.width = body.w.toFixed(1) + 'px';
    body.el.style.height = body.h.toFixed(1) + 'px';
  }

  // ---- 자리 ----
  private trayTop() {
    return this.bar.top - this.open * design.drawerHeight;
  }
  // 지금 서랍에 보이는 줄
  private filter: Set<string> | null = null;
  setFilter(ids: Set<string> | null) {
    this.filter = ids;
    this.scroll = this.scrollV = 0;
    this.kick();
  }
  private row() {
    return this.bodies.filter((b) => b.slot === this.category && !b.worn && (!this.filter || this.filter.has(b.id)));
  }
  private maxScroll() {
    return Math.max(
      0,
      this.row().length * CELL + 28 - (this.bar.x1 - this.bar.x0),
    );
  }
  private poses: Record<string,Pose> = {};
  private lookBounds: {width:number; height:number} | null = null;
  private reflow() {
    const worn = this.bodies.filter(b=>b.worn);
    const bounds = this.lookBounds;
    const floor = bounds && this.root.hasAttribute('data-agent-home') && !this.root.hasAttribute('data-palette-sheet')
      ? flatLay(worn,bounds.width,bounds.height) : undefined;
    this.poses = floor ?? composeLayout(worn, this.lookBounds?.width ?? 390, this.lookBounds?.height ?? 572, design.spread, {}, this.lookBounds ? 'home' : 'studio');
  }
  private wornAt(body: Body) {
    const p = this.poses[body.id];
    if (!p) return {x:0,y:0,s:1,r:0};
    return {x:p.x-(this.lookBounds ? this.lookBounds.width/2 : 195), y:p.y-(this.lookBounds ? this.lookBounds.height/2 : 305), s:p.width/body.w, r:!this.lookBounds && body.slot==='outer' ? design.tilt : p.angle};
  }
  // 옷이 가 있어야 할 곳. 입은 옷은 코디의 제자리, 나머지는 서랍 안(열린 줄이 아니면 서랍 속에 숨는다).
  private rest(body: Body) {
    if (body.worn) {
      const a = { ...this.wornAt(body), alpha: 1 };
      // 줄이 당겨지는 동안 코디 전체가 줄에 이끌려 살짝 내려앉는다.
      a.y += this.tension * 18;
      a.s -= this.tension * 0.04;
      return a;
    }
    const { x0, x1, top } = this.bar,
      index = body.slot === this.category ? this.row().indexOf(body) : -1,
      fit = Math.min(72 / body.w, 68 / body.h);
    if (index < 0 || this.open < 0.55) {
      // 서랍 속: 막대 가운데로 작게 모여 보이지 않는다.
      return {
        x: this.wx((x0 + x1) / 2),
        y: this.wy(top + 30),
        s: (fit * 0.5) / this.cam.s,
        r: 0,
        alpha: 0,
      };
    }
    const sx = x0 + 14 + CELL * (index + 0.5) - this.scroll,
      sy = this.trayTop() + TRAY_TABS + (design.drawerHeight - TRAY_TABS) / 2 + 2,
      // 서랍 양 끝에서는 옅어지며 사라진다.
      edge = Math.min(sx - x0 - 6, x1 - 6 - sx) / 30;
    return {
      x: this.wx(sx),
      y: this.wy(sy),
      s: fit / this.cam.s,
      r: 0,
      alpha: clamp(edge, 0, 1) * clamp((this.open - 0.72) * 4.5, 0, 1),
    };
  }
  private snap(body: Body) {
    const a = this.rest(body);
    body.x = a.x;
    body.y = a.y;
    body.s = a.s;
    body.r = a.r;
    body.alpha = a.alpha;
    body.vx = body.vy = body.vs = body.vr = 0;
  }
  private layer(slot: Slot) {
    if (this.root.hasAttribute('data-agent-home')) {
      if (slot === 'top') return depth.bottom;
      if (slot === 'bottom') return depth.top;
    }
    return depth[slot];
  }
  private mark(body: Body) {
    body.el.dataset.worn = body.worn ? '1' : '0';
    // 손에 든 옷이 맨 위, 서랍의 옷은 유리 위, 입은 옷은 유리 아래.
    body.el.style.zIndex = String(
      body === this.held ? 22 : body.worn ? this.layer(body.slot) : 15,
    );
  }

  // ---- 입기와 벗기 ----
  private wornIn(slot: Slot) {
    return this.bodies.find((b) => b.worn && b.slot === slot);
  }
  private place(body: Body) {
    const same = this.wornIn(body.slot);
    if (same && same !== body) same.worn = false;
    // 원피스는 상의와 하의 자리를 함께 쓴다.
    if (body.dress) {
      const bottom = this.wornIn('bottom');
      if (bottom) bottom.worn = false;
    } else if (body.slot === 'bottom') {
      const top = this.wornIn('top');
      if (top?.dress) top.worn = false;
    }
    body.worn = true;
  }
  wear(id: string, manual = true) {
    const body = this.byId.get(id);
    if (!body) return;
    if (manual && !body.worn) this.events.manualWear?.(id);
    this.place(body);
    this.afterChange();
  }
  unwear(id: string) {
    const body = this.byId.get(id);
    if (!body?.worn) return;
    body.worn = false;
    this.afterChange();
  }
  isWorn(id: string) {
    return !!this.byId.get(id)?.worn;
  }
  private afterChange() {
    this.scroll = clamp(this.scroll, 0, this.maxScroll());
    for (const body of this.bodies) {
      this.mark(body);
      if (this.reduced && body !== this.held) this.snap(body);
    }
    this.refreshPicks();
    this.emitWorn();
    this.kick();
  }
  private emitWorn() {
    this.reflow();
    this.events.worn(
      slotOrder.flatMap(slot => this.bodies.filter(body => body.slot === slot && body.worn).map(body => body.id)),
    );
  }
  shuffle() {
    const fresh = (slot: Slot) => {
        const options = this.bodies.filter((b) => b.slot === slot && !b.worn);
        return options.length
          ? options[Math.floor(Math.random() * options.length)]
          : undefined;
      },
      plan: Body[] = [],
      outer = fresh('outer'),
      top = fresh('top') ?? this.wornIn('top'),
      shoes = fresh('shoes');
    if (outer) plan.push(outer);
    if (top && !top.worn) plan.push(top);
    // 원피스가 아니면 하의가 꼭 있어야 한다.
    if (!top?.dress) {
      const bottom = fresh('bottom');
      if (bottom) plan.push(bottom);
    }
    if (shoes) plan.push(shoes);
    plan.forEach((pick, step) =>
      this.timers.push(
        window.setTimeout(
          () => {
            this.wear(pick.id,false);
            // 새로 온 옷은 살짝 돌며 내려앉는다.
            pick.vr += (step % 2 ? 1 : -1) * (70 + Math.random() * 50);
          },
          this.reduced ? 0 : step * 90,
        ),
      ),
    );
  }
  // 줄이 당겨진 정도(0~1). 코디가 함께 이끌린다.
  tense(amount: number) {
    this.tension = clamp(amount, 0, 1);
    this.kick();
  }
  // 저장하면 입은 옷들이 위에서부터 차례로 한 번 눌린다.
  stamp() {
    if (this.reduced) return;
    slotOrder
      .flatMap((slot) => this.wornIn(slot) ?? [])
      .forEach((body, i) =>
        this.timers.push(
          window.setTimeout(() => {
            body.vs -= 0.75;
            this.kick();
          }, i * 45),
        ),
      );
  }

  // ---- 서랍 ----
  private setMode(mode: Mode) {
    if (mode !== this.mode) {
      this.mode = mode;
      this.events.mode(mode);
    }
    this.events.focus(mode === 'closet' ? this.category : null);
    this.refreshPicks();
  }
  toNear() {
    this.scrubbing = false;
    this.openGoal = 0;
    this.setMode('near');
    this.kick();
  }
  toCloset(slot: Slot | null = null) {
    this.scrubbing = false;
    this.openGoal = 1;
    if (slot) this.pick(slot);
    else if (!this.bodies.some((b) => b.slot === this.category))
      this.pick(slotOrder.find((s) => this.bodies.some((b) => b.slot === s)) ?? 'top');
    this.setMode('closet');
    this.kick();
  }
  // 서랍에서 볼 자리를 바꾼다.
  setCategory(slot: Slot) {
    this.pick(slot);
    this.setMode(this.mode);
    this.kick();
  }
  private pick(slot: Slot) {
    if (slot !== this.category) {
      this.category = slot;
      this.scroll = this.scrollV = 0;
    }
  }
  // 아래 유리의 렌즈로 서랍을 여닫는다. 놓을 때까지 서랍은 손을 그대로 따른다.
  scrub(v: number) {
    this.scrubbing = true;
    this.open = this.openGoal = clamp(v, 0, 1);
    this.openV = 0;
    const mode: Mode = this.open < 0.5 ? 'near' : 'closet';
    if (mode !== this.mode) this.setMode(mode);
    this.kick();
  }
  viewProgress(){return this.open;}
  scrubEnd(v: number) {
    if (v < 0.5) this.toNear();
    else this.toCloset();
  }
  // 열린 줄에서 지금 코디와 색이 잘 맞는 후보 셋에 점을 찍는다.
  private refreshPicks() {
    const picks = new Set<Body>();
    if (this.mode === 'closet') {
      const others = this.bodies.filter(
        (b) => b.worn && b.slot !== this.category,
      );
      if (others.length)
        this.row()
          .map((body) => ({
            body,
            score:
              others.reduce((sum, o) => sum + toneScore(body.color, o.color), 0) /
              others.length,
          }))
          .sort((a, b) => b.score - a.score)
          .slice(0, 3)
          .forEach(({ body }) => picks.add(body));
    }
    for (const body of this.bodies) {
      if (picks.has(body)) body.el.dataset.pick = '1';
      else delete body.el.dataset.pick;
    }
  }

  // 키보드로 서랍 속 옷에 초점이 가면 그 자리가 열린다.
  reveal(id: string) {
    const body = this.byId.get(id);
    if (body && !body.worn && (this.mode === 'near' || body.slot !== this.category))
      this.toCloset(body.slot);
  }
  // 키보드와 스크린리더용: 누르면 입고, 입은 옷은 벗는다.
  activate(id: string) {
    if (this.isWorn(id)) this.unwear(id);
    else this.wear(id);
  }

  // ---- 좌표 ----
  private sx(x: number) {
    return this.W / 2 + (x - this.cam.x) * this.cam.s;
  }
  private sy(y: number) {
    return this.yc + (y - this.cam.y) * this.cam.s;
  }
  private wx(x: number) {
    return (x - this.W / 2) / this.cam.s + this.cam.x;
  }
  private wy(y: number) {
    return (y - this.yc) / this.cam.s + this.cam.y;
  }

  resize() {
    const rect = this.root.getBoundingClientRect(),
      style = getComputedStyle(this.root),
      top = Number.parseFloat(style.paddingTop) || 0,
      bottom = Number.parseFloat(style.paddingBottom) || 0;
    if (!rect.width || !rect.height) return;
    this.W = rect.width;
    this.H = rect.height;
    // 아래쪽 조작부 띠를 뺀 나머지가 코디가 놓이는 자리다.
    const contentTop = Math.max(top, parseFloat(style.getPropertyValue('--brief-bottom')) || 0);
    const room = this.H - contentTop - bottom - BAND - design.outfitGap;
    this.yc = contentTop + room / 2 + design.center;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    if(this.canvas.width !== Math.round(this.W * this.dpr)) this.canvas.width = Math.round(this.W * this.dpr);
    if(this.canvas.height !== Math.round(this.H * this.dpr)) this.canvas.height = Math.round(this.H * this.dpr);
    this.nearS = clamp(
      Math.min((this.W-2*design.sideInset) / 390, (room - 16) / (FIGURE_BOTTOM - FIGURE_TOP)) * design.scale,
      0.24,
      1.12,
    );
    const bounds = this.root.querySelector('.home-look-bounds')?.getBoundingClientRect();
    if (bounds?.width && bounds.height) {
      this.lookBounds = {width:Math.max(1,bounds.width-16), height:Math.max(1,bounds.height-20)};
      this.yc = bounds.top - rect.top + bounds.height / 2 + clamp(design.center,-5,5);
      this.nearS = Math.min(1,design.scale);
    } else this.lookBounds = null;
    this.reflow();
    this.cam.s = this.nearS;
    this.cam.vs = 0;
    this.painted = '';
    this.kick();
  }

  // ---- 손 ----
  private local(e: PointerEvent | WheelEvent) {
    const rect = this.root.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  private down = (e: PointerEvent) => {
    const target = e.target as Element;
    if (target.closest('[data-hud]')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // 한 번에 한 손가락만 받는다.
    if (this.press) return;
    const p = this.local(e);
    this.pointers.set(e.pointerId, p);
    this.root.setPointerCapture(e.pointerId);
    const gid = target.closest<HTMLElement>('[data-gid]')?.dataset.gid ?? null;
    // 손이 닿은 옷은 눌린 만큼 살짝 들어간다.
    const touched = gid ? this.byId.get(gid) : undefined;
    if (touched && !this.reduced && !this.root.hasAttribute('data-flat-home')) touched.vs -= touched.worn ? 0.5 : 0.18;
    this.scrollV = 0;
    this.press = {
      id: e.pointerId,
      x: p.x,
      y: p.y,
      gid,
      kind: 'pending',
      inTray: this.open > 0.5 && p.y > this.trayTop(),
      scroll: this.scroll,
      lastX: p.x,
      lastT: performance.now(),
    };
    this.kick();
  };
  private move = (e: PointerEvent) => {
    const press = this.press;
    if (!press || press.id !== e.pointerId) return;
    const p = this.local(e);
    this.pointers.set(e.pointerId, p);
    const dx = p.x - press.x,
      dy = p.y - press.y;
    if (press.kind === 'pending' && Math.hypot(dx, dy) > 7) {
      const body = press.gid ? this.byId.get(press.gid) : undefined;
      // 서랍 안에서 옆으로 밀면 줄이 넘어가고, 위로 끌어 올리면 옷을 든다.
      if (press.inTray && (!body || Math.abs(dx) > Math.abs(dy) * 1.2))
        press.kind = 'scroll';
      else if (body) {
        press.kind = 'drag';
        this.held = body;
        this.grab = {
          x: body.x - this.wx(press.x),
          y: body.y - this.wy(press.y),
        };
        body.el.dataset.held = '1';
        this.mark(body);
        this.events.hold(body.id);
      } else press.kind = 'none';
    }
    if (press.kind === 'scroll') {
      const max = this.maxScroll(),
        raw = press.scroll - dx,
        now = performance.now();
      // 끝을 넘겨 밀면 고무줄처럼 뻑뻑해진다.
      this.scroll =
        raw < 0 ? raw * 0.35 : raw > max ? max + (raw - max) * 0.35 : raw;
      this.scrollV = -(p.x - press.lastX) / Math.max(0.004, (now - press.lastT) / 1000);
      press.lastX = p.x;
      press.lastT = now;
    }
    this.kick();
  };
  private up = (e: PointerEvent) => {
    const press = this.press;
    if (!press || press.id !== e.pointerId) return;
    if (press.kind === 'drag' && this.held && e.type === 'pointerup') {
      this.setHover(this.held, this.local(e).y <= this.trayTop()-8);
    }
    this.press = null;
    this.pointers.delete(e.pointerId);
    if (this.root.hasPointerCapture(e.pointerId))
      this.root.releasePointerCapture(e.pointerId);
    if (press.kind === 'drag') this.drop(e.type === 'pointerup');
    else if (press.kind === 'scroll') {
      if (performance.now() - press.lastT > 80) this.scrollV = 0;
    } else if (press.kind === 'pending' && e.type === 'pointerup')
      this.tap(press.gid, press.inTray);
    this.kick();
  };
  private wheel = (e: WheelEvent) => {
    if ((e.target as Element).closest('[data-hud]')) return;
    e.preventDefault();
    if (this.open < 0.5) return;
    this.scroll = clamp(
      this.scroll + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY),
      0,
      this.maxScroll(),
    );
    this.kick();
  };

  private tap(gid: string | null, inTray: boolean) {
    const body = gid ? this.byId.get(gid) : undefined;
    if (!body) {
      // 서랍 바깥의 바닥을 누르면 서랍이 닫힌다.
      if (this.mode === 'closet' && !inTray) this.toNear();
      return;
    }
    if (body.worn) {
      if (this.events.inspect?.(body.id)) return;
      // 입은 옷을 누르면 그 자리의 서랍이 열리고, 같은 옷을 다시 누르면 닫힌다.
      if (this.mode === 'closet' && this.category === body.slot) this.toNear();
      else this.toCloset(body.slot);
      return;
    }
    // 서랍의 옷을 누르면 입는다. 서랍은 열어 두어 다른 옷도 바로 대 볼 수 있게 한다.
    this.wear(body.id);
  }

  // 손이 아래 유리(막대나 열린 서랍) 위에 와 있는가
  private onShelf() {
    const pointer = this.press ? this.pointers.get(this.press.id) : undefined;
    return !!pointer && pointer.y > this.trayTop() - 8;
  }
  // 입으면 자리를 내주게 될 옷
  private displaced(body: Body) {
    const out: Body[] = [],
      same = this.wornIn(body.slot);
    if (same && same !== body) out.push(same);
    if (body.dress) {
      const bottom = this.wornIn('bottom');
      if (bottom) out.push(bottom);
    } else if (body.slot === 'bottom') {
      const top = this.wornIn('top');
      if (top?.dress) out.push(top);
    }
    return out;
  }
  private setHover(body: Body | null, inside: boolean | null) {
    const shelf = inside === false;
    if (inside === this.hover && shelf === this.hoverShelf) return;
    this.hover = inside;
    this.hoverShelf = shelf;
    for (const b of this.bodies) delete b.el.dataset.leaving;
    if (body && inside)
      for (const b of this.displaced(body)) b.el.dataset.leaving = '1';
    this.events.over(inside, shelf);
  }
  private drop(commit: boolean) {
    const body = this.held;
    if (!body) return;
    this.held = null;
    delete body.el.dataset.held;
    this.events.hold(null);
    if (commit) {
      // 아래 유리 위에 놓으면 서랍으로 돌아가고, 그 밖에서는 입는다.
      if (this.hover === false) {
        body.worn = false;
        // 열린 서랍이면 돌아간 옷이 보이도록 그 자리를 편다.
        if (this.mode === 'closet') this.pick(body.slot);
      } else {
        if (!body.worn) this.events.manualWear?.(body.id);
        this.place(body);
      }
    }
    this.setHover(null, null);
    if (this.mode === 'closet') this.events.focus(this.category);
    this.afterChange();
  }

  // ---- 한 프레임 ----
  kick() {
    if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }
  }
  private frame = (now: number) => {
    this.raf = 0;
    const dt = Math.min(0.032, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    let moving = false;
    const ease = (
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

    // 서랍이 열리고 닫힌다.
    if (!this.scrubbing)
      [this.open, this.openV] = ease(this.open, this.openV, this.openGoal, design.stiffness / design.mass, (design.damping * design.overshoot + 2 * Math.sqrt(design.stiffness * design.mass) * (1-design.overshoot)) / design.mass);
    if (Math.abs(this.open - this.openGoal) > 0.001 || Math.abs(this.openV) > 0.01)
      moving = true;
    // 줄은 놓은 뒤에도 조금 더 미끄러지다 멈추고, 끝을 넘었으면 돌아온다.
    if (this.press?.kind !== 'scroll') {
      const max = this.maxScroll();
      if (this.reduced) {
        this.scroll = clamp(this.scroll, 0, max);
        this.scrollV = 0;
      } else {
        this.scroll += this.scrollV * dt;
        this.scrollV *= Math.exp(-dt * design.inertia);
        const back = this.scroll < 0 ? -this.scroll : this.scroll > max ? max - this.scroll : 0;
        if (back) {
          this.scroll += back * Math.min(1, dt * 14);
          this.scrollV *= Math.exp(-dt * 18);
        }
        if (Math.abs(this.scrollV) > 4 || Math.abs(back) > 0.4) moving = true;
        else this.scrollV = 0;
      }
    }

    // 카메라: 코디의 크기는 늘 같다. 서랍을 열면 고르는 자리가 서랍 위로 보이도록 위아래로만 옮긴다.
    const cam = this.cam;
    const center = this.lookBounds ? 0 : (FIGURE_TOP + FIGURE_BOTTOM) / 2;
    const bottom = this.bodies.reduce((edge, body) => body.worn
      ? Math.max(edge, this.wornAt(body).y + body.h * this.wornAt(body).s / 2) : edge, FIGURE_TOP);
    const clearance = (this.yc - this.bar.top + design.drawerHeight + design.outfitGap) / this.nearS;
    const goalY = this.lookBounds ? center : center + Math.max(0, bottom + clearance - center) * this.open;
    [cam.y, cam.vy] = ease(cam.y, cam.vy, goalY, 120, 22);
    [cam.s, cam.vs] = ease(cam.s, cam.vs, this.nearS, 120, 22);
    if (Math.abs(cam.y - goalY) > 0.3 || Math.abs(cam.vy) > 2) moving = true;

    // 옷
    const pointer = this.press ? this.pointers.get(this.press.id) : undefined;
    for (const body of this.bodies) {
      if (body === this.held && pointer) {
        const nx = this.wx(pointer.x) + this.grab.x,
          ny = this.wy(pointer.y) + this.grab.y,
          vx = (nx - body.x) / dt;
        body.vx = body.vx * 0.7 + vx * 0.3;
        body.x = nx;
        body.y = ny;
        // 끌려가는 방향으로 살짝 기운다.
        [body.r, body.vr] = ease(body.r, body.vr, clamp(body.vx * 0.012, -9, 9), 160, 18);
        this.setHover(body, !this.onShelf());
        // 코디 위에서는 입었을 때의 크기로, 아래 유리 위에서는 서랍에 놓일 크기로 바뀐다.
        [body.s, body.vs] = ease(
          body.s,
          body.vs,
          this.hover ? 1.05 : Math.min(96 / body.w, 110 / body.h) / cam.s,
          220,
          24,
        );
        body.alpha = 1;
        moving = true;
      } else {
        const a = this.rest(body),
          // 입는 옷은 자리를 살짝 지나쳤다 내려앉고, 서랍으로 돌아가는 옷은 곧장 멈춘다.
          [cp, cs, cr] = body.worn ? [16, 14, 10] : [23, 24, 20];
        [body.x, body.vx] = ease(body.x, body.vx, a.x, body.worn ? 150 : 190, cp);
        [body.y, body.vy] = ease(body.y, body.vy, a.y, body.worn ? 150 : 190, cp);
        [body.s, body.vs] = ease(body.s, body.vs, a.s, 170, cs);
        [body.r, body.vr] = ease(body.r, body.vr, a.r, 150, cr);
        body.alpha = this.reduced
          ? a.alpha
          : body.alpha + (a.alpha - body.alpha) * Math.min(1, dt * 12);
        if (
          Math.abs(body.x - a.x) > 0.3 ||
          Math.abs(body.y - a.y) > 0.3 ||
          Math.abs(body.vx) + Math.abs(body.vy) > 3 ||
          Math.abs(body.s - a.s) > 0.002 ||
          Math.abs(body.vs) > 0.01 ||
          Math.abs(body.r - a.r) > 0.05 ||
          Math.abs(body.vr) > 0.6 ||
          Math.abs(body.alpha - a.alpha) > 0.01
        )
          moving = true;
        else if (body.worn && this.root.hasAttribute('data-flat-home')) this.snap(body);
      }
    }

    // 옷은 DOM 변환으로 옮긴다.
    for (const body of this.bodies) {
      const scale = cam.s * body.s,
        x = this.sx(body.x),
        y = this.sy(body.y),
        shown = `translate3d(${(x - body.w / 2).toFixed(1)}px,${(y - body.h / 2).toFixed(1)}px,0) rotate(${body.r.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
      if (shown !== body.shown) {
        body.el.style.transform = body.shown = shown;
        if (body.worn && scale>0 && this.lookBounds)body.el.style.setProperty('--badge-scale',String(1/scale));
        // 후보 점은 옷이 얼마나 작게 놓였든 같은 크기로 보이게 한다.
        if (body.el.dataset.pick)
          body.el.style.setProperty('--dot', (1 / scale).toFixed(2));
      }
      if (!body.worn && body !== this.held && this.open > 0.55 && scale > 0.001) {
        const half = body.w * scale / 2;
        const left = Math.max(0, this.bar.x0 + 6 - (x - half)) / scale;
        const right = Math.max(0, (x + half) - this.bar.x1 + 6) / scale;
        body.el.style.clipPath = left || right ? `inset(-12px ${right.toFixed(1)}px -12px ${left.toFixed(1)}px)` : '';
      } else if (body.el.style.clipPath) body.el.style.clipPath = '';
      const alpha = Math.round(body.alpha * 50) / 50;
      if (alpha !== body.shownAlpha) {
        body.shownAlpha = alpha;
        body.el.style.opacity = String(alpha);
        // 보이지 않는 옷은 누를 수도, 초점을 받을 수도 없다.
        body.el.style.visibility = alpha < 0.03 ? 'hidden' : 'visible';
        body.el.style.pointerEvents = alpha < 0.4 ? 'none' : '';
      }
    }

    // 바닥은 화면에 고정되어 있다.
    const key = `${this.W}|${this.H}`;
    if (key !== this.painted) {
      this.painted = key;
      this.paintFloor();
    }
    if (Math.abs(this.open - this.shownView) > 0.0005) {
      this.shownView = this.open;
      this.events.view(this.open);
    }
    this.events.tick();
    if (moving || this.press) this.kick();
  };

  // 유리 조작부 아래에 깔릴 그림: 주어진 자리(화면 좌표)에 지금의 바닥과 입은 옷을 그대로 다시 그린다.
  // 서랍 안의 옷과 손에 든 옷은 유리 위에 있으므로 그리지 않는다.
  paintScene(c: CanvasRenderingContext2D, rects: { x: number; y: number; w: number; h: number }[]) {
    const cam = this.cam,
      order = this.bodies
        .filter((b) => b.worn && b !== this.held)
        .sort((a, b) => this.layer(a.slot) - this.layer(b.slot));
    for (const r of rects) {
      if (r.w <= 0 || r.h <= 0) continue;
      c.save();
      c.beginPath();
      c.rect(r.x, r.y, r.w, r.h);
      c.clip();
      c.drawImage(
        this.canvas,
        r.x * this.dpr,
        r.y * this.dpr,
        r.w * this.dpr,
        r.h * this.dpr,
        r.x,
        r.y,
        r.w,
        r.h,
      );
      for (const body of order) {
        const scale = cam.s * body.s,
          x = this.sx(body.x),
          y = this.sy(body.y),
          reach = Math.max(body.w, body.h) * scale * 0.6;
        if (
          x + reach < r.x ||
          x - reach > r.x + r.w ||
          y + reach < r.y ||
          y - reach > r.y + r.h
        )
          continue;
        if (!body.img?.isConnected) body.img = body.el.querySelector('img');
        const img = body.img;
        if (!img?.complete || !img.naturalWidth) continue;
        c.save();
        c.translate(x, y);
        c.rotate((body.r * Math.PI) / 180);
        c.scale(scale, scale);
        c.globalAlpha = body.alpha * (body.el.dataset.leaving ? 0.28 : 1);
        c.drawImage(img, -body.w / 2, -body.h / 2, body.w, body.h);
        c.restore();
      }
      const cover=this.root.querySelector<HTMLImageElement>('.home-empty img');
      if(cover?.complete && cover.naturalWidth){
        const cr=cover.getBoundingClientRect(),rr=this.root.getBoundingClientRect();
        const x=cr.x-rr.x,y=cr.y-rr.y,scale=Math.max(cr.width/cover.naturalWidth,cr.height/cover.naturalHeight);
        c.fillStyle='#fbfcfb';c.fillRect(r.x,r.y,r.w,r.h);
        c.beginPath();c.rect(x,y,cr.width,cr.height);c.clip();
        const w=cover.naturalWidth*scale,h=cover.naturalHeight*scale;
        c.drawImage(cover,x+(cr.width-w)*.5,y+(cr.height-h)*.41,w,h);
      }
      c.restore();
    }
  }

  private paperGrain: CanvasPattern | null = null;
  private paintFloor() {
    const c = this.floorCtx;
    if (!c) return;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if(this.root.hasAttribute('data-agent-home')){
      c.clearRect(0,0,this.W,this.H);
      return;
    }
    const x=this.W*design.lightX/100,y=this.H*design.lightY/100;
    const light=c.createRadialGradient(x,y,0,x,y,this.H*design.radius/100);
    light.addColorStop(0,'#ffffff');
    const end=Math.round(255*(1-design.depth/100));
    light.addColorStop(1,styled ? `rgb(${end} ${end+1} ${end+2})` : '#ecf0f3');
    c.fillStyle=light;
    c.fillRect(0,0,this.W,this.H);
    if(design.glow>0){
      const pool=c.createRadialGradient(x,y,0,x,y,this.H*design.radius/100);
      pool.addColorStop(0,design.tint);pool.addColorStop(1,design.tint+'00');
      c.globalAlpha=design.glow/100;c.fillStyle=pool;c.fillRect(0,0,this.W,this.H);c.globalAlpha=1;
    }
    if(design.grain>0){
      if(!this.paperGrain){
        const tile=document.createElement('canvas');tile.width=tile.height=64;
        const t=tile.getContext('2d')!;
        const pixels=t.createImageData(64,64);
        for(let i=0;i<pixels.data.length;i+=4){const n=Math.random()*255;pixels.data.set([n,n,n,255],i);}
        t.putImageData(pixels,0,0);this.paperGrain=c.createPattern(tile,'repeat');
      }
      if(this.paperGrain){c.globalAlpha=design.grain/100;c.fillStyle=this.paperGrain;c.fillRect(0,0,this.W,this.H);c.globalAlpha=1;}
    }

  }
}
