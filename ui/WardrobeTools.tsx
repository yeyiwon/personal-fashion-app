import {useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent} from 'react';
import {Icon} from '../presentation';
import {softTiming,useSystemReducedMotion} from './livingMaterial';

const actions = [
  ['register', '새로운 옷 등록', 'plus'],
  ['direct', '직접 코디', 'closet'],
  ['wardrobe-analysis', '옷장 분석', 'grid'],
] as const;

// One playhead for the outline, labels and the fixed-strength background blur.
const pocketDuration = 400;
const expansion: Keyframe[] = [
  {offset:0, '--pocket-shape':'0', '--pocket-ink':'0', '--pocket-frost':'0', easing:softTiming},
  {offset:.42, '--pocket-ink':'0', easing:softTiming},
  {offset:.82, '--pocket-shape':'1'},
  {offset:1, '--pocket-shape':'1', '--pocket-ink':'1', '--pocket-frost':'1'},
];

const collapse: Keyframe[] = [
  {offset:0, '--pocket-shape':'1', '--pocket-ink':'1', '--pocket-frost':'1', easing:softTiming},
  {offset:.30, '--pocket-shape':'.97', '--pocket-ink':'0', easing:softTiming},
  {offset:1, '--pocket-shape':'0', '--pocket-ink':'0', '--pocket-frost':'0'},
];

export default function WardrobeTools({choose}: {choose:(key:string)=>void}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const group = useRef<HTMLDivElement>(null);
  const content=useRef<HTMLDivElement>(null);
  const menuId = useId();
  const reduced = useSystemReducedMotion();
  const motion = useRef<{animation:Animation; opening:boolean} | null>(null);
  const previousOpen = useRef(open);
  const openNow = useRef(open);
  const measureRoom = useRef<(()=>void)|null>(null);
  // Runs before the open animation below, so a pocket opened after scrolling starts from a fresh measurement.
  useLayoutEffect(()=>{openNow.current=open;if(open)measureRoom.current?.();},[open]);

  useLayoutEffect(()=>{
    const pocket=root.current,button=trigger.current,rows=content.current;
    if(!pocket||!button||!rows)return;
    const viewport=window.visualViewport;
    // Measure at most once per frame and only write changed values. Page scrolls only matter while the
    // pocket is open; measuring on every scroll forced a layout per event while browsing the closet.
    let frame=0,room='',height='';
    function measure(){
      frame=0;
      const top=pocket!.getBoundingClientRect().top;
      const bottom=viewport?viewport.offsetTop+viewport.height:innerHeight;
      const nextRoom=Math.max(button!.offsetHeight,bottom-top-8)+'px',nextHeight=rows!.offsetHeight+'px';
      if(nextRoom!==room){room=nextRoom;pocket!.style.setProperty('--pocket-room',room);}
      if(nextHeight!==height){height=nextHeight;pocket!.style.setProperty('--pocket-content',height);}
    }
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
    const scrolled=()=>{if(openNow.current)schedule();};
    const observer=new ResizeObserver(schedule);
    observer.observe(rows);observer.observe(button);measure();measureRoom.current=measure;
    window.addEventListener('scroll',scrolled,{capture:true,passive:true});window.addEventListener('resize',schedule);
    viewport?.addEventListener('resize',schedule);viewport?.addEventListener('scroll',scrolled);
    return ()=>{measureRoom.current=null;cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('scroll',scrolled,true);window.removeEventListener('resize',schedule);
      viewport?.removeEventListener('resize',schedule);viewport?.removeEventListener('scroll',scrolled);};
  },[]);
  useLayoutEffect(() => {
    const node = root.current;
    const changed = previousOpen.current !== open;
    previousOpen.current = open;
    if (!node) return;
    if (reduced || !window.CSS?.registerProperty) {
      motion.current?.animation.cancel();
      motion.current = null;
      delete node.dataset.moving;
      return;
    }
    if (!changed) return;
    let run = motion.current;
    if (!run) {
      const animation = node.animate(open ? expansion : collapse, {duration:pocketDuration, fill:'both'});
      run = {animation, opening:open};
      motion.current = run;
    } else {
      run.animation.updatePlaybackRate(run.opening === open ? 1 : -1);
      run.animation.play();
    }
    node.dataset.moving = '';
    const {animation} = run;
    animation.onfinish = () => {
      if (motion.current !== run || animation.playState !== 'finished') return;
      delete node.dataset.moving;
      motion.current = null;
      animation.cancel(); // The settled CSS state matches this endpoint.
    };
  }, [open, reduced]);
  useLayoutEffect(() => () => { motion.current?.animation.cancel(); }, []);

  function close() {
    setOpen(false);
    trigger.current?.focus({preventScroll:true});
  }
  useEffect(() => {
    if (!open) return;
    function dismiss(event:PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event:globalThis.KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); close(); }
    }
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  function navigate(event:KeyboardEvent) {
    if (!open || !['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return;
    const buttons = Array.from(group.current?.querySelectorAll('button') ?? []);
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const end = buttons.length - 1;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? end
      : event.key === 'ArrowDown' ? (index + 1) % buttons.length : index <= 0 ? end : index - 1;
    event.preventDefault();
    buttons[next]?.focus({preventScroll:true});
  }
  return <div className="wardrobe-pocket" ref={root} data-open={open} onKeyDown={navigate}
    onBlur={e => {if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);}}>
    <div className="pocket-backdrop" aria-hidden="true" onPointerDown={e => {e.preventDefault(); close();}}/>
    <div className="pocket-surface">
      <button ref={trigger} className="pocket-toggle" type="button" aria-expanded={open}
        aria-controls={menuId} aria-label={open ? '옷장 도구 닫기' : '옷장 도구'} onClick={() => setOpen(v => !v)}>
        <Icon name="plus" size={21}/>
      </button>
      <div className="pocket-actions" id={menuId} role="group" aria-label="옷장 도구 선택"
        ref={group} inert={!open} aria-hidden={!open}>
        <div ref={content}>{actions.map(([key,label,icon]) => <button type="button" key={key}
          onClick={() => {close(); choose(key);}}><Icon name={icon} size={19}/><span>{label}</span></button>)}</div>
      </div>
    </div>
  </div>;
}
