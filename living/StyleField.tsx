// Living Atelier · the style portrait. Every garment you own is one object in a field, and the field is a chart
// you can rearrange: by COLOUR (a colour wheel — angle is hue, distance is how vivid, neutrals stand in the
// middle from light to dark), by MAKE-UP (one column per category) or by TIME (how recently and how often it
// was worn). The same objects travel between the three arrangements. Tap a colour family to unfold its clothes
// in a row; tap a piece to see which clothes it was worn with (threads) and the days it was worn; the dock then
// offers what you can do with it. Size grows a little with how often it is worn. Every value is stored data.
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { oklch } from '../colorScience';
import { fashionColor } from '../fashionColors';
import { useScopedState, useStudio, type StudioGarment } from '../studio';
import { addWear, companions, shortDate, stress, today, type WearEntry } from './data';
import { useDock } from './dock';
import { Weighted, WEIGHT } from './Weighted';

export type Lens = 'color' | 'make' | 'time';
const CATS = ['아우터', '상의', '원피스', '하의', '신발', '가방', '기타'];
type Spot = { x: number; y: number; s: number };

export default function StyleField({ lens, addToLook, lensSwitch }: { lens: Lens; addToLook: (id: string) => void; lensSwitch: React.ReactNode }) {
  const { garments, outfits, notify } = useStudio();
  const [entries, setEntries] = useScopedState<WearEntry[]>('look.wear', []);
  const reduced = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(360); const H = 430;
  useLayoutEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(([e]) => setW(Math.round(e!.contentRect.width))); ro.observe(el); return () => ro.disconnect(); }, []);
  const owned = useMemo(() => stress(garments.filter(g => g.ownership !== 'candidate')), [garments]);
  const [sel, setSel] = useState<string | null>(null);
  const [family, setFamily] = useState<string | null>(null);

  const worn = useMemo(() => { const m = new Map<string, string[]>(); for (const e of entries) for (const id of e.garmentIds) m.set(id, [...(m.get(id) ?? []), e.date]); return m; }, [entries]);
  const fam = (g: StudioGarment) => (g.color ? fashionColor(g.color, g).name : '색 없음');
  const size = (g: StudioGarment) => 52 * (owned.length > 36 ? Math.max(.62, Math.min(1, Math.sqrt(30 / owned.length)) * 1.25) : 1) * (WEIGHT[g.category] ?? .85) * (1 + Math.min(8, worn.get(g.id)?.length ?? 0) * .07);

  // Colour families, their centroids (for labels) and the unfolded row.
  const families = useMemo(() => {
    const m = new Map<string, { name: string; hex: string; ids: string[] }>();
    for (const g of owned) { const n = fam(g); const f = m.get(n) ?? { name: n, hex: g.color ?? '#8A90A0', ids: [] }; f.ids.push(g.id); m.set(n, f); }
    return [...m.values()].sort((a, b) => b.ids.length - a.ids.length);
  }, [owned]); // eslint-disable-line react-hooks/exhaustive-deps
  // Dense wardrobes (more than ~36 pieces) are shown as groups: each colour family / category keeps a few
  // visible pieces fanned over the rest, with its count; tapping the group unfolds all of it in place.
  const dense = owned.length > 36, K = Math.max(.52, Math.min(1, Math.sqrt(30 / owned.length)));
  const hidden = useRef(new Map<string, string>());
  // Arrangements. Each returns a centre and scale per garment, then a short relaxation pass keeps them from piling up.
  const layout = useMemo(() => {
    const spots = new Map<string, Spot>(), cx = W / 2, cy = H / 2 - 6, rMax = Math.min(W, H) / 2 - 34;
    const hide = new Map<string, string>();
    if (lens === 'color' && dense) {
      const tone = (hex?: string) => (hex ? oklch(hex) : { light: 50, chroma: 0, hue: 0 });
      const stats = families.map(f => { const t = f.ids.map(id => tone(owned.find(g => g.id === id)?.color)); return { f, chroma: t.reduce((a, b) => a + b.chroma, 0) / t.length, hue: Math.atan2(t.reduce((a, b) => a + Math.sin(b.hue), 0), t.reduce((a, b) => a + Math.cos(b.hue), 0)), light: t.reduce((a, b) => a + b.light, 0) / t.length }; });
      const vivid = stats.filter(x => x.chroma >= 4).sort((a, b) => a.hue - b.hue), neutral = stats.filter(x => x.chroma < 4).sort((a, b) => b.light - a.light);
      const place = (f: (typeof families)[number], x: number, y: number) => f.ids.forEach((id, j) => { if (j < 3) spots.set(id, { x: x + (j - 1) * 13, y: y - j * 3, s: 1 }); else { spots.set(id, { x, y, s: .6 }); hide.set(id, f.ids[0]!); } });
      vivid.forEach((v, i) => { const a = -Math.PI / 2 + (i / vivid.length) * Math.PI * 2; place(v.f, cx + Math.cos(a) * (rMax - 6), cy + Math.sin(a) * (rMax - 6)); });
      neutral.forEach((n, i) => place(n.f, cx + (i % 2 ? 18 : -18), cy - (rMax - 70) + (neutral.length > 1 ? i / (neutral.length - 1) : .5) * (rMax - 70) * 2));
    } else if (lens === 'color') {
      // Chromatic pieces go round the rim in hue order (evenly spaced, so a wardrobe of earth tones still uses the
      // whole circle); more vivid sits further out. Neutrals stand in the middle, light at the top, dark below.
      const tone = (g: StudioGarment) => (g.color ? oklch(g.color) : { light: 50, chroma: 0, hue: 0 });
      const neutral = owned.filter(g => tone(g).chroma < 4), vivid = owned.filter(g => tone(g).chroma >= 4).sort((a, b) => tone(a).hue - tone(b).hue);
      const byChroma = [...vivid].sort((a, b) => tone(a).chroma - tone(b).chroma);
      vivid.forEach((g, i) => { const a = -Math.PI / 2 + (i / vivid.length) * Math.PI * 2, pct = vivid.length > 1 ? byChroma.indexOf(g) / (vivid.length - 1) : 1, r = rMax - 8 + pct * 12;
        spots.set(g.id, { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, s: 1 }); });
      const cols = Math.max(1, Math.ceil(neutral.length / 5)), rows = Math.ceil(neutral.length / cols), span = (rMax - 60) * 2;
      neutral.sort((a, b) => tone(b).light - tone(a).light).forEach((g, i) => { const r = Math.floor(i / cols), c = i % cols;
        spots.set(g.id, { x: cx + (c - (cols - 1) / 2) * 46 + (r % 2 ? 10 : -10), y: cy - span / 2 + (rows > 1 ? r / (rows - 1) : .5) * span, s: .92 }); });
    } else if (lens === 'make') {
      const cols = CATS.filter(c => owned.some(g => g.category === c)), cw = (W - 24) / cols.length;
      const per = dense ? 5 : 99, step = dense ? 52 * K + 8 : 46;
      cols.forEach((c, ci) => { const list = owned.filter(g => g.category === c); list.forEach((g, i) => { const j = Math.min(i, per - 1);
        spots.set(g.id, { x: 12 + cw * (ci + .5) + (j % 2 ? 8 : -8), y: H - 70 - j * step, s: 1 }); if (i >= per) hide.set(g.id, list[per - 1]!.id); }); });
    } else {
      const now = Date.parse(today());
      // Never-worn pieces form one group at the left (a few fanned on top, the rest folded under; tap to unfold).
      const unworn = owned.filter(g => !worn.get(g.id)?.length);
      unworn.forEach((g, j) => { const v = Math.min(j, 5); spots.set(g.id, { x: 30 + (v % 2) * 10, y: H - 70 - v * 30, s: .85 }); if (j > 5) hide.set(g.id, unworn[5]!.id); });
      owned.forEach(g => { const d = worn.get(g.id); if (!d?.length) return;
        const last = Math.max(...d.map(x => Date.parse(x))), age = Math.min(84, (now - last) / 864e5);
        spots.set(g.id, { x: W - 30 - (age / 84) * (W - 110), y: H - 60 - Math.min(10, d.length) * 30, s: 1 }); });
    }
    // relax: push overlapping pieces apart (visible ones only; hidden members ride on their group)
    hidden.current = hide;
    const ids = [...spots.keys()].filter(id => !hide.has(id) && !(lens === 'color' && dense)), sz = new Map(owned.map(g => [g.id, size(g)]));
    for (let it = 0; it < 60; it++) for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) {
      const p = spots.get(ids[a]!)!, q = spots.get(ids[b]!)!, min = (sz.get(ids[a]!)! + sz.get(ids[b]!)!) * .42;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || .01;
      if (d < min) { const push = (min - d) / 2, ux = dx / d, uy = dy / d; p.x -= ux * push; p.y -= uy * push; q.x += ux * push; q.y += uy * push; }
    }
    for (const [id, rep] of hide) if (lens !== 'color') spots.set(id, { ...spots.get(rep)!, s: .6 });
    for (const g of owned) { const p = spots.get(g.id)!, r = size(g) / 2; p.x = Math.max(r, Math.min(W - r, p.x)); p.y = Math.max(r + 4, Math.min(H - r - 4, p.y)); }
    return spots;
  }, [owned, lens, W, worn, families]); // eslint-disable-line react-hooks/exhaustive-deps

  const unfolded = !family ? undefined : lens === 'color' ? families.find(f => f.name === family)
    : lens === 'time' ? { name: '아직 안 입은 옷', hex: undefined as string | undefined, ids: owned.filter(g => !worn.get(g.id)?.length).map(g => g.id) }
    : lens === 'make' ? { name: family, hex: undefined as string | undefined, ids: owned.filter(g => g.category === family).map(g => g.id) } : undefined;
  // An unfolded group lays its pieces out in rows of five; the field grows to hold them.
  const UC = 5, ucell = (W - 16) / UC, urows = unfolded ? Math.ceil(unfolded.ids.length / UC) : 0;
  const FH = Math.max(H, urows * ucell * 1.18 + 60);
  const spotOf = (g: StudioGarment): Spot & { o: number } => {
    if (unfolded) { const i = unfolded.ids.indexOf(g.id); if (i >= 0) { const r = Math.floor(i / UC), c = i % UC, inRow = Math.min(UC, unfolded.ids.length - r * UC);
      return { x: W / 2 + (c - (inRow - 1) / 2) * ucell, y: 44 + r * ucell * 1.18 + ucell * .5, s: Math.min(1.9, ucell * .9 / size(g)), o: 1 }; } const p = layout.get(g.id)!; return { ...p, o: .06 }; }
    const p = layout.get(g.id)!; if (hidden.current.has(g.id) && sel !== g.id) return { ...p, o: 0 }; return { ...p, s: p.s * (sel === g.id ? 1.75 : 1), o: sel && sel !== g.id && !threads.includes(g.id) ? .25 : 1 };
  };
  const threads = useMemo(() => (sel ? companions(sel, entries, outfits, garments, 5).map(g => g.id) : []), [sel, entries, outfits, garments]);
  const current = owned.find(g => g.id === sel);
  const head = (() => {
    if (current) { const d = worn.get(current.id) ?? []; return { word: current.name, tone: current.color, line: d.length ? `${d.length}번 입었어요 · 마지막 ${shortDate([...d].sort().at(-1)!)}` : '아직 입은 기록이 없어요' }; }
    if (unfolded) return { word: unfolded.name, tone: unfolded.hex, line: `${unfolded.ids.length}벌 · 탭해서 하나를 골라 보세요` };
    if (lens === 'color') return { word: families[0]?.name ?? '색', tone: families[0]?.hex, line: families[0] ? `가장 많이 가진 색 · ${owned.length}벌 중 ${families[0].ids.length}벌` : '색 정보가 있는 옷이 없어요' };
    if (lens === 'make') { const top = CATS.map(c => [c, owned.filter(g => g.category === c).length] as const).sort((a, b) => b[1] - a[1])[0]; return { word: top?.[0] ?? '옷장', line: top ? `가장 많은 분류 · ${top[1]}벌` : '' }; }
    const days = new Set(entries.map(e => e.date)).size, never = owned.filter(g => !worn.get(g.id)?.length).length;
    return { word: `${days}일`, line: `기록한 날 · 아직 안 입은 옷 ${never}벌` };
  })();

  useDock(current ? { back: () => setSel(null), backLabel: '선택 해제', tools: [
    { key: 'look', layer: 'ink', w: 'fill', as: 'button', label: '코디에 담기', onClick: () => { addToLook(current.id); notify('코디에 담았어요.'); }, content: <span className="seg-text">코디에 담기</span> },
    { key: 'wear', layer: 'light', w: 96, as: 'button', label: '오늘 입었어요', onClick: () => { setEntries(addWear(entries, today(), [current.id])); notify('오늘 입은 옷으로 기록했어요.'); }, content: <span className="seg-text">오늘 입음</span> },
  ] } : unfolded ? { back: () => setFamily(null), backLabel: lens === 'color' ? '색 접기' : '접기', tools: [{ key: 'fam', layer: 'light', w: 'fill', as: 'div', content: <span className="seg-text">{unfolded.name} {unfolded.ids.length}벌</span> }] } : null, (sel ?? '') + (family ?? ''));

  const spring = (i: number) => (reduced ? { duration: 0 } : { type: 'spring' as const, stiffness: 170, damping: 17, mass: .9, delay: i * .012 });
  const selSpot = current ? spotOf(current) : null;

  return <>
  <header className="lv-portrait-head">
    <KineticWord word={head.word} tone={head.tone} />
    <AnimatePresence mode="popLayout" initial={false}><motion.p key={head.line} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: .25 }}>{head.line}</motion.p></AnimatePresence>
    {lensSwitch}
  </header>
  <div className="lv-field" ref={box} style={{ height: FH }} onClick={e => { if (e.target === e.currentTarget) { setSel(null); setFamily(null); } }}>
    <svg className="lv-field-guides" width={W} height={H} aria-hidden="true">
      <AnimatePresence>{lens === 'color' && !unfolded && <motion.g key="wheel" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        {Array.from({ length: 72 }, (_, i) => { const a = i / 72 * Math.PI * 2, r = Math.min(W, H) / 2 - 18; return <circle key={i} cx={W / 2 + Math.cos(a) * r} cy={H / 2 - 6 + Math.sin(a) * r} r={1.4} fill={`oklch(.78 .09 ${a * 180 / Math.PI})`} />; })}
        <line x1={W / 2} x2={W / 2} y1={H / 2 - 120} y2={H / 2 + 108} stroke="rgb(41 50 68 / .1)" strokeDasharray="2 5" />
      </motion.g>}
      {lens === 'time' && !unfolded && <motion.g key="axes" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        <line x1={64} x2={W - 12} y1={H - 34} y2={H - 34} stroke="rgb(41 50 68 / .14)" />
        <line x1={58} x2={58} y1={20} y2={H - 34} stroke="rgb(41 50 68 / .1)" strokeDasharray="2 5" />
      </motion.g>}</AnimatePresence>
      {selSpot && threads.map(id => { const g = owned.find(x => x.id === id); if (!g) return null; const p = spotOf(g); const mx = (selSpot.x + p.x) / 2, my = Math.min(selSpot.y, p.y) - 40;
        return <motion.path key={sel + id} d={`M${selSpot.x},${selSpot.y} Q${mx},${my} ${p.x},${p.y}`} fill="none" stroke="#91D5DD" strokeWidth={1.4} strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ duration: .6, ease: [.3, .7, .2, 1] }} />; })}
    </svg>
    {owned.map((g, i) => { const p = spotOf(g), s = size(g);
      return <motion.button key={g.id} type="button" className="lv-dot" aria-label={g.name} aria-pressed={sel === g.id} data-thread={threads.includes(g.id) || undefined}
        style={{ width: s, height: s * 1.2, marginLeft: -s / 2, marginTop: -s * .6, zIndex: sel === g.id ? 20 : threads.includes(g.id) ? 10 : 1 }}
        initial={false} animate={{ x: p.x, y: p.y, scale: p.s, opacity: p.o }} transition={spring(i)}
        onClick={() => { setFamily(null); setSel(s0 => (s0 === g.id ? null : g.id)); }}>
        <Weighted g={g} />
      </motion.button>; })}
    <AnimatePresence>
      {lens === 'color' && !unfolded && !sel && families.slice(0, dense ? 9 : 7).map((f, i) => {
        // label on the rim at the family's angle; neutrals (near the centre) are named to the left of their column
        const pts = f.ids.filter(id => !hidden.current.has(id)).map(id => layout.get(id)!).filter(Boolean), mx = pts.reduce((s, p) => s + p.x, 0) / pts.length, my = pts.reduce((s, p) => s + p.y, 0) / pts.length;
        const cx = W / 2, cy = H / 2 - 6, dx = mx - cx, dy = my - cy, d = Math.hypot(dx, dy), rim = Math.min(W, H) / 2 - 4;
        const spine = d < 80, rr = Math.min(rim, W / 2 - 40), at = spine ? { x: cx + 88, y: my } : { x: cx + dx / d * rr, y: cy + dy / d * rr };
        return <motion.button key={'f' + f.name} type="button" className="lv-fam" data-spine={spine || undefined} style={{ left: Math.max(46, Math.min(W - 46, at.x)), top: Math.max(10, Math.min(H - 16, at.y)) }} initial={{ opacity: 0, scale: .6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: .6 }} transition={{ type: 'spring', stiffness: 300, damping: 18, delay: .2 + i * .05 }}
          onClick={() => setFamily(f.name)}><i style={{ background: f.hex }} />{f.name}<small>{f.ids.length}</small></motion.button>; })}
      {lens === 'make' && !unfolded && CATS.filter(c => owned.some(g => g.category === c)).map((c, ci, cols) => <motion.button key={'c' + c} type="button" className="lv-axis lv-axis-btn" style={{ left: 12 + (W - 24) / cols.length * (ci + .5), top: H - 26 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={() => { setSel(null); setFamily(c); }} aria-label={c + ' 모두 보기'}>{c}<small>{owned.filter(g => g.category === c).length}</small></motion.button>)}
      {lens === 'time' && !unfolded && [<motion.span key="t1" className="lv-axis" style={{ left: W - 30, top: H - 22 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>최근</motion.span>,
        <motion.span key="t2" className="lv-axis" style={{ left: 110, top: H - 22 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>12주 전</motion.span>,
        <motion.button key="t3" type="button" className="lv-axis lv-axis-btn" style={{ left: 38, top: H - 26 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => { setSel(null); setFamily('unworn'); }}>안 입음<small>{owned.filter(g => !worn.get(g.id)?.length).length}</small></motion.button>,
        <motion.span key="t4" className="lv-axis lv-axis-v" style={{ left: 74, top: 24 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>많이 입음 ↑</motion.span>]}
    </AnimatePresence>
    {current && <WearRibbon dates={worn.get(current.id) ?? []} />}
  </div>
  </>;
}

/** A word set large and light that arrives letter by letter (springs), tinted by the thing it names. */
function KineticWord({ word, tone }: { word: string; tone?: string }) {
  const reduced = useReducedMotion();
  return <h1 className="lv-kword" data-long={word.length > 5 || undefined} aria-live="polite" style={{ ['--tone' as string]: tone ?? 'var(--ink)' }}>
    <AnimatePresence mode="popLayout" initial={false}><motion.span key={word} aria-label={word} initial="in" animate="on" exit="out">
      {[...word].map((ch, i) => <motion.span key={i} aria-hidden="true" variants={{ in: { y: reduced ? 0 : '0.9em', opacity: 0, rotate: reduced ? 0 : 6 }, on: { y: 0, opacity: 1, rotate: 0 }, out: { y: reduced ? 0 : '-0.5em', opacity: 0 } }}
        transition={reduced ? { duration: .15 } : { type: 'spring', stiffness: 260, damping: 20, delay: i * .035 }}>{ch === ' ' ? '\u00a0' : ch}</motion.span>)}
    </motion.span></AnimatePresence>
  </h1>;
}

/** The selected piece's last 84 days, one hairline per day, raised where it was worn. */
function WearRibbon({ dates }: { dates: string[] }) {
  const set = new Set(dates), days = Array.from({ length: 84 }, (_, i) => { const t = new Date(); t.setDate(t.getDate() - 83 + i); return t.toISOString().slice(0, 10); });
  return <motion.div className="lv-ribbon" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} aria-label={`최근 12주 중 ${days.filter(d => set.has(d)).length}일 입음`}>
    {days.map((d, i) => <motion.i key={d} data-on={set.has(d) || undefined} initial={{ scaleY: .2 }} animate={{ scaleY: 1 }} transition={{ delay: i * .004 }} />)}
  </motion.div>;
}
