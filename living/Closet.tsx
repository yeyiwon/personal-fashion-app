// Living Atelier · Spatial Closet. The clothes are the interface: a horizontal rail where the centred piece is
// large and its neighbours recede, an editorial grid (pinch or the view switch), and Focus — the tapped piece
// itself grows into the detail, facts and tools unfold around it, and closing returns to the same place.
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PiCheckLight, PiSquaresFourLight, PiRowsLight, PiXLight } from 'react-icons/pi';
import { GarmentPhoto } from '../presentation';
import { useScopedState, useStudio, type StudioGarment } from '../studio';
import { updateGarment } from '../storage';
import { fashionColor } from '../fashionColors';
import MorphBar from '../ui/MorphBar';
import { addWear, companions, shortDate, today, wearStats, type WearEntry } from './data';

const CATS = ['전체', '아우터', '상의', '하의', '원피스', '신발', '가방', '기타'] as const;
const spring = { type: 'spring', stiffness: 380, damping: 38 } as const;
const tall = (g: StudioGarment) => g.category === '아우터' || g.category === '원피스' || g.category === '하의';
const small = (g: StudioGarment) => g.category === '신발' || g.category === '가방' || g.category === '기타';

export default function Closet({ addToLook, look }: { addToLook: (id: string) => void; look: string[] }) {
  const { garments, outfits, refresh, notify } = useStudio();
  const [entries, setEntries] = useScopedState<WearEntry[]>('look.wear', []);
  const reduced = useReducedMotion();
  const [cat, setCat] = useState<(typeof CATS)[number]>('전체');
  const [view, setView] = useState<'rail' | 'grid'>(() => (sessionStorage.getItem('living.closet.view') as 'rail' | 'grid') ?? 'rail');
  const [focus, setFocus] = useState<string | null>(null);
  const owned = garments.filter(g => g.ownership !== 'candidate');
  const cats = CATS.filter(c => c === '전체' || owned.some(g => g.category === c));
  const shown = cat === '전체' ? owned : owned.filter(g => g.category === cat);
  const [center, setCenter] = useState(0);
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => { sessionStorage.setItem('living.closet.view', view); }, [view]);

  // Rail depth: each piece's scale, lift and fade follow its distance from the centre while you scroll.
  useLayoutEffect(() => {
    const el = rail.current; if (!el || view !== 'rail') return;
    let raf = 0;
    const paint = () => {
      raf = 0; const mid = el.scrollLeft + el.clientWidth / 2; let best = 0, bestD = Infinity;
      [...el.children].forEach((c, i) => {
        const node = c as HTMLElement, cx = node.offsetLeft + node.offsetWidth / 2, d = (cx - mid) / node.offsetWidth;
        const a = Math.min(Math.abs(d), 1.6);
        node.style.setProperty('--d', a.toFixed(3)); node.style.setProperty('--side', String(Math.sign(d)));
        if (Math.abs(d) < bestD) { bestD = Math.abs(d); best = i; }
      });
      setCenter(c => (c === best ? c : best));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(paint); };
    paint(); el.addEventListener('scroll', onScroll, { passive: true });
    return () => { el.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, [view, shown.length, cat]);
  // keep the rail where it was (per category) across focus and view switches
  const restoreKey = 'living.closet.rail.' + cat;
  useLayoutEffect(() => { const el = rail.current; if (el && view === 'rail') el.scrollLeft = Number(sessionStorage.getItem(restoreKey) ?? 0); }, [view, cat, restoreKey]);
  const rememberScroll = () => { if (rail.current) sessionStorage.setItem(restoreKey, String(rail.current.scrollLeft)); };

  // Pinch: fingers together → grid (see more), apart → rail (see larger).
  const pinch = useRef(new Map<number, { x: number; y: number }>()), startDist = useRef(0);
  const onPointerDown = (e: React.PointerEvent) => { pinch.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pinch.current.size === 2) { const [a, b] = [...pinch.current.values()]; startDist.current = Math.hypot(a!.x - b!.x, a!.y - b!.y); } };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!pinch.current.has(e.pointerId)) return; pinch.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current.size === 2 && startDist.current) { const [a, b] = [...pinch.current.values()]; const r = Math.hypot(a!.x - b!.x, a!.y - b!.y) / startDist.current;
      if (r < .78 && view === 'rail') { setView('grid'); startDist.current = 0; } else if (r > 1.28 && view === 'grid') { setView('rail'); startDist.current = 0; } }
  };
  const onPointerUp = (e: React.PointerEvent) => { pinch.current.delete(e.pointerId); if (pinch.current.size < 2) startDist.current = 0; };

  const centred = shown[center];
  const focused = owned.find(g => g.id === focus) ?? null;
  const open = (id: string) => { rememberScroll(); setFocus(id); };

  return <LayoutGroup id="living-closet">
    <section className="lv-closet" data-view={view} data-focus={focus ? '' : undefined}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
      <header className="lv-head">
        <h1>옷장</h1>
        <p className="lv-count"><b>{owned.length}</b><span>벌</span></p>
      </header>
      <div className="lv-cat-row">
      <nav className="lv-cats" aria-label="분류">
        {cats.map(c => <button key={c} type="button" aria-pressed={c === cat} onClick={() => { rememberScroll(); setCat(c); setCenter(0); }}>
          {c}{c === cat && <motion.i layoutId="lv-cat-mark" transition={spring} aria-hidden="true" />}</button>)}
      </nav>
        <span className="lv-views">
          <button type="button" aria-label="크게 보기" aria-pressed={view === 'rail'} onClick={() => setView('rail')}><PiRowsLight /></button>
          <button type="button" aria-label="모아 보기" aria-pressed={view === 'grid'} onClick={() => { rememberScroll(); setView('grid'); }}><PiSquaresFourLight /></button>
        </span>
      </div>

      {view === 'rail' ? <>
        <div className="lv-rail" ref={rail} role="list" aria-label={cat + ' 옷'}>
          {shown.map((g, i) => <div key={g.id} role="listitem" className="lv-rail-item" data-center={i === center || undefined}>
            <button type="button" aria-label={g.name + ' 자세히'} onClick={() => (i === center ? open(g.id) : rail.current?.children[i]?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', inline: 'center', block: 'nearest' }))}>
              {focus !== g.id && <motion.span className="lv-photo" layoutId={'lv-g-' + g.id} transition={spring}><GarmentPhoto item={g} cutout /></motion.span>}
              <i className="lv-ground" aria-hidden="true" />
            </button>
            {look.includes(g.id) && <span className="lv-in-look" aria-label="코디에 담김"><PiCheckLight /></span>}
          </div>)}
        </div>
        <div className="lv-caption" aria-live="polite">
          <AnimatePresence mode="popLayout" initial={false}>{centred && <motion.div key={centred.id} initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: -10 }} transition={{ duration: .22 }}>
            <strong>{centred.name}</strong>
            <span>{[centred.category, centred.color && fashionColor(centred.color, centred).name, (() => { const s = wearStats(centred.id, entries); return s.count ? `${s.count}번 입음` : '아직 입은 기록 없음'; })()].filter(Boolean).join(' · ')}</span>
          </motion.div>}</AnimatePresence>
          <span className="lv-index-num" aria-hidden="true">{String(center + 1).padStart(2, '0')} / {String(shown.length).padStart(2, '0')}</span>
        </div>
      </> : <div className="lv-grid" role="list" aria-label={cat + ' 옷'}>
        {shown.map(g => <button key={g.id} role="listitem" type="button" className="lv-grid-item" data-size={tall(g) ? 'tall' : small(g) ? 'small' : 'base'} aria-label={g.name + ' 자세히'} onClick={() => open(g.id)}>
          {focus !== g.id && <motion.span className="lv-photo" layoutId={'lv-g-' + g.id} transition={spring}><GarmentPhoto item={g} cutout /></motion.span>}
          {look.includes(g.id) && <span className="lv-in-look" aria-label="코디에 담김"><PiCheckLight /></span>}
        </button>)}
      </div>}

      <AnimatePresence>{focused && <Focus key="focus" g={focused} entries={entries} close={() => setFocus(null)} switchTo={setFocus}
        others={companions(focused.id, entries, outfits, garments)} inLook={look.includes(focused.id)}
        addToLook={() => { addToLook(focused.id); notify('코디에 담았어요.'); }}
        wearToday={() => { setEntries(addWear(entries, today(), [focused.id])); notify('오늘 입은 옷으로 기록했어요.'); }}
        rename={async name => { await updateGarment(focused.id, { ...focused, name }); await refresh(); notify('이름을 바꿨어요.'); }} />}</AnimatePresence>
    </section>
  </LayoutGroup>;
}

function Focus({ g, entries, others, close, switchTo, addToLook, wearToday, rename, inLook }: {
  g: StudioGarment; entries: WearEntry[]; others: StudioGarment[]; close: () => void; switchTo: (id: string) => void;
  addToLook: () => void; wearToday: () => void; rename: (name: string) => Promise<void>; inLook: boolean;
}) {
  const reduced = useReducedMotion();
  const [bloom, setBloom] = useState(false), [editing, setEditing] = useState(false), [name, setName] = useState(g.name);
  useEffect(() => { setName(g.name); setEditing(false); setBloom(false); }, [g.id, g.name]);
  const stats = wearStats(g.id, entries);
  const color = g.color ? fashionColor(g.color, g) : null;
  const facts = useMemo(() => [
    ['분류', g.category],
    color && ['색', color.name],
    g.material && ['소재', g.material],
    g.brand && ['브랜드', g.brand],
  ].filter(Boolean) as [string, string][], [g, color]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [close]);
  const fade = (i: number) => ({ initial: reduced ? { opacity: 0 } : { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, transition: { duration: .12 } }, transition: { delay: reduced ? 0 : .08 + i * .05, duration: .3, ease: [.3, .7, .2, 1] as const } });
  return <motion.div className="lv-focus" role="region" aria-label={g.name + ' 상세'} initial={{ opacity: 1 }} exit={{ opacity: 1 }}>
    <button type="button" className="lv-focus-close" onClick={close} aria-label="닫기"><PiXLight /></button>
    <div className="lv-focus-stage" onClick={close}>
      <motion.span className="lv-photo" layoutId={'lv-g-' + g.id} transition={{ type: 'spring', stiffness: 300, damping: 34 }}><GarmentPhoto item={g} cutout /></motion.span>
      <motion.i className="lv-ground" aria-hidden="true" {...fade(0)} />
    </div>
    <div className="lv-focus-info">
      <motion.div {...fade(0)} className="lv-name-row">
        {editing ? <form onSubmit={e => { e.preventDefault(); const v = name.trim(); if (v && v !== g.name) void rename(v); setEditing(false); }}>
          <label className="sr-only" htmlFor="lv-name">옷 이름</label>
          <input id="lv-name" autoFocus value={name} maxLength={60} onChange={e => setName(e.target.value)} onBlur={e => e.currentTarget.form?.requestSubmit()} />
        </form> : <h2>{g.name}</h2>}
      </motion.div>
      <motion.dl {...fade(1)} className="lv-facts">
        {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{k === '색' && g.color && <i style={{ background: g.color }} aria-hidden="true" />}{v}</dd></div>)}
      </motion.dl>
      <motion.p {...fade(2)} className="lv-worn"><b>{stats.count}</b><span>{stats.count ? `번 입었어요 · 마지막 ${shortDate(stats.last!)}` : '아직 입은 기록이 없어요'}</span></motion.p>
      {others.length > 0 && <motion.div {...fade(3)} className="lv-orbit">
        <span>함께 입은 옷</span>
        <div role="list">{others.map(o => <button key={o.id} role="listitem" type="button" aria-label={o.name} onClick={() => switchTo(o.id)}><GarmentPhoto item={o} cutout /></button>)}</div>
      </motion.div>}
    </div>
    <div className="lv-bloom">
      <MorphBar label="옷 도구" k={16} segments={W => {
        // close 52 · edit 88 · wear 88 · the rest is the primary "코디에 담기"; 8px gaps
        const gap = 8, close = 52, tool = 88, primary = W - close - tool * 2 - gap * 3;
        return bloom ? [
          { key: 'look', layer: 'ink', x: 0, w: primary, as: 'button', emergeFrom: 'main', label: inLook ? '코디에 담겨 있어요' : '코디에 담기', disabled: inLook, onClick: () => { addToLook(); setBloom(false); }, content: <span className="seg-text">{inLook ? '담겨 있어요' : '코디에 담기'}</span> },
          { key: 'wear', layer: 'light', x: primary + gap, w: tool, as: 'button', emergeFrom: 'main', label: '오늘 입었어요', onClick: () => { wearToday(); setBloom(false); }, content: <span className="seg-text">오늘 입음</span> },
          { key: 'edit', layer: 'light', x: primary + gap * 2 + tool, w: tool, as: 'button', emergeFrom: 'main', label: '이름 수정', onClick: () => { setEditing(true); setBloom(false); }, content: <span className="seg-text">이름 수정</span> },
          { key: 'main', layer: 'light', x: W - close, w: close, as: 'button', label: '도구 닫기', onClick: () => setBloom(false), content: <PiXLight aria-hidden="true" /> },
        ] : [
          { key: 'main', layer: 'ink', x: W - 56, w: 56, as: 'button', label: '도구 열기', onClick: () => setBloom(true), content: <span className="lv-plus" aria-hidden="true" /> },
        ];
      }} />
    </div>
  </motion.div>;
}
