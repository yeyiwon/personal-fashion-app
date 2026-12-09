// Living Atelier preview shell: #/living/closet · canvas · archive · me. Real data, real saves; the production
// screens stay as they are until this direction is approved.
import { lazy, Suspense, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useScopedState } from '../studio';
import './living.css';
import Closet from './Closet';
const Canvas = lazy(() => import('./Canvas'));
const Archive = lazy(() => import('./Archive'));
const Me = lazy(() => import('./Me'));

const SCREENS = [['closet', '옷장'], ['canvas', '코디'], ['archive', '기록'], ['me', '나']] as const;
type Screen = (typeof SCREENS)[number][0];
const read = (): Screen => { const s = location.hash.replace(/^#\/?living\/?/, '').split('?')[0] as Screen; return SCREENS.some(([k]) => k === s) ? s : 'closet'; };

export default function Living() {
  const [screen, setScreen] = useState<Screen>(read);
  const [look, setLook] = useScopedState<string[]>('living.look', []);
  useEffect(() => { const f = () => setScreen(read()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const go = (s: Screen) => { if (s !== screen) history.pushState(null, '', '#/living/' + s); setScreen(s); };
  const addToLook = (id: string) => setLook(l => (l.includes(id) ? l : [...l, id]));
  return <div className="lv-root" data-screen={screen}>
    <main className="lv-main">
      {screen === 'closet' && <Closet addToLook={addToLook} look={look} />}
      <Suspense fallback={null}>
        {screen === 'canvas' && <Canvas look={look} setLook={setLook} />}
        {screen === 'archive' && <Archive />}
        {screen === 'me' && <Me />}
      </Suspense>
    </main>
    <nav className="lv-index" aria-label="작업실">
      {SCREENS.map(([k, label]) => <button key={k} type="button" aria-current={k === screen ? 'page' : undefined} onClick={() => go(k)}>
        <span>{label}</span>{k === 'canvas' && look.length > 0 && <sup aria-label={look.length + '벌 담김'}>{look.length}</sup>}
        {k === screen && <motion.i layoutId="lv-index-mark" transition={{ type: 'spring', stiffness: 420, damping: 36 }} aria-hidden="true" />}
      </button>)}
    </nav>
  </div>;
}
