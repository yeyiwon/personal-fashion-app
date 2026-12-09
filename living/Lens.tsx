// Optical selection: a small glass lens that travels to the chosen option, stretching between options of
// different width and squashing a little as it lands. The option under the lens is read through it (ink, slight
// magnification); the others stay quiet. Used where the choice is a place to look, not an action.
import { haptic } from '../ui/haptics';
import { LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { useId, type ReactNode } from 'react';

export type LensItem = { key: string; label: ReactNode; aria?: string };
export default function Lens({ items, value, onChange, label, scroll = false, size = 'm' }: {
  items: LensItem[]; value: string; onChange: (k: string) => void; label: string; scroll?: boolean; size?: 's' | 'm';
}) {
  const id = useId(), reduced = useReducedMotion();
  return <LayoutGroup id={id}>
    <nav className="lv-lensbar" data-scroll={scroll || undefined} data-size={size} aria-label={label}>
      {items.map(it => { const on = it.key === value;
        return <button key={it.key} type="button" aria-pressed={on} aria-label={it.aria} onClick={() => { if (!on) haptic('selection'); onChange(it.key); }}
          ref={el => { if (on && el && scroll) el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }}>
          {on && <motion.span key={value} className="lv-lens-glass" layoutId="glass" aria-hidden="true"
            initial={reduced ? false : { scaleY: .78, scaleX: 1.08 }} animate={{ scaleY: 1, scaleX: 1 }}
            transition={reduced ? { duration: 0 } : { layout: { type: 'spring', stiffness: 360, damping: 26 }, scaleY: { type: 'spring', stiffness: 500, damping: 14 }, scaleX: { type: 'spring', stiffness: 500, damping: 14 } }} />}
          <span className="lv-lens-text">{it.label}</span>
        </button>; })}
    </nav>
  </LayoutGroup>;
}
