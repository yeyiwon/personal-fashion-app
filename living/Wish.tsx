// Living Atelier · Wishlist as a relation, not a shelf. The chosen candidate stands in the middle; to its left the
// clothes you already own that it would repeat (same category and a close colour — CIEDE2000), to its right the
// owned pieces it would go with, ranked by the same colour/style relations the stylist uses, each with its reason.
// Threads connect them. So the question "do I need this?" is answered by what it overlaps and what it unlocks.
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { useStudio, type StudioGarment } from '../studio';
import { deltaE2000 } from '../colorScience';
import { rankReplacements } from '../replacementRanking';
import { useDock } from './dock';
import { Weighted } from './Weighted';

export default function Wish({ home, addToLook }: { home: () => void; addToLook: (id: string) => void }) {
  const { stylingGarments, garments, notify } = useStudio();
  const wish = useMemo(() => stylingGarments.filter(g => g.ownership === 'candidate'), [stylingGarments]);
  const [pick, setPick] = useState<string | null>(null);
  const cur = wish.find(g => g.id === pick) ?? wish[0];
  const similar = useMemo(() => !cur ? [] : garments.filter(g => g.category === cur.category && g.color && cur.color && deltaE2000(g.color, cur.color) < 14)
    .sort((a, b) => deltaE2000(a.color!, cur.color!) - deltaE2000(b.color!, cur.color!)).slice(0, 4), [cur, garments]);
  const pairs = useMemo(() => !cur ? [] : rankReplacements(garments.filter(g => g.category !== cur.category), [cur]).filter(r => r.score > 0).slice(0, 5), [cur, garments]);

  useDock({ back: home, backLabel: '홈', tools: cur ? [
    { key: 'try', layer: 'ink', w: 'fill', as: 'button', label: '코디에 대 보기', onClick: () => { addToLook(cur.id); notify('코디에 담았어요. 코디에서 가진 옷과 맞춰 보세요.'); }, content: <span className="seg-text">코디에 대 보기</span> },
    { key: 'open', layer: 'light', w: 96, as: 'button', label: '상품 관리', onClick: () => { location.hash = '#/candidates'; }, content: <span className="seg-text">상품 관리</span> },
  ] : [{ key: 'add', layer: 'ink', w: 'fill', as: 'button', label: '위시리스트에 추가', onClick: () => { location.hash = '#/candidates'; }, content: <span className="seg-text">관심 상품 추가</span> }] }, (cur?.id ?? '') + wish.length);

  if (!cur) return <section className="lv-wish" data-empty="">
    <h1 className="lv-kword">위시리스트</h1>
    <p className="lv-tr-hint">관심 상품을 추가하면, 이미 가진 비슷한 옷과 함께 입을 수 있는 옷이 여기서 이어져요.</p>
  </section>;

  const verdict = similar.length >= 2 ? `비슷한 옷이 이미 ${similar.length}벌 있어요` : pairs.length >= 3 ? `가진 옷 ${pairs.length}벌과 어울려요` : similar.length ? '비슷한 옷이 1벌 있어요' : '겹치는 옷이 없어요';
  return <section className="lv-wish">
    <header className="lv-tr-head"><h1 className="lv-kword" data-long={cur.name.length > 5 || undefined}>{cur.name}</h1><p>{[cur.brand, cur.price ? cur.price.toLocaleString() + '원' : null, verdict].filter(Boolean).join(' · ')}</p></header>
    <div className="lv-wish-map">
      <div className="lv-wish-col" data-side="similar"><span>이미 가진 비슷한 옷</span>
        <AnimatePresence mode="popLayout">{similar.length ? similar.map((g, i) => <motion.div key={cur.id + g.id} className="lv-wish-obj" initial={{ opacity: 0, x: 30, scale: .6 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 20, delay: i * .05 }}>
          <span className="lv-wish-ph"><Weighted g={g} /></span><em>{g.name}</em></motion.div>) : <p key="none" className="lv-wish-none">없음</p>}</AnimatePresence></div>
      <motion.div key={cur.id} className="lv-wish-center" initial={{ scale: .7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}><Weighted g={cur} /></motion.div>
      <div className="lv-wish-col" data-side="pairs"><span>함께 입을 옷</span>
        <AnimatePresence mode="popLayout">{pairs.length ? pairs.map((r, i) => <motion.div key={cur.id + r.item.id} className="lv-wish-obj" initial={{ opacity: 0, x: -30, scale: .6 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 20, delay: .1 + i * .05 }}>
          <span className="lv-wish-ph"><Weighted g={r.item} /></span><em>{r.reasons[0]?.text ?? r.item.name}</em></motion.div>) : <p key="none" className="lv-wish-none">아직 없어요</p>}</AnimatePresence></div>
    </div>
    {wish.length > 1 && <div className="lv-wish-shelf" role="listbox" aria-label="관심 상품">{wish.map(g => <button key={g.id} type="button" role="option" aria-selected={g.id === cur.id} onClick={() => setPick(g.id)}><Weighted g={g as StudioGarment} /></button>)}</div>}
  </section>;
}
