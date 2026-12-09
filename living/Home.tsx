// Living Atelier · Home. Not a feed: the threads of work that are open right now, each drawn with the actual
// clothes it involves and one line of state, ordered by what is closest in time — the look on the canvas, today
// (worn or planned), the next trip, the wishlist waiting for a decision. bello sits at the top as one line you
// can write to; the conversation continues in the existing bello chat (the draft is carried over).
import { motion, useReducedMotion } from 'motion/react';
import { useMemo, useState } from 'react';
import { PiArrowUpLight } from 'react-icons/pi';
import { useScopedState, useStudio, type StudioGarment } from '../studio';
import { useComposerDraft } from '../agent/useComposerDraft';
import { outfitAt, packingIds, useJourneys } from '../journeys';
import { plansForDate } from '../styleJournal';
import { today, type OutfitPlan, type WearEntry } from './data';
import { Weighted } from './Weighted';

type Thread = { key: string; when: string; title: string; line: string; items: StudioGarment[]; go: () => void };

export default function Home({ go, look }: { go: (s: 'canvas' | 'archive' | 'travel' | 'wish' | 'closet') => void; look: string[] }) {
  const { garments, stylingGarments, outfits } = useStudio();
  const [entries] = useScopedState<WearEntry[]>('look.wear', []);
  const [plans] = useScopedState<OutfitPlan[]>('look.plans', []);
  const { rows: trips } = useJourneys();
  const { change } = useComposerDraft();
  const [text, setText] = useState('');
  const reduced = useReducedMotion();
  const now = today(), d = new Date();
  const byId = useMemo(() => new Map(stylingGarments.map(g => [g.id, g])), [stylingGarments]);
  const pick = (ids: string[]) => ids.map(id => byId.get(id)).filter((g): g is StudioGarment => !!g);

  const threads = useMemo(() => {
    const t: Thread[] = [];
    if (look.length) t.push({ key: 'look', when: '하던 일', title: '코디를 만들고 있어요', line: `${look.length}벌을 담아 두었어요 · 이어서 맞춰 보기`, items: pick(look), go: () => go('canvas') });
    const worn = entries.filter(e => e.date === now).flatMap(e => e.garmentIds), plan = plansForDate(now, plans, outfits)[0];
    if (worn.length) t.push({ key: 'today', when: '오늘', title: '오늘 입은 옷', line: `${worn.length}벌 기록됨 · 기록 고치기`, items: pick(worn), go: () => go('archive') });
    else if (plan) t.push({ key: 'today', when: '오늘', title: '오늘의 계획', line: `${plan.name ?? '저장 코디'} · 입었으면 기록하기`, items: pick(plan.garmentIds), go: () => go('archive') });
    else t.push({ key: 'today', when: '오늘', title: '오늘은 아직 기록이 없어요', line: '입은 옷을 기록하거나 저장 코디로 계획하기', items: [], go: () => go('archive') });
    const next = [...trips].filter(x => x.end >= now).sort((a, b) => a.start.localeCompare(b.start))[0];
    if (next) { const ids = packingIds(next), packed = next.packed.filter(id => ids.includes(id)).length, days = Math.round((Date.parse(next.start) - Date.parse(now)) / 864e5);
      t.push({ key: 'trip', when: days > 0 ? `${days}일 뒤` : '여행 중', title: next.destination, line: `챙길 옷 ${ids.length}벌 중 ${packed}벌 챙김`, items: pick(outfitAt(next, next.start, 'day')), go: () => go('travel') }); }
    const wish = stylingGarments.filter(g => g.ownership === 'candidate');
    t.push(wish.length ? { key: 'wish', when: '고민 중', title: '위시리스트', line: `${wish.length}개 · 가진 옷과 겹치는지 보기`, items: wish.slice(0, 3), go: () => go('wish') }
      : { key: 'wish', when: '언제든', title: '위시리스트', line: '관심 상품을 가진 옷과 비교해 보기', items: [], go: () => go('wish') });
    return t;
  }, [look, entries, plans, outfits, trips, stylingGarments, now]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = () => { const v = text.trim(); if (!v) return; change({ text: v }); location.hash = '#/home'; };
  return <section className="lv-home">
    <header className="lv-home-head">
      <p className="lv-home-date">{d.getMonth() + 1}월 {d.getDate()}일 {['일', '월', '화', '수', '목', '금', '토'][d.getDay()]}요일</p>
      <h1 className="lv-kword">무엇을 이어갈까요</h1>
    </header>
    <form className="lv-ask" onSubmit={e => { e.preventDefault(); send(); }}>
      <label className="sr-only" htmlFor="lv-ask">bello에게</label>
      <input id="lv-ask" value={text} onChange={e => setText(e.target.value)} placeholder={`bello에게 · 옷장 ${garments.length}벌을 알고 있어요`} autoComplete="off" />
      <button type="submit" aria-label="bello 대화로 이어서 보내기" disabled={!text.trim()}><PiArrowUpLight /></button>
    </form>
    <p className="lv-ask-note">보내면 bello 대화로 이어져요.</p>
    <ol className="lv-threads">
      {threads.map((t, i) => <motion.li key={t.key} initial={reduced ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 240, damping: 24, delay: .05 + i * .07 }}>
        <button type="button" onClick={t.go} className="lv-thread" data-empty={!t.items.length || undefined}>
          <span className="lv-thread-when">{t.when}</span>
          <span className="lv-thread-text" data-when={t.when}><b>{t.title}</b><span>{t.line}</span></span>
          <span className="lv-thread-objs" aria-hidden="true">{t.items.slice(0, 4).map((g, j) => <span key={g.id} style={{ zIndex: 4 - j }}><Weighted g={g} /></span>)}</span>
        </button>
      </motion.li>)}
    </ol>
  </section>;
}
