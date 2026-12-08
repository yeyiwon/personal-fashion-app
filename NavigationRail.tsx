import { haptic as tactile } from './ui/haptics';
import {MorphingSelection} from './ui/MorphingSegmentedControl';
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { Icon } from './presentation';
import { BelloSymbol } from './ui/BelloSymbol';
import {lensSpring,useSystemReducedMotion} from './ui/livingMaterial';
import { useHomeDesign } from './design/runtime';
import {fashionColor} from './fashionColors';
import type {Garment} from './domain';
import { navItems } from './routes';

const icons = {shirt:'closet',home:'ai',calendar:'calendar'} as const;

export default function NavigationRail({ active, follow, homeColors, homePieces=[], openColor, hidden=false, hrefFor }: {
  active: string;
  hrefFor?: (page:string)=>string;
  hidden?:boolean;
  homeColors?:string[];
  homePieces?:Pick<Garment,'id'|'color'|'name'>[];
  openColor?:(id:string)=>void;
  follow: (e: MouseEvent<HTMLAnchorElement>, to: string) => void;
}) {
  const paletteLink = useRef<HTMLButtonElement>(null);
  const fan=useRef<HTMLDivElement>(null);
  const [open,setOpen]=useState(false);
  const colors=homePieces.filter((piece,i,all)=>piece.color && all.findIndex(p=>p.color===piece.color)===i);
  const available=homeColors!==undefined || (homePieces.length>1 && colors.length>0);
  useEffect(()=>{if(!available || hidden)setOpen(false);},[available,hidden]);
  useEffect(()=>{
    if(!open)return;
    const outside=(event:PointerEvent)=>{if(!fan.current?.contains(event.target as Node))setOpen(false);};
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){setOpen(false);paletteLink.current?.focus();}};
    document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',escape);
    return ()=>{document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape);};
  },[open]);
  const rail=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const bar=rail.current,root=bar?.closest<HTMLElement>('#root');
    if(!bar||!root)return;
    const measure=()=>root.style.setProperty('--measured-dock-height',bar.offsetHeight+'px');
    const observer=new ResizeObserver(measure);
    observer.observe(bar);measure();
    return ()=>{observer.disconnect();root.style.removeProperty('--measured-dock-height');};
  },[]);

  const wasHidden = useRef(hidden);
  useEffect(() => {
    const returningFromSheet = wasHidden.current && !hidden;
    wasHidden.current = hidden;
    if (returningFromSheet) {
      // Wait for the dialog to release its focus trap and the application root.
      queueMicrotask(() => paletteLink.current?.focus({preventScroll: true}));
    }
  }, [hidden]);
  const design = useHomeDesign();
  const reduced = useSystemReducedMotion();
  const spring=reduced?{duration:0}:lensSpring;
  return <LayoutGroup><div ref={rail} className="bottom-navigation" hidden={hidden} data-color-tool={available||undefined}>
    <nav className="dock studio-dock adaptive-dock" aria-label="주요 메뉴" data-rail={design.railForm ?? 'oval'}>
      <MorphingSelection value={active} dock/>
      {navItems.map(([page, label, icon]) => {
        const selected = page === active;
        const glyph = icons[icon as keyof typeof icons];
        return <motion.a key={page} href={hrefFor?.(page)??('#/' + page)} data-tab={page} data-segment={page}
          aria-label={label} aria-current={selected ? 'page' : undefined} onClick={e=>{if(!selected)tactile('selection');follow(e,page);}}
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
    <motion.div ref={fan} className="dock-palette-slot home-fan" inert={!available} initial={false}
      animate={{width:available?54:0,marginLeft:available?8:0,opacity:available?1:0}} transition={spring}>
      {homeColors ? <a className="dock-color-tool" href={hrefFor?.('palette')??'#/palette'} aria-label="컬러 스타일링 열기" onClick={e=>follow(e,'palette')}>
        <svg width="48" height="48" viewBox="0 0 64 64" aria-hidden="true">{homeColors.slice(0,3).map((hex,i)=><rect key={i} x={13+i*11} y={9+i*3} width="17" height="43" rx="7" fill={hex} transform="rotate(-24 32 32)"/>)}</svg>
      </a> : <motion.button ref={paletteLink} className="dock-color-tool" aria-label="코디 색상 펼치기" aria-expanded={open}
        onClick={()=>setOpen(value=>!value)} whileTap={reduced?undefined:{scale:.95}} transition={spring}>
        <svg aria-hidden="true" width="46" height="46" viewBox="0 0 64 64">
          {colors.slice(0,3).map((piece,i)=><rect key={piece.id} x={15+i*10} y={11+i*2} width="16" height="39" rx="5"
            transform={`rotate(${-23+i*4} 32 32)`} fill={piece.color} stroke="currentColor" strokeOpacity=".14"/>)}
        </svg>
      </motion.button>}
      <AnimatePresence>{open && available && !hidden &&
        <motion.div className="home-color-fan" role="group" aria-label="현재 코디의 색상" initial={{opacity:0,scale:reduced?1:.9}}
          animate={{opacity:1,scale:1}} exit={{opacity:0,scale:reduced?1:.94}} transition={spring}>
          {colors.map((piece,i)=><motion.button key={piece.color} type="button" aria-label={piece.name+' 색상으로 컬러 스타일링'}
            initial={{x:reduced?0:(colors.length-i-1)*18}} animate={{x:0}} transition={spring}
            onClick={()=>{setOpen(false);openColor?.(piece.id);}}>
            <i aria-hidden="true" style={{backgroundColor:piece.color}}/><span>{fashionColor(piece.color).name}</span>
          </motion.button>)}
        </motion.div>}</AnimatePresence>
    </motion.div>
    </div></LayoutGroup>;
}
