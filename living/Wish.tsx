// Living Atelier · Purchase atelier. The chosen product stands in the middle, enlarged; around it, what it means
// for the wardrobe you already have: look-alikes you own (same category, CIEDE2000 < 14) on the left, owned
// pieces it goes with (the stylist's relation ranking) on the right, and below the numbers that decide — how
// many complete looks the look engine can build around it, and the colour relation it brings. "비교" sets a
// second product beside it. Only stored facts are shown: the price is "확인된 가격" only when the product
// evidence was confirmed from its page; otherwise it is labelled as the price you entered, or omitted.
// "샀어요" moves the very same garment into the wardrobe (ownership → owned, purchase date), and it flies there.
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { PiArrowSquareOutLight } from 'react-icons/pi';
import { useStudio, type StudioGarment } from '../studio';
import { updateGarment } from '../storage';
import { deltaE2000 } from '../colorScience';
import { rankReplacements } from '../replacementRanking';
import { recommendLooks, occasions } from '../lookEngine';
import { fly } from '../core/interaction/dom';
import { haptic } from '../ui/haptics';
import { useDock } from './dock';
import { today } from './data';
import { Weighted } from './Weighted';

type Facts = { similar: StudioGarment[]; pairs: ReturnType<typeof rankReplacements>; looks: number; price: { value: number; label: string } | null; url?: string };

export default function Wish({ home, addToLook }: { home: () => void; addToLook: (id: string) => void }) {
  const { stylingGarments, garments, refresh, notify } = useStudio();
  const wish = useMemo(() => stylingGarments.filter(g => g.ownership === 'candidate'), [stylingGarments]);
  const [pick, setPick] = useState<string | null>(null);
  const [vs, setVs] = useState<string | null>(null);
  const [comparing, setComparing] = useState(false);
  const cur = wish.find(g => g.id === pick) ?? wish[0];
  const other = comparing ? wish.find(g => g.id === vs && g.id !== cur?.id) : undefined;

  const facts = (c: StudioGarment): Facts => {
    const similar = garments.filter(g => g.category === c.category && g.color && c.color && deltaE2000(g.color, c.color) < 14).sort((a, b) => deltaE2000(a.color!, c.color!) - deltaE2000(b.color!, c.color!)).slice(0, 4);
    const pairs = rankReplacements(garments.filter(g => g.category !== c.category), [c]).filter(r => r.score > 0).slice(0, 5);
    const seen = new Set<string>();
    for (const occasion of occasions) for (const l of recommendLooks([...garments, c], { occasion, weather: '선선함' }, { locked: [c.id], candidates: 'include' }, 3)) if (l.ids.includes(c.id)) seen.add([...l.ids].sort().join());
    const ev = c.product, confirmed = ev?.match === 'confirmed' && typeof ev.listedPrice === 'number';
    const price = confirmed ? { value: ev!.listedPrice!, label: '확인된 가격' } : typeof c.price === 'number' ? { value: c.price, label: '입력한 가격' } : null;
    return { similar, pairs, looks: seen.size, price, url: ev?.url ?? c.purchase?.url };
  };
  const f = useMemo(() => (cur ? facts(cur) : null), [cur, garments]); // eslint-disable-line react-hooks/exhaustive-deps
  const g2 = useMemo(() => (other ? facts(other) : null), [other, garments]); // eslint-disable-line react-hooks/exhaustive-deps

  const bought = async () => {
    if (!cur) return;
    // Same path as the existing wardrobe screens (GarmentActions): the record itself changes ownership.
    try {
      await updateGarment(cur.id, { ...cur, ownership: 'owned', ...(cur.purchase ? { purchase: { ...cur.purchase, purchasedAt: today() } } : {}) });
      fly(document.querySelector('.lv-wish-center .lv-w'), document.querySelector('.lv-dock'), { lift: 60, ms: 700 });
      await refresh(); setPick(null); haptic('success'); notify(`${cur.name}을(를) 옷장에 넣었어요.`);
    } catch (e) { haptic('error'); notify(e instanceof Error ? e.message : '옷장에 넣지 못했어요.'); }
  };
  useDock({ back: comparing ? () => setComparing(false) : home, backLabel: comparing ? '비교 닫기' : '홈', tools: cur ? [
    { key: 'buy', layer: 'ink', w: 'fill', as: 'button', label: '샀어요, 옷장에 넣기', onClick: () => { void bought(); }, content: <span className="seg-text">샀어요</span> },
    { key: 'try', layer: 'light', w: 76, as: 'button', label: '코디에 대 보기', onClick: () => { addToLook(cur.id); notify('코디에 담았어요.'); }, content: <span className="seg-text">대 보기</span> },
    { key: 'cmp', layer: 'light', w: 56, as: 'button', label: '다른 상품과 비교', disabled: wish.length < 2, onClick: () => { setComparing(c => !c); setVs(v => v ?? wish.find(x => x.id !== cur.id)?.id ?? null); }, content: <span className="seg-text">비교</span> },
  ] : [{ key: 'add', layer: 'ink', w: 'fill', as: 'button', label: '관심 상품 추가', onClick: () => { location.hash = '#/candidates'; }, content: <span className="seg-text">관심 상품 추가</span> }] },
  [cur?.id, comparing, vs, wish.length].join('|'));

  if (!cur || !f) return <section className="lv-wish" data-empty=""><h1 className="lv-kword">위시리스트</h1><p className="lv-tr-hint">관심 상품을 추가하면, 이미 가진 비슷한 옷과 함께 입을 수 있는 옷이 여기서 이어져요.</p></section>;
  const won = (n: number) => n.toLocaleString('ko-KR') + '원';

  return <section className="lv-wish">
    <header className="lv-tr-head"><h1 className="lv-kword">{cur.name}</h1>
      <p>{[cur.brand, f.price ? `${f.price.label} ${won(f.price.value)}` : '가격 정보 없음'].filter(Boolean).join(' · ')}
        {f.url && <> · <a className="lv-wish-link" href={f.url} target="_blank" rel="noreferrer noopener">상품 페이지 <PiArrowSquareOutLight aria-hidden="true" /></a></>}</p>
    </header>
    <AnimatePresence mode="popLayout" initial={false}>
      {other && g2 ? <motion.div key={'cmp' + other.id} className="lv-wish-vs" initial={{ opacity: 0, scale: .96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
        {([[cur, f], [other, g2]] as const).map(([it, fx]) => <figure key={it.id}>
          <span className="lv-wish-vsph"><Weighted g={it} /></span><figcaption><b>{it.name}</b>
            <dl><div><dt>가격</dt><dd>{fx.price ? won(fx.price.value) : '—'}</dd></div><div><dt>만들 수 있는 코디</dt><dd>{fx.looks}개</dd></div><div><dt>어울리는 옷</dt><dd>{fx.pairs.length}벌</dd></div><div><dt>비슷한 옷</dt><dd>{fx.similar.length}벌</dd></div></dl></figcaption></figure>)}
      </motion.div> : <motion.div key={'map' + cur.id} className="lv-wish-map" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <div className="lv-wish-col" data-side="similar"><span>이미 가진 비슷한 옷</span>
          {f.similar.length ? f.similar.map((g, i) => <motion.div key={g.id} className="lv-wish-obj" initial={{ opacity: 0, x: 30, scale: .6 }} animate={{ opacity: 1, x: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 20, delay: i * .05 }}><span className="lv-wish-ph"><Weighted g={g} /></span><em>{g.name}</em></motion.div>) : <p className="lv-wish-none">없음</p>}</div>
        <motion.div className="lv-wish-center" initial={{ scale: .7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}><Weighted g={cur} /></motion.div>
        <div className="lv-wish-col" data-side="pairs"><span>함께 입을 옷</span>
          {f.pairs.length ? f.pairs.map((r, i) => <motion.div key={r.item.id} className="lv-wish-obj" initial={{ opacity: 0, x: -30, scale: .6 }} animate={{ opacity: 1, x: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 20, delay: .1 + i * .05 }}><span className="lv-wish-ph"><Weighted g={r.item as StudioGarment} /></span><em>{r.item.name}</em></motion.div>) : <p className="lv-wish-none">아직 없어요</p>}</div>
      </motion.div>}
    </AnimatePresence>
    {!other && <dl className="lv-wish-facts">
      <div><dt>만들 수 있는 코디</dt><dd>{f.looks}개</dd></div>
      <div><dt>어울리는 가진 옷</dt><dd>{f.pairs.length}벌</dd></div>
      <div><dt>겹치는 가진 옷</dt><dd>{f.similar.length}벌</dd></div>
      {f.pairs[0]?.reasons[0] && <div className="lv-wish-why"><dt>색 관계</dt><dd>{f.pairs[0].reasons[0].text}</dd></div>}
    </dl>}
    {wish.length > 1 && <div className="lv-wish-shelf" role="listbox" aria-label={comparing ? '비교할 상품' : '관심 상품'}>{wish.map(g => <button key={g.id} type="button" role="option" aria-selected={comparing ? g.id === other?.id : g.id === cur.id} disabled={comparing && g.id === cur.id}
      onClick={() => (comparing ? setVs(g.id) : setPick(g.id))}><Weighted g={g} /></button>)}</div>}
    <p className="lv-ask-note lv-wish-note"><a href="#/candidates">위시리스트 관리</a></p>
  </section>;
}
