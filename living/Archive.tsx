// Living Atelier · Kinetic Archive. The month is one elastic grid of real wear photos. Choosing a day does not
// open another screen: that day's column and week swell (the grid tracks themselves animate) while the other
// weeks compress into thin threads of the colours worn on each day, so month, week and day are one continuous
// space. The chosen day can be recorded, planned, and edited piece by piece right there. Worn and planned stay
// visibly different (planned is faded with an iris mark). Swipe sideways for the next month.
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useMemo, useRef, useState } from 'react';
import { PiCaretLeftLight, PiCaretRightLight } from 'react-icons/pi';
import { useScopedState, useStudio, type StudioGarment } from '../studio';
import { GarmentPhoto } from '../presentation';
import { fashionColor } from '../fashionColors';
import { rankReplacements } from '../replacementRanking';
import { useDock, type ToolSeg } from './dock';
import { haptic } from '../ui/haptics';
import { Weighted } from './Weighted';
import { addWear, today, type OutfitPlan, type WearEntry } from './data';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const pad = (n: number) => String(n).padStart(2, '0');
const key = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

export default function Archive() {
  const { garments, outfits, notify, saveLook } = useStudio();
  const [entries, setEntries] = useScopedState<WearEntry[]>('look.wear', []);
  const [plans, setPlans] = useScopedState<OutfitPlan[]>('look.plans', []);
  const reduced = useReducedMotion();
  const now = today();
  const [month, setMonth] = useState(() => { const [y, m] = now.split('-').map(Number); return { y: y!, m: m! - 1 }; });
  const [day, setDay] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const [dir, setDir] = useState(1);
  const byId = useMemo(() => new Map(garments.map(g => [g.id, g])), [garments]);
  const wornOn = (d: string) => entries.filter(e => e.date === d).flatMap(e => e.garmentIds).map(id => byId.get(id)).filter((g): g is StudioGarment => !!g);
  const planOn = (d: string) => { const p = plans.find(x => x.date === d); const o = p && outfits.find(x => x.id === p.outfitId); return o ? { plan: p, look: o, items: o.garmentIds.map(id => byId.get(id)).filter((g): g is StudioGarment => !!g) } : null; };

  const first = new Date(month.y, month.m, 1), days = new Date(month.y, month.m + 1, 0).getDate();
  const cells: (string | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: days }, (_, i) => key(month.y, month.m, i + 1))];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  const weekOf = day ? weeks.findIndex(w => w.includes(day)) : -1;
  const col = day ? new Date(day + 'T12:00:00').getDay() : -1;
  const cols = Array.from({ length: 7 }, (_, i) => (col < 0 ? '1fr' : i === col ? (editing ? '8fr' : '2.7fr') : (editing ? '.36fr' : '.72fr'))).join(' ');
  const rows = weeks.map((_, w) => (weekOf < 0 ? '76px' : w === weekOf ? (editing ? '330px' : '212px') : '30px')).join(' ');
  const monthKey = `${month.y}-${pad(month.m + 1)}`;
  const wornDays = new Set(entries.filter(e => e.date.startsWith(monthKey)).map(e => e.date));
  const planDays = new Set(plans.filter(p => p.date.startsWith(monthKey) && !wornDays.has(p.date)).map(p => p.date));
  const wornColors = useMemo(() => {
    const m = new Map<string, { hex: string; n: number }>();
    for (const e of entries.filter(x => x.date.startsWith(monthKey))) for (const id of e.garmentIds) { const g = byId.get(id); if (!g?.color) continue; const c = fashionColor(g.color, g).name; m.set(c, { hex: m.get(c)?.hex ?? g.color, n: (m.get(c)?.n ?? 0) + 1 }); }
    return [...m].sort((a, b) => b[1].n - a[1].n);
  }, [entries, monthKey, byId]);

  const choose = (d: string | null) => { haptic('selection'); setEditing(null); setDay(cur => (cur === d ? null : d)); };
  const shift = (delta: number) => { setDir(delta); setDay(null); setMonth(({ y, m }) => { const t = new Date(y, m + delta, 1); return { y: t.getFullYear(), m: t.getMonth() }; }); };
  const colorsOn = (d: string) => wornOn(d).map(g => g.color).filter((c): c is string => !!c);
  // Edit a piece of the chosen day in place. A worn record changes directly; a plan becomes its own saved look.
  const history = useMemo(() => { const h: Record<string, number> = {}; for (const o of outfits) for (const id of o.garmentIds) h[id] = (h[id] ?? 0) + 3; for (const e of entries) for (const id of e.garmentIds) h[id] = (h[id] ?? 0) + 5; return h; }, [outfits, entries]);
  const dayItems = day ? (wornOn(day).length ? wornOn(day) : planOn(day)?.items ?? []) : [];
  const target = dayItems.find(g => g.id === editing);
  const options = target ? rankReplacements(garments.filter(g => g.category === target.category && g.ownership !== 'candidate' && !dayItems.some(x => x.id === g.id)), dayItems.filter(g => g.id !== target.id), history).slice(0, 10) : [];
  const replacePiece = async (from: string, to: string) => {
    if (!day) return; setEditing(to); haptic('commit');
    if (wornOn(day).length) { setEntries(entries.map(e => (e.date === day ? { ...e, garmentIds: e.garmentIds.map(id => (id === from ? to : id)) } : e))); notify('이날 기록을 고쳤어요.'); return; }
    const p = planOn(day); if (!p) return;
    const ids = p.look.garmentIds.map(id => (id === from ? to : id));
    const o = await saveLook(`${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일 계획`, ids);
    setPlans([...plans.filter(x => x.date !== day), { date: day, outfitId: o.id }]); notify('계획을 고쳐 새 코디로 저장했어요.');
  };

  return <section className="lv-archive" data-day={day ? '' : undefined}>
    <header className="lv-arch-head">
      <div className="lv-arch-month"><AnimatePresence mode="popLayout" initial={false} custom={dir}>
        <motion.b key={monthKey} custom={dir} variants={{ in: (d: number) => ({ x: d * 60, opacity: 0, filter: 'blur(6px)' }), on: { x: 0, opacity: 1, filter: 'blur(0px)' }, out: (d: number) => ({ x: d * -60, opacity: 0, filter: 'blur(6px)' }) }}
          initial="in" animate="on" exit="out" transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 26 }}>{month.m + 1}</motion.b></AnimatePresence>
        <span>월<small>{month.y}</small></span></div>
      <p className="lv-arch-stats"><span><b>{wornDays.size}</b>일 입음</span><span><b>{planDays.size}</b>일 계획</span></p>
      <div className="lv-arch-nav">
        <button type="button" aria-label="이전 달" onClick={() => shift(-1)}><PiCaretLeftLight /></button>
        <button type="button" aria-label="다음 달" onClick={() => shift(1)}><PiCaretRightLight /></button>
      </div>
    </header>
    <div className="lv-arch-week" aria-hidden="true">{WEEK.map(w => <span key={w}>{w}</span>)}</div>
    <div className="lv-arch-grid" role="grid" aria-label={`${month.y}년 ${month.m + 1}월`} data-open={day ? '' : undefined} data-editing={editing ? '' : undefined} style={{ gridTemplateColumns: cols, gridTemplateRows: rows }}
      onPointerDown={e => { swipe.current = { x: e.clientX, y: e.clientY }; }}
      onPointerUp={e => { const s0 = swipe.current; swipe.current = null; if (!s0) return; const dx = e.clientX - s0.x; if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(e.clientY - s0.y) * 1.5) shift(dx < 0 ? 1 : -1); }}>
      {cells.map((d, i) => { const w = Math.floor(i / 7), mode = weekOf < 0 ? 'month' : w === weekOf ? (d === day ? 'day' : 'week') : 'thread';
        return d ? (mode === 'day' ? <DayStage key={d} d={d} items={dayItems} worn={wornOn(d).length > 0} isToday={d === now} editing={editing} setEditing={setEditing} options={options} replace={(a, b) => { void replacePiece(a, b); }} close={() => choose(null)} />
          : <DayCell key={d} d={d} mode={mode} side={!!editing && i % 7 !== col} worn={wornOn(d)} plan={planOn(d)} colors={colorsOn(d)} isToday={d === now} selected={d === day} onPick={() => choose(d)} />)
          : <span key={'x' + i} className="lv-day lv-day-empty" data-mode={mode} aria-hidden="true" />; })}
    </div>
    <AnimatePresence initial={false} mode="popLayout">{day && <motion.div key={day} className="lv-spread"
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }} transition={{ type: 'spring', stiffness: 320, damping: 34 }}>
      <Spread d={day} worn={wornOn(day)} plan={planOn(day)} future={day > now} outfits={outfits} byId={byId}
        record={ids => { setEntries(addWear(entries, day, ids)); haptic('success'); notify('착장 기록을 저장했어요.'); }}
        clear={() => { setEntries(entries.filter(e => e.date !== day)); notify('이날 기록을 지웠어요.'); }}
        planLook={outfitId => { setPlans([...plans.filter(p => p.date !== day), { date: day, outfitId }]); notify('계획을 저장했어요.'); }}
        dropPlan={() => setPlans(plans.filter(p => p.date !== day))}
        back={() => choose(null)} />
    </motion.div>}</AnimatePresence>
    {!day && <footer className="lv-arch-colors">
      <span>이달 입은 색</span>
      {wornColors.length ? <div className="lv-arch-strip" role="img" aria-label={wornColors.map(([n, c]) => `${n} ${c.n}`).join(', ')}>
        {wornColors.map(([n, c]) => <i key={n} style={{ flexGrow: c.n, background: c.hex }} title={n} />)}</div>
        : <em>이달 착장 기록이 아직 없어요</em>}
      {wornColors.length > 0 && <p>{wornColors.slice(0, 3).map(([n]) => n).join(' · ')}</p>}
    </footer>}
  </section>;
}

function DayCell({ d, mode, side, worn, plan, colors, isToday, selected, onPick }: { d: string; side?: boolean; mode: 'month' | 'week' | 'day' | 'thread'; worn: StudioGarment[]; plan: { items: StudioGarment[] } | null; colors: string[]; isToday: boolean; selected: boolean; onPick: () => void }) {
  const show = worn.length ? worn : plan?.items ?? [];
  const state = worn.length ? 'worn' : plan ? 'planned' : 'empty';
  const many = mode === 'day' ? 4 : 2;
  return <button type="button" role="gridcell" className="lv-day" data-mode={mode} data-side={side || undefined} data-day={d} data-state={state} data-today={isToday || undefined} aria-selected={selected}
    aria-label={`${Number(d.slice(8))}일${state === 'worn' ? ' 입은 기록' : state === 'planned' ? ' 계획' : ''}`} onClick={onPick}>
    <span className="lv-day-n">{Number(d.slice(8))}</span>
    {mode === 'thread' ? <span className="lv-day-thread" aria-hidden="true">{colors.slice(0, 4).map((c, i) => <i key={i} style={{ background: c }} />)}</span>
      : show.length > 0 && <span className="lv-day-look" data-n={Math.min(show.length, many)} aria-hidden="true">{show.slice(0, many).map(g => <span key={g.id}><Weighted g={g} /></span>)}</span>}
  </button>;
}

/** The chosen day IS the editing space: its pieces are objects you tap; the candidates for the tapped piece grow
 * inside the same cell (the column widens to take the week), ranked with their reason. Nothing is shown twice. */
function DayStage({ d, items, worn, isToday, editing, setEditing, options, replace, close }: {
  d: string; items: StudioGarment[]; worn: boolean; isToday: boolean; editing: string | null; setEditing: (id: string | null) => void;
  options: { item: StudioGarment; reasons: { text: string }[] }[]; replace: (from: string, to: string) => void; close: () => void;
}) {
  const target = items.find(g => g.id === editing);
  return <div role="gridcell" aria-selected="true" className="lv-day lv-day-stage" data-mode="day" data-day={d} data-state={worn ? 'worn' : items.length ? 'planned' : 'empty'} data-today={isToday || undefined} data-editing={editing ? '' : undefined}>
    <button type="button" className="lv-day-n" aria-label={`${Number(d.slice(8))}일 접기`} onClick={close}>{Number(d.slice(8))}</button>
    {items.length > 0 && <div className="lv-stage-look" role="list" aria-label="이날 코디 — 옷을 눌러 바꾸기">
      {items.slice(0, 5).map(g => <motion.button layout key={g.id} role="listitem" type="button" aria-label={g.name + (editing === g.id ? ' (바꾸는 중)' : ' 바꾸기')} aria-pressed={editing === g.id}
        transition={{ layout: { type: 'spring', stiffness: 320, damping: 26 } }} onClick={() => setEditing(editing === g.id ? null : g.id)}><Weighted g={g} /></motion.button>)}
    </div>}
    <AnimatePresence>{target && <motion.div key={'opt' + target.id} className="lv-stage-options" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ type: 'spring', stiffness: 300, damping: 26 }}>
      <span>{target.name} 대신</span>
      {options.length ? <div role="list">{options.map((c, i) => <motion.button key={c.item.id} role="listitem" type="button" title={c.reasons[0]?.text} aria-label={c.item.name + '로 바꾸기'}
        initial={{ opacity: 0, scale: .5, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 17, delay: i * .035 }}
        onClick={() => replace(target.id, c.item.id)}><Weighted g={c.item} /></motion.button>)}</div> : <em>같은 분류의 다른 옷이 없어요</em>}
    </motion.div>}</AnimatePresence>
  </div>;
}

function Spread({ d, worn, plan, future, outfits, byId, record, clear, planLook, dropPlan, back }: {
  d: string; worn: StudioGarment[]; plan: { look: { id: string; name: string }; items: StudioGarment[] } | null; future: boolean;
  outfits: { id: string; name: string; garmentIds: string[] }[]; byId: Map<string, StudioGarment>;
  record: (ids: string[]) => void; clear: () => void; planLook: (id: string) => void; dropPlan: () => void; back: () => void;
}) {
  const date = new Date(d + 'T12:00:00'), weekday = WEEK[date.getDay()] + '요일';
  const items = worn.length ? worn : plan?.items ?? [];
  const status = worn.length ? '입은 기록' : plan ? '계획' : future ? '아직 계획 없음' : '기록 없음';
  const [picking, setPicking] = useState(false);
  const pickLabel = future ? '저장 코디로 계획' : '저장 코디로 기록';
  const tools: ToolSeg[] = worn.length ? [{ key: 'clear', layer: 'light', w: 'fill', as: 'button', label: '기록 지우기', onClick: clear, content: <span className="seg-text">기록 지우기</span> }]
    : [
      ...(plan && !future ? [{ key: 'asplan', layer: 'ink', w: 'fill', as: 'button', label: '계획대로 입었어요', onClick: () => record(plan.items.map(g => g.id)), content: <span className="seg-text">계획대로 입었어요</span> } as ToolSeg] : []),
      { key: 'pick', layer: plan && !future ? 'light' : 'ink', w: plan && !future ? 96 : 'fill', as: 'button', label: pickLabel, onClick: () => setPicking(v => !v), content: <span className="seg-text">{plan && !future ? '다른 코디' : pickLabel}</span> },
      ...(plan ? [{ key: 'drop', layer: 'light', w: 92, as: 'button', label: '계획 지우기', onClick: dropPlan, content: <span className="seg-text">계획 지우기</span> } as ToolSeg] : []),
    ];
  useDock({ tools, back, backLabel: '달 보기' }, [d, worn.length, !!plan, future].join('|'));
  return <div className="lv-spread-in" data-state={worn.length ? 'worn' : plan ? 'planned' : 'empty'}>
    <div className="lv-spread-date"><b>{date.getDate()}</b><span>{weekday}<em>{status}</em></span>
      </div>
    {items.length > 0 ? <p className="lv-spread-hint">{worn ? '옷을 누르면 그 자리에서 바꿀 수 있어요. 바꾸면 이날 기록이 고쳐져요.' : '옷을 누르면 바꿀 수 있어요. 고친 계획은 새 코디로 저장돼요.'}</p>
      : <p className="lv-spread-empty">{future ? '저장한 코디로 이날을 계획해 보세요.' : '이날 입은 옷을 저장한 코디에서 골라 기록하세요.'}</p>}
    <AnimatePresence initial={false}>{picking && <motion.div key="pick" className="lv-spread-pick" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: .3 }}>
      {outfits.length ? <div role="list">{outfits.map(o => <button key={o.id} role="listitem" type="button" aria-label={o.name} onClick={() => { if (future) planLook(o.id); else record(o.garmentIds); setPicking(false); }}>
        <span className="lv-pick-look">{o.garmentIds.slice(0, 3).map(id => byId.get(id)).filter((g): g is StudioGarment => !!g).map(g => <span key={g.id}><GarmentPhoto item={g} cutout /></span>)}</span>
        <span className="lv-pick-name">{o.name}</span></button>)}</div> : <p className="lv-spread-empty">저장한 코디가 아직 없어요.</p>}
    </motion.div>}</AnimatePresence>
  </div>;
}
