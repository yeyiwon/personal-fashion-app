// Living Atelier · Home, an adaptive style room. What fills the stage depends on the moment:
//   an AI result (asked just now)  >  today (worn or planned)  >  the look in progress  >  the last thing worn.
// Asking bello runs the real on-device outfit agent (agent/outfitAgent.executeOutfit; follow-ups use
// reviseOutfit, which never touches pinned pieces). The answer arrives as clothes composed in the stage; compare
// turns the stage into two looks side by side; tapping a piece offers pin / swap through the dock. Apply puts it
// on the canvas, save writes a real saved look, undo returns to the previous stage. Below: recent wear, saved
// looks, and the open threads (trip, wishlist).
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { useScopedState, useStudio, type StudioGarment } from '../studio';
import { executeOutfit, reviseOutfit } from '../agent/outfitAgent';
import { firstConditions, firstPreferences, type Conditions } from '../lookEngine';
import { outfitAt, packingIds, useJourneys } from '../journeys';
import { plansForDate } from '../styleJournal';
import { rankReplacements } from '../replacementRanking';
import { shortDate, today, type OutfitPlan, type WearEntry } from './data';
import { haptic } from '../ui/haptics';
import { useDock } from './dock';
import { Weighted } from './Weighted';
import Composed from './Composed';
import LookThumbnail from '../LookThumbnail';
import Ask, { type AskState } from './Ask';
import { deviceModel, explain, occasionFrom, understand } from './nativeAi';
import { useEffect, useRef } from 'react';

export type Go = (s: 'canvas' | 'archive' | 'travel' | 'wish' | 'closet' | 'looks') => void;
type Result = { ids: string[]; question: string; message: string; steps: string[] };
const STEP: Record<string, string> = { search_wardrobe: '옷장 검색', recommend_outfit: '조합 추천', verify_outfit: '조합 검증' };

const conditionsFor = (q: string): Conditions => ({
  occasion: /출근|회사|미팅|오피스/.test(q) ? '출근' : /데이트|약속/.test(q) ? '데이트' : /여행/.test(q) ? '여행' : firstConditions.occasion,
  weather: /비|눈/.test(q) ? '비·눈' : /추운|추워|추위|겨울/.test(q) ? '추움' : /더운|더워|따뜻|여름/.test(q) ? '따뜻함' : firstConditions.weather,
});

export default function Home({ go, look, setLook }: { go: Go; look: string[]; setLook: (ids: string[]) => void }) {
  const { garments, stylingGarments, outfits, saveLook, notify } = useStudio();
  const [entries] = useScopedState<WearEntry[]>('look.wear', []);
  const [plans] = useScopedState<OutfitPlan[]>('look.plans', []);
  const { rows: trips } = useJourneys();
  const now = today(), d = new Date();
  const byId = useMemo(() => new Map(stylingGarments.map(g => [g.id, g])), [stylingGarments]);
  const pick = (ids: string[]) => ids.map(id => byId.get(id)).filter((g): g is StudioGarment => !!g);

  const [ask, setAsk] = useState<AskState>('compact');
  const [results, setResults] = useState<Result[]>([]);
  const [pins, setPins] = useState<string[]>([]);
  const [compare, setCompare] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [steps, setSteps] = useState<string[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [swapOpen, setSwapOpen] = useState(false);
  const result = results.at(-1);
  const [model, setModel] = useState('web');
  useEffect(() => { void deviceModel().then(setModel); }, []);
  const stop = useRef<(() => void) | null>(null);

  const worn = entries.filter(e => e.date === now).flatMap(e => e.garmentIds), plan = plansForDate(now, plans, outfits)[0];
  const lastWorn = [...entries].sort((a, b) => b.date.localeCompare(a.date))[0];
  const base = worn.length ? { label: '오늘 입은 옷', ids: worn } : plan ? { label: `오늘의 계획 · ${plan.name ?? '저장 코디'}`, ids: plan.garmentIds }
    : look.length ? { label: '만들던 코디', ids: look } : lastWorn ? { label: `최근 입은 옷 · ${shortDate(lastWorn.date)}`, ids: lastWorn.garmentIds } : null;
  const stage = result ? { label: result.question, ids: result.ids } : base;

  const memory = useMemo(() => { const signals: Record<string, number> = {}; for (const o of outfits) for (const id of o.garmentIds) signals[id] = (signals[id] ?? 0) + 3; for (const e of entries) for (const id of e.garmentIds) signals[id] = (signals[id] ?? 0) + 5; return { ...firstPreferences, signals }; }, [outfits, entries]);
  const submit = async (q: string) => {
    setAsk('processing'); setCompare(false); setSel(null); setSwapOpen(false);
    const ran: string[] = [];
    // 1) understanding: the on-device model when the iPhone has it, otherwise the rule parser
    let cond = conditionsFor(q);
    if (model === 'available') {
      setSteps(['Apple 온디바이스 모델로 요청 이해 중']);
      const u = await understand(q);
      if (u) { const occ = occasionFrom(u.occasion); if (occ) cond = { ...cond, occasion: occ }; ran.push(`요청 이해 ${u.ms}ms`); }
      else ran.push('모델 이해 실패 → 규칙으로 이해');
    }
    setSteps([...ran, `옷장 ${garments.length}벌에서 찾는 중`]);
    // 2) choosing clothes: always the wardrobe agent (never the language model), pins kept
    const follow = result && /(더|말고|대신|바꿔|빼고|밝게|어둡게|느낌)/.test(q) ? reviseOutfit(q, garments, result.ids, pins) : null;
    const r = follow ?? executeOutfit(q, garments, cond, memory, { lockedIds: pins });
    ran.push(...('calls' in r ? r.calls.map(c => `${STEP[c.name] ?? c.name} ${c.count}벌`) : ['고정한 옷을 두고 다시 맞춤']));
    setSteps(ran);
    if (!r.ids.length) { setMsg(r.message || '이 요청으로는 코디를 만들지 못했어요.'); setAsk('result'); return; }
    setResults(rs => [...rs, { ids: r.ids, question: q, message: r.message || `${r.ids.length}벌로 맞췄어요.`, steps: ran }]);
    setMsg(null); setAsk('result');
    // 3) explaining: streamed by the device model when present; the rule message stays otherwise
    if (model === 'available') {
      const names = pick(r.ids).map(g => g.name).join(', ');
      setMsg('설명 생성 중…');
      stop.current = explain(`요청: ${q}\n고른 옷: ${names}\n이 조합을 고른 이유를 설명해.`, (t, done) => { setMsg(t || (done ? null : '설명 생성 중…')); if (done) stop.current = null; });
    }
  };  // A request handed over from another place (e.g. 'AI 스타일링' on a garment in the closet) runs once on arrival.
  useEffect(() => { const q = sessionStorage.getItem('living.ask.seed'); if (q) { sessionStorage.removeItem('living.ask.seed'); void submit(q); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const undo = () => { stop.current?.(); haptic('lightImpact'); setResults(rs => rs.slice(0, -1)); setCompare(false); setSel(null); setMsg(null); if (results.length <= 1) setAsk('compact'); };
  const save = async () => { if (!result) return; const o = await saveLook(result.question.slice(0, 24), result.ids); haptic('success'); notify(`‘${o.name}’로 저장했어요.`); };

  // a piece in the result → pin / swap in place, offered by the dock
  const cur = sel ? byId.get(sel) : undefined;
  const swaps = cur && result ? rankReplacements(garments.filter(g => g.category === cur.category && !result.ids.includes(g.id)), pick(result.ids).filter(g => g.id !== cur.id), memory.signals).slice(0, 6) : [];
  useDock(cur && result ? { back: () => { setSel(null); setSwapOpen(false); }, backLabel: '선택 해제', tools: [
    { key: 'pin', layer: 'ink', w: 'fill', as: 'button', label: pins.includes(cur.id) ? '고정 풀기' : '고정하기', onClick: () => { haptic('commit'); setPins(p => (p.includes(cur.id) ? p.filter(x => x !== cur.id) : [...p, cur.id])); }, content: <span className="seg-text">{pins.includes(cur.id) ? '고정 풀기' : '고정하기'}</span> },
    { key: 'swap', layer: 'light', w: 84, as: 'button', label: '바꾸기', onClick: () => setSwapOpen(v => !v), content: <span className="seg-text">바꾸기</span> },
  ] } : null, (sel ?? '') + pins.join() + swapOpen);

  const next = [...trips].filter(x => x.end >= now).sort((a, b) => a.start.localeCompare(b.start))[0];
  const wish = stylingGarments.filter(g => g.ownership === 'candidate');
  const threads = [
    ...(next ? [(() => { const ids = packingIds(next), days = Math.round((Date.parse(next.start) - Date.parse(now)) / 864e5);
      return { key: 'trip', when: days > 0 ? `${days}일 뒤` : '여행 중', title: next.destination, line: `챙길 옷 ${ids.length}벌 중 ${next.packed.filter(id => ids.includes(id)).length}벌 챙김`, items: pick(outfitAt(next, next.start, 'day')), go: () => go('travel') }; })()] : []),
    { key: 'wish', when: wish.length ? '고민 중' : '언제든', title: '위시리스트', line: wish.length ? `${wish.length}개 · 가진 옷과 비교하기` : '관심 상품을 가진 옷과 비교하기', items: wish.slice(0, 3), go: () => go('wish') },
  ];
  const recent = [...entries].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);

  const [capMeta, capTitle] = stage ? (stage.label.includes(' · ') ? [stage.label.slice(0, stage.label.indexOf(' · ')), stage.label.slice(stage.label.indexOf(' · ') + 3)] : ['', stage.label]) : ['', ''];

  const variant = new URLSearchParams(location.search).get('hv') ?? undefined;

  return <section className="hm" data-ask={ask} data-variant={variant}>
    <header className="hm-head">
      <p className="hm-date">{d.getMonth() + 1}월 {d.getDate()}일 {['일', '월', '화', '수', '목', '금', '토'][d.getDay()]}요일</p>
      <h1 className="hm-title">{result ? '제안' : worn.length || plan ? '오늘' : look.length ? '이어서' : '오늘'}</h1>
    </header>

    <div className="hm-stage">
      <div className="hm-backdrop" aria-hidden="true"><span className="hm-numeral">{d.getDate()}</span><span className="hm-word">{result ? '제안' : '오늘'}</span></div>
      <AnimatePresence mode="popLayout" initial={false}>
        {stage ? (compare && result && base ? <motion.div key="cmp" className="hm-cmp" initial={{ opacity: 0, scale: .96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
          <figure><LookThumbnail items={pick(base.ids)} /><figcaption>{base.label}</figcaption></figure>
          <figure><LookThumbnail items={pick(result.ids)} /><figcaption>제안</figcaption></figure>
        </motion.div> : <motion.div key={stage.ids.join()} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: .15 } }}>
          <Composed items={pick(stage.ids)} height={360} onPiece={result ? id => { setSel(s => (s === id ? null : id)); setSwapOpen(false); } : undefined} selected={sel} dim={sel ? stage.ids.filter(i => i !== sel) : []} />
          <p className="hm-caption">{capMeta && <span>{capMeta}{pins.length > 0 && result ? ` · ${pins.length}벌 고정` : ''}</span>}<b>{capTitle}</b></p>
        </motion.div>) : <p key="none" className="hm-empty">아직 기록이 없어요. bello에게 오늘 입을 옷을 물어보세요.</p>}
      </AnimatePresence>
      <AnimatePresence>{swapOpen && cur && result && <motion.div key="swap" className="lv-home-swaps" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
        {swaps.length ? swaps.map((c, i) => <motion.button key={c.item.id} type="button" title={c.reasons[0]?.text} aria-label={c.item.name + '로 바꾸기'} initial={{ scale: .5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 18, delay: i * .04 }}
          onClick={() => { setResults(rs => [...rs, { ...result, ids: result.ids.map(x => (x === cur.id ? c.item.id : x)), message: `${cur.name} 대신 ${c.item.name}` }]); setSel(c.item.id); setSwapOpen(false); }}><Weighted g={c.item} /></motion.button>)
          : <em>같은 분류의 다른 옷이 없어요</em>}
      </motion.div>}</AnimatePresence>
    </div>

    {recent.length > 0 && <section className="hm-shelf" aria-label="최근 착용">
      <header><h2>최근 입은 옷 <span>{entries.length}</span></h2><button type="button" onClick={() => go('archive')}>기록</button></header>
      <div>{recent.map(e => <button key={e.id} type="button" onClick={() => go('archive')} aria-label={shortDate(e.date) + ' 착용'}><span className="hm-look"><LookThumbnail items={pick(e.garmentIds)} /></span><small>{shortDate(e.date)}</small></button>)}</div>
    </section>}
    {outfits.length > 0 && <section className="hm-shelf" aria-label="저장 코디">
      <header><h2>저장 코디 <span>{outfits.length}</span></h2><button type="button" onClick={() => go('looks')}>모두 보기</button></header>
      <div>{outfits.slice(0, 8).map(o => <button key={o.id} type="button" onClick={() => go('looks')} aria-label={o.name}><span className="hm-look"><LookThumbnail items={pick(o.garmentIds)} /></span><small>{o.name}</small></button>)}</div>
    </section>}
    <ol className="hm-threads">{threads.map(t => <li key={t.key}><button type="button" onClick={t.go} className="hm-thread" data-empty={!t.items.length || undefined}>
      <span className="hm-thread-text"><small>{t.when}</small><b>{t.title}</b><span>{t.line}</span></span>
      <span className="hm-thread-objs" aria-hidden="true">{t.items.slice(0, 3).map((g, j) => <span key={g.id} style={{ zIndex: 4 - j }}><Weighted g={g} /></span>)}</span></button></li>)}</ol>

    <Ask state={ask} setState={s => { setAsk(s); if (s === 'compact') { setMsg(null); stop.current?.(); } }} onSubmit={q => { void submit(q); }} onCancel={stop.current ? () => { stop.current?.(); stop.current = null; setMsg(null); } : undefined}
      engine={model === 'available' ? 'Apple 온디바이스 모델' : '규칙 에이전트'} steps={steps} placeholder={result ? '고칠 점을 말해 주세요 · 예: 더 밝게' : '예: 내일 출근룩, 비 오는 날 코디'}
      suggestions={result ? ['더 밝게', '다른 느낌으로', '어울리는 가방'] : ['오늘 입을 코디 추천해줘', '내일 출근룩', '비 오는 날 코디', '데이트 코디']}
      message={msg ?? (result ? `${result.message} · ${result.steps.join(' → ')}` : undefined)}
      actions={result && <>
        <button type="button" aria-pressed={compare} disabled={!base} onClick={() => setCompare(c => !c)}>비교</button>
        <button type="button" onClick={() => { setLook(result.ids); go('canvas'); }}>수정</button>
        <button type="button" data-primary="" onClick={() => { setLook(result.ids); notify('코디 작업 공간에 적용했어요.'); }}>적용</button>
        <button type="button" onClick={() => { void save(); }}>저장</button>
        <button type="button" onClick={undo}>되돌리기</button>
      </>} />
  </section>;
}
