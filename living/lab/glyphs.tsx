// Original glyphs for the design lab. Three hands, one vocabulary (pin · add · swap · undo · close):
//   round  — soft, thick strokes for glass (A)
//   thread — hairline with a hook, like hangers and price-tag strings (B)
//   block  — solid geometric marks, printed-matter feel (C)
type Name = 'pin' | 'add' | 'remove' | 'swap' | 'undo' | 'close';
export function Glyph({ name, variant = 'round', filled }: { name: Name; variant?: 'round' | 'thread' | 'block'; filled?: boolean }) {
  const sw = variant === 'thread' ? 1.2 : variant === 'block' ? 2.6 : 2.1;
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: sw, strokeLinecap: variant === 'block' ? 'square' : 'round', strokeLinejoin: 'round' } as const;
  const body = (() => {
    if (variant === 'block') switch (name) {
      case 'pin': return <><rect x="7" y="3" width="10" height="10" {...p} fill={filled ? 'currentColor' : 'none'} /><path d="M12 13v8" {...p} /></>;
      case 'add': return <path d="M12 4v16M4 12h16" {...p} />;
      case 'remove': return <path d="M4 12h16" {...p} />;
      case 'swap': return <><path d="M4 8h13l-4-4M20 16H7l4 4" {...p} /></>;
      case 'undo': return <><path d="M8 5 4 9l4 4" {...p} /><path d="M4 9h10a6 6 0 0 1 0 12h-3" {...p} /></>;
      case 'close': return <path d="m5 5 14 14M19 5 5 19" {...p} />;
    }
    if (variant === 'thread') switch (name) {
      case 'pin': return <><path d="M12 2.5a2 2 0 1 1-1.9 2.6" {...p} /><path d="M12 6.5 4.5 13h15z" {...p} fill={filled ? 'currentColor' : 'none'} /><path d="M12 13v8" {...p} /></>;
      case 'add': return <><circle cx="12" cy="12" r="8.5" {...p} /><path d="M12 8v8M8 12h8" {...p} /></>;
      case 'remove': return <><circle cx="12" cy="12" r="8.5" {...p} /><path d="M8 12h8" {...p} /></>;
      case 'swap': return <><path d="M5 9a7 7 0 0 1 12.5-3.2M19 15a7 7 0 0 1-12.5 3.2" {...p} /><path d="M18 2.5v3.6h-3.6M6 21.5v-3.6h3.6" {...p} /></>;
      case 'undo': return <path d="M9 7 5 11l4 4M5 11h9.5a4.5 4.5 0 0 1 0 9H12" {...p} />;
      case 'close': return <path d="m7 7 10 10M17 7 7 17" {...p} />;
    }
    switch (name) {
      case 'pin': return <><circle cx="12" cy="9" r="4.6" {...p} fill={filled ? 'currentColor' : 'none'} /><path d="M12 13.6V21" {...p} /></>;
      case 'add': return <path d="M12 5.5v13M5.5 12h13" {...p} />;
      case 'remove': return <path d="M5.5 12h13" {...p} />;
      case 'swap': return <><path d="M7 7.5h10.5M14.5 4.5l3 3-3 3" {...p} /><path d="M17 16.5H6.5M9.5 13.5l-3 3 3 3" {...p} /></>;
      case 'undo': return <path d="M9.5 6 5.5 10l4 4M6 10h8a4.5 4.5 0 0 1 0 9h-2" {...p} />;
      case 'close': return <path d="m7 7 10 10M17 7 7 17" {...p} />;
    }
  })();
  return <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" className="lab-glyph">{body}</svg>;
}
