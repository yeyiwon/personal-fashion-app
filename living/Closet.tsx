// Living Atelier · Spatial Closet. The clothes are the interface: a horizontal rail where the centred piece is
// large and its neighbours recede, an editorial grid (pinch or the view switch), and Focus — the tapped piece
// itself grows into the detail, facts and tools unfold around it, and closing returns to the same place.
import { haptic } from '../ui/haptics';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PiSquaresFourLight, PiRowsLight, PiPushPinLight, PiSparkleLight } from 'react-icons/pi';
import { GarmentPhoto } from '../presentation';
import { useScopedState, useStudio, type StudioGarment } from '../studio';
import { updateGarment } from '../storage';
import { fashionColor } from '../fashionColors';
import { useDock } from './dock';
import Lens from './Lens';
import { Weighted } from './Weighted';
import Rail, { HANGABLE } from './Rail';
import { Shelf, ShoeRisers, Tray } from './Displays';
import { addWear, companions, stress, shortDate, today, wearStats, type WearEntry } from './data';

const CATS = ['전체', '아우터', '상의', '하의', '원피스', '신발', '가방', '기타'] as const;
const spring = { type: 'spring', stiffness: 380, damping: 38 } as const;

export default function Closet({ addToLook, look }: { addToLook: (id: string) => void; look: string[] }) {
  const { garments, outfits, refresh, notify } = useStudio();
  const [entries, setEntries] = useScopedState<WearEntry[]>('look.wear', []);
  const [pins, setPins] = useScopedState<string[]>('living.pins', []);
  const reduced = useReducedMotion();
  const [cat, setCat] = useState<(typeof CATS)[number]>('전체');
  const [view, setView] = useState<'rail' | 'grid'>(() => (sessionStorage.getItem('living.closet.view') as 'rail' | 'grid') ?? 'rail');
  const [focus, setFocus] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const owned = useMemo(() => stress(garments.filter(g => g.ownership !== 'candidate')), [garments]);
  const cats = CATS.filter(c => c === '전체' || owned.some(g => g.category === c));
  const shown = cat === '전체' ? owned : owned.filter(g => g.category === cat);
  const [center, setCenter] = useState(0);
  // Each kind of thing has its own place: hangables on the rail, bags on a shelf, shoes on risers, small things in a tray.
  const display = cat === '가방' ? 'shelf' : cat === '신발' ? 'risers' : cat === '기타' ? 'tray' : 'rail';
  const hung = useMemo(() => shown.filter(g => HANGABLE.has(g.category)), [shown]);
  const rest = useMemo(() => cat === '전체' ? shown.filter(g => !HANGABLE.has(g.category)) : [], [shown, cat]);
  useEffect(() => { sessionStorage.setItem('living.closet.view', view); }, [view]);

  const restoreKey = 'living.closet.drum.' + cat;
  const rememberScroll = () => {};

  // Pinch: fingers together → grid (see more), apart → rail (see larger).
  const pinch = useRef(new Map<number, { x: number; y: number }>()), startDist = useRef(0);
  const onPointerDown = (e: React.PointerEvent) => { pinch.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pinch.current.size === 2) { const [a, b] = [...pinch.current.values()]; startDist.current = Math.hypot(a!.x - b!.x, a!.y - b!.y); } };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!pinch.current.has(e.pointerId)) return; pinch.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current.size === 2 && startDist.current) { const [a, b] = [...pinch.current.values()]; const r = Math.hypot(a!.x - b!.x, a!.y - b!.y) / startDist.current;
      if (r < .78 && view === 'rail') { setView('grid'); startDist.current = 0; } else if (r > 1.28 && view === 'grid') { setView('rail'); startDist.current = 0; } }
  };
  const onPointerUp = (e: React.PointerEvent) => { pinch.current.delete(e.pointerId); if (pinch.current.size < 2) startDist.current = 0; };

  const centred = hung[center];
  const focused = owned.find(g => g.id === focus) ?? null;
  // Ambient light takes a breath of the colour in front of you (a few percent, never a wash).
  const amb = (focused ?? (view === 'rail' ? centred : owned.find(g => g.id === picked)))?.color;
  useEffect(() => { const root = document.querySelector<HTMLElement>('.lv-root'); if (!root) return; if (amb) root.style.setProperty('--amb', amb); else root.style.removeProperty('--amb'); return () => { root.style.removeProperty('--amb'); }; }, [amb]);
  const open = (id: string) => { rememberScroll(); setPicked(null); setFocus(id); };
  // Direct manipulation: choosing a piece in the gallery lifts it where it stands and the dock offers its tools;
  // the full sheet is one more step away, not the only way in.
  const pick = (id: string) => { haptic('selection'); setPicked(p => (p === id ? null : id)); };
  const pg = owned.find(g => g.id === picked);
  const inLookPicked = !!pg && look.includes(pg.id);
  useDock(pg && !focus ? { back: () => setPicked(null), backLabel: '선택 해제', tools: [
    { key: 'look', layer: 'ink', w: 'fill', as: 'button', label: inLookPicked ? '코디에 담겨 있어요' : '코디에 담기', disabled: inLookPicked, onClick: () => { addToLook(pg.id); notify('코디에 담았어요.'); }, content: <span className="seg-text">{inLookPicked ? '담겨 있어요' : '코디에 담기'}</span> },
    { key: 'wear', layer: 'light', w: 84, as: 'button', label: '오늘 입었어요', onClick: () => { setEntries(addWear(entries, today(), [pg.id])); haptic('success'); notify('오늘 입은 옷으로 기록했어요.'); }, content: <span className="seg-text">오늘 입음</span> },
    { key: 'more', layer: 'light', w: 70, as: 'button', label: '자세히', onClick: () => open(pg.id), content: <span className="seg-text">자세히</span> },
  ] } : null, (picked ?? '') + inLookPicked + (focus ?? ''));

  return <LayoutGroup id="living-closet">
    <section className="lv-closet" data-view={view} data-focus={focus ? '' : undefined}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
      <header className="lv-head lv-closet-head">
        <p className="lv-count"><span>옷장</span><b>{owned.length}</b></p>
        <Lens size="s" label="보기" value={view} onChange={v => { rememberScroll(); setView(v as 'rail' | 'grid'); }}
          items={[{ key: 'rail', label: <PiRowsLight />, aria: '크게 보기' }, { key: 'grid', label: <PiSquaresFourLight />, aria: '모아 보기' }]} />
      </header>
      <Lens scroll label="분류" value={cat} onChange={c => { rememberScroll(); setCat(c as (typeof CATS)[number]); setCenter(0); setPicked(null); }}
        items={cats.map(c => ({ key: c, label: <>{c}{c !== '전체' && <sup>{owned.filter(g => g.category === c).length}</sup>}</> }))} />

      {view === 'rail' ? <>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={display} className="lv-display" initial={reduced ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12, transition: { duration: .16 } }} transition={{ duration: .32, ease: [.2, .8, .2, 1] }}>
            {display === 'rail' && <Rail items={hung} center={center} setCenter={c => { setCenter(c); if (picked && hung[c]?.id !== picked) setPicked(null); }} open={open} picked={picked} inLook={look} focusId={focus} storeKey={restoreKey} word={cat} />}
            {display === 'shelf' && <Shelf items={shown} open={open} focusId={focus} inLook={look} />}
            {display === 'risers' && <ShoeRisers items={shown} open={open} focusId={focus} inLook={look} />}
            {display === 'tray' && <Tray items={shown} open={open} focusId={focus} inLook={look} />}
          </motion.div>
        </AnimatePresence>
        {display === 'rail' && <div className="lv-caption" aria-live="polite">
          <AnimatePresence mode="popLayout" initial={false}>{centred && <motion.div key={centred.id} initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: -10 }} transition={{ duration: .22 }}>
            <strong>{centred.name}</strong>
            <span>{[centred.category, centred.color && fashionColor(centred.color, centred).name, (() => { const s = wearStats(centred.id, entries); return s.count ? `${s.count}번 입음` : '아직 입은 기록 없음'; })()].filter(Boolean).join(' · ')}</span>
          </motion.div>}</AnimatePresence>
          <span className="lv-index-num" aria-hidden="true">{String(center + 1).padStart(2, '0')} / {String(hung.length).padStart(2, '0')}</span>
        </div>}
        {cat === '전체' && rest.length > 0 && <Shelf compact items={rest} open={open} focusId={focus} inLook={look} />}
      </> : <div className="lv-grid" role="list" aria-label={cat + ' 옷'}>
        {shown.map(g => <button key={g.id} role="listitem" type="button" className="lv-grid-item" data-gid={g.id} data-picked={picked === g.id || undefined} data-in-look={look.includes(g.id) || undefined} data-dim={(picked && picked !== g.id) || undefined} aria-label={g.name} aria-pressed={picked === g.id} onClick={() => pick(g.id)}>
          {focus !== g.id && <motion.span className="lv-photo" layoutId={'lv-g-' + g.id} transition={spring}><Weighted g={g} /></motion.span>}
          {look.includes(g.id) && <span className="sr-only">코디에 담김</span>}
          <span className="lv-grid-name" aria-hidden="true">{g.name}</span>
        </button>)}
      </div>}

      <AnimatePresence>{focused && <Focus key="focus" g={focused} entries={entries} close={() => setFocus(null)} switchTo={setFocus}
        others={companions(focused.id, entries, outfits, garments)} inLook={look.includes(focused.id)}
        addToLook={() => { addToLook(focused.id); notify('코디에 담았어요.'); }}
        wearToday={() => { setEntries(addWear(entries, today(), [focused.id])); notify('오늘 입은 옷으로 기록했어요.'); }}
        rename={async name => { await updateGarment(focused.id, { ...focused, name }); await refresh(); notify('이름을 바꿨어요.'); }}
        pinned={pins.includes(focused.id)} togglePin={() => { haptic('snap'); setPins(p => p.includes(focused.id) ? p.filter(x => x !== focused.id) : [...p, focused.id]); }}
        styleWith={() => { if (!pins.includes(focused.id)) setPins(p => [...p, focused.id]); sessionStorage.setItem('living.ask.seed', `${focused.name}로 오늘 코디`); location.hash = '#/living/home'; }}
        index={hung.findIndex(g => g.id === focused.id)} total={hung.length} />}</AnimatePresence>
    </section>
  </LayoutGroup>;
}

function Focus({ g, entries, others, close, switchTo, addToLook, wearToday, rename, inLook, pinned, togglePin, styleWith, index, total }: {
  g: StudioGarment; entries: WearEntry[]; others: StudioGarment[]; close: () => void; switchTo: (id: string) => void;
  addToLook: () => void; wearToday: () => void; rename: (name: string) => Promise<void>; inLook: boolean;
  pinned: boolean; togglePin: () => void; styleWith: () => void; index: number; total: number;
}) {
  const reduced = useReducedMotion();
  const [editing, setEditing] = useState(false), [name, setName] = useState(g.name);
  useEffect(() => { setName(g.name); setEditing(false); }, [g.id, g.name]);
  // The dock becomes this piece's tools: back, then "담기" growing out of it, then the two quieter tools.
  useDock({ back: close, backLabel: '닫기', tools: [
    { key: 'look', layer: 'ink', w: 'fill', as: 'button', label: inLook ? '코디에 담겨 있어요' : '코디에 담기', disabled: inLook, onClick: addToLook, content: <span className="seg-text">{inLook ? '담겨 있어요' : '코디에 담기'}</span> },
    { key: 'wear', layer: 'light', w: 92, as: 'button', label: '오늘 입었어요', onClick: wearToday, content: <span className="seg-text">오늘 입음</span> },
    { key: 'edit', layer: 'light', w: 92, as: 'button', label: '이름 수정', onClick: () => setEditing(true), content: <span className="seg-text">이름 수정</span> },
  ] }, g.id + inLook);
  const stats = wearStats(g.id, entries);
  const color = g.color ? fashionColor(g.color, g) : null;
  const facts = useMemo(() => [
    ['분류', g.category],
    color && ['색', color.name],
    g.material && ['소재', g.material],
    g.brand && ['브랜드', g.brand],
  ].filter(Boolean) as [string, string][], [g, color]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement)) close(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [close]);
  const fade = (i: number) => ({ initial: reduced ? { opacity: 0 } : { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, transition: { duration: .12 } }, transition: { delay: reduced ? 0 : .08 + i * .05, duration: .3, ease: [.3, .7, .2, 1] as const } });
  return <motion.div className="lv-focus" role="region" aria-label={g.name + ' 상세'} initial={{ opacity: 1 }} exit={{ opacity: 1 }}>
    <div className="lv-focus-stage" data-gid={g.id} onClick={close}>
      <motion.span className="lv-photo" layoutId={'lv-g-' + g.id} transition={{ type: 'spring', stiffness: 300, damping: 34 }}><Weighted g={g} /></motion.span>
      <motion.i className="lv-ground" aria-hidden="true" {...fade(0)} />
    </div>
    <div className="lv-focus-info">
      {index >= 0 && <motion.p {...fade(0)} className="lv-focus-index">{String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}</motion.p>}
      <motion.div {...fade(0)} className="lv-name-row">
        {editing ? <form onSubmit={e => { e.preventDefault(); const v = name.trim(); if (v && v !== g.name) void rename(v); setEditing(false); }}>
          <label className="sr-only" htmlFor="lv-name">옷 이름</label>
          <input id="lv-name" autoFocus value={name} maxLength={60} onChange={e => setName(e.target.value)} onBlur={e => e.currentTarget.form?.requestSubmit()} />
        </form> : <h2>{g.name}</h2>}
      </motion.div>
      <motion.dl {...fade(1)} className="lv-facts">
        {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{k === '색' && g.color && <i style={{ background: g.color }} aria-hidden="true" />}{v}</dd></div>)}
      </motion.dl>
      <motion.div {...fade(1)} className="lv-focus-actions">
        <button type="button" aria-pressed={pinned} onClick={togglePin}><PiPushPinLight aria-hidden="true" />{pinned ? '고정됨' : '고정'}</button>
        <button type="button" onClick={styleWith}><PiSparkleLight aria-hidden="true" />이 옷으로 AI 코디</button>
      </motion.div>
      <motion.p {...fade(2)} className="lv-worn"><b>{stats.count}</b><span>{stats.count ? `번 입었어요 · 마지막 ${shortDate(stats.last!)}` : '아직 입은 기록이 없어요'}</span></motion.p>
      {others.length > 0 && <motion.div {...fade(3)} className="lv-orbit">
        <span>함께 입은 옷</span>
        <div role="list">{others.map(o => <button key={o.id} role="listitem" type="button" aria-label={o.name} onClick={() => switchTo(o.id)}><GarmentPhoto item={o} cutout /></button>)}</div>
      </motion.div>}
    </div>
  </motion.div>;
}
