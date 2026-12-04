import {MorphingSelection} from './ui/MorphingSegmentedControl';
import { useEffect, useRef, type MouseEvent } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { Icon } from './presentation';
import { BelloSymbol } from './ui/BelloSymbol';
import {lensSpring,useSystemReducedMotion} from './ui/livingMaterial';
import { useHomeDesign } from './design/runtime';
import { navItems } from './routes';

const icons = {shirt:'closet',home:'ai',calendar:'calendar'} as const;

export default function NavigationRail({ active, follow, homeColors, hidden=false, hrefFor }: {
  active: string;
  hrefFor?: (page:string)=>string;
  hidden?:boolean;
  homeColors?:string[];
  follow: (e: MouseEvent<HTMLAnchorElement>, to: string) => void;
}) {
  const paletteLink = useRef<HTMLAnchorElement>(null);
  const wasHidden = useRef(hidden);
  useEffect(() => {
    const returningFromSheet = wasHidden.current && !hidden;
    wasHidden.current = hidden;
    if (returningFromSheet) {
      // Wait for the dialog to release its focus trap and the application root.
      queueMicrotask(() => paletteLink.current?.focus({preventScroll: true}));
    }
  }, [hidden]);
  const outfitColors=[...new Set(homeColors?.filter(Boolean))];
  const design = useHomeDesign();
  const reduced = useSystemReducedMotion();
  const spring=reduced?{duration:0}:lensSpring;
  return <LayoutGroup><div className="bottom-navigation" hidden={hidden} data-color-tool={homeColors!==undefined||undefined}>
    <nav className="dock studio-dock adaptive-dock" aria-label="주요 메뉴" data-rail={design.railForm ?? 'oval'}>
      <MorphingSelection value={active} dock/>
      {navItems.map(([page, label, icon]) => {
        const selected = page === active;
        const glyph = icons[icon as keyof typeof icons];
        return <motion.a key={page} href={hrefFor?.(page)??('#/' + page)} data-tab={page} data-segment={page}
          aria-label={label} aria-current={selected ? 'page' : undefined} onClick={e=>follow(e,page)}
          initial={false} style={reduced?{flexGrow:selected?1.52:1}:undefined} animate={reduced?undefined:{flexGrow:selected?1.52:1}}
          transition={spring} whileTap={reduced ? undefined : {scale:.974}}>

          {page==='home'?<BelloSymbol/>:<Icon name={glyph} size={24}/>}
          {reduced ? (selected && <span className="dock-label"><span>{label}</span></span>) : <AnimatePresence initial={false}>
            {selected && <motion.span className="dock-label" initial={{width:0,opacity:0}}
              animate={{width:'auto',opacity:1}} exit={{width:0,opacity:0}}
              transition={{duration:reduced ? 0 : .18}}>
              <span>{label}</span>
            </motion.span>}
          </AnimatePresence>}
        </motion.a>;
      })}
    </nav>
    <motion.div className="dock-palette-slot" inert={homeColors===undefined} initial={false}
      animate={{width:homeColors===undefined?0:54,marginLeft:homeColors===undefined?0:8,opacity:homeColors===undefined?0:1}} transition={spring}>
      <motion.a ref={paletteLink} className="dock-color-tool" href={hrefFor?.('palette')??'#/palette'} aria-label="컬러 스타일링 열기" onClick={e=>follow(e,'palette')} whileTap={reduced?undefined:{scale:.95}} transition={spring}>
      <svg aria-hidden="true" width="48" height="48" viewBox="0 0 64 64" fill="none">
        <g transform="rotate(-24 32 32)">{['#bbb8b3','#969491','#777775'].map((neutral,i)=>
          <rect key={i} x={13+i*11} y={9+i*3} width="17" height="43" rx="7" fill={outfitColors[i]??neutral}/>)}</g>
      </svg>
    </motion.a></motion.div>
    </div></LayoutGroup>;
}
