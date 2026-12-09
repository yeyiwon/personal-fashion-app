// Living Atelier preview shell: #/living/closet · canvas · archive · me. Real data, real saves; the production
// screens stay as they are until this direction is approved.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { PiArrowLeftLight, PiCalendarBlankLight, PiCoatHangerLight, PiSparkleLight, PiSquaresFourLight } from 'react-icons/pi';
import { useScopedState } from '../studio';
import MorphBar, { type Segment } from '../ui/MorphBar';
import { SPRINGS } from '../core/interaction/physics';
import { DockCtx, layTools, type DockTools } from './dock';
import './living.css';
import Closet from './Closet';
const Canvas = lazy(() => import('./Canvas'));
const Archive = lazy(() => import('./Archive'));
const Me = lazy(() => import('./Me'));

const SCREENS = [['closet', '옷장', PiCoatHangerLight], ['canvas', '코디', PiSquaresFourLight], ['archive', '기록', PiCalendarBlankLight], ['me', '나', PiSparkleLight]] as const;
type Screen = (typeof SCREENS)[number][0];
const read = (): Screen => { const s = location.hash.replace(/^#\/?living\/?/, '').split('?')[0] as Screen; return SCREENS.some(([k]) => k === s) ? s : 'closet'; };
const C = 52, GAP = 6;

export default function Living() {
  const [screen, setScreen] = useState<Screen>(read);
  const [look, setLook] = useScopedState<string[]>('living.look', []);
  const tools = useRef<DockTools | null>(null);
  const [sig, setSig] = useState<string | null>(null);
  const [open, setOpen] = useState(false); // dock shown over a screen's tools
  const owner = useRef<object | null>(null);
  const reg = useMemo(() => ({ ref: tools, owner, bump: (s: string | null) => { setSig(s); if (!s) setOpen(false); } }), []);
  useEffect(() => { const f = () => setScreen(read()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const go = (s: Screen) => { setOpen(false); if (s !== screen) { history.pushState(null, '', '#/living/' + s); setScreen(s); } };
  const addToLook = (id: string) => setLook(l => (l.includes(id) ? l : [...l, id]));
  const docked = !sig || open;

  const segments = (W: number): Segment[] => {
    const activeW = 104;
    if (docked) {
      const total = activeW + C * 3 + GAP * 3; let x = (W - total) / 2;
      const segs: Segment[] = SCREENS.map(([k, label, Icon]) => {
        const w = k === screen ? activeW : C; const s: Segment = { key: 'tab-' + k, layer: 'light', x, w, as: 'button', label: label + (k === 'canvas' && look.length ? ` (${look.length}벌 담김)` : ''), onClick: () => go(k),
          content: <span className="lv-tab" data-active={k === screen || undefined}><Icon aria-hidden="true" />{k === screen && <span>{label}</span>}{k === 'canvas' && look.length > 0 && <sup>{look.length}</sup>}</span> };
        x += w + GAP; return s;
      });
      const a = segs.find(s => s.key === 'tab-' + screen)!;
      return [...segs, { key: 'lens', layer: 'ink', x: a.x, w: a.w, content: null }];
    }
    // Tools: every place draws into the back circle; the lens shrinks into it and is gone.
    const t = tools.current!;
    const back: Segment[] = SCREENS.map(([k]) => ({ key: 'tab-' + k, layer: 'light', x: 0, w: C, weight: k === screen ? 1 : .001, content: null }));
    const backBtn: Segment = { key: 'back', layer: 'light', x: 0, w: C, as: 'button', label: t.back ? (t.backLabel ?? '닫기') : '이동', onClick: () => (t.back ? t.back() : setOpen(true)),
      content: t.back ? <PiArrowLeftLight aria-hidden="true" /> : <span className="lv-tab"><PiSquaresFourLight aria-hidden="true" /></span> };
    const laid = layTools(t.tools, W, C).map((s, i) => ({ ...s, delay: s.delay ?? 40 + i * 70, emergeFrom: s.emergeFrom ?? 'tab-' + screen, onClick: s.onClick && (() => tools.current?.tools.find(x => x.key === s.key)?.onClick?.()) }));
    return [...back.map(b => ({ ...b, content: null })), backBtn, { key: 'lens', layer: 'ink', x: 0, w: C, weight: .001, content: null }, ...laid];
  };

  return <DockCtx.Provider value={reg}>
    <div className="lv-root" data-screen={screen}>
      <div className="lv-air" aria-hidden="true" />
      <main className="lv-main">
        {screen === 'closet' && <Closet addToLook={addToLook} look={look} />}
        <Suspense fallback={null}>
          {screen === 'canvas' && <Canvas look={look} setLook={setLook} />}
          {screen === 'archive' && <Archive />}
          {screen === 'me' && <Me addToLook={addToLook} />}
        </Suspense>
      </main>
      <nav className="lv-dock" aria-label={docked ? '작업실' : '도구'} data-tools={!docked || undefined}>
        <MorphBar label={docked ? '작업실 이동' : '도구'} k={20} spring={SPRINGS.bloom} segments={segments} />
      </nav>
    </div>
  </DockCtx.Provider>;
}
