// Living Atelier · Personal Style Identity. Every figure comes from stored data; sections unfold in place;
// memories can be edited where they are. Learned taste is labelled as learned and can be hidden.
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useMemo, useState } from 'react';
import { PiPencilSimpleLight, PiPlusLight, PiTrashLight } from 'react-icons/pi';
import { useScopedState, useStudio } from '../studio';
import { fashionColor } from '../fashionColors';
import { GarmentPhoto } from '../presentation';
import { inferredTastes } from '../tasteModel';
import { useTasteModel } from '../useStyleMemory';
import { WearRhythm } from '../ui/StyleSignals';
import PersonalRanking from '../ui/PersonalRanking';
import { composition, shortDate, type WearEntry } from './data';

type Area = 'color' | 'make' | 'rhythm' | 'memory' | null;
const CAT_ORDER = ['아우터', '상의', '원피스', '하의', '신발', '가방', '기타'];
const CAT_TONE: Record<string, string> = { 아우터: '#293244', 상의: '#5B6478', 원피스: '#8A90A0', 하의: '#3B4356', 신발: '#101520', 가방: '#727B8E', 기타: '#A9B0BE' };

export default function Me() {
  const { garments, outfits } = useStudio();
  const [entries] = useScopedState<WearEntry[]>('look.wear', []);
  const [notes, setNotes] = useScopedState<string[]>('agent.notes', []);
  const { model, suppress } = useTasteModel(true);
  const [open, setOpen] = useState<Area>(null);
  const reduced = useReducedMotion();
  const owned = garments.filter(g => g.ownership !== 'candidate');
  const days = [...new Set(entries.map(e => e.date))];
  const colors = useMemo(() => {
    const m = new Map<string, { hex: string; name: string; n: number }>();
    for (const g of owned) { if (!g.color) continue; const c = fashionColor(g.color, g); const cur = m.get(c.name); m.set(c.name, { hex: cur?.hex ?? g.color, name: c.name, n: (cur?.n ?? 0) + 1 }); }
    return [...m.values()].sort((a, b) => b.n - a.n);
  }, [owned]);
  const make = composition(owned, g => g.category).sort((a, b) => CAT_ORDER.indexOf(a[0]) - CAT_ORDER.indexOf(b[0]));
  const wornCount = useMemo(() => { const n = new Map<string, number>(); for (const e of entries) for (const id of e.garmentIds) n.set(id, (n.get(id) ?? 0) + 1); return n; }, [entries]);
  const mostWorn = [...wornCount].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, n]) => ({ g: owned.find(x => x.id === id), n })).filter(x => x.g);
  const learned = inferredTastes(model, { kinds: ['color', 'style', 'material'] }).slice(0, 6);
  const toggle = (a: Area) => setOpen(o => (o === a ? null : a));
  const unfold = { initial: reduced ? { opacity: 0 } : { opacity: 0, height: 0 }, animate: { opacity: 1, height: 'auto' }, exit: reduced ? { opacity: 0 } : { opacity: 0, height: 0 }, transition: { duration: .36, ease: [.3, .7, .2, 1] as const } };

  return <section className="lv-me">
    <header className="lv-me-hero">
      <h1>나의 옷장은</h1>
      <p><b>{owned.length}</b>벌의 옷,</p>
      <p><b>{outfits.length}</b>개의 저장 코디,</p>
      <p><b>{days.length}</b>일의 착장 기록으로 이루어져 있어요.</p>
    </header>

    <article className="lv-me-block" data-open={open === 'color' || undefined}>
      <button type="button" className="lv-me-trigger" aria-expanded={open === 'color'} onClick={() => toggle('color')}>
        <span className="lv-me-label">색</span>
        <ColorRing colors={colors} />
        <span className="lv-me-lead">{colors[0] ? <><b>{colors[0].name}</b> 계열이 가장 많아요</> : '색 정보가 있는 옷이 아직 없어요'}</span>
      </button>
      <AnimatePresence initial={false}>{open === 'color' && <motion.ul key="c" className="lv-me-colors" {...unfold}>
        {colors.map(c => <li key={c.name}><i style={{ background: c.hex }} aria-hidden="true" />{c.name}<span>{c.n}벌</span></li>)}
      </motion.ul>}</AnimatePresence>
    </article>

    <article className="lv-me-block" data-open={open === 'make' || undefined}>
      <button type="button" className="lv-me-trigger" aria-expanded={open === 'make'} onClick={() => toggle('make')}>
        <span className="lv-me-label">구성</span>
        <span className="lv-make" aria-label={make.map(([c, n]) => `${c} ${n}벌`).join(', ')}>
          {make.map(([c, n]) => <motion.i key={c} layout style={{ flexGrow: n, background: CAT_TONE[c] ?? '#8A90A0' }} />)}
        </span>
        <span className="lv-make-legend">{make.map(([c, n]) => <span key={c}>{c} <b>{n}</b></span>)}</span>
      </button>
      <AnimatePresence initial={false}>{open === 'make' && <motion.div key="m" className="lv-me-make-detail" {...unfold}>
        {make.map(([c]) => <div key={c}><span>{c}</span><div role="list">{owned.filter(g => g.category === c).map(g => <span role="listitem" key={g.id} title={g.name}><GarmentPhoto item={g} cutout /></span>)}</div></div>)}
      </motion.div>}</AnimatePresence>
    </article>

    <article className="lv-me-block" data-open={open === 'rhythm' || undefined}>
      <button type="button" className="lv-me-trigger" aria-expanded={open === 'rhythm'} onClick={() => toggle('rhythm')}>
        <span className="lv-me-label">입는 리듬</span>
        {days.length ? <WearRhythm dates={entries.map(e => e.date)} /> : <span className="lv-me-lead">착장 기록이 생기면 12주 리듬이 그려져요</span>}
      </button>
      <AnimatePresence initial={false}>{open === 'rhythm' && <motion.div key="r" className="lv-me-worn" {...unfold}>
        {mostWorn.length ? mostWorn.map(({ g, n }) => <div key={g!.id}><span className="lv-me-worn-photo"><GarmentPhoto item={g!} cutout /></span><b>{n}</b><span>{g!.name}</span></div>)
          : <p>아직 가장 자주 입은 옷을 말할 만큼 기록이 없어요.</p>}
        {days.length > 0 && <p className="lv-me-note">마지막 기록 {shortDate([...days].sort().at(-1)!)}</p>}
      </motion.div>}</AnimatePresence>
    </article>

    <article className="lv-me-block lv-me-memory" data-open={open === 'memory' || undefined}>
      <button type="button" className="lv-me-trigger" aria-expanded={open === 'memory'} onClick={() => toggle('memory')}>
        <span className="lv-me-label">bello가 기억하는 나</span>
        <span className="lv-me-lead"><b>{notes.length}</b>개의 말한 취향 · <b>{learned.length}</b>개의 기록에서 배운 취향</span>
      </button>
      <AnimatePresence initial={false}>{open === 'memory' && <motion.div key="mem" {...unfold}>
        <Memories notes={notes} setNotes={setNotes} />
        <h3 className="lv-me-sub">기록에서 배운 취향</h3>
        {learned.length ? <ul className="lv-learned">{learned.map(t => <li key={t.key}>
          <span>{t.label}</span><em>{t.score > 0 ? '자주 고름' : '자주 뺌'}</em>
          <button type="button" aria-label={t.label + ' 배운 취향 숨기기'} onClick={() => suppress(t.key)}><PiTrashLight /></button></li>)}</ul>
          : <p className="lv-me-note">코디를 저장하거나 입은 기록이 3번 이상 쌓이면 여기에 보여요.</p>}
        <PersonalRanking />
      </motion.div>}</AnimatePresence>
    </article>
  </section>;
}

function ColorRing({ colors }: { colors: { hex: string; name: string; n: number }[] }) {
  const total = colors.reduce((s, c) => s + c.n, 0) || 1, R = 34, C = 2 * Math.PI * R;
  let off = 0;
  return <svg className="lv-ring" viewBox="0 0 88 88" width="88" height="88" role="img" aria-label={colors.map(c => `${c.name} ${c.n}벌`).join(', ') || '색 정보 없음'}>
    <circle cx="44" cy="44" r={R} fill="none" stroke="rgb(16 21 32 / .06)" strokeWidth="14" />
    {colors.map(c => { const len = (c.n / total) * C; const el = <circle key={c.name} cx="44" cy="44" r={R} fill="none" stroke={c.hex} strokeWidth="14"
      strokeDasharray={`${Math.max(0, len - 1.5)} ${C}`} strokeDashoffset={-off} transform="rotate(-90 44 44)" />; off += len; return el; })}
  </svg>;
}

function Memories({ notes, setNotes }: { notes: string[]; setNotes: (f: (n: string[]) => string[]) => void }) {
  const [editing, setEditing] = useState<number | null>(null), [draft, setDraft] = useState(''), [adding, setAdding] = useState('');
  return <div className="lv-memories">
    <h3 className="lv-me-sub">내가 말한 취향</h3>
    <ul>{notes.map((n, i) => <li key={n + i}>
      {editing === i ? <form onSubmit={e => { e.preventDefault(); const v = draft.trim(); setNotes(list => v ? list.map((x, k) => (k === i ? v : x)) : list.filter((_, k) => k !== i)); setEditing(null); }}>
        <label className="sr-only" htmlFor={'mem-' + i}>기억 수정</label>
        <input id={'mem-' + i} autoFocus value={draft} maxLength={120} onChange={e => setDraft(e.target.value)} onBlur={e => e.currentTarget.form?.requestSubmit()} />
      </form> : <span>{n}</span>}
      <button type="button" aria-label="수정" onClick={() => { setEditing(i); setDraft(n); }}><PiPencilSimpleLight /></button>
      <button type="button" aria-label="지우기" onClick={() => setNotes(list => list.filter((_, k) => k !== i))}><PiTrashLight /></button>
    </li>)}</ul>
    <form className="lv-mem-add" onSubmit={e => { e.preventDefault(); const v = adding.trim(); if (v) setNotes(list => [...list, v]); setAdding(''); }}>
      <label className="sr-only" htmlFor="mem-new">새 취향</label>
      <input id="mem-new" value={adding} maxLength={120} placeholder="예: 허리가 드러나는 상의는 피해요" onChange={e => setAdding(e.target.value)} />
      <button type="submit" aria-label="추가" disabled={!adding.trim()}><PiPlusLight /></button>
    </form>
  </div>;
}
