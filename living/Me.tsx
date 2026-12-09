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
import PersonalRanking from '../ui/PersonalRanking';
import { composition, shortDate, type WearEntry } from './data';

type Area = 'memory' | null;
type Layer = 'color' | 'make' | 'rhythm';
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

  const [layer, setLayer] = useState<Layer>('color');
  const [pick, setPick] = useState<string | null>(null);
  const rhythmDays = useMemo(() => { const set = new Set(days); const out: { d: string; on: boolean }[] = [];
    for (let i = 83; i >= 0; i--) { const t = new Date(); t.setDate(t.getDate() - i); const d = t.toISOString().slice(0, 10); out.push({ d, on: set.has(d) }); } return out; }, [days.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (l: Layer, k: string | null = null) => { setLayer(l); setPick(k); };
  const pickedColor = layer === 'color' ? colors.find(c => c.name === (pick ?? colors[0]?.name)) : undefined;
  const pickedCat = layer === 'make' ? make.find(([c]) => c === (pick ?? make[0]?.[0])) : undefined;
  const on84 = rhythmDays.filter(r => r.on).length;
  const centre = layer === 'color' ? (pickedColor ? { big: pickedColor.n, unit: '벌', line: pickedColor.name + ' 계열' } : { big: 0, unit: '벌', line: '색 정보 없음' })
    : layer === 'make' ? (pickedCat ? { big: pickedCat[1], unit: '벌', line: pickedCat[0] } : { big: 0, unit: '벌', line: '옷 없음' })
    : { big: on84, unit: '일', line: '최근 12주 중 입은 날' };
  const shownGarments = layer === 'color' && pickedColor ? owned.filter(g => g.color && fashionColor(g.color, g).name === pickedColor.name)
    : layer === 'make' && pickedCat ? owned.filter(g => g.category === pickedCat[0]) : [];

  return <section className="lv-me">
    <header className="lv-me-hero">
      <h1>나의 스타일</h1>
      <p><b>{owned.length}</b>벌 · <b>{outfits.length}</b>개 코디 · <b>{days.length}</b>일 기록</p>
    </header>

    <Portrait colors={colors} make={make} rhythm={rhythmDays} layer={layer} pick={pick} choose={choose} centre={centre} reduced={!!reduced} />
    <nav className="lv-lens" aria-label="보기">
      {([['color', '색'], ['make', '구성'], ['rhythm', '리듬']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={layer === k} onClick={() => choose(k)}>{l}
        {layer === k && <motion.i layoutId="lv-lens-mark" transition={{ type: 'spring', stiffness: 420, damping: 34 }} aria-hidden="true" />}</button>)}
    </nav>

    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={layer + (pick ?? '')} className="lv-me-detail" initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: .12 } }} transition={{ duration: .32, ease: [.3, .7, .2, 1] }}>
        {layer !== 'rhythm' ? (shownGarments.length ? <div className="lv-me-strip" role="list" aria-label={centre.line + ' 옷'}>
          {shownGarments.map(g => <span role="listitem" key={g.id} title={g.name}><GarmentPhoto item={g} cutout /></span>)}</div> : null)
          : mostWorn.length ? <ol className="lv-me-most">{mostWorn.map(({ g, n }) => <li key={g!.id}><span className="lv-me-worn-photo"><GarmentPhoto item={g!} cutout /></span><span>{g!.name}</span><b>{n}<small>번</small></b></li>)}</ol>
          : <p className="lv-me-note">착장 기록이 생기면 가장 자주 입은 옷이 여기에 보여요.</p>}
        {layer === 'rhythm' && days.length > 0 && <p className="lv-me-note">마지막 기록 {shortDate([...days].sort().at(-1)!)}</p>}
      </motion.div>
    </AnimatePresence>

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

/** The portrait: one instrument of three rings — colour (outer), make-up (middle), the last 84 days (inner ticks).
 * Tapping a ring or one of its arcs turns that ring so the arc comes to the top (Orbit), lifts it and dims the
 * others; the centre reads what is chosen. All values are counts from storage. */
function Portrait({ colors, make, rhythm, layer, pick, choose, centre, reduced }: {
  colors: { hex: string; name: string; n: number }[]; make: [string, number][]; rhythm: { d: string; on: boolean }[];
  layer: Layer; pick: string | null; choose: (l: Layer, k?: string | null) => void; centre: { big: number; unit: string; line: string }; reduced: boolean;
}) {
  const S = 320, c = S / 2;
  const arcs = (list: { key: string; n: number; color: string }[], r: number) => {
    const total = list.reduce((s, x) => s + x.n, 0) || 1, C = 2 * Math.PI * r, gap = list.length > 1 ? 4 : 0; let at = 0;
    return list.map(x => { const len = (x.n / total) * C; const a = { ...x, r, C, dash: Math.max(1, len - gap), off: at, mid: ((at + len / 2) / C) * 360 }; at += len; return a; });
  };
  const outer = arcs(colors.map(x => ({ key: x.name, n: x.n, color: x.hex })), 140);
  const middle = arcs(make.map(([k, n]) => ({ key: k, n, color: CAT_TONE[k] ?? '#8A90A0' })), 114);
  const turn = (list: ReturnType<typeof arcs>, l: Layer) => { if (layer !== l) return 0; const a = list.find(x => x.key === pick) ?? list[0]; return a ? -a.mid : 0; };
  const spring = reduced ? { duration: 0 } : { type: 'spring' as const, stiffness: 70, damping: 16 };
  const ring = (list: ReturnType<typeof arcs>, l: Layer, width: number) => <motion.g style={{ originX: '50%', originY: '50%' }} initial={false} animate={{ rotate: turn(list, l), opacity: layer === l ? 1 : .34 }} transition={spring}>
    {list.map(a => { const sel = layer === l && (pick ?? list[0]?.key) === a.key;
      return <circle key={a.key} cx={c} cy={c} r={a.r} fill="none" stroke={a.color} strokeWidth={sel ? width + 8 : width} strokeLinecap="round"
        strokeDasharray={`${Math.max(.1, a.dash - width * .9)} ${a.C}`} strokeDashoffset={-(a.off + width * .45)} transform={`rotate(-90 ${c} ${c})`}
        style={{ transition: 'stroke-width .35s cubic-bezier(.3,.7,.2,1)', cursor: 'pointer' }} onClick={() => choose(l, a.key)}>
        <title>{a.key} {a.n}벌</title></circle>; })}
  </motion.g>;
  return <figure className="lv-portrait" aria-label={`${centre.line} ${centre.big}${centre.unit}`}>
    <svg viewBox={`0 0 ${S} ${S}`} role="img" aria-hidden="true">
      <defs><radialGradient id="lv-core"><stop offset="0" stopColor="#fff" stopOpacity=".95" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient></defs>
      <circle cx={c} cy={c} r={92} fill="url(#lv-core)" />
      {ring(outer, 'color', 14)}
      {ring(middle, 'make', 8)}
      <motion.g initial={false} animate={{ opacity: layer === 'rhythm' ? 1 : .4 }} onClick={() => choose('rhythm')} style={{ cursor: 'pointer' }}>
        {rhythm.map((r, i) => { const ang = (i / rhythm.length) * Math.PI * 2 - Math.PI / 2, r0 = 74, r1 = r.on ? 94 : 78;
          return <motion.line key={r.d} x1={c + Math.cos(ang) * r0} y1={c + Math.sin(ang) * r0} initial={false}
            animate={{ x2: c + Math.cos(ang) * (layer === 'rhythm' && r.on ? r1 + 4 : r1), y2: c + Math.sin(ang) * (layer === 'rhythm' && r.on ? r1 + 4 : r1) }}
            transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 160, damping: 14, delay: layer === 'rhythm' ? i * .004 : 0 }}
            stroke={r.on ? '#293244' : 'rgb(41 50 68 / .18)'} strokeWidth={r.on ? 2.4 : 1.2} strokeLinecap="round" />; })}
      </motion.g>
    </svg>
    <figcaption>
      <AnimatePresence mode="popLayout" initial={false}><motion.span key={centre.line + centre.big} initial={reduced ? false : { opacity: 0, y: 8, filter: 'blur(4px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -8 }} transition={{ duration: .28 }}>
        <b>{centre.big}<small>{centre.unit}</small></b><em>{centre.line}</em></motion.span></AnimatePresence>
    </figcaption>
    <span className="lv-portrait-hint" aria-hidden="true">색 · 구성 · 입은 날</span>
  </figure>;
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
