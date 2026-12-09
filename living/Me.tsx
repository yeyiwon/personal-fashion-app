// Living Atelier · Personal Style Identity. Every figure comes from stored data; sections unfold in place;
// memories can be edited where they are. Learned taste is labelled as learned and can be hidden.
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useMemo, useState } from 'react';
import { PiPencilSimpleLight, PiPlusLight, PiTrashLight } from 'react-icons/pi';
import { useScopedState, useStudio } from '../studio';
import { inferredTastes } from '../tasteModel';
import { useTasteModel } from '../useStyleMemory';
import StyleField, { type Lens } from './StyleField';
import PersonalRanking from '../ui/PersonalRanking';
import { type WearEntry } from './data';

type Area = 'memory' | null;

export default function Me({ addToLook }: { addToLook: (id: string) => void }) {
  const { garments, outfits } = useStudio();
  const [entries] = useScopedState<WearEntry[]>('look.wear', []);
  const [notes, setNotes] = useScopedState<string[]>('agent.notes', []);
  const { model, suppress } = useTasteModel(true);
  const [open, setOpen] = useState<Area>(null);
  const reduced = useReducedMotion();
  const owned = garments.filter(g => g.ownership !== 'candidate');
  const days = [...new Set(entries.map(e => e.date))];
  const wornCount = useMemo(() => { const n = new Map<string, number>(); for (const e of entries) for (const id of e.garmentIds) n.set(id, (n.get(id) ?? 0) + 1); return n; }, [entries]);
  const mostWorn = [...wornCount].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, n]) => ({ g: owned.find(x => x.id === id), n })).filter(x => x.g);
  const learned = inferredTastes(model, { kinds: ['color', 'style', 'material'] }).slice(0, 6);
  const toggle = (a: Area) => setOpen(o => (o === a ? null : a));
  const unfold = { initial: reduced ? { opacity: 0 } : { opacity: 0, height: 0 }, animate: { opacity: 1, height: 'auto' }, exit: reduced ? { opacity: 0 } : { opacity: 0, height: 0 }, transition: { duration: .36, ease: [.3, .7, .2, 1] as const } };

  const [lens, setLens] = useState<Lens>('color');
  return <section className="lv-me">
    <StyleField lens={lens} addToLook={addToLook} lensSwitch={<nav className="lv-lens" aria-label="배열">
      {([['color', '색'], ['make', '구성'], ['time', '시간']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={lens === k} onClick={() => setLens(k)}>{l}
        {lens === k && <motion.i layoutId="lv-lens-mark" transition={{ type: 'spring', stiffness: 420, damping: 30 }} aria-hidden="true" />}</button>)}
    </nav>} />
    <p className="lv-me-facts"><b>{owned.length}</b>벌 · <b>{outfits.length}</b>개 코디 · <b>{days.length}</b>일 기록{mostWorn[0] && <> · 가장 자주 입은 옷 <b>{mostWorn[0].g!.name}</b> {mostWorn[0].n}번</>}</p>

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
