// Living Atelier · Continuous journey. The days run sideways; the chosen day slides to the middle and grows
// into a small stage showing its outfit, while the neighbours stay in view, narrower. On the chosen day you can
// bring in a saved look, ask the on-device agent for one (pinned pieces are kept), pin a piece, or swap one in
// place. Every change is written to the trip (journeys.looks / pins), so the suitcase — packingIds — follows
// immediately. "챙길 옷" opens the suitcase in the same space; each piece shows ticks for the days it is worn.
// Weather appears only when the trip has a real forecast stored by the planner.
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PiCheckLight, PiPushPinFill } from 'react-icons/pi';
import { useStudio, type StudioGarment } from '../studio';
import { includesDay, outfitAt, packingIds, useJourneys, type Journey } from '../journeys';
import { executeOutfit } from '../agent/outfitAgent';
import { firstPreferences } from '../lookEngine';
import { rankReplacements } from '../replacementRanking';
import { haptic } from '../ui/haptics';
import { useDock } from './dock';
import { today } from './data';
import { Weighted } from './Weighted';
import Composed from './Composed';
import LookThumbnail from '../LookThumbnail';
import Lens from './Lens';

const WD = ['일', '월', '화', '수', '목', '금', '토'];
const daysOf = (t: Journey) => { const out: string[] = []; const d = new Date(t.start + 'T12:00:00'), e = new Date(t.end + 'T12:00:00'); while (d <= e && out.length < 31) { out.push(d.toISOString().slice(0, 10)); d.setDate(d.getDate() + 1); } return out; };

export default function Travel({ home }: { home: () => void }) {
  const { garments, outfits } = useStudio();
  const { rows, update } = useJourneys();
  const reduced = useReducedMotion();
  const now = today();
  const trips = useMemo(() => [...rows].sort((a, b) => (a.end < now) === (b.end < now) ? a.start.localeCompare(b.start) : a.end < now ? 1 : -1), [rows, now]);
  const [tripId, setTripId] = useState<string | null>(null);
  const trip = trips.find(t => t.id === tripId) ?? trips[0];
  const list = trip ? daysOf(trip) : [];
  const [day, setDay] = useState<string | null>(null);
  const [piece, setPiece] = useState<string | null>(null);
  const [panel, setPanel] = useState<'saved' | 'case' | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const byId = useMemo(() => new Map(garments.map(g => [g.id, g])), [garments]);
  const pick = (ids: string[]) => ids.map(id => byId.get(id)).filter((g): g is StudioGarment => !!g);
  const pack = trip ? pick(packingIds(trip)) : [];
  const packed = new Set(trip?.packed ?? []);
  const usedOn = useMemo(() => { const m = new Map<string, string[]>(); if (trip) for (const d of list) for (const id of [...outfitAt(trip, d, 'day'), ...outfitAt(trip, d, 'night')]) m.set(id, [...new Set([...(m.get(id) ?? []), d])]); return m; }, [trip, list.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const write = (fn: (t: Journey) => Journey) => trip && update(rs => rs.map(r => (r.id === trip.id ? fn(r) : r)));
  const setDayLook = (d: string, ids: string[]) => write(t => ({ ...t, looks: { ...t.looks, [d]: { ...t.looks[d], day: ids } } }));
  const dayIds = trip && day ? outfitAt(trip, day, 'day') : [];
  const dayPins = trip && day ? trip.pins?.[day] ?? [] : [];
  const cur = piece ? byId.get(piece) : undefined;
  const swaps = cur ? rankReplacements(garments.filter(g => g.category === cur.category && !dayIds.includes(g.id)), pick(dayIds).filter(g => g.id !== cur.id)).slice(0, 6) : [];
  // Open on a day, never on a row of thin columns: today if the trip is on, otherwise its first day.
  const opened = useRef(false);
  useEffect(() => { if (opened.current || !list.length) return; opened.current = true; setDay(list.includes(now) ? now : list[0]!); }, [list.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (d: string | null, el?: HTMLElement) => { setDay(d); setPiece(null); setPanel(p => (p === 'case' ? p : null)); setSaid(null); el?.scrollIntoView({ inline: 'center', behavior: reduced ? 'auto' : 'smooth', block: 'nearest' }); };
  const aiDay = () => {
    if (!trip || !day) return;
    const wx = trip.forecast?.[day];
    const r = executeOutfit('여행 코디', garments, { occasion: '여행', weather: wx ? (wx.rain && wx.rain > 50 ? '비·눈' : wx.high < 8 ? '추움' : wx.high > 24 ? '따뜻함' : '선선함') : '선선함' }, { ...firstPreferences, signals: {} }, { lockedIds: dayPins });
    if (!r.ids.length) { setSaid(r.message); return; }
    setDayLook(day, r.ids); setSaid(`bello가 ${r.ids.length}벌로 맞췄어요${dayPins.length ? ` · 고정 ${dayPins.length}벌 유지` : ''}${wx ? ` · ${Math.round(wx.low)}~${Math.round(wx.high)}°` : ''}. 챙길 옷도 바뀌었어요.`);
  };
  const done = pack.filter(g => packed.has(g.id)).length;

  useDock(!trip ? { back: home, backLabel: '홈', tools: [{ key: 'plan', layer: 'ink', w: 'fill', as: 'button', label: '여행 계획 만들기', onClick: () => { location.hash = '#/travel'; }, content: <span className="seg-text">여행 계획 만들기</span> }] }
    : cur && day ? { back: () => setPiece(null), backLabel: '옷 선택 해제', tools: [
      { key: 'pin', layer: 'ink', w: 'fill', as: 'button', label: dayPins.includes(cur.id) ? '고정 풀기' : '고정하기', onClick: () => write(t => ({ ...t, pins: { ...t.pins, [day]: dayPins.includes(cur.id) ? dayPins.filter(x => x !== cur.id) : [...dayPins, cur.id] } })), content: <span className="seg-text">{dayPins.includes(cur.id) ? '고정 풀기' : '고정하기'}</span> },
      { key: 'rm', layer: 'light', w: 64, as: 'button', label: '빼기', onClick: () => { setDayLook(day, dayIds.filter(x => x !== cur.id)); setPiece(null); }, content: <span className="seg-text">빼기</span> },
    ] }
    : day ? { back: () => choose(null), backLabel: '날짜 선택 해제', tools: [
      { key: 'ai', layer: 'ink', w: 'fill', as: 'button', label: 'bello에게 이날 코디 맡기기', onClick: aiDay, content: <span className="seg-text">bello 코디</span> },
      { key: 'saved', layer: 'light', w: 80, as: 'button', label: '저장 코디 가져오기', disabled: !outfits.length, onClick: () => setPanel(p => (p === 'saved' ? null : 'saved')), content: <span className="seg-text">저장 코디</span> },
      { key: 'case', layer: 'light', w: 66, as: 'button', label: '챙길 옷', onClick: () => setPanel(p => (p === 'case' ? null : 'case')), content: <span className="seg-text">챙길 옷</span> },
    ] }
    : { back: home, backLabel: '홈', tools: [
      { key: 'case', layer: 'ink', w: 'fill', as: 'button', label: '챙길 옷 열기', onClick: () => setPanel(p => (p === 'case' ? null : 'case')), content: <span className="seg-text">챙길 옷 {done}/{pack.length}</span> },
    ] }, [trip?.id, day, piece, panel, done, pack.length, dayPins.join(), dayIds.join()].join('|'));

  if (!trip) return <section className="lv-travel" data-empty=""><h1 className="lv-kword">여행</h1><p className="lv-tr-hint">아직 계획한 여행이 없어요. 여행지를 정하면 날짜별 코디와 챙길 옷이 여기서 이어져요.</p></section>;
  const fmt = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8))}`;

  return <section className="lv-travel" data-day={day ? '' : undefined}>
    <header className="lv-tr-head">
      <h1 className="lv-kword">{trip.destination}</h1>
      <p>{fmt(trip.start)} – {fmt(trip.end)} · {list.length}일{includesDay(trip, now) ? ' · 여행 중' : trip.start > now ? ` · ${Math.round((Date.parse(trip.start) - Date.parse(now)) / 864e5)}일 남음` : ' · 지난 여행'}{trip.forecast ? '' : ' · 날씨 정보 없음'}</p>
      {trips.length > 1 && <Lens size="s" scroll label="여행" value={trip.id} onChange={k => { setTripId(k); choose(null); }} items={trips.map(t => ({ key: t.id, label: t.destination }))} />}
    </header>

    <div className="lv-tr-days" role="listbox" aria-label="날짜별 코디">
      {list.map(d => { const ids = outfitAt(trip, d, 'day'), on = day === d, wx = trip.forecast?.[d];
        return <motion.div layout key={d} role="option" aria-selected={on} className="lv-tr-day" data-on={on || undefined} data-dim={(day && !on) || undefined} transition={{ layout: { type: 'spring', stiffness: 300, damping: 30 } }}>
          <button type="button" className="lv-tr-date" onClick={e => choose(on ? null : d, (e.currentTarget.parentElement as HTMLElement))}><b>{Number(d.slice(8))}</b>{WD[new Date(d + 'T12:00:00').getDay()]}{wx && <span className="lv-tr-wx">{Math.round(wx.low)}°/{Math.round(wx.high)}°</span>}</button>
          {on ? <Composed items={pick(ids)} height={360} onPiece={id => setPiece(p => (p === id ? null : id))} selected={piece} dim={piece ? ids.filter(x => x !== piece) : []} />
            : <button type="button" className="lv-tr-look" onClick={e => choose(d, (e.currentTarget.parentElement as HTMLElement))} aria-label={`${fmt(d)} 코디 열기`}>{pick(ids).slice(0, 3).map(g => <span key={g.id}><Weighted g={g} /></span>)}{!ids.length && <em>코디 없음</em>}</button>}
          {on && dayPins.length > 0 && <span className="lv-tr-pins"><PiPushPinFill aria-hidden="true" /> {dayPins.length}벌 고정</span>}
        </motion.div>; })}
    </div>

    <AnimatePresence mode="wait">
      {said && <motion.p key={said} className="lv-cv-said" role="status" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{said}</motion.p>}
    </AnimatePresence>
    <AnimatePresence mode="wait">
      {cur && day ? <motion.div key="swap" className="lv-home-swaps" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
        {swaps.length ? swaps.map((c, i) => <motion.button key={c.item.id} type="button" title={c.reasons[0]?.text} aria-label={c.item.name + '로 바꾸기'} initial={{ scale: .5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 18, delay: i * .04 }}
          onClick={() => { setDayLook(day, dayIds.map(x => (x === cur.id ? c.item.id : x))); setPiece(c.item.id); }}><Weighted g={c.item} /></motion.button>) : <em>같은 분류의 다른 옷이 없어요</em>}
      </motion.div>
      : panel === 'saved' && day ? <motion.div key="saved" className="lv-spread-pick" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
        <div role="list">{outfits.map(o => <button key={o.id} role="listitem" type="button" aria-label={o.name + ' 가져오기'} onClick={() => { setDayLook(day, o.garmentIds); setPanel(null); setSaid(`‘${o.name}’을(를) ${fmt(day)} 코디로 넣었어요. 챙길 옷도 바뀌었어요.`); }}>
          <span className="lv-pick-look"><LookThumbnail items={pick(o.garmentIds)} /></span><span className="lv-pick-name">{o.name}</span></button>)}</div>
      </motion.div> : null}
    </AnimatePresence>

    <AnimatePresence initial={false}>{panel === 'case' && <motion.section key="case" className="lv-tr-casewrap" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 28 }}>
      <div className="lv-tr-case-head"><h2>챙길 옷 <small>{done}/{pack.length}</small></h2><span>{day ? `${fmt(day)}에 입는 옷이 밝게 보여요` : '옷을 누르면 챙김 표시가 돼요'}</span></div>
      <div className="lv-tr-case" role="list" aria-label="챙길 옷">
        {pack.map(g => { const on = packed.has(g.id), used = usedOn.get(g.id) ?? [], lit = !day || used.includes(day);
          return <motion.button key={g.id} role="listitem" type="button" layout className="lv-tr-item" data-packed={on || undefined} data-lit={lit || undefined} aria-pressed={on} aria-label={`${g.name}${on ? ' 챙김' : ''}, ${used.length}일 입음`}
            onClick={() => { haptic(on ? 'lightImpact' : 'commit'); write(t => ({ ...t, packed: t.packed.includes(g.id) ? t.packed.filter(x => x !== g.id) : [...t.packed, g.id] })); }}>
            <span className="lv-tr-ph"><Weighted g={g} /></span>
            <span className="lv-tr-ticks" aria-hidden="true">{list.map(d => <i key={d} data-on={used.includes(d) || undefined} data-day={day === d || undefined} />)}</span>
            <AnimatePresence>{on && <motion.span className="lv-tr-check" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 16 }}><PiCheckLight /></motion.span>}</AnimatePresence>
          </motion.button>; })}
        {!pack.length && <p className="lv-tr-hint">날짜별 코디가 정해지면 챙길 옷이 모여요.</p>}
      </div>
    </motion.section>}</AnimatePresence>
  </section>;
}
