import { useEffect, useMemo, useRef, useState } from 'react';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './space.css';
import { useStudio } from './studio';
import { GarmentPhoto, Icon, haptic, message } from './presentation';
import { Space, slotName, type Mode, type Slot } from './spaceEngine';

// 홈: 옷장과 오늘의 코디가 한 평면에 이어진 공간.
// 유리 막 안에 있는 옷이 오늘의 코디다. 옷을 막 안으로 끌어다 놓으면 입고, 밖으로 꺼내면 옷장으로 돌아간다.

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
    mix = useRef<HTMLButtonElement>(null),
    keep = useRef<HTMLButtonElement>(null),
    engine = useRef<Space | null>(null),
    nodes = useRef(new Map<string, HTMLElement>()),
    wornNow = useRef<string[] | null>(null);
  const [worn, setWorn] = useState<string[]>([]);
  const [mode, setMode] = useState<Mode>('near');
  const [held, setHeld] = useState<string | null>(null);
  const [focus, setFocus] = useState<Slot | null>(null);
  const [savedLook, setSavedLook] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [fresh, setFresh] = useState(() => !read(hintKey));

  useEffect(() => {
    if (!root.current || !canvas.current || !mix.current || !keep.current) return;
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
    });
    space.setBuds([
      { el: mix.current, half: 62, dye: 0 },
      { el: keep.current, half: 44, dye: 1 },
    ]);
    engine.current = space;
    return () => {
      space.destroy();
      engine.current = null;
    };
  }, []);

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
  useEffect(() => {
    engine.current?.setDirty(changed);
    engine.current?.setBudOn(0, items.length > 1 && !note);
    engine.current?.setBudOn(1, changed && !note);
  }, [changed, items.length, note]);

  // 한 번이라도 만지면 첫 안내는 사라진다.
  useEffect(() => {
    if (fresh && (held || mode === 'closet')) {
      setFresh(false);
      write(hintKey, '1');
    }
  }, [fresh, held, mode]);

  function say(text: string) {
    setNote(text);
    window.setTimeout(() => setNote(null), 1800);
  }
  async function save() {
    if (saving || worn.length < 2) return;
    setSaving(true);
    try {
      const now = new Date();
      await saveLook(`${now.getMonth() + 1}월 ${now.getDate()}일 코디`, worn);
      haptic('success');
      setSavedLook(look);
      engine.current?.settle();
      say('코디를 저장했어요');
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
  if (note) line = [note];
  else if (holding)
    line = [
      holding.name,
      worn.includes(holding.id)
        ? '막 밖에 놓으면 옷장으로 돌아가요'
        : '유리 막 안에 놓으면 입어요',
    ];
  else if (mode === 'closet' && focus)
    line = [
      slotName[focus] + ' 고르기',
      others
        ? '유리 방울이 맺힌 옷이 지금 코디와 색이 잘 맞아요'
        : '입을 옷을 누르세요',
    ];
  else if (mode === 'closet')
    line = ['내 옷장', '옷을 누르거나 유리 막 안으로 끌어다 놓으세요'];
  else if (fresh && items.length) line = ['옷을 누르면 바꿀 옷이 나와요'];
  const today = new Intl.DateTimeFormat('ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(new Date());

  return (
    <div
      className={'space' + (mode === 'closet' ? ' far' : '')}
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

      <button
        className="space-menu"
        data-hud
        aria-label="전체 메뉴"
        onClick={() => go('tools')}
      >
        <Icon name="grid" size={20} />
      </button>

      <button
        className="bud"
        data-hud
        ref={mix}
        onClick={() => {
          haptic('selection');
          engine.current?.shuffle();
        }}
      >
        다시 조합
      </button>
      <button
        className="bud keep"
        data-hud
        ref={keep}
        disabled={saving}
        onClick={() => void save()}
      >
        저장
      </button>

      <p
        className={'space-line' + (line && line.length === 1 && !note ? ' bare' : '')}
        aria-live="polite"
      >
        {line && (
          <>
            <strong>{line[0]}</strong>
            {line[1] && <span>{line[1]}</span>}
          </>
        )}
      </p>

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
