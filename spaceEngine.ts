// 코디 공간의 움직임. 옷장과 오늘의 코디는 한 평면 위에 있고, 화면은 그 평면을 보는 카메라다.
// 옷은 처음부터 끝까지 같은 DOM 요소 하나이며, 입고 벗는 것은 그 요소가 평면 위에서 자리를 옮기는 일이다.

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
  // 가까이(0)에서 옷장(1)까지, 카메라가 지금 어디쯤 있는지
  view: (v: number) => void;
  // 손에 든 옷이 코디 자리 위에 있는지(들고 있지 않으면 null), 그리고 아래 유리 막대 위에 와 있는지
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
  FIGURE_BOTTOM = 292,
  // 화면 아래쪽에 조작부가 놓이는 띠의 높이
  BAND = 130;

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
  private labels: { text: string; x: number; y: number }[] = [];
  private floorCtx: CanvasRenderingContext2D | null;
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
  private closetY = 0;
  private scrubbing = false;
  private shownView = -1;
  private hover: boolean | null = null;
  private hoverShelf = false;
  private shelfY = Infinity;
  private tension = 0;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private timers: number[] = [];
  private observer: ResizeObserver;
  private dateBig = '';
  private dateSmall = '';

  constructor(
    private root: HTMLElement,
    canvas: HTMLCanvasElement,
    private events: SpaceEvents,
  ) {
    this.floorCtx = canvas.getContext('2d');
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
    const a = this.wornAt(body);
    // 줄이 당겨지는 동안 코디 전체가 줄에 이끌려 살짝 내려앉는다.
    a.y += this.tension * 18;
    a.s -= this.tension * 0.04;
    return a;
  }
  private wornAt(body: Body) {
    if (body.dress) return { x: 4, y: -229 + body.h / 2, s: 1, r: 0 };
    switch (body.slot) {
      case 'outer':
        return { x: -62, y: -292 + body.h / 2, s: 1, r: -6 };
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
    this.refreshPicks();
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
            this.wear(pick.id);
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

  // ---- 카메라 ----
  toNear() {
    this.mode = 'near';
    this.focusSlot = null;
    this.goal = { x: 0, y: (FIGURE_TOP + FIGURE_BOTTOM) / 2, s: this.nearS };
    this.refreshPicks();
    this.events.mode('near');
    this.events.focus(null);
    this.kick();
  }
  toCloset(slot: Slot | null = null) {
    this.mode = 'closet';
    this.focusSlot = slot;
    // 자리를 고르지 않았으면 마지막으로 보던 옷장 위치로 돌아간다.
    let y = this.closetY;
    if (slot) {
      const rows = this.bodies.filter((b) => b.slot === slot).map((b) => b.homeY);
      if (rows.length)
        y = ((Math.min(...rows) + Math.max(...rows)) / 2) * 0.86;
    }
    this.closetY = clamp(y, this.minY, this.maxY);
    this.goal = { x: 0, y: this.closetY, s: this.closetS };
    this.refreshPicks();
    this.events.mode('closet');
    this.events.focus(slot);
    this.kick();
  }
  // 손잡이로 가까이(0)와 옷장(1) 사이를 훑는다. 놓을 때까지 카메라는 손을 그대로 따른다.
  scrub(v: number) {
    const t = clamp(v, 0, 1);
    this.scrubbing = true;
    this.cam.s = this.goal.s = this.nearS * (this.closetS / this.nearS) ** t;
    const near = (FIGURE_TOP + FIGURE_BOTTOM) / 2;
    this.cam.y = this.goal.y = near + (this.closetY - near) * t;
    this.cam.vs = this.cam.vy = 0;
    const mode: Mode = t < 0.5 ? 'near' : 'closet';
    if (mode !== this.mode) {
      this.mode = mode;
      this.focusSlot = null;
      this.refreshPicks();
      this.events.mode(mode);
      this.events.focus(null);
    }
    this.kick();
  }
  scrubEnd(v: number) {
    this.scrubbing = false;
    if (v < 0.5) this.toNear();
    else this.toCloset();
  }
  // 지금 코디와 색이 잘 맞는 후보 셋에 점을 찍는다.
  private refreshPicks() {
    const picks = new Set<Body>(),
      slot = this.focusSlot;
    if (slot && this.mode === 'closet') {
      const others = this.bodies.filter((b) => b.worn && b.slot !== slot);
      if (others.length)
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
          .forEach(({ body }) => picks.add(body));
    }
    for (const body of this.bodies) {
      if (picks.has(body)) body.el.dataset.pick = '1';
      else delete body.el.dataset.pick;
    }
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
    // 아래쪽 조작부 띠를 뺀 나머지가 코디가 놓이는 자리다.
    const room = this.H - top - bottom - BAND;
    this.yc = top + room / 2;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
    this.nearS = clamp(
      Math.min(this.W / 390, (room - 16) / (FIGURE_BOTTOM - FIGURE_TOP)),
      0.5,
      1.12,
    );
    this.closetS = Math.min(this.nearS * 0.59, this.W / (3 * CELL_W));
    // 전체 옷장이 조작부 띠에 가리지 않고 한 화면에 들어오는 배율
    this.farS = Math.min(
      this.closetS,
      (room - 40) / (this.maxY - this.minY + CELL_H + 60),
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
    // 손이 닿은 옷은 눌린 만큼 살짝 들어간다.
    const touched = gid ? this.byId.get(gid) : undefined;
    if (touched && !this.reduced) touched.vs -= 0.5;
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
          this.closetY = this.goal.y = clamp(this.goal.y, this.minY, this.maxY);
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
      else this.closetY = this.goal.y = clamp(this.goal.y, this.minY, this.maxY);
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
      this.closetY = this.goal.y = clamp(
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

  // 아래 유리 막대의 윗선(화면 y). 그 아래에 놓은 옷은 옷장으로 돌아간다.
  setShelf(y: number) {
    this.shelfY = y;
  }
  // 손에 든 옷을 지금 놓으면 입게 되는가. 유리 막대 위에 놓으면 벗고, 코디가 놓인 가운데 기둥 안이면 입는다.
  private onShelf() {
    const pointer = this.press ? this.pointers.get(this.press.id) : undefined;
    return !!pointer && pointer.y > this.shelfY;
  }
  private wouldWear(body: Body) {
    if (this.onShelf()) return false;
    return (
      Math.abs(body.x) < 200 &&
      body.y > FIGURE_TOP - 20 &&
      body.y < FIGURE_BOTTOM + 20
    );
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
    const shelf = inside === false && this.onShelf();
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
      // 놓은 자리가 코디 기둥 안이면 입고, 밖이면 옷장으로 돌아간다.
      if (this.wouldWear(body)) this.place(body);
      else body.worn = false;
      // 옷장에서 가져다 입었으면 코디로 돌아온다.
      if (this.mode === 'closet' && body.worn)
        this.timers.push(window.setTimeout(() => this.toNear(), 320));
    }
    this.setHover(null, null);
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

    // 카메라
    const cam = this.cam,
      free = !this.pinch && !this.scrubbing && this.press?.kind !== 'pan';
    if (free) {
      [cam.y, cam.vy] = ease(cam.y, cam.vy, this.goal.y, 120, 22);
      [cam.x, cam.vx] = ease(cam.x, cam.vx, this.goal.x, 120, 22);
    }
    if (!this.pinch && !this.scrubbing)
      [cam.s, cam.vs] = ease(cam.s, cam.vs, this.goal.s, 120, 22);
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
        // 끌려가는 방향으로 살짝 기운다.
        [body.r, body.vr] = ease(body.r, body.vr, clamp(body.vx * 0.012, -9, 9), 160, 18);
        this.setHover(body, this.wouldWear(body));
        // 코디 기둥 안에서는 입었을 때의 크기로, 밖에서는 옷장에 놓일 크기로 바뀐다.
        [body.s, body.vs] = ease(
          body.s,
          body.vs,
          this.hover ? 1.05 : body.homeScale * 1.08,
          220,
          24,
        );
        moving = true;
      } else {
        const a = this.anchor(body),
          // 입는 옷은 자리를 살짝 지나쳤다 내려앉고, 옷장으로 돌아가는 옷은 곧장 멈춘다.
          [cp, cs, cr] = body.worn ? [16, 14, 10] : [21, 22, 20];
        [body.x, body.vx] = ease(body.x, body.vx, a.x, 150, cp);
        [body.y, body.vy] = ease(body.y, body.vy, a.y, 150, cp);
        [body.s, body.vs] = ease(body.s, body.vs, a.s, 170, cs);
        [body.r, body.vr] = ease(body.r, body.vr, a.r, 150, cr);
        if (
          Math.abs(body.x - a.x) > 0.3 ||
          Math.abs(body.y - a.y) > 0.3 ||
          Math.abs(body.vx) + Math.abs(body.vy) > 3 ||
          Math.abs(body.s - a.s) > 0.002 ||
          Math.abs(body.vs) > 0.01 ||
          Math.abs(body.r - a.r) > 0.05 ||
          Math.abs(body.vr) > 0.6
        )
          moving = true;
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
      }
    }

    // 바닥은 카메라가 움직였을 때만 다시 그린다.
    const key = `${cam.x.toFixed(1)}|${cam.y.toFixed(1)}|${cam.s.toFixed(4)}|${this.W}|${this.H}`;
    if (key !== this.painted) {
      this.painted = key;
      this.paintFloor();
    }
    const view = clamp(
      Math.log(cam.s / this.nearS) / Math.log(this.closetS / this.nearS),
      0,
      1.2,
    );
    if (Math.abs(view - this.shownView) > 0.0005) {
      this.shownView = view;
      this.events.view(view);
    }
    this.events.tick();
    if (moving || this.press) this.kick();
  };

  // 유리 조작부 아래에 깔릴 그림: 주어진 자리(화면 좌표)에 지금의 바닥과 옷을 그대로 다시 그린다.
  paintScene(c: CanvasRenderingContext2D, rects: { x: number; y: number; w: number; h: number }[]) {
    const cam = this.cam,
      order = [...this.bodies].sort(
        (a, b) => Number(a.el.style.zIndex || 0) - Number(b.el.style.zIndex || 0),
      );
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
        if (body.el.dataset.leaving) c.globalAlpha = 0.28;
        c.drawImage(img, -body.w / 2, -body.h / 2, body.w, body.h);
        c.restore();
      }
      c.restore();
    }
  }

  // 바닥: 배경과 바닥에 인쇄된 글자. 카메라와 함께 움직인다.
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
    // 날짜는 오른쪽 끝을 맞춰, 그 옆으로 내려오는 줄과 겹치지 않게 한다.
    c.textAlign = 'right';
    c.fillStyle = '#101520';
    c.font = font(200, 150);
    if ('letterSpacing' in c) c.letterSpacing = '-7px';
    c.fillText(this.dateBig, 150, -262);
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    c.fillStyle = '#293244';
    c.font = font(600, 17);
    c.fillText(this.dateSmall, 140, -382);
    c.textAlign = 'left';
    // 옷장의 자리 이름은 물러난 만큼만 드러난다.
    c.globalAlpha = clamp(
      (Math.log(cam.s / this.nearS) / Math.log(this.closetS / this.nearS)) * 3,
      0,
      1,
    );
    c.font = font(600, 38);
    for (const label of this.labels) c.fillText(label.text, label.x, label.y);
    c.globalAlpha = 1;
  }
}
