// Design direction lab: the same wardrobe, the same actions, three different designs. Not linked from the app;
// opened at #/living/lab/fluid | gallery | editorial. Nothing here replaces the product screens until one is chosen.
import { lazy, Suspense, useEffect, useState } from 'react';
import '../living.css';
import './lab.css';

const Fluid = lazy(() => import('./Fluid'));
const Gallery = lazy(() => import('./Gallery'));
const Editorial = lazy(() => import('./Editorial'));
const DESIGNS = [['fluid', 'A', Fluid], ['gallery', 'B', Gallery], ['editorial', 'C', Editorial]] as const;
type Key = (typeof DESIGNS)[number][0];
const read = (): Key => { const k = location.hash.split('/')[3]?.split('?')[0]; return (DESIGNS.find(d => d[0] === k)?.[0] ?? 'fluid') as Key; };

export default function Lab() {
  const [d, setD] = useState<Key>(read);
  useEffect(() => { const f = () => setD(read()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const View = DESIGNS.find(x => x[0] === d)![2];
  return <div className="lab-root" data-design={d}>
    <nav className="lab-switch" aria-label="디자인 비교">
      {DESIGNS.map(([k, n]) => <a key={k} href={`#/living/lab/${k}${location.search}`} aria-current={k === d || undefined}>{n}</a>)}
    </nav>
    <Suspense fallback={null}><View key={d} /></Suspense>
  </div>;
}
