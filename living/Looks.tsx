// Living Atelier · Saved looks as a coverflow. The looks stand on an arc; the one in front is upright, the
// neighbours turn away. Tapping the front look opens it in place: it grows into a composed stage where each
// piece can be swapped or removed (saved back to the same look), and the dock offers what a look is for —
// edit on the canvas, record as worn today, plan it on a date, or put it on a trip day. Every action writes the
// existing data (saveLook · look.wear · look.plans · journeys).
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useScopedState, useStudio, type StudioGarment } from '../studio';
import LookThumbnail from '../LookThumbnail';
import { rankReplacements } from '../replacementRanking';
import { useJourneys } from '../journeys';
import { addWear, today, type OutfitPlan, type WearEntry } from './data';
import { haptic } from '../ui/haptics';
import { useDock } from './dock';
import { Weighted } from './Weighted';
import Composed from './Composed';
import type { Go } from './Home';

export default function Looks({ go, setLook }: { go: Go; setLook: (ids: string[]) => void }) {
  const { outfits, stylingGarments, garments, saveLook, notify } = useStudio();
  const [entries, setEntries] = useScopedState<WearEntry[]>('look.wear', []);
  const [plans, setPlans] = useScopedState<OutfitPlan[]>('look.plans', []);
  const { rows: trips, update } = useJourneys();
  const byId = useMemo(() => new Map(stylingGarments.map(g => [g.id, g])), [stylingGarments]);
  const pick = (ids: string[]) => ids.map(id => byId.get(id)).filter((g): g is StudioGarment => !!g);
  const rail = useRef<HTMLDivElement>(null);
  const [center, setCenter] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [piece, setPiece] = useState<string | null>(null);
  const [panel, setPanel] = useState<'date' | 'trip' | null>(null);
  const look = outfits.find(o => o.id === open);

  // Coverflow transforms from scroll position (one rAF per scroll frame, no React renders while scrolling).
  useLayoutEffect(() => {
    const el = rail.current; if (!el || open) return; let raf = 0;
    const paint = () => { raf = 0; const mid = el.scrollLeft + el.clientWidth / 2; let best = 0, bd = Infinity;
      [...el.children].forEach((c, i) => { const h = c as HTMLElement, cx = h.offsetLeft + h.offsetWidth / 2, d = (cx - mid) / h.offsetWidth, a = Math.max(-1.6, Math.min(1.6, d));
        h.style.transform = `perspective(900px) translateZ(${-Math.abs(a) * 120}px) rotateY(${-a * 38}deg)`; h.style.opacity = String(1 - Math.min(.6, Math.abs(a) * .35)); h.style.zIndex = String(100 - Math.round(Math.abs(a) * 10));
        if (Math.abs(d) < bd) { bd = Math.abs(d); best = i; } });
      setCenter(c => (c === best ? c : best)); };
    const f = () => { if (!raf) raf = requestAnimationFrame(paint); };
    paint(); el.addEventListener('scroll', f, { passive: true }); return () => { el.removeEventListener('scroll', f); cancelAnimationFrame(raf); };
  }, [open, outfits.length]);
  useEffect(() => { setPiece(null); setPanel(null); }, [open]);

  const signals = useMemo(() => { const h: Record<string, number> = {}; for (const o of outfits) for (const id of o.garmentIds) h[id] = (h[id] ?? 0) + 3; for (const e of entries) for (const id of e.garmentIds) h[id] = (h[id] ?? 0) + 5; return h; }, [outfits, entries]);
  const cur = piece ? byId.get(piece) : undefined;
  const swaps = look && cur ? rankReplacements(garments.filter(g => g.category === cur.category && !look.garmentIds.includes(g.id)), pick(look.garmentIds).filter(g => g.id !== cur.id), signals).slice(0, 6) : [];
  const rewrite = async (ids: string[], note: string) => { if (!look) return; await saveLook(look.name, ids, look.id); notify(note); };

  useDock(look ? (cur ? { back: () => setPiece(null), backLabel: '옷 선택 해제', tools: [
    { key: 'swapinfo', layer: 'light', w: 'fill', as: 'div', content: <span className="seg-text">{cur.name}</span> },
    { key: 'remove', layer: 'light', w: 64, as: 'button', label: '빼기', disabled: look.garmentIds.length < 2, onClick: () => { void rewrite(look.garmentIds.filter(x => x !== cur.id), `${cur.name}을(를) 뺐어요.`); setPiece(null); }, content: <span className="seg-text">빼기</span> },
  ] } : { back: () => setOpen(null), backLabel: '코디 닫기', tools: [
    { key: 'edit', layer: 'ink', w: 'fill', as: 'button', label: '코디에서 수정', onClick: () => { setLook(look.garmentIds); go('canvas'); }, content: <span className="seg-text">수정</span> },
    { key: 'wear', layer: 'light', w: 72, as: 'button', label: '오늘 입었어요', onClick: () => { setEntries(addWear(entries, today(), look.garmentIds)); haptic('success'); notify('오늘 입은 옷으로 기록했어요.'); }, content: <span className="seg-text">오늘 입음</span> },
    { key: 'date', layer: 'light', w: 56, as: 'button', label: '날짜에 계획', onClick: () => setPanel(p => (p === 'date' ? null : 'date')), content: <span className="seg-text">계획</span> },
    { key: 'trip', layer: 'light', w: 56, as: 'button', label: '여행에 넣기', disabled: !trips.length, onClick: () => setPanel(p => (p === 'trip' ? null : 'trip')), content: <span className="seg-text">여행</span> },
  ] }) : null, (open ?? '') + (piece ?? '') + (panel ?? '') + (look?.garmentIds.join() ?? ''));

  if (!outfits.length) return <section className="lv-looks" data-empty=""><h1 className="lv-kword">저장 코디</h1><p className="lv-tr-hint">코디를 저장하면 여기서 넘겨 보고, 기록·계획·여행에 바로 쓸 수 있어요.</p></section>;

  return <section className="lv-looks">
    <header className="lv-tr-head"><h1 className="lv-kword">저장 코디</h1><p>{outfits.length}개{!look && outfits[center] ? ` · ${outfits[center]!.name}` : ''}</p></header>
    <AnimatePresence mode="popLayout" initial={false}>
      {!look ? <motion.div key="flow" className="lv-flow" ref={rail} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: .96 }}>
        {outfits.map((o, i) => <button key={o.id} type="button" className="lv-flow-card" aria-label={o.name + (i === center ? ' 열기' : '')}
          onClick={e => { if (i === center) setOpen(o.id); else (e.currentTarget as HTMLElement).scrollIntoView({ inline: 'center', behavior: 'smooth', block: 'nearest' }); }}>
          <span className="lv-flow-plate"><LookThumbnail items={pick(o.garmentIds)} /></span><i className="lv-flow-plinth" aria-hidden="true" /><span className="lv-flow-name">{o.name}</span>
        </button>)}
      </motion.div> : <motion.div key={'open' + look.id} className="lv-look-open" initial={{ opacity: 0, scale: .92, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}>
        <h2>{look.name}</h2>
        <Composed items={pick(look.garmentIds)} height={330} onPiece={id => setPiece(p => (p === id ? null : id))} selected={piece} dim={piece ? look.garmentIds.filter(x => x !== piece) : []} />
        <AnimatePresence mode="wait">
          {cur ? <motion.div key="sw" className="lv-home-swaps" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            {swaps.length ? swaps.map((c, i) => <motion.button key={c.item.id} type="button" title={c.reasons[0]?.text} aria-label={c.item.name + '로 바꾸기'} initial={{ scale: .5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 18, delay: i * .04 }}
              onClick={() => { void rewrite(look.garmentIds.map(x => (x === cur.id ? c.item.id : x)), `${cur.name} 대신 ${c.item.name}으로 고쳐 저장했어요.`); setPiece(c.item.id); }}><Weighted g={c.item} /></motion.button>) : <em>같은 분류의 다른 옷이 없어요</em>}
          </motion.div>
          : panel === 'date' ? <motion.form key="date" className="lv-look-panel" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            onSubmit={e => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get('d') ?? ''); if (!v) return; setPlans([...plans.filter(p => p.date !== v), { date: v, outfitId: look.id }]); notify(`${Number(v.slice(5, 7))}월 ${Number(v.slice(8))}일에 계획했어요.`); setPanel(null); }}>
            <label htmlFor="lv-plan-d">계획할 날짜</label><input id="lv-plan-d" name="d" type="date" defaultValue={today()} min={today()} /><button type="submit">계획</button>
          </motion.form>
          : panel === 'trip' ? <motion.div key="trip" className="lv-look-panel" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            {trips.slice(0, 3).map(t => <div key={t.id} className="lv-look-trip"><b>{t.destination}</b><div>{daysOf(t.start, t.end).map(day => <button key={day} type="button" onClick={() => { update(rs => rs.map(r => (r.id === t.id ? { ...r, looks: { ...r.looks, [day]: { ...r.looks[day], day: look.garmentIds } } } : r))); notify(`${t.destination} ${Number(day.slice(8))}일 코디로 넣었어요.`); setPanel(null); }}>{Number(day.slice(5, 7))}.{Number(day.slice(8))}</button>)}</div></div>)}
          </motion.div> : <motion.p key="hint" className="lv-home-caption" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>옷을 누르면 바꾸거나 뺄 수 있어요.</motion.p>}
        </AnimatePresence>
      </motion.div>}
    </AnimatePresence>
    {!look && outfits.length > 1 && <nav className="lv-looks-index" aria-label="모든 저장 코디">{outfits.map((o, i) => <button key={o.id} type="button" aria-current={i === center || undefined} aria-label={o.name}
      onClick={() => rail.current?.children[i]?.scrollIntoView({ inline: 'center', behavior: 'smooth', block: 'nearest' })}><LookThumbnail items={pick(o.garmentIds)} /></button>)}</nav>}
  </section>;
}

function daysOf(start: string, end: string) { const out: string[] = []; const d = new Date(start + 'T12:00:00'), e = new Date(end + 'T12:00:00'); while (d <= e && out.length < 21) { out.push(d.toISOString().slice(0, 10)); d.setDate(d.getDate() + 1); } return out; }
