import {surfaceNames, finishOf,type Finish,type SurfaceRole} from '../glassMaterial';
import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { PaintField } from '../ui/PaintField';
import { materials, type Material } from '../ui/pigment/material';
import MaterialProof from './MaterialProof';
import { Icon, Sheet } from '../presentation';
import { type FrameLook, type Tool, type Track } from './bridge';
import { approvalKey, readApproval } from './runtime';
import {
  names,
  numbers,
  presets,
  ranges,
  sections,
  validApproval,
  type Approval,
  type Design,
  type Numeric,
  type Section,
  type Variant,
} from './tokens';
import {
  Preview,
  type Note,
  type Device,
  type Player,
  type Surface,
} from './Preview';
import {
  draftKey,
  libraryKey,
  getDraft,
  getLibrary,
  historyReducer,
  type Draft,
} from './session';
import './studio.css';

const variants = Object.keys(presets) as Variant[];
const layers: [Section, string][] = [
  ['clothes', 'closet'],
  ['pigment', 'drop'],
  ['logo', 'edit'],
  ['date', 'time'],
  ['drawer', 'layer'],
  ['glass', 'drop'],
  ['light', 'sun'],
  ['motion', 'wave'],
  ['header', 'layout'],
  ['tabs', 'tabs'],
];
const glyphs: Record<string, ReactNode> = {
  time: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  drop: (
    <path d="M12 2s-6.8 8.1-6.8 12.5a6.8 6.8 0 0 0 13.6 0C18.8 10.1 12 2 12 2Z" />
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2" />
    </>
  ),
  wave: <path d="M2 14c4 0 3-9 6-9s3 14 6 14 3-8 8-8" />,
  layout: (
    <>
      <rect x="3" y="5" width="18" height="15" rx="2" />
      <path d="M3 10h18" />
    </>
  ),
  tabs: (
    <>
      <rect x="2" y="7" width="20" height="10" rx="4" />
      <path d="M8 10v4m4-4v4m4-4v4" />
    </>
  ),
  undo: <path d="m8 5-5 5 5 5M4 10h10a6 6 0 0 1 6 6v2" />,
  redo: <path d="m16 5 5 5-5 5m4-5H10a6 6 0 0 0-6 6v2" />,
  compare: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M10 5v14m5-14v14" />
    </>
  ),
  hand: (
    <path d="M6 12V8a1.5 1.5 0 0 1 3 0v3-6a1.5 1.5 0 0 1 3 0v6-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v8c0 5-2 8-6 8-3 0-4-2-6-4l-3-4c-1-2 1-3 3-2Z" />
  ),
  cursor: <path d="m5 3 14 9-7 1-3 7-4-17Z" />,
  note: (
    <>
      <path d="M3 4h18v12H9l-5 4v-4H3Z" />
      <path d="M7 8h10M7 12h6" />
    </>
  ),
  play: <path d="m7 4 13 8-13 8Z" />,
  pause: <path d="M8 4v16m8-16v16" />,
  reset: (
    <>
      <path d="M4 10a8 8 0 1 1 1 7M3 4v6h6" />
    </>
  ),
  more: (
    <>
      <circle cx="4" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="20" cy="12" r="1" />
    </>
  ),
  phone: (
    <>
      <rect x="6" y="2" width="12" height="20" rx="3" />
      <path d="M10 18h4" />
    </>
  ),
};
function G({ n, size = 17 }: { n: string; size?: number }) {
  return glyphs[n] ? (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {glyphs[n]}
    </svg>
  ) : (
    <Icon name={n} size={size} />
  );
}
const tracks: Record<Track, string> = {
  drawer: '서랍 확장',
  menu: '메뉴 열기',
  save: '저장 방울 분리',
  tab: '탭 이동',
};
type Compare = 'off' | 'variants' | 'before';
type Dialog = 'save' | 'library' | 'apply' | 'more' | 'note' | null;
function loadApproval() {
  return readApproval();
}
function previewSpring(t: number, d: Design) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const w = Math.sqrt(d.stiffness / d.mass),
    z =
      1 -
      d.overshoot +
      (d.overshoot * d.damping) / (2 * Math.sqrt(d.stiffness * d.mass)),
    sec = t * 0.95;
  if (z < 0.999) {
    const f = w * Math.sqrt(1 - z * z);
    return (
      1 -
      Math.exp(-z * w * sec) *
        (Math.cos(f * sec) + ((z * w) / f) * Math.sin(f * sec))
    );
  }
  if (z > 1.001) {
    const a = -w * (z - Math.sqrt(z * z - 1)),
      b = -w * (z + Math.sqrt(z * z - 1));
    return 1 - (b * Math.exp(a * sec) - a * Math.exp(b * sec)) / (b - a);
  }
  return 1 - Math.exp(-w * sec) * (1 + w * sec);
}
export default function DesignStudio() {
  const [hist, dispatch] = useReducer(historyReducer, undefined, () => ({
    past: [],
    now: getDraft(),
    future: [],
  }));
  const draft = hist.now,
    v = draft.variant,
    d = draft.designs[v];
  const initialSurface: Surface = location.hash.endsWith('?surface=menu-study') ? 'menu-study' : location.hash.endsWith('?surface=palette') ? 'palette' : 'home';
  const [gpu, setGpu] = useState(true);
  const [materialRole,setMaterialRole]=useState<SurfaceRole>('menu');
  const [look, setLook] = useState<FrameLook | null>(null),
    [actual, setActual] = useState<Surface>(initialSurface);
  const [section, setSection] = useState<Section>(initialSurface === 'palette' ? 'pigment' : 'glass'),
    [surface, setSurface] = useState<Surface>(initialSurface),
    [tool, setTool] = useState<Tool>('use');
  const [device, setDevice] = useState<Device>('390'),
    [compare, setCompare] = useState<Compare>('off'),
    [dialog, setDialog] = useState<Dialog>(null);
  const [approved, setApproved] = useState<Approval>(loadApproval),
    [saved, setSaved] = useState(getLibrary);
  const [msg, setMsg] = useState(''),
    [busy, setBusy] = useState(false),
    [name, setName] = useState('');
  const [note, setNote] = useState<Note | null>(null),
    [track, setTrack] = useState<Track>('drawer');
  const [phase, setPhase] = useState(0),
    [playing, setPlaying] = useState(false),
    [reverse, setReverse] = useState(false);
  const [mobileTab, setMobileTab] = useState('preview');
  const frames = useRef<Record<string, Player | null>>({}),
    raf = useRef(0),
    dragging = useRef<Numeric | null>(null),
    merged = useRef(false);
  useEffect(() => {
    try {
      localStorage.setItem(draftKey, JSON.stringify(draft));
    } catch {
      setMsg('브라우저 저장 공간이 부족해요. JSON으로 보관해 주세요.');
    }
  }, [draft]);
  useEffect(() => {
    if (!msg) return;
    const timer = setTimeout(() => setMsg(''), 4000);
    return () => clearTimeout(timer);
  }, [msg]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    fetch('/__bello_design')
      .then((r) => r.json())
      .then((a) => {
        if (validApproval(a)) setApproved(a);
      })
      .catch(() => {});
  }, []);
  const edit = (next: Draft, merge = false) =>
    dispatch({ type: 'edit', value: next, merge });
  function set<K extends keyof Design>(
    key: K,
    value: Design[K],
    merge = false,
  ) {
    edit(
      { ...draft, designs: { ...draft.designs, [v]: { ...d, [key]: value } } },
      merge,
    );
  }
  function stop() {
    cancelAnimationFrame(raf.current);
    raf.current = 0;
    setPlaying(false);
  }
  function resetPlayback() {
    stop();
    setPhase(0);
    Object.values(frames.current).forEach((f) => f?.cue('release', 0));
  }
  function select(s: Section, fromImage = false) {
    setSection(s);
    if (!fromImage) {
      const next = s === 'pigment' ? 'palette' : surface === 'menu-study' ? surface :
        s === 'header' || (s === 'tabs' && surface !== 'home')
          ? 'closet'
          : s === 'logo' && surface === 'closet'
            ? 'closet'
            : 'home';
      if (next !== surface || next !== actual) {
        resetPlayback();
        Object.values(frames.current).forEach((f) => f?.navigate(next));
        setSurface(next);
        setTrack(next === 'home' ? 'drawer' : 'tab');
      }
    } else setMobileTab('props');
  }
  function screen(s: Surface) {
    resetPlayback();
    Object.values(frames.current).forEach((f) => f?.navigate(s));
    setSurface(s);
    setSection(s === 'palette' ? 'pigment' : s === 'closet' ? 'header' : 'glass');
    setTrack(s === 'home' ? 'drawer' : 'tab');
  }
  function switchVariant(id: Variant) {
    if (id !== v) edit({ ...draft, variant: id });
  }
  function scrub(t: number, kind = track, descending = reverse) {
    setPhase(t);
    for (const [id, player] of Object.entries(frames.current)) {
      const theme =
        id === 'before'
          ? (approved.current ?? presets.A)
          : draft.designs[
              variants.includes(id as Variant) ? (id as Variant) : v
            ];
      const p =
        kind === 'tab' ? t : Math.max(0, Math.min(1, previewSpring(t, theme)));
      player?.cue(kind, descending ? 1 - p : p);
    }
  }
  function play() {
    if (playing) {
      stop();
      return;
    }
    const initial = phase >= 0.995 ? 0 : phase;
    const duration = track === 'tab' ? d.duration : 950;
    const start = performance.now() - initial * duration;
    setPlaying(true);
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      scrub(t);
      if (t < 1) raf.current = requestAnimationFrame(tick);
      else {
        raf.current = 0;
        setPlaying(false);
      }
    };
    raf.current = requestAnimationFrame(tick);
  }
  function changeTrack(t: Track) {
    resetPlayback();
    setTrack(t);
    setSurface(t === 'tab' ? 'closet' : 'home');
    setSection(
      t === 'tab'
        ? 'tabs'
        : t === 'menu'
          ? 'logo'
          : t === 'save'
            ? 'motion'
            : 'drawer',
    );
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        dialog ||
        /INPUT|TEXTAREA|SELECT/.test((e.target as Element)?.tagName)
      )
        return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        dispatch({ type: e.shiftKey ? 'redo' : 'undo' });
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [dialog]);
  function savePreset() {
    const title = name.trim();
    if (!title) return;
    const list = [{ id: crypto.randomUUID(), name: title, draft }, ...saved];
    try {
      localStorage.setItem(libraryKey, JSON.stringify(list));
      setSaved(list);
      setDialog(null);
      setMsg('프리셋을 저장했어요.');
    } catch {
      setMsg('프리셋을 저장할 공간이 부족해요.');
    }
  }
  async function apply(restore = false) {
    if (busy) return;
    setBusy(true);
    try {
      let next: Approval = {
        version: 1,
        current: restore ? approved.previous : d,
        previous: approved.current,
        canRestore: true,
      };
      if (import.meta.env.DEV) {
        const r = await fetch('/__bello_design', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ expected: approved, restore, design: d }),
        });
        const a = await r.json();
        if (!r.ok || !validApproval(a))
          throw Error(a.error ?? '프로젝트에 적용하지 못했어요.');
        next = a;
      } else {
        if (JSON.stringify(readApproval()) !== JSON.stringify(approved))
          throw Error('다른 창에서 설정이 바뀌었어요. 새로고침해 주세요.');
        localStorage.setItem(approvalKey, JSON.stringify(next));
      }
      setApproved(next);
      setDialog(null);
      setMsg(
        restore ? '이전 제품 디자인을 복원했어요.' : '제품 화면에 적용했어요.',
      );
    } catch (e) {
      setMsg(e instanceof Error ? e.message : '적용에 실패했어요.');
    } finally {
      setBusy(false);
    }
  }
  function exportJson() {
    const body = {
      version: 1,
      current: d,
      previous: approved.current,
      canRestore: true,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(body, null, 2)], { type: 'application/json' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'approved.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDialog(null);
  }
  function editNote(n: Note) {
    setNote(n);
    setName(n.text);
    setDialog('note');
  }
  function finishNote(remove = false) {
    if (!note) return;
    const rows = draft.notes[v].filter((n) => n.id !== note.id);
    if (!remove && name.trim()) rows.push({ ...note, text: name.trim() });
    edit({ ...draft, notes: { ...draft.notes, [v]: rows } });
    setDialog(null);
  }
  const changeCompare = (mode: Compare) => {
    resetPlayback();
    setCompare(mode);
    setMobileTab('preview');
  };
  const columns =
    compare === 'variants'
      ? variants
      : compare === 'before'
        ? ['before', v]
        : [v];
  const advanced: Numeric[] = [
    'reflection',
    'fresnel',
    'dispersion',
    'roughness',
    'film',
    'response',
  ];
  const slider = (k: Numeric) => {
    const [, label, , min, max, step, unit] = ranges[k];
    return (
      <label className="ds-param" key={k}>
        <span>{label}</span>
        <span className="ds-value" aria-hidden="true">
          {d[k]}
          <small>{unit}</small>
        </span>
        <input
          disabled={section === 'glass' && !gpu && k !== 'response'}
          aria-label={label}
          type="range"
          min={min}
          max={max}
          step={step}
          value={d[k]}
          style={
            {
              '--fill': ((d[k] - min) / (max - min)) * 100 + '%',
            } as React.CSSProperties
          }
          onPointerDown={(e) => {
            dragging.current = k;
            merged.current = false;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onLostPointerCapture={() => {
            dragging.current = null;
            merged.current = false;
          }}
          onChange={(e) => {
            set(k, +e.target.value, dragging.current === k && merged.current);
            merged.current = dragging.current === k;
          }}
        />
      </label>
    );
  };
  const options = (
    <>
      {section === 'pigment' && <fieldset className="ds-pigments">
        <legend>같은 배색으로 재질 비교</legend>
        {(Object.keys(materials) as Material[]).map(mode=><button type="button" key={mode}
          aria-pressed={mode === (d.pigmentMaterial ?? 'creamy')}
          onClick={()=>set('pigmentMaterial',mode)}>
          <span><PaintField strip settings={d} material={mode} colors={['#e0d4be','#71869a','#bf9591','#686e50']}/></span>
          {materials[mode]}
        </button>)}
      </fieldset>}
      {section === 'logo' && <label className="ds-field">워드마크 표기
        <select value={d.wordmarkCase ?? 'upper'} onChange={e=>set('wordmarkCase',e.target.value as Design['wordmarkCase'])}>
          <option value="upper">BELLO · D</option><option value="lower">bello · 소문자</option>
        </select>
      </label>}
      {section==='motion' && <label className="ds-field">상단 메뉴 조작<select aria-label="상단 메뉴 조작" value={d.homeControls??'lens'} onChange={e=>set('homeControls',e.target.value as Design['homeControls'])}><option value="lens">탭해서 선택</option><option value="pull">쓸어서 선택</option></select></label>}
      {section==='motion' && <label className="ds-field">메뉴 기능명<select aria-label="메뉴 기능명" value={d.commandLabels??'context'} onChange={e=>set('commandLabels',e.target.value as Design['commandLabels'])}><option value="context">터치·호버·포커스</option><option value="focus">키보드 포커스</option><option value="always">항상 표시</option></select></label>}
      {section==='tabs' && <label className="ds-field">하단바 형태<select aria-label="하단바 형태" value={d.railForm??'oval'} onChange={e=>set('railForm',e.target.value as Design['railForm'])}><option value="oval">타원 렌즈</option><option value="ribbon">리본 단면</option></select></label>}
      {section === 'drawer' && <label className="ds-field">코디 교체 방식
        <select value={d.interaction ?? 'handle'} onChange={e => set('interaction', e.target.value as Design['interaction'])}>
          <option value="handle">A · 서랍에서 한 벌씩</option>
          <option value="looks">B · 코디를 한 번에</option>
          <option value="nearby">C · 옷 곁에서 교체</option>
        </select>
      </label>}
      {section === 'logo' && (
        <>
          <label className="ds-field">
            글꼴
            <select
              value={d.font}
              onChange={(e) => set('font', e.target.value as Design['font'])}
            >
              <option value="sans">Pretendard</option>
              <option value="serif">Instrument Serif</option>
              <option value="system">시스템 글꼴</option>
            </select>
          </label>
          <label className="ds-field">
            글자색
            <input
              type="color"
              value={d.ink}
              onChange={(e) => set('ink', e.target.value)}
            />
          </label>
        </>
      )}
      {section === 'light' && (
        <label className="ds-field">
          확산색
          <input
            type="color"
            value={d.tint}
            onChange={(e) => set('tint', e.target.value)}
          />
        </label>
      )}
      {section === 'motion' && (
        <label className="ds-field">
          탭 이동 곡선
          <select
            value={d.easing}
            onChange={(e) => set('easing', e.target.value as Design['easing'])}
          >
            <option value="spring">탄성</option>
            <option value="smooth">부드럽게</option>
            <option value="linear">일정하게</option>
          </select>
        </label>
      )}
    </>
  );
  return (
    <main className="ds" data-mobile={mobileTab} data-compare={compare}>
      <header className="ds-bar">
        <div className="ds-brand">
          <b>bello</b>
          <span>디자인 스튜디오</span>
          <a href="./spatial.html">공간 시안</a>
        </div>
        <label className="ds-device-select">
          <G n="phone" />
          <select
            aria-label="기기 크기"
            value={device}
            onChange={(e) => setDevice(e.target.value as Device)}
          >
            {['375', '390', '430'].map((w, i) => (
              <option key={w} value={w}>
                {w} × {[812, 844, 932][i]}
              </option>
            ))}
          </select>
        </label>
        <div className="ds-history">
          <button
            aria-label="실행 취소"
            title="실행 취소"
            disabled={!hist.past.length}
            onClick={() => dispatch({ type: 'undo' })}
          >
            <G n="undo" />
          </button>
          <button
            aria-label="다시 실행"
            title="다시 실행"
            disabled={!hist.future.length}
            onClick={() => dispatch({ type: 'redo' })}
          >
            <G n="redo" />
          </button>
        </div>
        <button
          className="ds-compare-btn"
          aria-pressed={compare === 'variants'}
          onClick={() =>
            changeCompare(compare === 'variants' ? 'off' : 'variants')
          }
        >
          <G n="compare" />
          시안 비교
        </button>
        <button
          className="ds-save"
          onClick={() => {
            setName(names[v]);
            setDialog('save');
          }}
        >
          프리셋 저장
        </button>
        <button className="ds-primary" onClick={() => setDialog('apply')}>
          제품에 적용
        </button>
        <button
          aria-label="스튜디오 더 보기"
          title="더 보기"
          onClick={() => setDialog('more')}
        >
          <G n="more" />
        </button>
      </header>
      <div className="ds-mobile-tabs">
        {[
          ['layers', '레이어'],
          ['preview', '미리보기'],
          ['props', '속성'],
        ].map(([id, l]) => (
          <button
            key={id}
            aria-pressed={mobileTab === id}
            onClick={() => setMobileTab(id)}
          >
            {l}
          </button>
        ))}
      </div>
      <aside className="ds-left">
        <h2>화면</h2>
        <div className="ds-screen">
          {(['home', 'closet', 'wear', 'palette','menu-study'] as const).map((s) => (
            <button
              key={s}
              aria-pressed={surface === s}
              onClick={() => screen(s)}
            >
              <G n={s === 'home' ? 'home' : 'layout'} />
              {s === 'home' ? '홈 코디 공간' : s==='palette'?'컬러 팔레트':s==='wear'?'착용 캘린더':s==='menu-study'?'전체 메뉴 시안':'공통 내비게이션'}
            </button>
          ))}
        </div>
        <h2>레이어</h2>
        <div className="ds-layers">
          {layers.map(([s, ic]) => (
            <button
              key={s}
              aria-pressed={section === s}
              onClick={() => {
                select(s);
                setMobileTab('props');
              }}
            >
              <G n={ic} />
              {sections[s]}
              <i />
            </button>
          ))}
        </div>
        <button
          className="ds-open-library"
          onClick={() => setDialog('library')}
        >
          <G n="save" />
          저장한 프리셋<span>{saved.length}</span>
        </button>
      </aside>
      <section className="ds-work">
        <div className="ds-work-head">
          <div className="ds-variants" aria-label="시안">
            {variants.map((id) => (
              <button
                key={id}
                aria-pressed={v === id}
                title={names[id]}
                onClick={() => switchVariant(id)}
              >
                {id}
                <span>{names[id]}</span>
              </button>
            ))}
          </div>
          <div className="ds-tools">
            {(
              [
                ['use', 'hand', '조작'],
                ['pick', 'cursor', '요소 선택'],
                ['note', 'note', '메모'],
              ] as const
            ).map(([id, icon, l]) => (
              <button
                key={id}
                aria-label={l}
                title={l}
                aria-pressed={tool === id}
                onClick={() => {
                  setTool(id);
                  if (id === 'use') resetPlayback();
                }}
              >
                <G n={icon} />
                <span>{l}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="ds-stage" data-count={columns.length}>
          {columns.map((id) => (
            <div key={id} className="ds-shot">
              <div className="ds-shot-label">
                <i />
                {id === 'before' ? '현재 제품' : names[id as Variant]}
              </div>
              <Preview
                ref={(el) => {
                  frames.current[id] = el;
                }}
                design={
                  id === 'before'
                    ? approved.current
                    : draft.designs[id as Variant]
                }
                tool={compare !== 'off' && id !== v ? 'use' : tool}
                section={section}
                surface={surface}
                device={device}
                label={id}
                onOptics={(available) => {
                  if (id === v) setGpu(available);
                }}
                look={look}
                onWorn={(l) =>
                  setLook((old) =>
                    old?.mode === l.mode &&
                    old.ids.join('|') === l.ids.join('|')
                      ? old
                      : l,
                  )
                }
                onRoute={(r) => {
                  if (id === v)
                    setActual(r === '#/palette' ? 'palette' : r === '#/menu-study' ? 'menu-study' : r === '#/wear' ? 'wear' : r === '#/home' || !r ? 'home' : 'closet');
                }}
                notes={id === 'before' ? [] : draft.notes[id as Variant]}
                onPick={(s) => select(s, true)}
                onNote={(x, y) =>
                  editNote({ id: crypto.randomUUID(), x, y, text: '', surface })
                }
                onEdit={(n) => {
                  if (id !== 'before') switchVariant(id as Variant);
                  editNote(n);
                }}
              />
            </div>
          ))}
        </div>
        <div className="ds-stage-foot">
          <span>{surface === 'home' ? '홈 코디 공간' : surface==='palette'?'컬러 팔레트':surface==='wear'?'착용 캘린더':surface==='menu-study'?'전체 메뉴 시안':'공통 내비게이션'}</span>
          <span>
            {tool === 'use'
              ? '터치 · 드래그'
              : tool === 'pick'
                ? '편집할 요소를 누르세요'
                : '수정할 위치를 누르세요'}
          </span>
        </div>
      </section>
      <aside className="ds-right">
        <div className="ds-inspect-title">
          <span>속성</span>
          <b>{sections[section]}</b>
        </div>
        {surface === 'menu-study' && <div className="ds-finish"><label>전체 메뉴 구조<select value={d.menuLayout ?? (d.interaction === 'looks' ? 'index' : 'fan')} onChange={e=>set('menuLayout',e.target.value as Design['menuLayout'])}>
          <option value="fan">회전 표본첩</option><option value="index">펼친 색인</option>
        </select></label></div>}
        {options}
        {section === 'glass' && !gpu && (
          <p className="ds-gpu-note">
            이 브라우저는 기본 표면을 표시합니다. 캔버스 렌더러를 사용할 수 없어 확산 유리를 표시해요.
          </p>
        )}
        {section === 'glass' && (
          <div className="ds-material-test">
            <button
              onClick={() => {
                stop();
                setTrack('menu');
                scrub(1, 'menu', false);
                setReverse(false);
                setMobileTab('preview');
              }}
            >
              <G n="drop" size={15} />옷 위에서 유리 보기
            </button>
          </div>
        )}
        {section === 'glass' && <>
          <div className="ds-finish"><label>적용 위치<select value={materialRole} onChange={e=>setMaterialRole(e.target.value as SurfaceRole)}>{(Object.keys(surfaceNames) as SurfaceRole[]).map(role=><option key={role} value={role}>{surfaceNames[role]}</option>)}</select></label>
          <label>표면 재질<select value={finishOf(d,materialRole)} onChange={e=>set('finishes',{...d.finishes,[materialRole]:e.target.value as Finish})}>
          <option value="clear">투명 유리</option><option value="frosted">프로스트 유리</option><option value="hybrid">하이브리드 유리</option><option value="active">반응형 유리</option></select></label></div>
          <MaterialProof values={d} /></>}
        {numbers
          .filter(
            (k) =>
              ranges[k][0] === section && k !== 'dateX' && k !== 'dateY' &&
              (section !== 'glass' || !advanced.includes(k)),
          )
          .map(slider)}
        {section === 'glass' && (
          <details className="ds-advanced">
            <summary>세부 광학 설정</summary>
            {advanced.map(slider)}
          </details>
        )}
        <button
          className="ds-reset"
          onClick={() => {
            const values = { ...d };
            for (const k of numbers)
              if (ranges[k][0] === section) values[k] = presets[v][k];
            if (section === 'glass') delete values.finishes;
            if (section === 'pigment') delete values.pigmentMaterial;
            if (section === 'logo') {
              delete values.wordmarkCase;
              values.font = presets[v].font;
              values.ink = presets[v].ink;
            }
            if (section === 'light') values.tint = presets[v].tint;
            if (section === 'drawer') {values.interaction = presets[v].interaction;}
            if (section === 'motion') {delete values.commandLabels;delete values.homeControls;delete values.iconSet;}
            if (section === 'tabs') {delete values.railForm;delete values.iconSet;}
            if (section === 'date') values.dateAlign = presets[v].dateAlign;
            if (section === 'motion') values.easing = presets[v].easing;
            if (section === 'tabs') values.tabStyle = presets[v].tabStyle;
            edit({ ...draft, designs: { ...draft.designs, [v]: values } });
          }}
        >
          <G n="reset" size={14} />이 레이어 초기화
        </button>
      </aside>
      <section className="ds-time">
        <div className="ds-time-head">
          <strong>
            <G n="wave" />
            모션
          </strong>
          <select
            aria-label="재생할 모션"
            value={track}
            onChange={(e) => changeTrack(e.target.value as Track)}
          >
            {Object.entries(tracks).map(([k, n]) => (
              <option key={k} value={k}>
                {n}
              </option>
            ))}
          </select>
          <button
            className="ds-dir"
            aria-label="재생 방향 변경"
            onClick={() => {
              stop();
              setReverse(!reverse);
              scrub(0, track, !reverse);
            }}
          >
            {reverse ? '끝 → 시작' : '시작 → 끝'}
          </button>
          <button
            className="ds-play"
            onClick={play}
            aria-label={playing ? '일시 정지' : '모션 재생'}
          >
            <G n={playing ? 'pause' : 'play'} size={14} />
          </button>
        </div>
        <div className="ds-timeline">
          <div className="ds-ruler">
            {[0, 25, 50, 75, 100].map((n) => (
              <span key={n}>{n}%</span>
            ))}
          </div>
          <div className="ds-scrub">
            <i style={{ width: phase * 100 + '%' }} />
            <b style={{ left: phase * 100 + '%' }} />
            <input
              type="range"
              aria-label="모션 타임라인"
              min={0}
              max={1000}
              value={Math.round(phase * 1000)}
              onChange={(e) => {
                stop();
                scrub(+e.target.value / 1000);
              }}
            />
          </div>
        </div>
      </section>
      {msg && (
        <div className="ds-toast" role="status">
          {msg}
        </div>
      )}
      {dialog && (
        <Sheet
          title={
            {
              save: '프리셋 저장',
              library: '저장한 프리셋',
              apply: '제품에 적용',
              more: '스튜디오',
              note: '화면 메모',
            }[dialog]
          }
          onClose={() => setDialog(null)}
        >
          <div className="ds-dialog">
            {dialog === 'save' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  savePreset();
                }}
              >
                <label>
                  프리셋 이름
                  <input
                    autoFocus
                    value={name}
                    maxLength={60}
                    required
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <button className="ds-primary">저장</button>
              </form>
            )}
            {dialog === 'library' &&
              (saved.length ? (
                saved.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => {
                      resetPlayback();
                      edit(n.draft);
                      setDialog(null);
                      setMsg('프리셋을 불러왔어요.');
                    }}
                  >
                    {n.name}
                    <small>{names[n.draft.variant]}</small>
                  </button>
                ))
              ) : (
                <p>저장한 프리셋이 여기에 표시돼요.</p>
              ))}
            {dialog === 'apply' && (
              <>
                <p>
                  <b>{names[v]}</b>의 현재 설정을{' '}
                  {import.meta.env.DEV
                    ? '프로젝트 기본 디자인'
                    : '이 브라우저의 BELLO'}
                  에 적용합니다.
                </p>
                <button
                  onClick={() => {
                    setDialog(null);
                    changeCompare('before');
                  }}
                >
                  <G n="compare" />
                  적용 전후 비교
                </button>
                <button
                  disabled={busy}
                  className="ds-primary"
                  onClick={() => void apply()}
                >
                  이 설정 적용
                </button>
              </>
            )}
            {dialog === 'more' && (
              <>
                <button onClick={() => setDialog('library')}>
                  프리셋 불러오기
                </button>
                <button onClick={exportJson}>디자인 JSON 내보내기</button>
                <button
                  onClick={() => {
                    resetPlayback();
                    edit({
                      ...draft,
                      designs: { ...draft.designs, [v]: presets[v] },
                    });
                    setDialog(null);
                  }}
                >
                  현재 시안 기본값 복원
                </button>
                <button
                  disabled={!approved.canRestore || busy}
                  onClick={() => void apply(true)}
                >
                  이전 제품 디자인 복원
                </button>
                <a href="#/home" target="_blank" rel="opener">
                  적용된 BELLO 열기 ↗
                </a>
                {compare !== 'off' && (
                  <button
                    onClick={() => {
                      changeCompare('off');
                      setDialog(null);
                    }}
                  >
                    비교 닫기
                  </button>
                )}
              </>
            )}
            {dialog === 'note' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  finishNote();
                }}
              >
                <label>
                  수정할 내용
                  <textarea
                    autoFocus
                    value={name}
                    maxLength={280}
                    required
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <button className="ds-primary">메모 저장</button>
                {note && draft.notes[v].some((n) => n.id === note.id) && (
                  <button type="button" onClick={() => finishNote(true)}>
                    메모 삭제
                  </button>
                )}
              </form>
            )}
          </div>
        </Sheet>
      )}
    </main>
  );
}
