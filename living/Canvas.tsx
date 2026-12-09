// Living Atelier · Living Canvas. The look is laid out by the composition engine on a bare stage; pieces are
// objects you move by hand (Magnet: a flick settles on the nearest alignment line), tap to focus, and Bloom tools
// pin, replace in place (Orbit of ranked candidates) or remove. AI edits are the on-device rule engine
// (reviseOutfit) and never touch pinned pieces. Every change is undoable; saving writes a real look.
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPE } from 'react';
import { PiArrowCounterClockwiseLight, PiPushPinFill, PiXLight } from 'react-icons/pi';
import { useScopedState, useStudio, type StudioGarment } from '../studio';
import { GarmentPhoto } from '../presentation';
import LookThumbnail from '../LookThumbnail';
import MorphBar from '../ui/MorphBar';
import { composeBest, silhouette, type Pose, type Silhouette } from '../outfitLayout';
import { project } from '../core/interaction/physics';
import { rankReplacements } from '../replacementRanking';
import { reviseOutfit } from '../agent/outfitAgent';
import type { WearEntry } from './data';

type XY = { x: number; y: number };
type Snapshot = { ids: string[]; pins: string[]; moved: Record<string, XY> };
const MAGNET = 22;
const PROMPTS = ['더 밝게', '다른 느낌으로', '어울리는 가방 추천해줘', '여성스럽게'];

export default function Canvas({ look, setLook }: { look: string[]; setLook: (v: string[] | ((p: string[]) => string[])) => void }) {
  const { garments, outfits, saveLook, notify } = useStudio();
  const [entries] = useScopedState<WearEntry[]>('look.wear', []);
  const [pins, setPins] = useScopedState<string[]>('living.pins', []);
  const [lookId, setLookId] = useScopedState<string | null>('living.lookId', null);
  const [name, setName] = useScopedState('living.name', '');
  const [moved, setMoved] = useState<Record<string, XY>>({});
  const [shapes, setShapes] = useState<Record<string, Silhouette>>({});
  const [sel, setSel] = useState<string | null>(null);
  const [mode, setMode] = useState<'tools' | 'replace' | 'ai' | 'compare' | null>(null);
  const [undo, setUndo] = useState<Snapshot[]>([]);
  const [said, setSaid] = useState<string | null>(null);
  const [base, setBase] = useState<string[]>(look);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number; guideX?: number; guideY?: number } | null>(null);
  const reduced = useReducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 360, h: 430 });
  useLayoutEffect(() => {
    const el = stage.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => { const w = Math.round(e!.contentRect.width); setSize({ w, h: Math.round(Math.min(w * 1.18, innerHeight * .56)) }); });
    ro.observe(el); return () => ro.disconnect();
  }, []);

  const byId = useMemo(() => new Map(garments.map(g => [g.id, g])), [garments]);
  const items = look.map(id => byId.get(id)).filter((g): g is StudioGarment => !!g);
  const prev = useRef<Record<string, Pose> | undefined>(undefined);
  const auto = useMemo(() => {
    if (!items.length) return {};
    const r = composeBest(items.map(g => ({ id: g.id, category: g.category, shape: shapes[g.id] })), size.w, size.h, 1, {}, 'studio', prev.current, [], { change: 4 });
    return r.layout;
  }, [items.map(g => g.id).join(), shapes, size.w, size.h]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { prev.current = auto; }, [auto]);
  const pose = (id: string): Pose | undefined => auto[id] && { ...auto[id]!, ...moved[id] };

  const history = useMemo(() => {
    const h: Record<string, number> = {};
    for (const o of outfits) for (const id of o.garmentIds) h[id] = (h[id] ?? 0) + 3;
    for (const e of entries) for (const id of e.garmentIds) h[id] = (h[id] ?? 0) + 5;
    return h;
  }, [outfits, entries]);

  const remember = () => setUndo(u => [...u.slice(-30), { ids: look, pins, moved }]);
  const back = () => { const s = undo.at(-1); if (!s) return; setUndo(u => u.slice(0, -1)); setLook(s.ids); setPins(s.pins); setMoved(s.moved); setSel(null); setMode(null); };
  const focusOn = (id: string | null) => { setSel(id); setMode(id ? 'tools' : null); };

  // Swap one piece: the newcomer takes the old one's place, so the rest of the look does not move.
  const swap = (from: string, to: string) => {
    remember(); const at = pose(from);
    setLook(look.map(id => (id === from ? to : id)));
    if (pins.includes(from)) setPins(pins.map(id => (id === from ? to : id))); // the person chose it: the pin follows
    if (at) setMoved(m => { const { [from]: _, ...rest } = m; return { ...rest, [to]: { x: at.x, y: at.y } }; });
    setSel(to);
  };
  const remove = (id: string) => { remember(); setLook(look.filter(x => x !== id)); setPins(pins.filter(x => x !== id)); focusOn(null); };
  const togglePin = (id: string) => { remember(); setPins(pins.includes(id) ? pins.filter(x => x !== id) : [...pins, id]); };
  const runAI = (q: string) => {
    const r = reviseOutfit(q, garments, look, pins.filter(p => look.includes(p)), sel ?? undefined);
    if (!r) { setSaid('이 요청은 아직 이해하지 못해요. 밝게, 다른 느낌, 가방, 여성스럽게 같은 요청을 할 수 있어요.'); return; }
    if (r.ids.join() !== look.join()) {
      remember();
      const keep: Record<string, XY> = {};
      look.forEach((id, i) => { const nid = r.ids[i]; const p = pose(id); if (nid && p && nid !== id) keep[nid] = { x: p.x, y: p.y }; else if (moved[id]) keep[id] = moved[id]!; });
      setLook(r.ids); setMoved(keep);
    }
    if ('pins' in r && r.pins) setPins(r.pins);
    setSaid(r.message ?? '바꿀 옷이 없었어요.');
  };
  const save = async () => {
    const title = name.trim() || items.slice(0, 2).map(g => g.name).join('과 ');
    const o = await saveLook(title, look, lookId ?? undefined);
    setLookId(o.id); setName(o.name); setBase(look); notify(lookId ? '코디를 고쳐 저장했어요.' : '코디를 저장했어요.');
  };
  const open = (o: { id: string; name: string; garmentIds: string[] }) => { remember(); setLook(o.garmentIds); setLookId(o.id); setName(o.name); setBase(o.garmentIds); setMoved({}); focusOn(null); };
  const fresh = () => { remember(); setLook([]); setLookId(null); setName(''); setBase([]); setMoved({}); setPins([]); focusOn(null); };

  // Direct manipulation. Velocity is sampled from the last moves; on release the flick is projected and the
  // piece settles on the nearest alignment line (other pieces' centres, the stage centre) within MAGNET px.
  const track = useRef<{ id: string; sx: number; sy: number; t: number; x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  const lines = (id: string) => ({ xs: [size.w / 2, ...look.filter(x => x !== id).map(x => pose(x)?.x ?? -999)], ys: look.filter(x => x !== id).map(x => pose(x)?.y ?? -999) });
  const near = (v: number, list: number[]) => { const n = list.reduce((b, s) => (Math.abs(s - v) < Math.abs(b - v) ? s : b), Infinity); return Math.abs(n - v) <= MAGNET ? n : undefined; };
  const down = (e: RPE, id: string) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); track.current = { id, sx: e.clientX, sy: e.clientY, t: e.timeStamp, x: e.clientX, y: e.clientY, vx: 0, vy: 0, moved: false }; };
  const moveP = (e: RPE) => {
    const t = track.current; if (!t) return;
    const dx = (e.clientX - t.sx) / k, dy = (e.clientY - t.sy) / k;
    if (!t.moved && Math.hypot(dx, dy) < 6) return;
    if (!t.moved) { t.moved = true; remember(); }
    const dt = Math.max(1, e.timeStamp - t.t); t.vx = (e.clientX - t.x) / dt * 1000; t.vy = (e.clientY - t.y) / dt * 1000; t.x = e.clientX; t.y = e.clientY; t.t = e.timeStamp;
    const p = pose(t.id)!; const { xs, ys } = lines(t.id);
    setDrag({ id: t.id, dx, dy, guideX: near(p.x + dx, xs), guideY: near(p.y + dy, ys) });
  };
  const up = (e: RPE) => {
    const t = track.current; track.current = null; if (!t) return;
    if (!t.moved) { focusOn(sel === t.id ? null : t.id); setDrag(null); return; }
    const p = pose(t.id)!, { xs, ys } = lines(t.id);
    const fx = p.x + (e.clientX - t.sx + project(t.vx, .99)) / k, fy = p.y + (e.clientY - t.sy + project(t.vy, .99)) / k;
    const x = Math.max(p.width * .2, Math.min(size.w - p.width * .2, near(fx, xs) ?? fx));
    const y = Math.max(p.height * .2, Math.min(size.h - p.height * .2, near(fy, ys) ?? fy));
    setMoved(m => ({ ...m, [t.id]: { x, y } })); setDrag(null);
  };

  const current = sel ? byId.get(sel) : undefined;
  const candidates = useMemo(() => {
    if (!current) return [];
    const pool = garments.filter(g => g.category === current.category && !look.includes(g.id));
    return rankReplacements(pool, items.filter(g => g.id !== current.id), history).slice(0, 8);
  }, [current?.id, look.join(), garments, history]); // eslint-disable-line react-hooks/exhaustive-deps
  const changed = base.join() !== look.join();
  // While a panel is open under the stage, the stage steps back (scaled from its top) instead of re-composing.
  const k = mode === 'replace' || mode === 'ai' || mode === 'compare' ? .68 : 1;
  const spring = reduced ? { duration: 0 } : { type: 'spring' as const, stiffness: 380, damping: 32 };

  if (!items.length) return <section className="lv-canvas" data-empty="">
    <h1 className="lv-cv-empty">아직 담은 옷이 없어요</h1>
    <p className="lv-cv-hint">옷장에서 옷을 열고 ‘코디에 담기’를 누르거나, 저장한 코디를 열어 고쳐 보세요.</p>
    <button type="button" className="lv-cv-go" onClick={() => { location.hash = '#/living/closet'; }}>옷장으로</button>
    {outfits.length > 0 && <SavedRow outfits={outfits} byId={byId} open={open} />}
    {undo.length > 0 && <button type="button" className="lv-cv-undo-solo" onClick={back}><PiArrowCounterClockwiseLight aria-hidden="true" />되돌리기</button>}
  </section>;

  return <section className="lv-canvas" data-mode={mode ?? undefined}>
    <header className="lv-cv-head">
      <input aria-label="코디 이름" placeholder={items.slice(0, 2).map(g => g.name).join('과 ')} value={name} onChange={e => setName(e.target.value)} />
      <p><span>{items.length}벌</span><span>{lookId ? (changed ? '저장 후 바뀜' : '저장됨') : '저장 안 됨'}</span>{pins.filter(p => look.includes(p)).length > 0 && <span>{pins.filter(p => look.includes(p)).length}벌 고정</span>}
        <button type="button" onClick={fresh}>새 코디</button></p>
    </header>

    <motion.div className="lv-stage-wrap" initial={false} animate={{ height: size.h * k }} transition={spring}>
    <motion.div className="lv-stage" ref={stage} style={{ height: size.h, transformOrigin: '50% 0' }} initial={false} animate={{ scale: k }} transition={spring} onClick={e => { if (e.target === e.currentTarget) focusOn(null); }}>
      {drag?.guideX !== undefined && <i className="lv-guide" data-axis="x" style={{ left: drag.guideX }} aria-hidden="true" />}
      {drag?.guideY !== undefined && <i className="lv-guide" data-axis="y" style={{ top: drag.guideY }} aria-hidden="true" />}
      {items.map(g => {
        const p = pose(g.id); if (!p) return null;
        const d = drag?.id === g.id ? drag : null, pinned = pins.includes(g.id);
        return <motion.button key={g.id} type="button" className="lv-piece" data-selected={sel === g.id || undefined} data-dim={(sel && sel !== g.id) || undefined}
          aria-label={g.name + (pinned ? ' (고정)' : '')} aria-pressed={sel === g.id}
          style={{ width: p.width, height: p.height, zIndex: d ? 40 : sel === g.id ? 30 : p.layer, marginLeft: -p.width / 2, marginTop: -p.height / 2 }}
          initial={false} animate={{ left: p.x + (d?.dx ?? 0), top: p.y + (d?.dy ?? 0), scale: d ? 1.04 : 1, rotate: p.angle }}
          transition={d ? { duration: 0 } : spring}
          onPointerDown={e => down(e, g.id)} onPointerMove={moveP} onPointerUp={up} onPointerCancel={() => { track.current = null; setDrag(null); }}
          onLoadCapture={e => { const img = e.target as HTMLImageElement; if (img.naturalWidth) { const s = silhouette(img); setShapes(o => (o[g.id] ? o : { ...o, [g.id]: s })); } }}>
          <GarmentPhoto item={g} cutout />
          {pinned && <span className="lv-pin" aria-hidden="true"><PiPushPinFill /></span>}
        </motion.button>;
      })}
    </motion.div>
    </motion.div>

    <div className="lv-cv-under">
      <AnimatePresence mode="wait" initial={false}>
        {mode === 'replace' && current && <motion.div key="orbit" className="lv-cv-orbit" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }}>
          <span>{current.name} 대신</span>
          {candidates.length ? <div role="list">{candidates.map(c => <button key={c.item.id} role="listitem" type="button" aria-label={c.item.name} onClick={() => swap(current.id, c.item.id)}>
            <span className="lv-orbit-ph"><GarmentPhoto item={c.item} cutout /></span>
            <span className="lv-orbit-why">{c.reasons[0]?.text ?? c.item.name}</span></button>)}</div>
            : <em>같은 분류의 다른 옷이 없어요.</em>}
        </motion.div>}
        {mode === 'ai' && <motion.div key="ai" className="lv-cv-ai" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }}>
          <form onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); const q = String(f.get('q') ?? '').trim(); if (q) { runAI(q); e.currentTarget.reset(); } }}>
            <input name="q" aria-label="코디 다듬기 요청" placeholder={sel ? `${current?.name}만 바꿔줘` : '고정한 옷은 그대로 두고 다듬어요'} autoComplete="off" />
          </form>
          <div className="lv-cv-prompts">{PROMPTS.map(q => <button key={q} type="button" onClick={() => runAI(q)}>{q}</button>)}</div>
          {said && <p className="lv-cv-said" role="status">{said}</p>}
        </motion.div>}
        {mode === 'compare' && <motion.div key="cmp" className="lv-cv-compare" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }}>
          <figure><LookThumbnail items={base.map(id => byId.get(id)).filter((g): g is StudioGarment => !!g)} /><figcaption>{lookId ? '저장한 코디' : '처음'}</figcaption></figure>
          <figure><LookThumbnail items={items} /><figcaption>지금</figcaption></figure>
        </motion.div>}
      </AnimatePresence>
    </div>

    <div className="lv-bloom lv-cv-bloom">
      <MorphBar label="코디 도구" k={16} segments={W => {
        const gap = 8;
        if (sel && current) {
          const close = 52, tool = 80, primary = W - close - tool * 2 - gap * 3, pinned = pins.includes(sel);
          return [
            { key: 'pin', layer: 'ink', x: 0, w: primary, as: 'button', emergeFrom: 'save', label: pinned ? '고정 풀기' : '고정하기', onClick: () => togglePin(sel), content: <span className="seg-text">{pinned ? '고정 풀기' : '고정하기'}</span> },
            { key: 'replace', layer: 'light', x: primary + gap, w: tool, as: 'button', emergeFrom: 'save', label: '바꾸기', onClick: () => setMode(m => (m === 'replace' ? 'tools' : 'replace')), content: <span className="seg-text">바꾸기</span> },
            { key: 'remove', layer: 'light', x: primary + gap * 2 + tool, w: tool, as: 'button', emergeFrom: 'save', label: '빼기', onClick: () => remove(sel), content: <span className="seg-text">빼기</span> },
            { key: 'close', layer: 'light', x: W - close, w: close, as: 'button', label: '선택 해제', onClick: () => focusOn(null), content: <PiXLight aria-hidden="true" /> },
          ];
        }
        const u = 52, t = 72, primary = W - u - t * 2 - gap * 3;
        return [
          { key: 'save', layer: 'ink', x: 0, w: primary, as: 'button', label: '코디 저장', disabled: !!lookId && !changed && !!name, onClick: () => { void save(); }, content: <span className="seg-text">{lookId ? (changed ? '고쳐 저장' : '저장됨') : '저장'}</span> },
          { key: 'ai', layer: 'light', x: primary + gap, w: t, as: 'button', label: '다듬기', onClick: () => setMode(m => (m === 'ai' ? null : 'ai')), content: <span className="seg-text">다듬기</span> },
          { key: 'cmp', layer: 'light', x: primary + gap * 2 + t, w: t, as: 'button', label: '비교', disabled: !changed, onClick: () => setMode(m => (m === 'compare' ? null : 'compare')), content: <span className="seg-text">비교</span> },
          { key: 'undo', layer: 'light', x: W - u, w: u, as: 'button', label: '되돌리기', disabled: !undo.length, onClick: back, content: <PiArrowCounterClockwiseLight aria-hidden="true" /> },
        ];
      }} />
    </div>
  </section>;
}

function SavedRow({ outfits, byId, open }: { outfits: { id: string; name: string; garmentIds: string[] }[]; byId: Map<string, StudioGarment>; open: (o: { id: string; name: string; garmentIds: string[] }) => void }) {
  return <div className="lv-cv-saved"><span>저장한 코디 고치기</span>
    <div role="list">{outfits.map(o => <button key={o.id} role="listitem" type="button" aria-label={o.name + ' 열기'} onClick={() => open(o)}>
      <span className="lv-pick-look">{o.garmentIds.slice(0, 3).map(id => byId.get(id)).filter((g): g is StudioGarment => !!g).map(g => <span key={g.id}><GarmentPhoto item={g} cutout /></span>)}</span>
      <span className="lv-pick-name">{o.name}</span></button>)}</div></div>;
}
