import { useEffect, useMemo, useRef, useState } from 'react';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './space.css';
import { useStudio } from './studio';
import { GarmentPhoto, haptic, message } from './presentation';
import { Space, slotName, type Mode, type Slot } from './spaceEngine';
import { Cord, type CordState } from './spaceControls';
import { Hud } from './spaceHud';

// 홈: 옷장과 오늘의 코디가 한 평면에 이어진 공간.
// 옷 뒤에는 아무것도 깔지 않는다. 조작부는 옷 위에 놓인 유리이고, 아래를 지나는 옷과 바닥을 굴절시켜 보여 준다.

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
  ['closet', '내 옷장'],
  ['saved', '저장한 코디'],
  ['ai', 'AI 코디'],
  ['shop', '쇼핑'],
  ['tools', '전체 메뉴'],
];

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
    glass = useRef<HTMLCanvasElement>(null),
    cordPath = useRef<SVGPathElement>(null),
    cordBead = useRef<SVGGElement>(null),
    cordKey = useRef<HTMLButtonElement>(null),
    dock = useRef<HTMLDivElement>(null),
    keep = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null),
    menuBox = useRef<HTMLDivElement>(null),
    engine = useRef<Space | null>(null),
    cord = useRef<Cord | null>(null),
    hud = useRef<Hud | null>(null),
    lastView = useRef(0),
    nodes = useRef(new Map<string, HTMLElement>()),
    wornNow = useRef<string[] | null>(null);
  const [worn, setWorn] = useState<string[]>([]);
  const [mode, setMode] = useState<Mode>('near');
  const [held, setHeld] = useState<string | null>(null);
  const [over, setOver] = useState<boolean | null>(null);
  const [shelf, setShelf] = useState(false);
  const [focus, setFocus] = useState<Slot | null>(null);
  const [pull, setPull] = useState<CordState>('idle');
  const [menu, setMenu] = useState(false);
  const [savedLook, setSavedLook] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fresh, setFresh] = useState(() => !read(hintKey));

  useEffect(() => {
    if (
      !root.current ||
      !canvas.current ||
      !glass.current ||
      !cordPath.current ||
      !cordBead.current ||
      !cordKey.current ||
      !dock.current ||
      !keep.current ||
      !panel.current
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
        hud.current?.setView(v);
        // 공간이 움직인 만큼 매달린 줄이 흔들린다.
        cord.current?.nudge((v - lastView.current) * 34);
        lastView.current = v;
      },
      over: (inside, onShelf) => {
        if (inside || onShelf) haptic('selection');
        setOver(inside);
        setShelf(onShelf);
      },
      // 옷이 움직이면 유리 아래 그림도 다시 읽는다.
      tick: () => hud.current?.kick(),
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
    hud.current = new Hud(
      {
        root: root.current,
        canvas: glass.current,
        dock: dock.current,
        keep: keep.current,
        panel: panel.current,
      },
      {
        scrub: (v) => space.scrub(v),
        end: (v) => space.scrubEnd(v),
        shelf: (y) => space.setShelf(y),
        paint: (ctx, rects) => space.paintScene(ctx, rects),
      },
    );
    return () => {
      space.destroy();
      cord.current?.destroy();
      hud.current?.destroy();
      engine.current = cord.current = hud.current = null;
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
  const byId = (id: string | null) => items.find((g) => g.id === id);
  const holding = byId(held);

  // 유리 조작부에 지금 상태를 알린다.
  useEffect(() => {
    hud.current?.setCarry(!!held, shelf);
  }, [held, shelf]);
  useEffect(() => {
    hud.current?.setSave(changed, saved);
  }, [changed, saved]);
  useEffect(() => {
    hud.current?.setMenu(menu, menuLinks.length);
    if (!menu) return;
    const outside = (e: PointerEvent) => {
      if (menuBox.current?.contains(e.target as Node)) return;
      // 바깥을 누른 것은 메뉴를 닫는 데만 쓰고, 공간으로 넘기지 않는다.
      e.stopPropagation();
      setMenu(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu(false);
        menuBox.current?.querySelector('button')?.focus();
      }
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', esc);
    };
  }, [menu]);

  // 한 번이라도 만지면 첫 안내는 사라진다.
  useEffect(() => {
    if (fresh && (held || mode === 'closet' || pull !== 'idle')) {
      setFresh(false);
      write(hintKey, '1');
    }
  }, [fresh, held, mode, pull]);

  async function save() {
    if (saving || saved || worn.length < 2) return;
    setSaving(true);
    try {
      const now = new Date();
      await saveLook(`${now.getMonth() + 1}월 ${now.getDate()}일 코디`, worn);
      haptic('success');
      setSavedLook(look);
      engine.current?.stamp();
      // 저장한 표시는 방울에서 잠깐 보여 주고 거둔다.
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1500);
    } catch (err) {
      notify(message(err));
    } finally {
      setSaving(false);
    }
  }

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
      shelf
        ? '놓으면 옷장으로 돌아가요'
        : over
          ? wearing
            ? '아래 유리에 놓으면 옷장으로 가요'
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
  else if (fresh && items.length)
    line = ['옷을 누르면 바꿀 옷이 나와요', '오른쪽 줄을 당기면 새로 조합해요'];
  const today = new Intl.DateTimeFormat('ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(new Date());
  const counts: Record<string, string> = {
    closet: `${garments.length}벌`,
    saved: `${outfits.length}개`,
  };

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
            hud.current?.kick();
          }}
        >
          <GarmentPhoto item={g} />
        </button>
      ))}

      <span className="sr-only" role="status">
        {saved ? '코디를 저장했어요' : ''}
      </span>
      {/* 유리: 옷 위에 놓인 조작부만 그린다. */}
      <canvas className="space-glass" ref={glass} aria-hidden="true" />

      <div className={'space-menu' + (menu ? ' open' : '')} data-hud ref={menuBox}>
        <button
          className="menu-key"
          aria-expanded={menu}
          aria-controls="space-menu-list"
          aria-label={menu ? '메뉴 닫기' : '메뉴 열기'}
          onClick={() => {
            haptic('selection');
            setMenu((now) => !now);
          }}
        >
          <i />
          <i />
        </button>
        <div className="menu-panel" ref={panel}>
          <nav id="space-menu-list" aria-label="메뉴" inert={!menu}>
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
                {counts[page] && <small>{counts[page]}</small>}
              </a>
            ))}
          </nav>
        </div>
      </div>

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

      <p className="space-line" aria-live="polite">
        {line && (
          <span className="line-in" key={line.join('|')}>
            <strong>{line[0]}</strong>
            {line[1] && <span>{line[1]}</span>}
          </span>
        )}
      </p>
      <button
        className="keep"
        data-hud
        ref={keep}
        disabled={saving}
        tabIndex={changed ? 0 : -1}
        aria-hidden={!changed && !saved}
        onClick={() => void save()}
      >
        {saved ? '저장됨' : '저장'}
      </button>
      <div
        className="gdock"
        data-hud
        ref={dock}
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
        <span className="gdock-a">코디</span>
        <span className="gdock-b">옷장</span>
        <span className="gdock-drop">옷장에 넣기</span>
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
