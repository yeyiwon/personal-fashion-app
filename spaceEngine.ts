// 코디 공간의 움직임. 옷장과 오늘의 코디는 한 평면 위에 있고, 화면은 그 평면을 보는 카메라다.
// 옷은 처음부터 끝까지 같은 DOM 요소 하나이며, 입고 벗는 것은 그 요소가 평면 위에서 자리를 옮기는 일이다.
import { Glass, MAX_BLOBS, fieldAt, type Blob } from './spaceGlass';

export type Slot = 'outer' | 'top' | 'bottom' | 'shoes' | 'bag' | 'etc';
export type Mode = 'near' | 'closet';
export interface SpaceItem {
  id: string;
  category: string;
  color: string;
}
export interface SpaceEvents {
  worn: (ids: string[]) => void;
  mode: (mode: Mode) => void;
  hold: (id: string | null) => void;
  focus: (slot: Slot | null) => void;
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
  etc: '소품',
};
const slotOrder: Slot[] = ['outer', 'top', 'bottom', 'shoes', 'bag', 'etc'];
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
const CELL_W = 220,
  CELL_H = 236,
  FIRST_ROW = 580,
  HEADER = 64,
  FIGURE_TOP = -400,
  FIGURE_BOTTOM = 352;

interface Body {
  id: string;
  slot: Slot;
  dress: boolean;
  color: string;
  el: HTMLElement;
  aspect: number;
  w: number;
  h: number;
  homeX: number;
  homeY: number;
  homeScale: number;
  worn: boolean;
  x: number;
  y: number;
  s: number;
  r: number;
  vx: number;
  vy: number;
  vs: number;
  vr: number;
  blob: number;
  drop: number;
  dropGoal: number;
  shown: string;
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
  private labels: { text: string; x: number; y: number }[] = [];
  private glass: Glass;
  private floor = document.createElement('canvas');
  private floorCtx = this.floor.getContext('2d');
  private W = 390;
  private H = 844;
  private yc = 422;
  private safeBottom = 0;
  private dpr = 1;
  private nearS = 1;
  private closetS = 0.59;
  private farS = 0.3;
  private minY = -800;
  private maxY = 800;
  private cam = { x: 0, y: -24, s: 1, vx: 0, vy: 0, vs: 0 };
  private goal = { x: 0, y: -24, s: 1 };
  private painted = '';
  private mode: Mode = 'near';
  private focusSlot: Slot | null = null;
  private held: Body | null = null;
  private grab = { x: 0, y: 0 };
  private pointers = new Map<number, { x: number; y: number }>();
  private press: {
    id: number;
    x: number;
    y: number;
    gid: string | null;
    moved: boolean;
    kind: 'pending' | 'drag' | 'pan';
    camY: number;
    fromNear: boolean;
  } | null = null;
  private pinch: { dist: number; s: number; wy: number; my: number } | null =
    null;
  private raf = 0;
  private last = 0;
  private time = 0;
  private energy = 1;
  private dirty = false;
  private setPulse = 0;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private buds: {
    el: HTMLElement;
    w: number;
    x: number;
    vx: number;
    on: boolean;
    half: number;
    dye: number;
  }[] = [];
  private timers: number[] = [];
  private observer: ResizeObserver;
  private dateBig = '';
  private dateSmall = '';

  constructor(
    private root: HTMLElement,
    canvas: HTMLCanvasElement,
    private events: SpaceEvents,
  ) {
    this.glass = new Glass(canvas);
    this.canvas = canvas;
    const now = new Date();
    this.dateBig = String(now.getDate());
    this.dateSmall = `${now.getMonth() + 1}월 ${new Intl.DateTimeFormat('ko-KR', { weekday: 'long' }).format(now)}`;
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
  private canvas: HTMLCanvasElement;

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
  setItems(items: SpaceItem[], els: Map<string, HTMLElement>, wornIds: string[]) {
    const previous = this.byId;
    this.bodies = [];
    this.byId = new Map();
    for (const item of items) {
      const el = els.get(item.id),
        slot = slotOf[item.category];
      if (!el || !slot) continue;
      const old = previous.get(item.id);
      const body: Body = old
        ? { ...old, el, color: item.color }
        : {
            id: item.id,
            slot,
            dress: item.category === '원피스',
            color: item.color,
            el,
            aspect: 0.8,
            w: 1,
            h: 1,
            homeX: 0,
            homeY: 0,
            homeScale: 1,
            worn: false,
            x: 0,
            y: 0,
            s: 1,
            r: 0,
            vx: 0,
            vy: 0,
            vs: 0,
            vr: 0,
            blob: 0,
            drop: 0,
            dropGoal: 0,
            shown: '',
          };
      this.size(body);
      this.bodies.push(body);
      this.byId.set(body.id, body);
    }
    this.layout();
    for (const body of this.bodies) {
      if (!previous.has(body.id)) {
        body.x = body.homeX;
        body.y = body.homeY;
        body.s = body.homeScale;
      }
      body.worn = false;
    }
    // 저장된 코디를 자리 규칙에 맞춰 다시 입힌다(같은 자리에 둘이 오면 뒤의 것이 남는다).
    for (const id of wornIds) {
      const body = this.byId.get(id);
      if (body) this.place(body);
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
    this.size(body);
    this.kick();
  }

  setBuds(els: { el: HTMLElement; half: number; dye: number }[]) {
    this.buds = els.map((bud) => ({ ...bud, w: 0, x: 0, vx: 0, on: false }));
    this.kick();
  }
  setBudOn(index: number, on: boolean) {
    if (this.buds[index] && this.buds[index].on !== on) {
      this.buds[index].on = on;
      this.kick();
    }
  }
  setDirty(dirty: boolean) {
    this.dirty = dirty;
    this.kick();
  }
  // 저장하면 막이 한 번 물들었다가 굳는다.
  settle() {
    this.setPulse = 1;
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
    body.homeScale = Math.min(196 / body.w, 208 / body.h, 1);
    body.el.style.width = body.w.toFixed(1) + 'px';
    body.el.style.height = body.h.toFixed(1) + 'px';
  }

  // 옷장의 제자리. 한 번 정해지면 옷은 늘 같은 곳으로 돌아간다.
  private layout() {
    const of = (slot: Slot, dress?: boolean) =>
      this.bodies.filter(
        (b) => b.slot === slot && (dress === undefined || b.dress === dress),
      );
    // 자리마다 줄을 새로 시작하고 그 위 바닥에 이름을 적는다. 코디와 가까운 쪽에 자주 바꾸는 옷을 둔다.
    this.labels = [];
    const put = (groups: Body[][], sign: number) => {
      let cursor = FIRST_ROW;
      for (const list of groups) {
        if (!list.length) continue;
        const rows = Math.ceil(list.length / 3);
        list.forEach((body, i) => {
          body.homeX = ((i % 3) - 1) * CELL_W;
          body.homeY = sign * (cursor + Math.floor(i / 3) * CELL_H);
        });
        this.labels.push({
          text: slotName[list[0].slot],
          x: -CELL_W - 96,
          y:
            (sign > 0 ? cursor : -(cursor + (rows - 1) * CELL_H)) -
            CELL_H / 2 -
            4,
        });
        cursor += rows * CELL_H + HEADER;
      }
      return cursor - HEADER - CELL_H;
    };
    this.minY = -put([of('top'), of('outer')], -1);
    this.maxY = put([of('bottom'), of('shoes'), of('bag'), of('etc')], 1);
  }

  private anchor(body: Body) {
    if (!body.worn)
      return { x: body.homeX, y: body.homeY, s: body.homeScale, r: 0 };
    if (body.dress) return { x: 4, y: -229 + body.h / 2, s: 1, r: 0 };
    switch (body.slot) {
      case 'outer':
        return { x: -74, y: -292 + body.h / 2, s: 1, r: -6 };
      case 'top':
        return { x: 8, y: -15 - body.h / 2, s: 1, r: 0 };
      case 'bottom':
        return { x: 0, y: -34 + body.h / 2, s: 1, r: 0 };
      case 'shoes':
        return { x: 0, y: 240, s: 1, r: 0 };
      case 'bag':
        return { x: 128, y: 86, s: 1, r: 5 };
      default:
        return { x: -124, y: 180, s: 1, r: -4 };
    }
  }
  private snap(body: Body) {
    const a = this.anchor(body);
    body.x = a.x;
    body.y = a.y;
    body.s = a.s;
    body.r = a.r;
    body.vx = body.vy = body.vs = body.vr = 0;
    body.blob = body.worn ? 1 : 0;
  }
  private mark(body: Body) {
    body.el.dataset.worn = body.worn ? '1' : '0';
    body.el.style.zIndex = String(
      body === this.held ? 9 : body.worn ? depth[body.slot] : 0,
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
  wear(id: string) {
    const body = this.byId.get(id);
    if (!body) return;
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
    for (const body of this.bodies) {
      this.mark(body);
      if (this.reduced && body !== this.held) this.snap(body);
    }
    this.refreshDroplets();
    this.emitWorn();
    this.kick();
  }
  private emitWorn() {
    this.events.worn(
      slotOrder.flatMap((slot) => {
        const body = this.wornIn(slot);
        return body ? [body.id] : [];
      }),
    );
  }
  shuffle() {
    const dress = this.wornIn('top')?.dress;
    let step = 0;
    for (const slot of slotOrder) {
      if (slot === 'bag' || slot === 'etc') continue;
      const options = this.bodies.filter((b) => b.slot === slot && !b.worn);
      if (!options.length || (slot === 'bottom' && dress && Math.random() < 0.5))
        continue;
      const pick = options[Math.floor(Math.random() * options.length)];
      this.timers.push(
        window.setTimeout(() => this.wear(pick.id), this.reduced ? 0 : step * 90),
      );
      step++;
    }
  }

  // ---- 카메라 ----
  toNear() {
    this.mode = 'near';
    this.focusSlot = null;
    this.goal = { x: 0, y: (FIGURE_TOP + FIGURE_BOTTOM) / 2, s: this.nearS };
    this.refreshDroplets();
    this.events.mode('near');
    this.events.focus(null);
    this.kick();
  }
  toCloset(slot: Slot | null = null) {
    this.mode = 'closet';
    this.focusSlot = slot;
    let y = 0;
    if (slot) {
      const rows = this.bodies.filter((b) => b.slot === slot).map((b) => b.homeY);
      if (rows.length)
        y = ((Math.min(...rows) + Math.max(...rows)) / 2) * 0.86;
    }
    this.goal = { x: 0, y: clamp(y, this.minY, this.maxY), s: this.closetS };
    this.refreshDroplets();
    this.events.mode('closet');
    this.events.focus(slot);
    this.kick();
  }
  // 지금 코디와 색이 잘 맞는 후보 아래에 유리 방울을 맺는다.
  private refreshDroplets() {
    for (const body of this.bodies) body.dropGoal = 0;
    const slot = this.focusSlot;
    if (!slot || this.mode !== 'closet') return;
    const others = this.bodies.filter((b) => b.worn && b.slot !== slot);
    if (!others.length) return;
    this.bodies
      .filter((b) => b.slot === slot && !b.worn)
      .map((body) => ({
        body,
        score:
          others.reduce((sum, o) => sum + toneScore(body.color, o.color), 0) /
          others.length,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .forEach(({ body }) => (body.dropGoal = 1));
  }

  // 키보드로 옷장의 옷에 초점이 가면 그 자리가 보이게 물러난다.
  reveal(id: string) {
    const body = this.byId.get(id);
    if (body && !body.worn && this.mode === 'near') this.toCloset(body.slot);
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

  private resize() {
    const rect = this.root.getBoundingClientRect(),
      style = getComputedStyle(this.root),
      top = Number.parseFloat(style.paddingTop) || 0,
      bottom = Number.parseFloat(style.paddingBottom) || 0;
    if (!rect.width || !rect.height) return;
    this.W = rect.width;
    this.H = rect.height;
    this.safeBottom = bottom;
    this.yc = top + (this.H - top - bottom) / 2;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [this.canvas, this.floor]) {
      c.width = Math.round(this.W * this.dpr);
      c.height = Math.round(this.H * this.dpr);
    }
    this.nearS = clamp(
      Math.min(
        this.W / 390,
        (this.H - top - bottom - 28) / (FIGURE_BOTTOM - FIGURE_TOP),
      ),
      0.6,
      1.12,
    );
    this.closetS = Math.min(this.nearS * 0.59, this.W / (3 * CELL_W));
    // 전체 옷장이 안내 판에 가리지 않고 한 화면에 들어오는 배율
    this.farS = Math.min(
      this.closetS,
      (this.H - top - bottom - 150) / (this.maxY - this.minY + CELL_H + 60),
    );
    this.painted = '';
    if (this.mode === 'near') {
      this.goal = { x: 0, y: (FIGURE_TOP + FIGURE_BOTTOM) / 2, s: this.nearS };
      Object.assign(this.cam, this.goal);
    } else this.goal.s = clamp(this.goal.s, this.farS, this.nearS);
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
    const p = this.local(e);
    this.pointers.set(e.pointerId, p);
    this.root.setPointerCapture(e.pointerId);
    this.energy = 1;
    if (this.pointers.size === 2) {
      this.drop(false);
      this.press = null;
      const [a, b] = [...this.pointers.values()],
        my = (a.y + b.y) / 2;
      this.pinch = {
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        s: this.cam.s,
        wy: this.wy(my),
        my,
      };
      return;
    }
    const gid = target.closest<HTMLElement>('[data-gid]')?.dataset.gid ?? null;
    this.press = {
      id: e.pointerId,
      x: p.x,
      y: p.y,
      gid,
      moved: false,
      kind: 'pending',
      camY: this.cam.y,
      fromNear: this.mode === 'near',
    };
    this.kick();
  };
  private move = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    const p = this.local(e);
    this.pointers.set(e.pointerId, p);
    if (this.pinch && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()],
        dist = Math.hypot(a.x - b.x, a.y - b.y) || 1,
        s = clamp(
          (this.pinch.s * dist) / this.pinch.dist,
          this.farS * 0.92,
          this.nearS * 1.04,
        );
      // 두 손가락 사이의 지점이 손끝에 붙어 있도록 카메라를 옮긴다.
      this.cam.s = this.goal.s = s;
      this.cam.y = this.goal.y = this.pinch.wy - ((a.y + b.y) / 2 - this.yc) / s;
      this.cam.x = this.goal.x = 0;
      this.cam.vs = this.cam.vy = 0;
      this.kick();
      return;
    }
    const press = this.press;
    if (!press || press.id !== e.pointerId) return;
    const dx = p.x - press.x,
      dy = p.y - press.y;
    if (!press.moved && Math.hypot(dx, dy) > 7) {
      press.moved = true;
      const body = press.gid ? this.byId.get(press.gid) : undefined;
      if (body) {
        press.kind = 'drag';
        this.held = body;
        this.grab = {
          x: body.x - this.wx(press.x),
          y: body.y - this.wy(press.y),
        };
        body.el.dataset.held = '1';
        this.mark(body);
        this.events.hold(body.id);
      } else {
        // 바닥을 끌면 공간이 따라온다. 가까이 보던 중이면 옷장 쪽으로 물러나며 이어진다.
        press.kind = 'pan';
        if (this.mode === 'near') {
          this.mode = 'closet';
          this.goal.s = this.closetS;
          this.events.mode('closet');
        }
      }
    }
    if (press.kind === 'pan') {
      this.goal.y = this.cam.y = press.camY - dy / this.cam.s;
      this.cam.vy = 0;
    }
    this.energy = 1;
    this.kick();
  };
  private up = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    if (this.root.hasPointerCapture(e.pointerId))
      this.root.releasePointerCapture(e.pointerId);
    if (this.pinch) {
      if (this.pointers.size < 2) {
        this.pinch = null;
        if (this.cam.s > this.nearS * 0.88) this.toNear();
        else {
          this.mode = 'closet';
          this.goal.y = clamp(this.goal.y, this.minY, this.maxY);
          this.events.mode('closet');
        }
      }
      return;
    }
    const press = this.press;
    if (!press || press.id !== e.pointerId) return;
    this.press = null;
    if (press.kind === 'drag') this.drop(true);
    else if (press.kind === 'pan') {
      const p = this.local(e);
      // 가까이 보다가 살짝만 끌었으면 제자리로 돌아간다.
      if (press.fromNear && Math.abs(p.y - press.y) < 36) this.toNear();
      else this.goal.y = clamp(this.goal.y, this.minY, this.maxY);
    } else if (e.type === 'pointerup') this.tap(press.gid);
    this.kick();
  };
  private wheel = (e: WheelEvent) => {
    e.preventDefault();
    if (e.ctrlKey) {
      const p = this.local(e),
        wy = this.wy(p.y),
        s = clamp(
          this.goal.s * Math.exp(-e.deltaY * 0.01),
          this.farS,
          this.nearS,
        );
      this.goal.s = this.cam.s = s;
      this.goal.y = this.cam.y = wy - (p.y - this.yc) / s;
      if (s > this.nearS * 0.94) this.toNear();
      else if (this.mode === 'near') {
        this.mode = 'closet';
        this.events.mode('closet');
      }
    } else {
      if (this.mode === 'near') {
        this.mode = 'closet';
        this.goal.s = this.closetS;
        this.events.mode('closet');
      }
      this.goal.y = clamp(
        this.goal.y + e.deltaY / this.cam.s,
        this.minY,
        this.maxY,
      );
    }
    this.kick();
  };

  private tap(gid: string | null) {
    const body = gid ? this.byId.get(gid) : undefined;
    if (!body) {
      if (this.mode === 'near') this.toCloset();
      else this.toNear();
      return;
    }
    if (body.worn) {
      // 입은 옷을 누르면 그 옷의 자리로 물러나 바꿀 후보를 보여 준다.
      if (this.mode === 'closet' && this.focusSlot === body.slot) this.toNear();
      else this.toCloset(body.slot);
      return;
    }
    this.wear(body.id);
    this.timers.push(
      window.setTimeout(() => this.toNear(), this.reduced ? 0 : 420),
    );
  }

  private membrane(except: Body | null) {
    return this.blobs.filter((_, i) => this.blobOwner[i] && this.blobOwner[i] !== except);
  }
  private drop(commit: boolean) {
    const body = this.held;
    if (!body) return;
    this.held = null;
    delete body.el.dataset.held;
    this.events.hold(null);
    if (commit) {
      // 놓은 자리가 막 안이면 입고, 밖이면 옷장으로 돌아간다.
      const merge = 44 * this.cam.s + 12,
        inside =
          fieldAt(
            this.sx(body.x),
            this.sy(body.y),
            this.membrane(body),
            merge,
          ) <
          22 * this.cam.s + 6;
      const others = this.bodies.some((b) => b.worn && b !== body);
      if (inside || (!others && this.mode === 'near')) {
        this.place(body);
        if (this.mode === 'closet')
          this.timers.push(window.setTimeout(() => this.toNear(), 320));
      } else body.worn = false;
    }
    this.afterChange();
  }

  // ---- 한 프레임 ----
  private blobs: Blob[] = [];
  private blobOwner: (Body | null)[] = [];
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
    this.time += dt;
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

    // 카메라
    const cam = this.cam,
      free = !this.pinch && this.press?.kind !== 'pan';
    if (free) {
      [cam.y, cam.vy] = ease(cam.y, cam.vy, this.goal.y, 120, 22);
      [cam.x, cam.vx] = ease(cam.x, cam.vx, this.goal.x, 120, 22);
    }
    if (!this.pinch) [cam.s, cam.vs] = ease(cam.s, cam.vs, this.goal.s, 120, 22);
    if (
      Math.abs(cam.y - this.goal.y) > 0.3 ||
      Math.abs(cam.s - this.goal.s) > 0.0008 ||
      Math.abs(cam.vy) > 2 ||
      Math.abs(cam.vs) > 0.004
    )
      moving = true;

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
        // 끌려가는 방향으로 살짝 기운다. 손에 든 옷은 입었을 때의 크기로 커진다.
        [body.r, body.vr] = ease(body.r, body.vr, clamp(body.vx * 0.012, -9, 9), 160, 18);
        [body.s, body.vs] = ease(body.s, body.vs, 1.05, 220, 24);
        body.blob += (1 - body.blob) * Math.min(1, dt * 12);
        moving = true;
      } else {
        const a = this.anchor(body);
        [body.x, body.vx] = ease(body.x, body.vx, a.x, 150, 21);
        [body.y, body.vy] = ease(body.y, body.vy, a.y, 150, 21);
        [body.s, body.vs] = ease(body.s, body.vs, a.s, 170, 22);
        [body.r, body.vr] = ease(body.r, body.vr, a.r, 150, 20);
        const goal = body.worn ? 1 : 0;
        body.blob = this.reduced
          ? goal
          : body.blob + (goal - body.blob) * Math.min(1, dt * 9);
        if (
          Math.abs(body.x - a.x) > 0.3 ||
          Math.abs(body.y - a.y) > 0.3 ||
          Math.abs(body.vx) + Math.abs(body.vy) > 3 ||
          Math.abs(body.s - a.s) > 0.002 ||
          Math.abs(body.blob - goal) > 0.01
        )
          moving = true;
      }
      body.drop = this.reduced
        ? body.dropGoal
        : body.drop + (body.dropGoal - body.drop) * Math.min(1, dt * 7);
      if (Math.abs(body.drop - body.dropGoal) > 0.01) moving = true;
    }

    // 그리기: 옷은 DOM 변환, 막은 셰이더
    const blobs: Blob[] = [],
      owners: (Body | null)[] = [];
    for (const body of this.bodies) {
      const scale = cam.s * body.s,
        x = this.sx(body.x),
        y = this.sy(body.y),
        shown = `translate3d(${(x - body.w / 2).toFixed(1)}px,${(y - body.h / 2).toFixed(1)}px,0) rotate(${body.r.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
      if (shown !== body.shown) {
        body.el.style.transform = body.shown = shown;
      }
      const pad = 12 * cam.s + 4,
        held = body === this.held;
      if (body.blob > 0.01) {
        const k = held && !body.worn ? 0.8 : 1,
          hx = body.w * scale * 0.42 * k + pad,
          hy = body.h * scale * 0.44 * k + pad;
        blobs.push({
          x,
          y,
          hx,
          hy,
          radius: Math.min(hx, hy) * 0.62,
          weight: body.blob,
          dye: 0,
        });
        owners.push(held ? null : body);
      }
      if (body.drop > 0.01) {
        blobs.push({
          x,
          y: y + body.h * scale * 0.4,
          hx: body.w * scale * 0.4,
          hy: Math.max(9, body.h * scale * 0.1),
          radius: 40,
          weight: body.drop,
          dye: 0.55,
        });
        owners.push(null);
      }
    }

    // 조작부(봉오리)는 막의 아래쪽에서 자라난다.
    const worn = this.bodies.filter((b) => b.worn);
    const bottomEdge = worn.length
        ? Math.max(...worn.map((b) => this.anchor(b).y + b.h / 2))
        : 120,
      // 봉오리 윗부분이 막의 아랫가장자리에 겹쳐 한 덩어리로 이어진다.
      by = Math.min(
        this.sy(bottomEdge) + 12 * cam.s + 20,
        this.H - this.safeBottom - 60,
      ),
      visible = this.mode === 'near' && !this.held && !this.pinch,
      live = this.buds.filter((bud) => bud.on),
      total = live.reduce((sum, bud) => sum + bud.half * 2, 0) + (live.length - 1) * 10;
    let cursor = this.W / 2 - total / 2;
    for (const bud of this.buds) {
      const goal = visible && bud.on ? 1 : 0;
      let gx = this.W / 2;
      if (bud.on) {
        gx = cursor + bud.half;
        cursor += bud.half * 2 + 10;
      }
      if (bud.w < 0.02 && goal) bud.x = gx;
      [bud.x, bud.vx] = ease(bud.x, bud.vx, gx, 170, 24);
      bud.w = this.reduced ? goal : bud.w + (goal - bud.w) * Math.min(1, dt * 10);
      if (Math.abs(bud.w - goal) > 0.01 || Math.abs(bud.x - gx) > 0.4) moving = true;
      bud.el.style.transform = `translate3d(${(bud.x - bud.half).toFixed(1)}px,${(by - 23).toFixed(1)}px,0) scale(${(0.6 + 0.4 * bud.w).toFixed(3)})`;
      bud.el.style.opacity = bud.w.toFixed(3);
      bud.el.style.pointerEvents = bud.w > 0.6 ? 'auto' : 'none';
      if (bud.w > 0.01) {
        blobs.push({
          x: bud.x,
          y: by,
          hx: bud.half,
          hy: 23,
          radius: 23,
          weight: bud.w,
          dye: bud.dye,
        });
        owners.push(null);
      }
    }
    if (blobs.length > MAX_BLOBS) {
      const keep = blobs
        .map((blob, i) => ({ blob, owner: owners[i] }))
        .sort((a, b) => b.blob.weight - a.blob.weight)
        .slice(0, MAX_BLOBS);
      this.blobs = keep.map((k) => k.blob);
      this.blobOwner = keep.map((k) => k.owner);
    } else {
      this.blobs = blobs;
      this.blobOwner = owners;
    }

    // 바닥은 카메라가 움직였을 때만 다시 그린다.
    const key = `${cam.x.toFixed(1)}|${cam.y.toFixed(1)}|${cam.s.toFixed(4)}|${this.W}|${this.H}`;
    if (key !== this.painted) {
      this.painted = key;
      this.paintFloor();
      this.glass.setFloor(this.floor);
    }
    this.energy *= Math.exp(-dt * 0.4);
    this.setPulse *= Math.exp(-dt * 1.4);
    this.glass.draw(this.blobs, {
      time: this.time,
      liquid: this.reduced ? 0 : (this.dirty ? 1.7 : 0.5) * this.energy,
      set: this.setPulse * 0.8,
      merge: 44 * cam.s + 12,
      dpr: this.dpr,
    });
    if (
      !this.reduced &&
      (moving || this.energy > 0.03 || this.setPulse > 0.02 || this.press)
    )
      this.kick();
    else if (this.reduced && moving) this.kick();
  };

  // 바닥: 배경과 바닥에 인쇄된 글자. 막을 지나면 셰이더가 이 그림을 굴절시켜 읽는다.
  private paintFloor() {
    const c = this.floorCtx;
    if (!c) return;
    const { W, H, cam } = this,
      font = (weight: number, size: number) =>
        `${weight} ${size}px 'Pretendard Variable', Pretendard, -apple-system, 'Apple SD Gothic Neo', sans-serif`;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#fbfcfe');
    sky.addColorStop(0.45, '#f4f7fc');
    sky.addColorStop(1, '#e6ebf4');
    c.fillStyle = sky;
    c.fillRect(0, 0, W, H);
    c.translate(W / 2 - cam.x * cam.s, this.yc - cam.y * cam.s);
    c.scale(cam.s, cam.s);
    c.textBaseline = 'alphabetic';
    c.fillStyle = '#101520';
    c.font = font(200, 150);
    if ('letterSpacing' in c) c.letterSpacing = '-7px';
    c.fillText(this.dateBig, 18, -262);
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    c.fillStyle = '#293244';
    c.font = font(600, 17);
    c.fillText(this.dateSmall, 26, -382);
    c.font = font(600, 38);
    for (const label of this.labels) c.fillText(label.text, label.x, label.y);
    if (!this.glass.ok) {
      // WebGL2가 없으면 바닥 그림만 그대로 보여 준다.
      const out = this.canvas.getContext('2d');
      out?.drawImage(this.floor, 0, 0);
    }
  }
}
