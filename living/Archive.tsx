// Living Atelier · Living Archive. A month of real wear photos; choosing a day folds the month into that day's
// week and unfolds the day as a spread (worn vs planned kept apart), where you record or plan in place.
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useMemo, useRef, useState } from 'react';
import { PiCaretLeftLight, PiCaretRightLight } from 'react-icons/pi';
import { useScopedState, useStudio, type StudioGarment } from '../studio';
import { GarmentPhoto } from '../presentation';
import { fashionColor } from '../fashionColors';
import { flipChildren } from '../core/interaction/dom';
import { useDock, type ToolSeg } from './dock';
import { Weighted } from './Closet';
import { addWear, today, type OutfitPlan, type WearEntry } from './data';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const pad = (n: number) => String(n).padStart(2, '0');
const key = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

export default function Archive() {
  const { garments, outfits, notify } = useStudio();
  const [entries, setEntries] = useScopedState<WearEntry[]>('look.wear', []);
  const [plans, setPlans] = useScopedState<OutfitPlan[]>('look.plans', []);
  const reduced = useReducedMotion();
  const now = today();
  const [month, setMonth] = useState(() => { const [y, m] = now.split('-').map(Number); return { y: y!, m: m! - 1 }; });
  const [day, setDay] = useState<string | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const byId = useMemo(() => new Map(garments.map(g => [g.id, g])), [garments]);
  const wornOn = (d: string) => entries.filter(e => e.date === d).flatMap(e => e.garmentIds).map(id => byId.get(id)).filter((g): g is StudioGarment => !!g);
  const planOn = (d: string) => { const p = plans.find(x => x.date === d); const o = p && outfits.find(x => x.id === p.outfitId); return o ? { plan: p, look: o, items: o.garmentIds.map(id => byId.get(id)).filter((g): g is StudioGarment => !!g) } : null; };

  const first = new Date(month.y, month.m, 1), days = new Date(month.y, month.m + 1, 0).getDate();
  const cells: (string | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: days }, (_, i) => key(month.y, month.m, i + 1))];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  const weekOf = day ? weeks.findIndex(w => w.includes(day)) : -1;
  const visible = weekOf >= 0 ? [weeks[weekOf]!] : weeks;
  const monthKey = `${month.y}-${pad(month.m + 1)}`;
  const wornDays = new Set(entries.filter(e => e.date.startsWith(monthKey)).map(e => e.date));
  const planDays = new Set(plans.filter(p => p.date.startsWith(monthKey) && !wornDays.has(p.date)).map(p => p.date));
  const wornColors = useMemo(() => {
    const m = new Map<string, { hex: string; n: number }>();
    for (const e of entries.filter(x => x.date.startsWith(monthKey))) for (const id of e.garmentIds) { const g = byId.get(id); if (!g?.color) continue; const c = fashionColor(g.color, g).name; m.set(c, { hex: m.get(c)?.hex ?? g.color, n: (m.get(c)?.n ?? 0) + 1 }); }
    return [...m].sort((a, b) => b[1].n - a[1].n);
  }, [entries, monthKey, byId]);

  // Unfold: the chosen week stays under the finger, the other weeks fold into it (and grow back out).
  const choose = (d: string | null) => flipChildren(grid.current, '[data-flip]', () => setDay(cur => (cur === d ? null : d)), { anchor: d ?? day ?? undefined });
  const shift = (delta: number) => { setDay(null); setMonth(({ y, m }) => { const t = new Date(y, m + delta, 1); return { y: t.getFullYear(), m: t.getMonth() }; }); };

  return <section className="lv-archive" data-day={day ? '' : undefined}>
    <header className="lv-arch-head">
      <div className="lv-arch-month"><b>{month.m + 1}</b><span>월<small>{month.y}</small></span></div>
      <p className="lv-arch-stats"><span><b>{wornDays.size}</b>일 입음</span><span><b>{planDays.size}</b>일 계획</span></p>
      <div className="lv-arch-nav">
        <button type="button" aria-label="이전 달" onClick={() => shift(-1)}><PiCaretLeftLight /></button>
        <button type="button" aria-label="다음 달" onClick={() => shift(1)}><PiCaretRightLight /></button>
      </div>
    </header>
    <div className="lv-arch-week" aria-hidden="true">{WEEK.map(w => <span key={w}>{w}</span>)}</div>
    <div className="lv-arch-grid" ref={grid} role="grid" aria-label={`${month.y}년 ${month.m + 1}월`}>
      {visible.flat().map((d, i) => d ? <DayCell key={d} d={d} worn={wornOn(d)} plan={planOn(d)} isToday={d === now} selected={d === day} onPick={() => choose(d)} />
        : <span key={'x' + (weekOf >= 0 ? weekOf : 0) + '-' + i} className="lv-day lv-day-empty" data-flip={'x' + i + '-' + month.m} aria-hidden="true" />)}
    </div>
    <AnimatePresence initial={false} mode="popLayout">{day && <motion.div key={day} className="lv-spread"
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }} transition={{ type: 'spring', stiffness: 320, damping: 34 }}>
      <Spread d={day} worn={wornOn(day)} plan={planOn(day)} future={day > now} outfits={outfits} byId={byId}
        record={ids => { setEntries(addWear(entries, day, ids)); notify('착장 기록을 저장했어요.'); }}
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

function DayCell({ d, worn, plan, isToday, selected, onPick }: { d: string; worn: StudioGarment[]; plan: { items: StudioGarment[] } | null; isToday: boolean; selected: boolean; onPick: () => void }) {
  const show = worn.length ? worn : plan?.items ?? [];
  const state = worn.length ? 'worn' : plan ? 'planned' : 'empty';
  return <button type="button" role="gridcell" className="lv-day" data-flip={d} data-day={d} data-state={state} data-today={isToday || undefined} aria-selected={selected}
    aria-label={`${Number(d.slice(8))}일${state === 'worn' ? ' 입은 기록' : state === 'planned' ? ' 계획' : ''}`} onClick={onPick}>
    <span className="lv-day-n">{Number(d.slice(8))}</span>
    {show.length > 0 && <span className="lv-day-look" aria-hidden="true">{show.slice(0, 2).map(g => <span key={g.id}><GarmentPhoto item={g} cutout /></span>)}</span>}
  </button>;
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
    {items.length > 0 ? <div className="lv-spread-look" data-n={Math.min(items.length, 5)}>{items.slice(0, 5).map(g => <span key={g.id} title={g.name}><Weighted g={g} /></span>)}</div>
      : <p className="lv-spread-empty">{future ? '저장한 코디로 이날을 계획해 보세요.' : '이날 입은 옷을 저장한 코디에서 골라 기록하세요.'}</p>}
    <AnimatePresence initial={false}>{picking && <motion.div key="pick" className="lv-spread-pick" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: .3 }}>
      {outfits.length ? <div role="list">{outfits.map(o => <button key={o.id} role="listitem" type="button" aria-label={o.name} onClick={() => { if (future) planLook(o.id); else record(o.garmentIds); setPicking(false); }}>
        <span className="lv-pick-look">{o.garmentIds.slice(0, 3).map(id => byId.get(id)).filter((g): g is StudioGarment => !!g).map(g => <span key={g.id}><GarmentPhoto item={g} cutout /></span>)}</span>
        <span className="lv-pick-name">{o.name}</span></button>)}</div> : <p className="lv-spread-empty">저장한 코디가 아직 없어요.</p>}
    </motion.div>}</AnimatePresence>
  </div>;
}
