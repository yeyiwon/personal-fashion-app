import { useEffect, useMemo, useRef, useState } from 'react';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './space.css';
import { useStudio } from './studio';
import { GarmentPhoto, haptic, message } from './presentation';
import { Space, slotName, type Mode, type Slot } from './spaceEngine';
import { Cord, Rail, type CordState } from './spaceControls';

// 홈: 옷장과 오늘의 코디가 한 평면에 이어진 공간.
// 옷 뒤에는 아무것도 깔지 않는다. 조작부는 줄과 구슬로 만들고, 당기고 밀고 누르는 손에 물리적으로 반응한다.

const lookKey = 'wardrobe.stage.look.v1';
const hintKey = 'wardrobe.space.touched.v1';
const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 저장 공간을 쓸 수 없어도 화면은 계속 동작한다.
  }
};

const menuLinks: [string, string][] = [
  ['register', '옷 등록'],
  ['saved', '저장한 코디'],
  ['ai', 'AI 코디'],
  ['shop', '쇼핑'],
  ['tools', '전체 메뉴'],
];

const MENU_W = 236,
  MENU_H = 60 + menuLinks.length * 54;
// 왼쪽 위의 두 줄. 누르면 그 자리에서 판이 옆으로 먼저 퍼지고 아래로 쏟아진다.
function Menu({ go }: { go: (page: string) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null),
    panel = useRef<HTMLDivElement>(null),
    spring = useRef({ w: 44, h: 44, vw: 0, vh: 0, raf: 0, last: 0 });
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    const s = spring.current,
      [tw, th] = open ? [MENU_W, MENU_H] : [44, 44];
    const paint = () => {
      el.style.width = s.w.toFixed(1) + 'px';
      el.style.height = s.h.toFixed(1) + 'px';
      el.style.opacity = Math.min(1, Math.max(0, (s.w - 46) / 24)).toFixed(3);
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      s.w = tw;
      s.h = th;
      s.vw = s.vh = 0;
      paint();
      return;
    }
    // 가로와 세로가 서로 다른 빠르기로 움직여, 판이 굳은 상자가 아니라 무른 덩어리처럼 늘어난다.
    const [kw, cw, kh, ch] = open ? [520, 30, 250, 20] : [640, 46, 780, 52];
    const tick = (now: number) => {
      s.raf = 0;
      const dt = Math.min(0.032, Math.max(0.001, (now - s.last) / 1000));
      s.last = now;
      s.vw += (-kw * (s.w - tw) - cw * s.vw) * dt;
      s.w += s.vw * dt;
      s.vh += (-kh * (s.h - th) - ch * s.vh) * dt;
      s.h += s.vh * dt;
      if (
        Math.abs(s.w - tw) > 0.3 ||
        Math.abs(s.h - th) > 0.3 ||
        Math.abs(s.vw) > 4 ||
        Math.abs(s.vh) > 4
      )
        s.raf = requestAnimationFrame(tick);
      else {
        s.w = tw;
        s.h = th;
      }
      paint();
    };
    cancelAnimationFrame(s.raf);
    s.last = performance.now();
    s.raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(s.raf);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (box.current?.contains(e.target as Node)) return;
      // 바깥을 누른 것은 메뉴를 닫는 데만 쓰고, 공간으로 넘기지 않는다.
      e.stopPropagation();
      setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        box.current?.querySelector('button')?.focus();
      }
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div className={'space-menu' + (open ? ' open' : '')} data-hud ref={box}>
      <button
        className="menu-key"
        aria-expanded={open}
        aria-controls="space-menu-list"
        aria-label={open ? '메뉴 닫기' : '메뉴 열기'}
        onClick={() => {
          haptic('selection');
          setOpen((now) => !now);
        }}
      >
        <i />
        <i />
      </button>
      <div className="menu-panel" ref={panel}>
        <nav id="space-menu-list" aria-label="메뉴" inert={!open}>
          {menuLinks.map(([page, label], i) => (
            <a
              key={page}
              href={'#/' + page}
              style={{ '--i': i } as React.CSSProperties}
              onClick={(e) => {
                e.preventDefault();
                go(page);
              }}
            >
              {label}
            </a>
          ))}
        </nav>
      </div>
    </div>
  );
}

const RING = 2 * Math.PI * 15;
// 길게 누르면 고리가 차오르고, 다 차면 저장한다. 끌다가 스친 손가락으로는 저장되지 않는다.
function HoldToSave({
  done,
  busy,
  onSave,
}: {
  done: boolean;
  busy: boolean;
  onSave: () => void;
}) {
  const key = useRef<HTMLButtonElement>(null),
    arc = useRef<SVGCircleElement>(null),
    fill = useRef<SVGCircleElement>(null),
    save = useRef(onSave),
    state = useRef({ p: 0, down: false, fired: false, raf: 0, last: 0 });
  const [short, setShort] = useState(false);
  save.current = onSave;
  useEffect(() => () => cancelAnimationFrame(state.current.raf), []);

  function tick(now: number) {
    const s = state.current;
    s.raf = 0;
    const dt = Math.min(0.05, (now - s.last) / 1000);
    s.last = now;
    s.p = Math.min(1, Math.max(0, s.p + (s.down ? dt / 0.62 : -dt / 0.2)));
    arc.current?.setAttribute('stroke-dashoffset', String(RING * (1 - s.p)));
    fill.current?.setAttribute('r', (12.5 * s.p).toFixed(2));
    key.current?.style.setProperty('--press', s.p.toFixed(3));
    if (s.down && s.p >= 1 && !s.fired) {
      s.fired = true;
      s.down = false;
      save.current();
      return;
    }
    if (s.down || s.p > 0) s.raf = requestAnimationFrame(tick);
  }
  function release() {
    const s = state.current;
    if (!s.down) return;
    s.down = false;
    if (!s.fired && s.p > 0.06) {
      setShort(true);
      window.setTimeout(() => setShort(false), 1400);
    }
  }
  return (
    <button
      ref={key}
      className={'keep' + (done ? ' done' : '')}
      data-hud
      disabled={busy}
      aria-label="코디 저장"
      onPointerDown={(e) => {
        if (done || busy || (e.pointerType === 'mouse' && e.button !== 0)) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const s = state.current;
        s.down = true;
        s.fired = false;
        s.last = performance.now();
        if (!s.raf) s.raf = requestAnimationFrame(tick);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        // 키보드로 누른 경우는 바로 저장한다.
        if (e.detail === 0 && !done) onSave();
      }}
    >
      <span>{done ? '저장했어요' : short ? '조금 더 길게' : '길게 눌러 저장'}</span>
      <svg viewBox="-18 -18 36 36" aria-hidden="true">
        <circle className="track" r="15" />
        <circle className="fill" r={done ? 12.5 : 0} ref={fill} />
        <circle
          className="arc"
          r="15"
          ref={arc}
          strokeDasharray={RING}
          strokeDashoffset={done ? 0 : RING}
          transform="rotate(-90)"
        />
        <path className="tick" d="M-5.5 0.5 L-1.5 4.5 L6 -4" />
      </svg>
    </button>
  );
}

export default function SpaceHome({ go }: { go: (page: string) => void }) {
  const { garments, outfits, saveLook, notify } = useStudio();
  // 샘플 의류는 가장자리를 다듬은 사본을 쓴다(scripts/prepare-stage-images.py).
  const items = useMemo(
    () =>
      garments.map((g) =>
        g.image?.startsWith('/media/capsule/')
          ? {
              ...g,
              // BASE_URL을 붙여 하위 경로에 올린 미리보기에서도 그림을 찾는다.
              image:
                import.meta.env.BASE_URL +
                g.image.replace('/media/capsule/', 'media/stage/'),
            }
          : g,
      ),
    [garments],
  );
  const root = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    cordPath = useRef<SVGPathElement>(null),
    cordBead = useRef<SVGGElement>(null),
    cordKey = useRef<HTMLButtonElement>(null),
    railEl = useRef<HTMLDivElement>(null),
    railDone = useRef<SVGPathElement>(null),
    railRest = useRef<SVGPathElement>(null),
    railBead = useRef<HTMLSpanElement>(null),
    engine = useRef<Space | null>(null),
    cord = useRef<Cord | null>(null),
    rail = useRef<Rail | null>(null),
    lastView = useRef(0),
    nodes = useRef(new Map<string, HTMLElement>()),
    wornNow = useRef<string[] | null>(null);
  const [worn, setWorn] = useState<string[]>([]);
  const [mode, setMode] = useState<Mode>('near');
  const [held, setHeld] = useState<string | null>(null);
  const [over, setOver] = useState<boolean | null>(null);
  const [focus, setFocus] = useState<Slot | null>(null);
  const [pull, setPull] = useState<CordState>('idle');
  const [savedLook, setSavedLook] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fresh, setFresh] = useState(() => !read(hintKey));

  useEffect(() => {
    if (
      !root.current ||
      !canvas.current ||
      !cordPath.current ||
      !cordBead.current ||
      !cordKey.current ||
      !railEl.current ||
      !railDone.current ||
      !railRest.current ||
      !railBead.current
    )
      return;
    const space = new Space(root.current, canvas.current, {
      worn: (ids) => {
        // 처음 구성된 코디를 저장된 상태의 기준으로 삼는다.
        if (!wornNow.current) setSavedLook(ids.join('|'));
        wornNow.current = ids;
        setWorn(ids);
      },
      mode: setMode,
      hold: setHeld,
      focus: setFocus,
      view: (v) => {
        rail.current?.set(v);
        // 공간이 움직인 만큼 매달린 줄이 흔들린다.
        cord.current?.nudge((v - lastView.current) * 34);
        lastView.current = v;
        // 옷장 쪽으로 물러난 만큼 조작부 밑을 바닥색으로 덮고, 양 끝 글자의 굵기를 옮긴다.
        root.current?.style.setProperty('--view', Math.min(1, v * 2).toFixed(3));
        root.current?.style.setProperty('--v', Math.min(1, v).toFixed(3));
      },
      over: (inside) => {
        if (inside) haptic('selection');
        setOver(inside);
      },
    });
    engine.current = space;
    cord.current = new Cord(cordPath.current, cordBead.current, cordKey.current, {
      pull: () => {
        haptic('success');
        space.shuffle();
      },
      state: (next) => {
        if (next === 'armed') haptic('selection');
        setPull(next);
      },
      tension: (amount) => space.tense(amount),
    });
    rail.current = new Rail(
      railEl.current,
      railDone.current,
      railRest.current,
      railBead.current,
      { scrub: (v) => space.scrub(v), end: (v) => space.scrubEnd(v) },
    );
    return () => {
      space.destroy();
      cord.current?.destroy();
      rail.current?.destroy();
      engine.current = cord.current = rail.current = null;
    };
  }, []);

  // 줄은 오른쪽 가장자리에 매달린다. 옷장을 볼 때는 위로 말려 올라가 옷을 가리지 않는다.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const place = () => {
      const top = Number.parseFloat(getComputedStyle(el).paddingTop) || 0,
        h = el.clientHeight;
      // 넓은 화면에서는 줄이 코디 곁에 머문다.
      cord.current?.place(
        Math.min(el.clientWidth - 28, el.clientWidth / 2 + 252),
        top + (mode === 'near' ? Math.min(236, Math.max(150, h * 0.29)) : 70),
      );
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(el);
    return () => observer.disconnect();
  }, [mode]);

  useEffect(() => {
    let ids = wornNow.current;
    if (!ids) {
      try {
        ids = JSON.parse(read(lookKey) ?? '[]') as string[];
      } catch {
        ids = [];
      }
      if (!Array.isArray(ids) || !ids.length) ids = outfits[0]?.garmentIds ?? [];
    }
    engine.current?.setItems(items, nodes.current, ids);
    // 옷 목록이 바뀔 때만 다시 구성한다. 저장된 코디는 첫 구성에만 쓴다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  const look = worn.join('|');
  useEffect(() => {
    if (wornNow.current) write(lookKey, JSON.stringify(worn));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [look]);
  const changed = savedLook !== null && look !== savedLook && worn.length >= 2;

  // 한 번이라도 만지면 첫 안내는 사라진다.
  useEffect(() => {
    if (fresh && (held || mode === 'closet' || pull !== 'idle')) {
      setFresh(false);
      write(hintKey, '1');
    }
  }, [fresh, held, mode, pull]);

  async function save() {
    if (saving || worn.length < 2) return;
    setSaving(true);
    try {
      const now = new Date();
      await saveLook(`${now.getMonth() + 1}월 ${now.getDate()}일 코디`, worn);
      haptic('success');
      setSavedLook(look);
      engine.current?.stamp();
      // 저장한 표시는 고리 자리에서 잠깐 보여 주고 거둔다.
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1800);
    } catch (err) {
      notify(message(err));
    } finally {
      setSaving(false);
    }
  }

  const byId = (id: string | null) => items.find((g) => g.id === id);
  const holding = byId(held);
  // 고르는 자리 말고 다른 옷을 입고 있어야 색을 견줄 기준이 생긴다.
  const others = worn.some((id) => {
    const g = byId(id);
    return g && focus && slotName[focus] !== g.category && !(focus === 'top' && g.category === '원피스') && !(focus === 'outer' && g.category === '아우터') && !(focus === 'etc' && g.category === '기타');
  });
  let line: [string, string?] | null = null;
  if (pull !== 'idle')
    line = [
      '다시 조합',
      pull === 'armed' ? '놓으면 새로 조합해요' : '아래로 더 당기세요',
    ];
  else if (holding) {
    const wearing = worn.includes(holding.id);
    line = [
      holding.name,
      over
        ? wearing
          ? '놓으면 제자리로 돌아가요'
          : '놓으면 입어요'
        : wearing
          ? '놓으면 옷장으로 돌아가요'
          : '코디 위로 가져가면 입어요',
    ];
  } else if (mode === 'closet' && focus)
    line = [
      slotName[focus] + ' 고르기',
      others ? '점 찍힌 옷이 색이 잘 맞아요' : '입을 옷을 누르세요',
    ];
  else if (mode === 'closet') line = ['내 옷장', '옷을 누르면 입어요'];
  else if (fresh && items.length)
    line = ['옷을 누르면 바꿀 옷이 나와요', '오른쪽 줄을 당기면 새로 조합해요'];
  const today = new Intl.DateTimeFormat('ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(new Date());

  return (
    <div
      className={
        'space' +
        (mode === 'closet' ? ' far' : '') +
        (holding ? ' carrying' : '')
      }
      ref={root}
    >
      <canvas ref={canvas} aria-hidden="true" />
      <h1 className="sr-only">오늘의 코디, {today}</h1>
      {items.map((g) => (
        <button
          key={g.id}
          className="g"
          data-gid={g.id}
          ref={(el) => {
            if (el) nodes.current.set(g.id, el);
            else nodes.current.delete(g.id);
          }}
          aria-pressed={worn.includes(g.id)}
          aria-label={`${g.name}, ${g.category}, ${worn.includes(g.id) ? '입는 중' : '옷장'}`}
          onClick={(e) => {
            // 손가락과 마우스는 공간 쪽에서 처리하고, 여기서는 키보드로 누른 경우만 받는다.
            if (e.detail === 0) engine.current?.activate(g.id);
          }}
          onFocus={(e) => {
            if (e.currentTarget.matches(':focus-visible'))
              engine.current?.reveal(g.id);
          }}
          onLoadCapture={(e) => {
            const img = e.target as HTMLImageElement;
            if (img.naturalWidth)
              engine.current?.setAspect(g.id, img.naturalWidth / img.naturalHeight);
          }}
        >
          <GarmentPhoto item={g} />
        </button>
      ))}

      <span className="sr-only" role="status">
        {saved ? '코디를 저장했어요' : ''}
      </span>
      <div className="space-shade" aria-hidden="true" />
      <Menu go={go} />

      <svg className="space-cord" aria-hidden="true">
        <path ref={cordPath} />
        <g ref={cordBead} data-state="idle">
          <circle r="15" />
          <path d="M-5 -2.2 0 2.8 5 -2.2" />
        </g>
      </svg>
      <button
        className="cord-key"
        data-hud
        ref={cordKey}
        aria-label="다시 조합"
        onClick={(e) => {
          if (e.detail !== 0) return;
          cord.current?.tug();
          engine.current?.shuffle();
        }}
      />

      <div className="space-foot">
        <div className="foot-row">
          <p className="space-line" aria-live="polite">
            {line && (
              <span className="line-in" key={line.join('|')}>
                <strong>{line[0]}</strong>
                {line[1] && <span>{line[1]}</span>}
              </span>
            )}
          </p>
          {(changed || saved) && !holding && (
            <HoldToSave done={saved} busy={saving} onSave={() => void save()} />
          )}
        </div>
        <div className="foot-row">
          <button
            className="rail-end"
            data-hud
            aria-current={mode === 'near' ? 'true' : undefined}
            onClick={() => engine.current?.toNear()}
          >
            코디
          </button>
          <div
            className="rail"
            data-hud
            ref={railEl}
            role="slider"
            tabIndex={0}
            aria-label="코디에서 옷장까지"
            aria-valuemin={0}
            aria-valuemax={1}
            aria-valuenow={mode === 'near' ? 0 : 1}
            aria-valuetext={mode === 'near' ? '코디' : '옷장'}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'Home')
                engine.current?.toNear();
              else if (e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'End')
                engine.current?.toCloset();
              else return;
              e.preventDefault();
            }}
          >
            <svg aria-hidden="true">
              <path className="rest" ref={railRest} />
              <path className="done" ref={railDone} />
            </svg>
            <span className="rail-bead" ref={railBead} />
          </div>
          <button
            className="rail-end"
            data-hud
            aria-current={mode === 'closet' ? 'true' : undefined}
            onClick={() => engine.current?.toCloset()}
          >
            옷장
          </button>
        </div>
      </div>

      {!items.length && (
        <section className="space-empty" data-hud>
          <h2>아직 등록한 옷이 없어요</h2>
          <p>옷을 찍어 올리면 이 공간에 놓이고, 바로 코디할 수 있어요.</p>
          <button onClick={() => go('register')}>첫 옷 등록</button>
        </section>
      )}
    </div>
  );
}
