// Living Atelier · what does not hang is not hung. Bags stand on a glass shelf, shoes on stepped risers,
// small things lie in a dark tray. Each is a real place in the room with light and contact shadows, and every piece
// opens the same in-place Focus as the rail (shared layoutId), then goes back where it was.
import { motion } from 'motion/react';
import type { StudioGarment } from '../studio';
import { Weighted } from './Weighted';

type P = { items: StudioGarment[]; open: (id: string) => void; focusId: string | null; inLook: string[]; compact?: boolean };
const photo = (g: StudioGarment, focusId: string | null) =>
  focusId !== g.id ? <motion.span className="lv-photo" layoutId={'lv-g-' + g.id} transition={{ type: 'spring', stiffness: 300, damping: 32 }}><Weighted g={g} /></motion.span> : <span className="lv-photo" />;

/** Bags: one long glass shelf, scrolls sideways; pieces stand on it with a reflection. */
export function Shelf({ items, open, focusId, inLook, compact }: P) {
  return <div className="lv-shelf" data-compact={compact || undefined} role="list" aria-label="가방 선반">
    <div className="lv-shelf-row">{items.map(g => <button key={g.id} type="button" role="listitem" className="lv-shelf-item" data-gid={g.id} data-in-look={inLook.includes(g.id) || undefined} aria-label={g.name} onClick={() => open(g.id)}>
      {photo(g, focusId)}<i className="lv-reflect" aria-hidden="true" />
    </button>)}</div>
    <i className="lv-shelf-plank" aria-hidden="true" />
  </div>;
}

/** Shoes: two stepped risers, the back row higher and smaller (depth without a 3D engine). */
export function ShoeRisers({ items, open, focusId, inLook }: P) {
  const rows = [items.filter((_, i) => i % 2 === 1), items.filter((_, i) => i % 2 === 0)];
  return <div className="lv-risers" role="list" aria-label="신발">
    {rows.map((row, r) => <div key={r} className="lv-riser" data-row={r}>
      <div className="lv-riser-row">{row.map(g => <button key={g.id} type="button" role="listitem" className="lv-shoe" data-gid={g.id} data-in-look={inLook.includes(g.id) || undefined} aria-label={g.name} onClick={() => open(g.id)}>{photo(g, focusId)}</button>)}</div>
      <i className="lv-riser-step" aria-hidden="true" />
    </div>)}
  </div>;
}

/** Accessories: a dark velvet tray with compartments — the one place the room goes black. */
export function Tray({ items, open, focusId, inLook }: P) {
  return <div className="lv-tray" role="list" aria-label="액세서리 트레이">
    {items.map(g => <button key={g.id} type="button" role="listitem" className="lv-tray-cell" data-gid={g.id} data-in-look={inLook.includes(g.id) || undefined} aria-label={g.name} onClick={() => open(g.id)}>
      {photo(g, focusId)}<span>{g.name}</span>
    </button>)}
  </div>;
}
