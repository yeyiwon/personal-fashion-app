// Living Atelier preview shell: #/living/closet · canvas · archive · me. Real data, real saves; the production
// screens stay as they are until this direction is approved.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { PiArrowLeftLight, PiCalendarBlankLight, PiCoatHangerLight, PiHouseLight, PiSparkleLight, PiSquaresFourLight } from 'react-icons/pi';
import { useScopedState } from '../studio';
import MorphBar, { type Segment } from '../ui/MorphBar';
import { SPRINGS } from '../core/interaction/physics';
import { fly } from '../core/interaction/dom';
import { haptic } from '../ui/haptics';
import { DockCtx, layTools, type DockTools } from './dock';
import './living.css';
import './room.css';
import './home.css';
import Closet from './Closet';
const Canvas = lazy(() => import('./Canvas'));
const Archive = lazy(() => import('./Archive'));
const Me = lazy(() => import('./Me'));
const Home = lazy(() => import('./Home'));
const Travel = lazy(() => import('./Travel'));
const Wish = lazy(() => import('./Wish'));
const Looks = lazy(() => import('./Looks'));

const SCREENS = [['home', '홈', PiHouseLight], ['closet', '옷장', PiCoatHangerLight], ['canvas', '코디', PiSquaresFourLight], ['archive', '기록', PiCalendarBlankLight], ['me', '나', PiSparkleLight]] as const;
type Place = (typeof SCREENS)[number][0];
type Screen = Place | 'travel' | 'wish' | 'looks';
const read = (): Screen => { const s = location.hash.replace(/^#\/?living\/?/, '').split('?')[0] as Screen; return SCREENS.some(([k]) => k === s) || s === 'travel' || s === 'wish' || s === 'looks' ? s : 'home'; };
const C = 48;

export default function Living() {
  const [screen, setScreen] = useState<Screen>(read);
  const [look, setLook] = useScopedState<string[]>('living.look', []);
  const tools = useRef<DockTools | null>(null);
  const [sig, setSig] = useState<string | null>(null);
  const [open, setOpen] = useState(false); // dock shown over a screen's tools
  const owner = useRef<object | null>(null);
  const reg = useMemo(() => ({ ref: tools, owner, bump: (s: string | null) => { setSig(prev => { if (!!prev !== !!s) haptic('lightImpact'); return s; }); if (!s) setOpen(false); } }), []); // split / merge of the dock is felt
  useEffect(() => { const f = () => setScreen(read()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const go = (s: Screen) => { setOpen(false); if (s !== screen) { history.pushState(null, '', '#/living/' + s); setScreen(s); } };
  // Continuity: the garment itself travels into the 코디 place (or into the dock when it shows tools).
  const addToLook = (id: string) => {
    const from = document.querySelector(`[data-gid="${CSS.escape(id)}"] .lv-w, [data-gid="${CSS.escape(id)}"]`);
    const to = document.querySelector('.lv-dock button[aria-label^="코디"]') ?? document.querySelector('.lv-dock');
    fly(from, to, { lift: 40, ms: 620 }); haptic('commit');
    setLook(l => (l.includes(id) ? l : [...l, id]));
  };
  const docked = !sig || open;
  // Scrolling down, the dock draws in to just where you are; scrolling up, it opens again.
  const [compact, setCompact] = useState(false);
  // Light follows the finger: every glass surface reads --lx/--ly for its specular and iridescent rim.
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const move = (e: PointerEvent) => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const r = document.querySelector<HTMLElement>('.lv-root'); r?.style.setProperty('--lx', (e.clientX / innerWidth * 2 - 1).toFixed(3)); r?.style.setProperty('--ly', (e.clientY / innerHeight * 2 - 1).toFixed(3)); }); };
    addEventListener('pointermove', move, { passive: true }); addEventListener('pointerdown', move, { passive: true });
    return () => { cancelAnimationFrame(raf); removeEventListener('pointermove', move); removeEventListener('pointerdown', move); };
  }, []);
  const main = useRef<HTMLElement>(null), glass = useRef<HTMLDivElement>(null), shadow = useRef<SVGPathElement>(null);
  useEffect(() => { const el = main.current; if (!el) return; let last = el.scrollTop;
    const f = () => { const y = el.scrollTop, dy = y - last; last = y; if (y < 24) setCompact(false); else if (dy > 6) setCompact(true); else if (dy < -6) setCompact(false); };
    el.addEventListener('scroll', f, { passive: true }); return () => el.removeEventListener('scroll', f); }, []);
  useEffect(() => { setCompact(false); main.current?.scrollTo({ top: 0 }); }, [screen]);

  const segments = (W: number): Segment[] => {
    const activeW = 96;
    const place: Place = screen === 'travel' || screen === 'wish' || screen === 'looks' ? 'home' : screen;
    if (docked && compact) {
      const x = (W - activeW) / 2;
      return [{ key: 'bar', layer: 'light', x, w: activeW, content: null }, ...SCREENS.map(([k, label, Icon]) => ({ key: 'tab-' + k, layer: 'ghost' as const, x: k === place ? x : x + activeW / 2 - C / 2, w: k === place ? activeW : C, weight: k === place ? 1 : .001, as: 'button' as const, label, onClick: () => (k === place ? setCompact(false) : go(k)),
        content: k === place ? <span className="lv-tab lv-tab-v" data-active=""><Icon aria-hidden="true" /><span>{label}</span></span> : null }))];
    }
    if (docked) {
      // iOS / macOS tab bar: one glass capsule, equal cells (icon over label), a glass thumb on the current one.
      const cell = Math.min(72, (W - 8) / SCREENS.length), total = cell * SCREENS.length; let x = (W - total) / 2;
      const x0 = x;
      const segs: Segment[] = SCREENS.map(([k, label, Icon]) => {
        const s: Segment = { key: 'tab-' + k, layer: 'ghost', x, w: cell, as: 'button', label: label + (k === 'canvas' && look.length ? ` (${look.length}벌 담김)` : ''), onClick: () => go(k),
          content: <span className="lv-tab lv-tab-v" data-active={k === place || undefined}><Icon aria-hidden="true" /><span>{label}</span>{k === 'canvas' && look.length > 0 && <sup>{look.length}</sup>}</span> };
        x += cell; return s;
      });
      const a = segs.find(s => s.key === 'tab-' + place)!;
      return [{ key: 'bar', layer: 'light', x: x0 - 4, w: total + 8, content: null }, ...segs, { key: 'lens', layer: 'lens', x: a.x + 4, w: a.w - 8, content: null }];
    }
    // Tools: every place draws into the back circle; the lens shrinks into it and is gone.
    const t = tools.current!;
    const back: Segment[] = SCREENS.map(([k]) => ({ key: 'tab-' + k, layer: 'light', x: 0, w: C, weight: k === place ? 1 : .001, content: null }));
    const backBtn: Segment = { key: 'back', layer: 'light', x: 0, w: C, as: 'button', label: t.back ? (t.backLabel ?? '닫기') : '이동', onClick: () => (t.back ? t.back() : setOpen(true)),
      content: t.back ? <PiArrowLeftLight aria-hidden="true" /> : <span className="lv-tab"><PiSquaresFourLight aria-hidden="true" /></span> };
    const laid = layTools(t.tools, W, C).map((s, i) => ({ ...s, delay: s.delay ?? 40 + i * 70, emergeFrom: s.emergeFrom ?? 'tab-' + place, onClick: s.onClick && (() => tools.current?.tools.find(x => x.key === s.key)?.onClick?.()) }));
    return [{ key: 'bar', layer: 'light', x: 0, w: C, weight: .001, content: null }, ...back.map(b => ({ ...b, content: null })), backBtn, { key: 'lens', layer: 'lens', x: 0, w: C, weight: .001, content: null }, ...laid];
  };

  return <DockCtx.Provider value={reg}>
    <div className="lv-root" data-screen={screen}>
      <div className="lv-air" aria-hidden="true" />
      <main className="lv-main" ref={main}>
        {screen === 'closet' && <Closet addToLook={addToLook} look={look} />}
        <Suspense fallback={null}>
          {screen === 'canvas' && <Canvas look={look} setLook={setLook} />}
          {screen === 'archive' && <Archive />}
          {screen === 'me' && <Me addToLook={addToLook} />}
          {screen === 'home' && <Home go={go} look={look} setLook={setLook} />}
          {screen === 'looks' && <Looks go={go} setLook={setLook} />}
          {screen === 'travel' && <Travel home={() => go('home')} />}
          {screen === 'wish' && <Wish home={() => go('home')} addToLook={addToLook} />}
        </Suspense>
      </main>
      <nav className="lv-dock" aria-label={docked ? '작업실' : '도구'} data-tools={!docked || undefined} data-compact={(docked && compact) || undefined}>
        <svg className="lv-dock-under" aria-hidden="true" width="100%" height="72"><defs>
          <linearGradient id="lv-rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".98" /><stop offset=".45" stopColor="#fff" stopOpacity=".25" /><stop offset="1" stopColor="#293244" stopOpacity=".16" /></linearGradient>
          <linearGradient id="lv-lensfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".95" /><stop offset="1" stopColor="#EEF3F8" stopOpacity=".78" /></linearGradient>
        </defs><path ref={shadow} /></svg>
        <div className="lv-dock-glass" ref={glass} aria-hidden="true" />
        <MorphBar onPaint={d => { if (glass.current) glass.current.style.clipPath = d ? `path('${d}')` : 'none'; shadow.current?.setAttribute('d', d); }} label={docked ? '작업실 이동' : '도구'} k={20} spring={SPRINGS.bloom} segments={segments} />
      </nav>
    </div>
  </DockCtx.Provider>;
}
