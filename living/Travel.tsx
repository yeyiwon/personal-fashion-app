// Living Atelier · Travel. One continuous workspace: the trip's days run along the top, each with its outfit;
// below them the suitcase holds every piece the days need (journeys.packingIds). Choosing a day lights up the
// pieces that day uses and dims the rest, and each piece carries small ticks for the days it travels for, so the
// link between "what I wear when" and "what I pack" is visible both ways. Tapping a piece packs/unpacks it
// (stored in the trip). Trips are created in the existing travel planner, which owns place search and weather.
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useMemo, useState } from 'react';
import { PiCheckLight } from 'react-icons/pi';
import { useStudio, type StudioGarment } from '../studio';
import { includesDay, outfitAt, packingIds, useJourneys, type Journey } from '../journeys';
import { useDock } from './dock';
import { today } from './data';
import { Weighted } from './Weighted';
import Lens from './Lens';

const WD = ['일', '월', '화', '수', '목', '금', '토'];
const days = (t: Journey) => { const out: string[] = []; const d = new Date(t.start + 'T12:00:00'), e = new Date(t.end + 'T12:00:00'); while (d <= e && out.length < 31) { out.push(d.toISOString().slice(0, 10)); d.setDate(d.getDate() + 1); } return out; };

export default function Travel({ home }: { home: () => void }) {
  const { garments, notify } = useStudio();
  const { rows, update } = useJourneys();
  const reduced = useReducedMotion();
  const now = today();
  const trips = useMemo(() => [...rows].sort((a, b) => (a.end < now) === (b.end < now) ? a.start.localeCompare(b.start) : a.end < now ? 1 : -1), [rows, now]);
  const [tripId, setTripId] = useState<string | null>(null);
  const trip = trips.find(t => t.id === tripId) ?? trips[0];
  const [day, setDay] = useState<string | null>(null);
  const byId = useMemo(() => new Map(garments.map(g => [g.id, g])), [garments]);
  const list = trip ? days(trip) : [];
  const pack = trip ? packingIds(trip).map(id => byId.get(id)).filter((g): g is StudioGarment => !!g) : [];
  const usedOn = useMemo(() => { const m = new Map<string, string[]>(); if (trip) for (const d of list) for (const id of [...outfitAt(trip, d, 'day'), ...outfitAt(trip, d, 'night')]) m.set(id, [...new Set([...(m.get(id) ?? []), d])]); return m; }, [trip, list.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const packed = new Set(trip?.packed ?? []);
  const toggle = (id: string) => trip && update(rs => rs.map(r => (r.id === trip.id ? { ...r, packed: r.packed.includes(id) ? r.packed.filter(x => x !== id) : [...r.packed, id] } : r)));
  const done = pack.filter(g => packed.has(g.id)).length;

  useDock({ back: day ? () => setDay(null) : home, backLabel: day ? '날짜 선택 해제' : '홈', tools: trip ? [
    { key: 'prog', layer: 'light', w: 'fill', as: 'div', content: <span className="seg-text">{done} / {pack.length} 챙김</span> },
    { key: 'all', layer: done === pack.length ? 'light' : 'ink', w: 104, as: 'button', label: '모두 챙김', disabled: !pack.length || done === pack.length,
      onClick: () => { update(rs => rs.map(r => (r.id === trip.id ? { ...r, packed: [...new Set([...r.packed, ...pack.map(g => g.id)])] } : r))); notify('모두 챙겼어요.'); }, content: <span className="seg-text">모두 챙김</span> },
  ] : [{ key: 'plan', layer: 'ink', w: 'fill', as: 'button', label: '여행 계획 만들기', onClick: () => { location.hash = '#/travel'; }, content: <span className="seg-text">여행 계획 만들기</span> }] },
  [trip?.id, day, done, pack.length].join('|'));

  if (!trip) return <section className="lv-travel" data-empty="">
    <h1 className="lv-kword">여행</h1>
    <p className="lv-tr-hint">아직 계획한 여행이 없어요. 여행지를 정하면 날짜별 코디와 챙길 옷이 여기서 이어져요.</p>
  </section>;

  const fmt = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8))}`;
  const active = day ? new Set(trip ? [...outfitAt(trip, day, 'day'), ...outfitAt(trip, day, 'night')] : []) : null;
  return <section className="lv-travel">
    <header className="lv-tr-head">
      <h1 className="lv-kword" data-long={trip.destination.length > 5 || undefined}>{trip.destination}</h1>
      <p>{fmt(trip.start)} – {fmt(trip.end)} · {list.length}일{includesDay(trip, now) ? ' · 여행 중' : trip.start > now ? ` · ${Math.round((Date.parse(trip.start) - Date.parse(now)) / 864e5)}일 남음` : ' · 지난 여행'}</p>
      {trips.length > 1 && <Lens size="s" scroll label="여행" value={trip.id} onChange={k => { setTripId(k); setDay(null); }} items={trips.map(t => ({ key: t.id, label: t.destination }))} />}
    </header>

    <div className="lv-tr-days" role="listbox" aria-label="날짜별 코디">
      {list.map(d => { const ids = outfitAt(trip, d, 'day'), on = day === d;
        return <button key={d} type="button" role="option" aria-selected={on} className="lv-tr-day" data-dim={(day && !on) || undefined} onClick={() => setDay(on ? null : d)}>
          <span className="lv-tr-date"><b>{Number(d.slice(8))}</b>{WD[new Date(d + 'T12:00:00').getDay()]}</span>
          <span className="lv-tr-look">{ids.slice(0, 3).map(id => byId.get(id)).filter((g): g is StudioGarment => !!g).map(g => <span key={g.id}><Weighted g={g} /></span>)}
            {!ids.length && <em>코디 없음</em>}</span>
          {trip.forecast?.[d] && <span className="lv-tr-wx">{Math.round(trip.forecast[d]!.low)}°/{Math.round(trip.forecast[d]!.high)}°</span>}
        </button>; })}
    </div>

    <div className="lv-tr-case-head"><h2>챙길 옷</h2><span>{day ? `${fmt(day)}에 입는 옷이 밝게 보여요` : '옷을 누르면 챙김 표시가 돼요'}</span></div>
    <div className="lv-tr-case" role="list" aria-label="챙길 옷">
      {pack.map((g, i) => { const on = packed.has(g.id), used = usedOn.get(g.id) ?? [], lit = !active || active.has(g.id);
        return <motion.button key={g.id} role="listitem" type="button" layout className="lv-tr-item" data-packed={on || undefined} data-lit={lit || undefined} aria-pressed={on} aria-label={`${g.name}${on ? ' 챙김' : ''}, ${used.length}일 입음`}
          transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 300, damping: 24, delay: i * .01 }} onClick={() => toggle(g.id)}>
          <span className="lv-tr-ph"><Weighted g={g} /></span>
          <span className="lv-tr-ticks" aria-hidden="true">{list.map(d => <i key={d} data-on={used.includes(d) || undefined} data-day={day === d || undefined} />)}</span>
          <AnimatePresence>{on && <motion.span className="lv-tr-check" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 16 }}><PiCheckLight /></motion.span>}</AnimatePresence>
        </motion.button>; })}
      {!pack.length && <p className="lv-tr-hint">날짜별 코디가 정해지면 챙길 옷이 모여요.</p>}
    </div>
  </section>;
}
