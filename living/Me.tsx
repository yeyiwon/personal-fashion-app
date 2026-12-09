// Living Atelier · Personal Style Identity. Every figure comes from stored data; sections unfold in place;
// memories can be edited where they are. Learned taste is labelled as learned and can be hidden.
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { PiPencilSimpleLight, PiPlusLight, PiTrashLight } from 'react-icons/pi';
import { useScopedState, useStudio } from '../studio';
import { inferredTastes } from '../tasteModel';
import { useTasteModel } from '../useStyleMemory';
import StyleField, { type Lens as LensKey } from './StyleField';
import Lens from './Lens';
import { haptic, hapticBackend, hapticsEnabled, setHapticsEnabled } from '../ui/haptics';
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

  const [lens, setLens] = useState<LensKey>('color');
  return <section className="lv-me">
    <StyleField lens={lens} addToLook={addToLook} lensSwitch={<Lens size="s" label="배열" value={lens} onChange={k => setLens(k as LensKey)} items={[{ key: 'color', label: '색' }, { key: 'make', label: '구성' }, { key: 'time', label: '시간' }]} />} />
    <p className="lv-me-facts"><b>{owned.length}</b>벌 · <b>{outfits.length}</b>개 코디 · <b>{days.length}</b>일 기록{mostWorn[0] && <> · 가장 자주 입은 옷 <b>{mostWorn[0].g!.name}</b> {mostWorn[0].n}번</>}</p>

    <HapticsRow />
    <RuntimeRow />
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

/** Haptics on/off for this device, and which way the phone is actually reached (the iOS app's own generators,
 * or nothing in a browser). Off means no call is made at all. */
function HapticsRow() {
  const [on, setOn] = useState(hapticsEnabled());
  const backend = hapticBackend();
  const where = backend === 'native' ? 'iPhone 앱의 햅틱' : backend === 'capacitor' ? '앱 햅틱' : backend === 'iosSwitch' ? 'Safari 제한적 햅틱' : backend === 'vibrate' ? '진동' : '이 기기에서는 사용할 수 없어요';
  return <div className="lv-me-setting"><span><b>햅틱</b><small>{where}</small></span>
    <button type="button" role="switch" aria-checked={on} className="lv-switch" onClick={() => { setHapticsEnabled(!on); setOn(!on); if (!on) haptic('selection'); }}><i /></button></div>;
}

// Backend status. The app works fully on the device; a BELLO server (docker compose / EC2 lab) is optional.
// Shows only what /api/runtime actually reports. No server → says so plainly. Details are behind a tap.
const JOB_KO: Record<string, string> = { queued: '대기', running: '실행', done: '완료', dead: '실패 보관', cancelled: '취소', cancel_requested: '취소 중', failed: '실패' };
type Runtime = { api: string; database?: string; workers?: { n: number; busy: number }; jobs?: Record<string, number>; llm?: string };
function RuntimeRow() {
  const [rt, setRt] = useState<Runtime | null | 'none'>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let alive = true;
    const read = () => fetch('/api/runtime', { cache: 'no-store', signal: AbortSignal.timeout(2500) })
      .then(r => r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : 'none').catch(() => 'none')
      .then(v => { if (alive) setRt(v); });
    void read(); const t = setInterval(read, 15000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  if (rt === null) return null;
  const line = rt === 'none' ? '서버 없이 이 기기에서만 동작 중'
    : rt.database !== 'up' ? '서버에 연결됐지만 저장소가 응답하지 않아요'
    : !rt.workers?.n ? '서버 연결됨 · 작업 처리기가 꺼져 있어요'
    : `서버 연결됨 · ${rt.jobs?.running ? `작업 ${rt.jobs.running}개 실행 중` : rt.jobs?.queued ? `작업 ${rt.jobs.queued}개 대기` : '대기 중인 작업 없음'}`;
  return <div className="lv-me-setting" data-open={open || undefined}>
    <span><b>서버</b><small>{line}</small>
      {open && rt !== 'none' && <small className="lv-diag">API {rt.api} · DB {rt.database ?? '-'} · 처리기 {rt.workers?.n ?? 0}개 · 모델 {rt.llm === 'configured' ? '연결 설정됨' : '꺼짐'}{rt.jobs && Object.keys(rt.jobs).length ? ' · ' + Object.entries(rt.jobs).map(([k, n]) => `${JOB_KO[k] ?? k} ${n}`).join(' · ') : ''}</small>}</span>
    {rt !== 'none' && <button type="button" className="lv-diag-btn" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? '닫기' : '자세히'}</button>}
  </div>;
}
