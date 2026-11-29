import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './stage.css';
import { useStudio, type StudioGarment } from './studio';
import { GarmentPhoto, Icon, haptic, message } from './presentation';

// 홈: 오늘의 코디 한 벌을 실제 의류 사진으로 눕혀 보여 주고, 옷을 옆으로 밀어 바꾼다.

type Slot = 'outer' | 'top' | 'bottom' | 'shoes';
const slotOrder: Slot[] = ['outer', 'top', 'bottom', 'shoes'];
const slotLabel: Record<Slot, string> = {
  outer: '겉옷',
  top: '상의',
  bottom: '하의',
  shoes: '신발',
};
// 한 칸을 넘길 때 이동하는 거리(무대 너비 대비)
const spacingRatio: Record<Slot, number> = {
  outer: 0.78,
  top: 0.66,
  bottom: 0.58,
  shoes: 0.52,
};
// 겹침 순서: 고른 옷끼리만 앞뒤가 있고, 옆에서 대기하는 옷은 모두 뒤로 보낸다.
const slotDepth: Record<Slot, number> = { outer: 1, top: 3, bottom: 2, shoes: 4 };
const lookKey = 'wardrobe.stage.look.v1';
const hintKey = 'wardrobe.stage.swiped.v1';

const mod = (value: number, n: number) => ((value % n) + n) % n;
const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));
const reducedMotion = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches;

interface ReelHandle {
  spinTo: (index: number, extraTurn?: boolean) => void;
  nudge: () => void;
}
interface ReelProps {
  slot: Slot;
  items: (StudioGarment | null)[];
  index: number;
  spacing: number;
  off?: boolean;
  onSettle: (slot: Slot, index: number) => void;
  onTouch: (slot: Slot) => void;
  onSwipe: () => void;
}

const Reel = forwardRef<ReelHandle, ReelProps>(function Reel(
  { slot, items, index, spacing, off = false, onSettle, onTouch, onSwipe },
  ref,
) {
  const root = useRef<HTMLDivElement>(null);
  const n = items.length;
  const motion = useRef({
    pos: index,
    vel: 0,
    target: index,
    dragging: false,
    frame: 0,
    last: 0,
    startX: 0,
    startPos: 0,
    lastX: 0,
    lastT: 0,
    moved: 0,
  });
  const spacingRef = useRef(spacing);
  spacingRef.current = spacing;

  const paint = useCallback(() => {
    const el = root.current;
    if (!el || !n) return;
    const m = motion.current;
    const tilt = clamp(m.vel * -1.5, -6, 6);
    for (let i = 0; i < el.children.length; i++) {
      const piece = el.children[i] as HTMLElement;
      let d = mod(i - m.pos, n);
      if (d > n / 2) d -= n;
      const near = Math.abs(d);
      if (near > 1.7) {
        piece.style.visibility = 'hidden';
        continue;
      }
      const focus = 1 - Math.min(1, near);
      piece.style.visibility = 'visible';
      piece.style.zIndex = focus > 0.5 ? String(slotDepth[slot]) : '-1';
      piece.style.transform =
        `translate3d(${(d * spacingRef.current).toFixed(2)}px,0,0) ` +
        `rotate(${(tilt * focus).toFixed(2)}deg) ` +
        `scale(${(0.8 + 0.2 * focus).toFixed(3)})`;
      piece.style.setProperty('--focus', focus.toFixed(3));
    }
  }, [n, slot]);

  const settle = useCallback(() => {
    const m = motion.current;
    m.pos = m.target;
    m.vel = 0;
    paint();
    onSettle(slot, mod(m.target, n));
  }, [n, onSettle, paint, slot]);

  const run = useCallback(() => {
    const m = motion.current;
    cancelAnimationFrame(m.frame);
    m.last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.032, (now - m.last) / 1000);
      m.last = now;
      if (!m.dragging) {
        const pull = -150 * (m.pos - m.target) - 21 * m.vel;
        m.vel += pull * dt;
        m.pos += m.vel * dt;
        if (Math.abs(m.pos - m.target) < 0.002 && Math.abs(m.vel) < 0.02) {
          settle();
          return;
        }
      }
      paint();
      m.frame = requestAnimationFrame(step);
    };
    m.frame = requestAnimationFrame(step);
  }, [paint, settle]);

  const moveTo = useCallback(
    (target: number) => {
      const m = motion.current;
      m.target = target;
      if (reducedMotion()) settle();
      else run();
    },
    [run, settle],
  );

  useImperativeHandle(
    ref,
    () => ({
      spinTo(next, extraTurn = false) {
        if (!n) return;
        const m = motion.current;
        const here = Math.round(m.pos);
        let steps = mod(next - here, n);
        if (extraTurn && n > 1 && steps < 2) steps += n;
        moveTo(here + steps);
      },
      nudge() {
        if (n < 2 || reducedMotion()) return;
        motion.current.vel = 2.4;
        run();
      },
    }),
    [moveTo, n, run],
  );

  // 옷 목록이 바뀌면 현재 선택 위치에서 다시 그린다.
  useLayoutEffect(() => {
    const m = motion.current;
    cancelAnimationFrame(m.frame);
    m.pos = m.target = index;
    m.vel = 0;
    paint();
    return () => cancelAnimationFrame(m.frame);
    // index는 정착 시 외부 상태와 이미 일치하므로 목록 변화에만 반응한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, paint, spacing]);

  function down(e: ReactPointerEvent<HTMLDivElement>) {
    if (off || !n || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const m = motion.current;
    e.currentTarget.setPointerCapture(e.pointerId);
    m.dragging = true;
    m.startX = m.lastX = e.clientX;
    m.startPos = m.pos;
    m.lastT = performance.now();
    m.moved = 0;
    m.vel = 0;
    onTouch(slot);
    run();
  }
  function move(e: ReactPointerEvent<HTMLDivElement>) {
    const m = motion.current;
    if (!m.dragging) return;
    const now = performance.now(),
      dt = Math.max(1, now - m.lastT) / 1000,
      dx = e.clientX - m.lastX;
    m.moved = Math.max(m.moved, Math.abs(e.clientX - m.startX));
    if (n > 1) {
      m.pos = m.startPos - (e.clientX - m.startX) / spacingRef.current;
      m.vel = 0.7 * m.vel + 0.3 * (-dx / spacingRef.current / dt);
    } else {
      // 한 벌뿐이면 살짝 끌려오다 제자리로 돌아간다.
      m.pos =
        m.startPos - ((e.clientX - m.startX) / spacingRef.current) * 0.18;
    }
    m.lastX = e.clientX;
    m.lastT = now;
  }
  function up(e: ReactPointerEvent<HTMLDivElement>) {
    const m = motion.current;
    if (!m.dragging) return;
    m.dragging = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
    const start = Math.round(m.startPos);
    const before = mod(start, Math.max(1, n));
    if (n > 1) {
      const projected = m.pos + clamp(m.vel, -6, 6) * 0.16;
      m.target = clamp(Math.round(projected), start - 2, start + 2);
    } else m.target = start;
    if (n > 1 && m.moved < 6 && items[before] === null) m.target = start + 1;
    if (mod(m.target, Math.max(1, n)) !== before) {
      haptic('selection');
      onSwipe();
    }
    if (reducedMotion()) settle();
  }
  function key(e: KeyboardEvent<HTMLDivElement>) {
    if (off || n < 2) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    onTouch(slot);
    onSwipe();
    moveTo(Math.round(motion.current.target) + (e.key === 'ArrowRight' ? 1 : -1));
  }

  const current = items[mod(index, Math.max(1, n))];
  return (
    <div
      ref={root}
      className={'reel reel-' + slot + (off ? ' off' : '')}
      role="group"
      aria-roledescription="옷 고르기"
      aria-label={
        slotLabel[slot] + ': ' + (current ? current.name : '입지 않음')
      }
      aria-hidden={off || undefined}
      tabIndex={off || !n ? -1 : 0}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={key}
    >
      {items.map((item, i) =>
        item ? (
          <div
            key={item.id}
            className={'piece' + (item.category === '원피스' ? ' dress' : '')}
            aria-hidden={i !== mod(index, n) || undefined}
          >
            <GarmentPhoto item={item} />
          </div>
        ) : (
          <div key="none" className="piece none" aria-hidden="true">
            <span>
              <Icon name="plus" size={18} />
              겉옷
            </span>
          </div>
        ),
      )}
    </div>
  );
});

function ShuffleIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 7h3c4 0 6 10 10 10h5" />
      <path d="M3 17h3c1.400 0 2.500-1.200 3.500-2.800M21 7h-5c-1.300 0-2.400 1-3.400 2.500" />
      <path d="m18 4 3 3-3 3M18 14l3 3-3 3" />
    </svg>
  );
}

type Picks = Record<Slot, number>;

export default function Stage({ go }: { go: (page: string) => void }) {
  const { garments, outfits, saveLook, notify } = useStudio();
  const pools = useMemo(() => {
    // 샘플 의류는 가장자리를 다듬은 사본을 쓴다(scripts/prepare-stage-images.py).
    const staged = garments.map((g) =>
      g.image?.startsWith('/media/capsule/')
        ? { ...g, image: g.image.replace('/media/capsule/', '/media/stage/') }
        : g,
    );
    const of = (...categories: string[]) =>
      staged.filter((g) => categories.includes(g.category));
    const outers = of('아우터');
    return {
      outer: (outers.length ? [null, ...outers] : []) as (StudioGarment | null)[],
      top: of('상의', '원피스') as (StudioGarment | null)[],
      bottom: of('하의') as (StudioGarment | null)[],
      shoes: of('신발') as (StudioGarment | null)[],
    };
  }, [garments]);

  const [picks, setPicks] = useState<Picks>(() => {
    const find = (slot: Slot, ids: string[]) =>
      Math.max(
        0,
        pools[slot].findIndex((g) => g !== null && ids.includes(g.id)),
      );
    let ids: string[] = [];
    try {
      ids = JSON.parse(localStorage.getItem(lookKey) ?? '[]') as string[];
    } catch {
      ids = [];
    }
    if (!Array.isArray(ids) || !ids.length) ids = outfits[0]?.garmentIds ?? [];
    return {
      outer: find('outer', ids),
      top: find('top', ids),
      bottom: find('bottom', ids),
      shoes: find('shoes', ids),
    };
  });
  const [active, setActive] = useState<Slot>('top');
  const [hint, setHint] = useState(() => {
    try {
      return !localStorage.getItem(hintKey);
    } catch {
      return true;
    }
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [width, setWidth] = useState(390);
  const figure = useRef<HTMLDivElement>(null);
  const reels = useRef<Partial<Record<Slot, ReelHandle | null>>>({});

  useLayoutEffect(() => {
    const el = figure.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const chosen = (slot: Slot) => {
    const pool = pools[slot];
    return pool.length ? pool[mod(picks[slot], pool.length)] : null;
  };
  const top = chosen('top');
  const dress = top?.category === '원피스';
  const worn = slotOrder
    .filter((slot) => !(dress && slot === 'bottom'))
    .map((slot) => chosen(slot))
    .filter((g): g is StudioGarment => g !== null);
  const wornIds = worn.map((g) => g.id).join('|');

  useEffect(() => {
    try {
      localStorage.setItem(lookKey, JSON.stringify(wornIds.split('|')));
    } catch {
      // 저장 공간을 쓸 수 없어도 화면은 계속 동작한다.
    }
  }, [wornIds]);

  // 첫 방문에는 상의를 한 번 흔들어 옆으로 넘길 수 있음을 알린다.
  useEffect(() => {
    if (!hint) return;
    const timer = window.setTimeout(() => reels.current.top?.nudge(), 700);
    return () => window.clearTimeout(timer);
  }, [hint]);

  const settle = useCallback((slot: Slot, index: number) => {
    setPicks((prev) => (prev[slot] === index ? prev : { ...prev, [slot]: index }));
  }, []);
  const swiped = useCallback(() => {
    setHint((shown) => {
      if (shown)
        try {
          localStorage.setItem(hintKey, '1');
        } catch {
          // 무시
        }
      return false;
    });
  }, []);

  function shuffle() {
    const order = slotOrder.filter(
      (slot) => pools[slot].length > 1 && !(dress && slot === 'bottom'),
    );
    if (!order.length) return;
    haptic('selection');
    order.forEach((slot, i) => {
      const pool = pools[slot];
      let next = Math.floor(Math.random() * pool.length);
      if (next === mod(picks[slot], pool.length)) next = (next + 1) % pool.length;
      window.setTimeout(() => reels.current[slot]?.spinTo(next, true), i * 90);
    });
    swiped();
  }
  async function save() {
    if (saving || worn.length < 2) return;
    setSaving(true);
    try {
      const now = new Date();
      await saveLook(
        `${now.getMonth() + 1}월 ${now.getDate()}일 코디`,
        worn.map((g) => g.id),
      );
      haptic('success');
      // 저장 확인은 제목이나 옷을 가리지 않도록 옷 이름 자리에서 보여 준다.
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2600);
    } catch (err) {
      notify(message(err));
    } finally {
      setSaving(false);
    }
  }

  const focused = chosen(active);
  const bare = active === 'outer' && focused === null;
  const today = new Intl.DateTimeFormat('ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(new Date());
  const empty = !pools.top.length && !pools.bottom.length;

  return (
    <div
      className="stage"
      style={{ ['--tint' as string]: top?.color ?? '#C6D2E4' }}
    >
      <header className="stage-head">
        <div>
          <h1>오늘의 코디</h1>
          <p>{today}</p>
        </div>
        <button
          className="stage-menu"
          aria-label="전체 메뉴"
          onClick={() => go('tools')}
        >
          <Icon name="grid" size={20} />
        </button>
      </header>

      {empty ? (
        <section className="stage-empty">
          <h2>아직 등록한 옷이 없어요</h2>
          <p>옷을 찍어 올리면 여기에서 바로 코디할 수 있어요.</p>
          <button onClick={() => go('register')}>첫 옷 등록</button>
        </section>
      ) : (
        <>
          <div className="figure" ref={figure}>
            <i className="glow" aria-hidden="true" />
            <i className="floor" aria-hidden="true" />
            {slotOrder.map((slot) =>
              pools[slot].length ? (
                <Reel
                  key={slot}
                  ref={(handle) => {
                    reels.current[slot] = handle;
                  }}
                  slot={slot}
                  items={pools[slot]}
                  index={picks[slot]}
                  spacing={Math.round(width * spacingRatio[slot])}
                  off={slot === 'bottom' && dress}
                  onSettle={settle}
                  onTouch={setActive}
                  onSwipe={swiped}
                />
              ) : null,
            )}
          </div>

          <div className="caption">
            <div aria-live="polite">
              {saved ? (
                <>
                  <strong>코디를 저장했어요</strong>
                  <span>저장한 코디에서 다시 볼 수 있어요</span>
                </>
              ) : hint ? (
                <>
                  <strong>옷을 옆으로 밀어 보세요</strong>
                  <span>상의, 하의, 신발을 따로 바꿀 수 있어요</span>
                </>
              ) : bare ? (
                <>
                  <strong>겉옷 없이 입기</strong>
                  <span>왼쪽 + 를 누르면 겉옷을 걸쳐요</span>
                </>
              ) : focused ? (
                <>
                  <strong>{focused.name}</strong>
                  <span>{focused.material ?? focused.category}</span>
                </>
              ) : null}
            </div>
            {active === 'outer' && focused && !hint && !saved && (
              <button
                className="strip"
                onClick={() => reels.current.outer?.spinTo(0)}
              >
                겉옷 빼기
              </button>
            )}
            <ul className="swatches" aria-label="이 코디의 색">
              {worn.map((g) => (
                <li key={g.id} style={{ background: g.color }} title={g.name} />
              ))}
            </ul>
          </div>
        </>
      )}

      <nav className="stage-dock" aria-label="홈 동작">
        <button onClick={() => go('closet')}>
          <Icon name="closet" size={20} />
          옷장
        </button>
        <button className="mix" onClick={shuffle} disabled={empty}>
          <ShuffleIcon />
          다시 조합
        </button>
        <button onClick={() => void save()} disabled={empty || saving}>
          <Icon name="save" size={20} />
          저장
        </button>
      </nav>
    </div>
  );
}
