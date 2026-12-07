import {useEffect,useRef,type CSSProperties} from 'react';
import {lightParallax} from './livingMaterial';
import PearlField from './PearlField';
import {useScopedState,useStudio} from '../studio';

export function AppAtmosphere() {
  const {selectedIds,stylingGarments}=useStudio();
  const [palette]=useScopedState('look.color','');
  const last=selectedIds.at(-1);
  const piece=stylingGarments.find(item=>item.id===last);
  const tone=piece?.color;
  // STEP 05 palette: a second light from the piece's own secondary colour, else from the piece chosen before it.
  const before=stylingGarments.find(item=>item.id===selectedIds.at(-2));
  const second=piece?.palette?.find(c=>c.role!=='primary'&&c.ratio>=.15)?.hex??(before?.color!==tone?before?.color:undefined);
  const field=useRef<HTMLDivElement>(null);
  const reflection=useRef<HTMLElement>(null);
  useEffect(()=>{
    const surface=field.current;
    if(!surface)return;
    let response:Animation|undefined;
    const still=matchMedia('(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (update: slow)');
    let frame=0,dx=0,dy=0;
    function paint(){
      frame=0;
      surface!.style.setProperty('--light-drift-x',dx+'px');
      surface!.style.setProperty('--light-drift-y',dy+'px');
    }
    function drift(event:PointerEvent){
      if(still.matches||document.hidden||!event.isPrimary)return;
      // A finger sets the light on contact. Scrolling never drags the scene.
      if(event.pointerType==='touch'&&event.type==='pointermove')return;
      dx=(event.clientX/innerWidth-.5)*16*lightParallax;
      dy=(event.clientY/innerHeight-.5)*16*lightParallax;
      if(!frame)frame=requestAnimationFrame(paint);
    }
    function settle(){
      cancelAnimationFrame(frame);
      dx=0;dy=0;paint();
      response?.cancel();
    }
    function leave(event:PointerEvent){if(event.relatedTarget===null)settle();}
    function release(event:PointerEvent){if(event.pointerType==='touch')settle();}
    document.addEventListener('pointerdown',drift,{passive:true});
    document.addEventListener('pointermove',drift,{passive:true});
    document.addEventListener('pointerout',leave);
    document.addEventListener('pointerup',release);
    document.addEventListener('pointercancel',settle);
    document.addEventListener('visibilitychange',settle);
    still.addEventListener('change',settle);
    function illuminate(event:Event){
      const target=event.target instanceof Element?event.target.closest<HTMLElement>('button,a[href],textarea,[role=option]'):null;
      if(!target||!surface||target.closest('[hidden],[inert]'))return;
      const box=target.getBoundingClientRect();
      if(!box.width||!box.height)return;
      surface.style.setProperty('--light-x',(box.left+box.width/2)+'px');
      surface.style.setProperty('--light-y',(box.top+box.height/2)+'px');
      const color=getComputedStyle(target).getPropertyValue('--cloth').trim();
      if(/^#[0-9a-f]{6}$/i.test(color))surface.style.setProperty('--touch-tone',color);
      else surface.style.removeProperty('--touch-tone');
      response?.cancel();
      if(!still.matches)
        response=reflection.current?.animate([{opacity:0},{opacity:.35,offset:.28},{opacity:0}],{duration:680,easing:'ease-out'});
    }
    document.addEventListener('click',illuminate,true);
    document.addEventListener('focusin',illuminate);
    return ()=>{
      cancelAnimationFrame(frame);response?.cancel();
      document.removeEventListener('click',illuminate,true);document.removeEventListener('focusin',illuminate);
      document.removeEventListener('pointerdown',drift);document.removeEventListener('pointermove',drift);
      document.removeEventListener('pointerout',leave);document.removeEventListener('pointerup',release);
      document.removeEventListener('pointercancel',settle);document.removeEventListener('visibilitychange',settle);
      still.removeEventListener('change',settle);
    };
  },[]);
  return <div ref={field} className="app-atmosphere" aria-hidden="true"
    style={{'--context-tone':tone||'var(--brand-opal)','--context-tone-2':second||tone||'var(--brand-iris)','--palette-tone':palette||tone||'var(--brand-opal)'} as CSSProperties}
    data-tones={second?2:tone?1:0}><PearlField/><i ref={reflection}/><b className="atmosphere-second"/></div>;
}
