import { Select } from "./ui/choices";
import { Button, TextField, Toggle, Disclosure } from "./ui/controls";
import { testWardrobe } from './studio';
import {
  useState,
  useRef,
  useEffect,
  useMemo,
  type CSSProperties,
  type FormEvent,
} from 'react';
import {
  useStudio,
  useScopedState,
  type PageProps,
  type StudioGarment,
} from './studio';
import { GarmentPhoto, Icon } from './presentation';
import {
  affinity,
  arrange,
  harmonyNotes,
  shuffleLook,
  suggestions,
  climates,

  firstConditions,
  firstPreferences,
  idsToItems,
  occasions,
  paletteChoices,
  type Conditions,
  type Harmony,
} from './lookEngine';
import { DiaryPage } from './LookDiary';
import { getForecast, forecastCities, type ForecastCity } from './forecast';
import {
  deviceStylistAvailable,
  type StyleTool,
} from './stylistActions';
import { interpret } from './agent/modelRouter';
import { executeOutfit } from './agent/outfitAgent';
import {wardrobeColors} from './fashionColors';
import {ContinuousColorLens} from './ui/ContinuousColorLens';
import {GarmentTile} from './WardrobeGrid';
import { tryOnHome,requestWardrobeColor } from './agent/homeSelection';
import './looks.css';
import StylingGallery from './StylingGallery';

export function LookHead({ title, text }: { title: string; text?: string }) {
  return (
    <header className="lk-head">
      <h1>{title}</h1>
      {text && <p>{text}</p>}
    </header>
  );
}

export function Miniatures({ items }: { items: StudioGarment[] }) {
  return (
    <div className="lk-minis">
      {items.map((g) => (
        <span key={g.id} title={g.name} data-garment-id={g.id}>
          <GarmentPhoto item={g} />
        </span>
      ))}
    </div>
  );
}

function Picker<T extends string>({
  label,
  values,
  value,
  change,
}: {
  label: string;
  values: readonly T[];
  value: T;
  change: (next: T) => void;
}) {
  return (
    <fieldset className="lk-fieldset">
      <legend>{label}</legend>
      <div className="lk-pills">
        {values.map((v) => (
          <Button variant="custom"
            type="button"
            aria-pressed={value === v}
            className={value === v ? 'active' : ''}
            key={v}
            onClick={() => change(v)}
          >
            {v}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

function Empty({ go }: Pick<PageProps, 'go'>) {
  return (
    <div className="lk-empty">
      <Icon name="closet" size={36} />
      <h2>코디에 사용할 옷을 추가해 주세요</h2>
      <p>입을 수 있는 의류가 생기면 조합이 여기에 표시돼요.</p>
      <Button variant="primary" className="lk-main" onClick={() => go('closet')}>
        옷장 열기
      </Button>
    </div>
  );
}

function flatSlot(category: string) {
  return (
    {
      상의: 'top',
      하의: 'bottom',
      아우터: 'outer',
      원피스: 'dress',
      신발: 'shoes',
      가방: 'bag',
      기타: 'extra',
    } as Record<string, string>
  )[category];
}

function LookBoard({
  items,
  active,
  locked,
  select,
  onSwipe,
}: {
  items: StudioGarment[];
  active?: string;
  locked?: string[];
  select?: (id: string) => void;
  onSwipe?: () => void;
}) {
  const origin = useRef({ x: 0, y: 0 });
  return (
    <div
      className={
        'lk-board ' +
        (items.some((g) => g.category === '원피스') ? 'is-dress ' : '') +
        (items.length === 1 ? 'solo' : '')
      }
      onTouchStart={(e) => {
        origin.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - origin.current.x,
          dy = e.changedTouches[0].clientY - origin.current.y;
        if (onSwipe && Math.abs(dx) > 75 && Math.abs(dy) < 45) onSwipe();
      }}
    >
      {items.map((g) => (
        <Button variant="custom"
          type="button"
          aria-label={g.name + ' 선택'}
          aria-pressed={active === g.id}
          key={g.id}
          className={
            'lk-piece lk-' +
            flatSlot(g.category) +
            (active === g.id ? ' is-active' : '')
          }
          onClick={() => select?.(g.id)}
          disabled={!select}
        >
          <GarmentPhoto item={g} />
          {locked?.includes(g.id) && (
            <span className="lk-pin" aria-label="고정됨">
              ✦
            </span>
          )}
        </Button>
      ))}
      <div className="lk-board-palette" aria-label="코디 색상">
        {items.map((g) => (
          <i title={g.name} key={g.id} style={{ background: g.color }} />
        ))}
      </div>
    </div>
  );
}

function OutfitComposer({ page, go }: PageProps) {
  const {
    garments,
    outfits,
    selectedIds,
    setSelectedIds,
    setEditLookId,
    saveLook,
    notify,
  } = useStudio();
  const [conditions, setConditions] = useScopedState<Conditions>(
    'look.conditions',
    firstConditions,
  );
  const [pref] = useScopedState('look.preferences', firstPreferences);
  const [color, setColor] = useScopedState('look.color', paletteChoices[0].hex);
  const [wearRows] = useScopedState<{ garmentIds: string[] }[]>(
    'look.wear',
    [],
  );
  const signals = affinity(outfits, wearRows);
  const [harmony, setHarmony] = useScopedState<Harmony>(
    'look.harmony',
    '톤온톤',
  );
  const [pinned, setPinned] = useScopedState<string[]>('look.pinned', []);
  const [override, setOverride] = useScopedState<Record<string, string>>(
    'look.overrides',
    {},
  );
  const [variation, setVariation] = useScopedState('look.variation', 0);
  const [source, setSource] = useScopedState<'ai' | 'colors'>(
    'look.source',
    'ai',
  );
  const [active, setActive] = useState('');
  const [editingSave, setEditingSave] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const subset = garments.filter((g) => g.condition !== '수선 필요');
  const inColor = page === 'colors' || page === 'palette';
  const result = page === 'result';
  const fromColor = inColor || (result && source === 'colors');
  const paletteName =
    paletteChoices.find((p) => p.hex === color)?.name ?? '내가 고른 색';
  const choices = suggestions(garments, conditions, {
    locked: pinned,
    color: fromColor ? color : pref.color,
    style: pref.style,
    harmony: fromColor ? harmony : undefined,
    signals: fromColor ? undefined : signals,
  });
  const currentChoice = choices[variation] ?? choices[0] ?? [];
  const generated = currentChoice.map((g) =>
    pinned.includes(g.id)
      ? g
      : (subset.find(
          (o) => o.category === g.category && o.id === override[g.category],
        ) ?? g),
  );
  const items =
    result && selectedIds.length
      ? idsToItems(selectedIds, garments)
      : generated;
  const selected = items.find((g) => g.id === active) ?? items[0];
  const alternatives = selected
    ? subset.filter(
        (g) => g.category === selected.category && g.id !== selected.id,
      )
    : [];
  function switchLook() {
    const next = shuffleLook(generated, subset, pinned);
    if (next === generated) {
      notify('고정하지 않은 분류에 다른 의류가 없어요.');
      return;
    }
    setOverride(Object.fromEntries(next.map((g) => [g.category, g.id])));
    setActive('');
  }
  function resetComposition() {
    setOverride({});
    setVariation(0);
    setActive('');
  }
  function swap(id: string) {
    if (!selected) return;
    setOverride({ ...override, [selected.category]: id });
    setActive(id);
    if (result)
      setSelectedIds(items.map((g) => (g.id === selected.id ? id : g.id)));
  }
  function fix(id: string) {
    const item = subset.find((g) => g.id === id);
    if (!item) return;
    const dressConflict = (category: string) =>
      item.category === '원피스'
        ? ['상의', '하의'].includes(category)
        : ['상의', '하의'].includes(item.category) && category === '원피스';
    setPinned(
      pinned.includes(id)
        ? pinned.filter((v) => v !== id)
        : [
            ...pinned.filter((v) =>
              subset.some(
                (g) =>
                  g.id === v &&
                  g.category !== item.category &&
                  !dressConflict(g.category),
              ),
            ),
            id,
          ],
    );
  }
  function handoff(to: string) {
    setSelectedIds(items.map((g) => g.id));
    setEditLookId(null);
    if (to === 'result') setSource(inColor ? 'colors' : 'ai');
    go(to);
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    if (saving || !items.length) return;
    setSaving(true);
    try {
      await saveLook(
        name,
        items.map((g) => g.id),
      );
      notify('코디를 저장했어요.');
      setEditingSave(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : '코디를 저장하지 못했어요.');
    } finally {
      setSaving(false);
    }
  }
  const resultActions = (
    <>
      <div className="lk-pair">
        <Button variant="secondary" className="lk-secondary" onClick={() => handoff('direct')}>
          직접 편집
        </Button>
        <Button variant="primary"
          className="lk-main"
          onClick={() => {
            setEditingSave(!editingSave);
            setName((fromColor ? paletteName : conditions.occasion) + ' 코디');
          }}
        >
          코디 저장
        </Button>
      </div>
      {editingSave && (
        <form className="lk-savebox" onSubmit={save}>
          <label className="lk-label">
            코디 이름
            <TextField
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <Button variant="primary" className="lk-main" disabled={saving}>
            저장하기
          </Button>
        </form>
      )}
      <div className="lk-pair">
        <Button variant="secondary" className="lk-secondary" onClick={() => handoff('fitting')}>
          가상 피팅
        </Button>
        <Button variant="secondary" className="lk-secondary" onClick={() => handoff('wear-add')}>
          입은 날 기록
        </Button>
      </div>
    </>
  );
  if (!fromColor) {
    return (
      <StylingGallery
        conditions={conditions}
        result={result}
        items={items}
        wardrobe={subset}
        selected={selected}
        pinned={pinned}
        fix={fix}
        swap={swap}
        select={setActive}
        variation={variation}
        total={choices.length}
        custom={Object.keys(override).length > 0}
        choose={(index) => {
          setVariation(index);
          setOverride({});
          setActive('');
        }}
        changeOccasion={(occasion) => {
          setConditions({ ...conditions, occasion });
          resetComposition();
        }}
        weather={() => go('weather')}
        shuffle={switchLook}
        openResult={() => handoff('result')}
        resultActions={resultActions}
        empty={<Empty go={go} />}
      />
    );
  }
  const title = result
    ? '코디 결과'
    : page === 'palette'
      ? '팔레트 코디'
      : '색상별 코디';
  return (
    <section className="lk-screen lk-composer color-mode">
      <LookHead
        title={title}
        text={
          inColor
            ? '마음에 드는 색에서 시작해 옷장의 색을 겹쳐 보세요.'
            : undefined
        }
      />
      {inColor && (
        <div
          className="lk-palette"
          style={{ '--swatch': color } as CSSProperties}
        >
          <div className="lk-spectrum">
            {paletteChoices.map((p) => (
              <Button variant="custom"
                key={p.hex}
                type="button"
                aria-label={p.name}
                aria-pressed={color === p.hex}
                style={{ '--sample': p.hex } as CSSProperties}
                onClick={() => {
                  setColor(p.hex);
                  resetComposition();
                }}
              >
                <span>{color === p.hex ? '✓' : ''}</span>
              </Button>
            ))}
          </div>
          <div className="lk-swatch-caption">
            <strong>{paletteName}</strong>
            <label>
              직접 선택
              <input
                type="color"
                value={color}
                onChange={(e) => {
                  setColor(e.target.value);
                  resetComposition();
                }}
              />
            </label>
          </div>
          <Picker
            label="배색 방식"
            values={Object.keys(harmonyNotes) as Harmony[]}
            value={harmony}
            change={(v) => {
              setHarmony(v);
              resetComposition();
            }}
          />
          <p className="lk-note">
            {harmonyNotes[harmony]} 보유한 옷 중 가까운 조합을 골라요.
          </p>
          <Button className="lk-link" onClick={() => go('color-analysis')}>
            내 옷장 색상 분포 보기 <Icon name="right" size={14} />
          </Button>
        </div>
      )}
      {items.length > 0 ? (
        <div className="lk-workspace">
          <div className="lk-composition">
            <div className="lk-caption">
              <strong>{paletteName + ' · ' + harmony}</strong>
              <span>
                옷장 · {items.length}벌
              </span>
            </div>
            <LookBoard
              items={items}
              active={selected?.id}
              locked={pinned}
              select={setActive}
              onSwipe={result ? undefined : switchLook}
            />
            {selected && (
              <div className="lk-tray" key={selected.id}>
                <div>
                  <small>{selected.category}</small>
                  <strong>{selected.name}</strong>
                </div>
                <Button variant="custom"
                  aria-pressed={pinned.includes(selected.id)}
                  onClick={() => fix(selected.id)}
                >
                  {pinned.includes(selected.id) ? '고정 해제' : '이 옷 고정'}
                </Button>
              </div>
            )}
            {selected &&
              !pinned.includes(selected.id) &&
              alternatives.length > 0 && (
                <div className="lk-alts">
                  <span>부분 교체</span>
                  {alternatives.map((g) => (
                    <Button key={g.id} type="button" onClick={() => swap(g.id)}>
                      <i style={{ background: g.color }} />
                      {g.name}
                    </Button>
                  ))}
                </div>
              )}
          </div>
          <div className="lk-actions">
            {!result && (
              <label className="lk-label">
                꼭 입을 옷
                <Select aria-label="꼭 입을 옷"
                  value=""
                  onValueChange={choice => {
                    if (choice) {
                      if (!pinned.includes(choice)) fix(choice);
                      setActive(choice);
                    }
                  }}
                >
                  <option value="">옷장에서 골라 고정</option>
                  {subset.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                      {pinned.includes(g.id) ? ' · 고정됨' : ''}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {!result && (
              <div className="lk-pair">
                <Button variant="secondary" className="lk-secondary" onClick={switchLook}>
                  랜덤 조합
                </Button>
                <Button variant="primary"
                  className="lk-main"
                  onClick={() =>
                    page === 'colors' ? go('palette') : handoff('result')
                  }
                >
                  {page === 'colors' ? '팔레트 상세 보기' : '코디 결과 보기'}
                </Button>
              </div>
            )}
            {result && resultActions}
            <p className="lk-note">
              보유 의류의 대표색을 비교한 기기 내 배색 추천이에요.
            </p>
          </div>
        </div>
      ) : (
        <Empty go={go} />
      )}
    </section>
  );
}

function ColorAnalysis({ go }: Pick<PageProps, 'go'>) {
  const { garments,mode,setActiveGarmentId } = useStudio();
  const groups = useMemo(()=>wardrobeColors(garments),[garments]);
  const [selected,choose]=useState('');
  const [limit,setLimit]=useState(24);
  function chooseColor(name:string){choose(name);setLimit(24);}
  const group=groups.find(g=>g.name===selected)??groups[0];
  const anchor=group?.items.find(g=>g.condition!=='수선 필요');
  return <section className="lk-screen wardrobe-analysis">
    <LookHead title="내 옷장의 컬러" text={garments.length?garments.length+'벌의 옷으로 이루어진 컬러 컬렉션':undefined}/>
    {group ? <>
      <ContinuousColorLens label="보유 비중별 옷장 색상" colors={groups.map(g=>({name:g.name,hex:g.hex,count:g.items.length}))}
        selected={group.name} choose={chooseColor} total={garments.length}/>
      <div className="paint-count" aria-live="polite"><h2><i style={{background:group.hex}}/>{group.name}</h2><span>{group.items.length}벌</span></div>
      <div className="wc-grid">{group.items.slice(0,limit).map(g=><GarmentTile key={g.id} item={g} choose={()=>{
        setActiveGarmentId(g.id);go('garment');
      }}/>)}</div>
      {group.items.length>limit && <Button onClick={()=>setLimit(n=>n+24)}>의류 더 보기</Button>}
      <Button variant="primary" disabled={!anchor} onClick={()=>{
        if(!anchor)return;
        requestWardrobeColor(mode,{name:group.name,hex:anchor.color,id:anchor.id});
        go('home');
      }}><Icon name="sparkles" size={18}/>이 색으로 코디하기</Button>
    </>:<Empty go={go}/>}
  </section>;
}

function Weather({ go }: Pick<PageProps, 'go'>) {
  const { notify } = useStudio();
  const [conditions, setConditions] = useScopedState<Conditions>(
    'look.conditions',
    firstConditions,
  );
  const [city, setCity] = useState<ForecastCity>('seoul');
  const [forecast, setForecast] = useState<Awaited<
    ReturnType<typeof getForecast>
  > | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  async function read() {
    setLoading(true);
    setError('');
    setForecast(null);
    try {
      const next = await getForecast(city);
      setForecast(next);
    } catch {
      setError(
        '예보를 불러오지 못했어요. 아래에서 직접 날씨를 선택할 수 있어요.',
      );
    } finally {
      setLoading(false);
    }
  }
  const climate = forecast
    ? /비|눈|소나기|진눈깨비|뇌우|rain|snow|sleet/i.test(forecast.condition)
      ? '비·눈'
      : forecast.temperature < 9
        ? '추움'
        : forecast.temperature > 21
          ? '따뜻함'
          : '선선함'
    : null;
  return (
    <section className="lk-screen">
      <LookHead
        title="날씨와 일정"
        text="외출할 도시의 예보를 보거나 체감 날씨를 직접 골라요."
      />
      <div className="lk-weather">
        <label className="lk-label">
          도시
          <Select aria-label="도시"
            disabled={loading}
            value={city}
            onValueChange={choice => {
              setCity(choice as ForecastCity);
              setForecast(null);
              setError('');
            }}
          >
            {Object.entries(forecastCities).map(([key, v]) => (
              <option key={key} value={key}>
                {v}
              </option>
            ))}
          </Select>
        </label>
        <Button variant="secondary" className="lk-secondary" disabled={loading} onClick={read}>
          {loading ? '예보 확인 중…' : '도시 예보 가져오기'}
        </Button>
        {error && (
          <p role="status" className="lk-note">
            {error}
          </p>
        )}
        {forecast && climate && (
          <div aria-live="polite" className="lk-weather-value">
            <strong>{Math.round(forecast.temperature)}°</strong>
            <div>
              <b>{forecast.condition}</b>
              <p>
                {forecast.label} ·{' '}
                {new Date(forecast.time).toLocaleString('ko-KR', {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
            </div>
            <small>
              MET Norway · 예보 · 기온 반올림{' '}
              <a
                href="https://creativecommons.org/licenses/by/4.0/"
                target="_blank"
                rel="noreferrer"
              >
                CC BY 4.0
              </a>
            </small>
            <Button
              className="lk-link"
              onClick={() => {
                setConditions({ ...conditions, weather: climate });
                notify('예보를 코디 조건에 반영했어요.');
              }}
            >
              예보 적용 · {climate}
            </Button>
          </div>
        )}
      </div>
      <Picker
        label="체감 날씨"
        values={climates}
        value={conditions.weather}
        change={(weather) => setConditions({ ...conditions, weather })}
      />
      <Picker
        label="외출 일정"
        values={occasions}
        value={conditions.occasion}
        change={(occasion) => setConditions({ ...conditions, occasion })}
      />
      <Button variant="primary" className="lk-main" onClick={() => go('ai')}>
        이 조건으로 코디 보기
      </Button>
    </section>
  );
}

const quickQuestions = [
  '내 옷으로 출근 코디를 골라 줘',
  '이 재킷과 어울리는 색은?',
  '사고 싶은 옷과 내 옷의 조합은?',
];
function Stylist({ go }: Pick<PageProps, 'go'>) {
  const { garments, outfits, mode, notify, setSelectedIds, setEditLookId } =
    useStudio();
  const [tools, setTools] = useState<StyleTool[]>([]);
  const [question, setQuestion] = useState(''),
    [asked, setAsked] = useState(false),
    [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false),
    [deviceOn, setDeviceOn] = useState(false),
    [source, setSource] = useState('');
  const request = useRef<AbortController | null>(null);
  const [conditions, setConditions] = useScopedState<Conditions>(
    'look.conditions',
    firstConditions,
  );
  const [prefs] = useScopedState('look.preferences', firstPreferences);
  const [wearRows] = useScopedState<{ garmentIds: string[] }[]>(
    'look.wear',
    [],
  );
  const [color, setColor] = useScopedState('look.color', paletteChoices[0].hex);
  const [contextColor, changeColor] = useState(color);
  useEffect(() => {
    let live = true;
    void deviceStylistAvailable().then((value) => {
      if (live) setReady(value);
    });
    return () => {
      live = false;
      request.current?.abort();
      request.current = null;
    };
  }, []);
  const [submitted,setSubmitted] = useState('');
  const [learnEdits,setLearnEdits] = useScopedState('agent.learnEdits',false);
  const [manual,setManual] = useScopedState<Record<string,number>>('agent.manual', {});
  const [favorites,setFavorites] = useScopedState<string[][]>('agent.favorites', []);
  const memory = useMemo(() => {
    const signals = affinity([...outfits, ...favorites.map(garmentIds=>({garmentIds}))],wearRows);
    if (learnEdits) for (const [id,count] of Object.entries(manual)) signals[id]=(signals[id]??0)+count;
    return {style:prefs.style,color:tools.includes('palette') ? contextColor : prefs.color,signals};
  },[outfits,favorites,wearRows,learnEdits,manual,prefs,tools,contextColor]);
  const result = useMemo(() => submitted && tools.includes('outfit')
    ? executeOutfit(submitted,garments,conditions,memory) : null,[submitted,tools,garments,conditions,memory]);
  const items = result ? idsToItems(result.ids,garments) : asked ? [] : arrange(garments,conditions,memory);
  const sameLook = (ids:string[])=>!!result && ids.length===result.ids.length && ids.every(id=>result.ids.includes(id));
  const remembered = favorites.some(sameLook);
  async function run(value: string) {
    const q = value.trim();
    if (!q || busy) return;
    setBusy(true);
    setAsked(true);
    setQuestion(q);
    setTools([]);
    setSource('');
    const controller = new AbortController();
    request.current = controller;
    const timeout = window.setTimeout(()=>controller.abort(),15000);
    try {
      let choice;
      try {
        choice=await interpret(q,conditions,deviceOn && ready,controller.signal);
      } catch {
        if(request.current!==controller) return;
        choice=await interpret(q,conditions,false,new AbortController().signal);
        choice.model='기기 AI 미응답 · 로컬 문장 분류';
      }
      if (request.current!==controller) return;
      setConditions(choice.conditions);
      setSubmitted(q);
      setTools(choice.tools);
      setSource(choice.model);
    } finally {
      window.clearTimeout(timeout);
      if(request.current===controller){request.current=null;setBusy(false);}
    }
  }
  return (
    <section className="lk-screen stylist-page">
      <LookHead title="AI 스타일리스트" />
      {items.length > 0 && !asked && <div className="stylist-look">
        <Miniatures items={items.slice(0, 5)} />
        <Button className="lk-link" onClick={() => go('ai')}>오늘의 코디 보기 <Icon name="right" size={15} /></Button>
      </div>}
      <div className="lk-suggestions">
        {quickQuestions.map((q) => (
          <Button
            type="button"
            key={q}
            disabled={busy}
            onClick={() => void run(q)}
          >
            {q}
            <Icon name="right" size={15} />
          </Button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(question);
        }}
        className="lk-query"
      >
        <TextField
          value={question}
          aria-label="스타일링 질문"
          placeholder="예: 비 오는 날 출근 코디와 어울리는 색"
          maxLength={160}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <Button disabled={busy || !question.trim()}>
          <span className="visually-hidden">{busy?'선택 중…':'질문하기'}</span><Icon name="message" size={21} />
        </Button>
      </form>
      {ready ? (
        <label className="lk-pack">
          <Toggle
            type="checkbox"
            checked={deviceOn}
            disabled={busy}
            onChange={(e) => setDeviceOn(e.target.checked)}
          />
          이 기기에 설치된 AI로 요청 해석
        </label>
      ) : !asked && <p className="lk-note">현재 옷장의 색과 착용 조건으로 추천해요.</p>}
      <Disclosure title={<> 취향 기억 설정 </>} className="lk-note">
        <label><Toggle type="checkbox" checked={learnEdits} onChange={e=>{
          setLearnEdits(e.target.checked);
          if(!e.target.checked) setManual({});
        }}/> 홈에서 직접 고른 옷을 이 기기에 기억</label>
        {!!favorites.length && <Button className="lk-link" onClick={()=>setFavorites([])}>기억한 추천 지우기</Button>}
      </Disclosure>
      {testWardrobe && source && (
        <p className="lk-note">
          {source}
        </p>
      )}
      {asked && !busy && !tools.length && (
        <p role="status">코디·색상·구매·날씨 중 필요한 내용을 적어 주세요.</p>
      )}
      <div aria-live="polite">
        {tools.map((key) => {
          if (key === 'weather')
            return (
              <section className="lk-advice" key={key}>
                <h2>외출 조건</h2>
                <Picker
                  label="체감 날씨"
                  values={climates}
                  value={conditions.weather}
                  change={(weather) =>
                    setConditions({ ...conditions, weather })
                  }
                />
                <Button className="lk-link" onClick={() => go('weather')}>
                  도시 예보 확인 <Icon name="right" size={14} />
                </Button>
              </section>
            );
          if (key === 'palette')
            return (
              <section className="lk-advice" key={key}>
                <h2>이 색을 중심으로</h2>
                <div className="lk-quickcolor">
                  {paletteChoices.map((p) => (
                    <Button variant="custom"
                      key={p.hex}
                      aria-label={p.name}
                      aria-pressed={contextColor === p.hex}
                      style={{ background: p.hex }}
                      onClick={() => {
                        setColor(p.hex);
                        changeColor(p.hex);
                      }}
                    >
                      {contextColor === p.hex ? '✓' : ''}
                    </Button>
                  ))}
                </div>
                <Button
                  className="lk-link"
                  onClick={() => {
                    setColor(contextColor);
                    go('palette');
                  }}
                >
                  배색 방식 비교 <Icon name="right" size={14} />
                </Button>
              </section>
            );
          if (key === 'shopping')
            return (
              <section className="lk-advice" key={key}>
                <h2>구매 전 확인</h2>
                <p>
                  보유한 {garments.length}벌과 조합해 볼 구매 후보를 선택해요.
                </p>
                <div className="lk-pair">
                  <Button variant="secondary"
                    className="lk-secondary"
                    onClick={() => go('wishlist')}
                  >
                    관심 상품
                  </Button>
                  <Button variant="primary" className="lk-main" onClick={() => go('shop')}>
                    구매 후보 찾기
                  </Button>
                </div>
              </section>
            );
          return (
            <section key={key} className="lk-advice">
              <h2>{conditions.occasion}에 입을 조합</h2>
              <Picker
                label="입을 상황"
                values={occasions}
                value={conditions.occasion}
                change={(occasion) =>
                  setConditions({ ...conditions, occasion })
                }
              />
              <Miniatures items={items} />
              <p>
                {items.length
                  ? items.map((g) => g.name).join(' · ')
                  : result?.message}
              </p>
              <div className="lk-pair">
                <Button variant="primary" className="lk-main" disabled={!result?.ids.length} onClick={()=>{
                  if(!result?.ids.length) return;
                  tryOnHome(mode,result.ids);
                  go('home');
                }}>홈에 입히기</Button>
                <Button variant="primary"
                  className="lk-main"
                  disabled={!items.length}
                  onClick={() => {
                    setEditLookId(null);
                    setSelectedIds(items.map((g) => g.id));
                    notify('추천 조합을 편집 보드에 담았어요.');
                    go('direct');
                  }}
                >
                  이 조합 편집
                </Button>
              </div>
              {!!result?.ids.length && <Button variant="custom" className="lk-link" aria-pressed={remembered} onClick={()=>{
                setFavorites(rows=>remembered ? rows.filter(ids=>!sameLook(ids)) : [...rows.slice(-49),result.ids]);
              }}>{remembered ? '취향 기억 취소' : '이 조합을 취향으로 기억'}</Button>}
              {testWardrobe && result && <Disclosure title={<> 사용한 도구 </>} className="lk-note"><ol>{result.calls.map(call=><li key={call.name} data-tool={call.name}>
                {{search_wardrobe:'옷장 검색',recommend_outfit:'코디 추천',verify_outfit:'보유 의류 확인'}[call.name]} · {call.count}벌
              </li>)}</ol></Disclosure>}
            </section>
          );
        })}
      </div>
    </section>
  );
}

export default function Looks(props: PageProps) {
  if (props.page === 'color-analysis') return <ColorAnalysis {...props} />;
  if (props.page === 'weather') return <Weather {...props} />;
  if (props.page === 'stylist') return <Stylist {...props} />;
  if (['wear-add', 'wear', 'travel'].includes(props.page))
    return <DiaryPage {...props} />;
  return <OutfitComposer key={props.page} {...props} />;
}
