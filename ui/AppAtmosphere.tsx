import {useEffect,useRef,type CSSProperties} from 'react';
import PearlField from './PearlField';
import {useScopedState,useStudio} from '../studio';

export function AppAtmosphere() {
  const {selectedIds,stylingGarments}=useStudio();
  const [palette]=useScopedState('look.color','');
  const last=selectedIds.at(-1);
  const tone=stylingGarments.find(item=>item.id===last)?.color;
  const field=useRef<HTMLDivElement>(null);
  const reflection=useRef<HTMLElement>(null);
  useEffect(()=>{
    const surface=field.current;
    if(!surface)return;
    let response:Animation|undefined;
    function illuminate(event:Event){
      const target=event.target instanceof Element?event.target.closest<HTMLElement>('button,textarea,[role=option]'):null;
      if(!target||!surface||target.closest('[hidden],[inert]'))return;
      const box=target.getBoundingClientRect();
      if(!box.width||!box.height)return;
      surface.style.setProperty('--light-x',(box.left+box.width/2)+'px');
      surface.style.setProperty('--light-y',(box.top+box.height/2)+'px');
      const color=getComputedStyle(target).getPropertyValue('--cloth').trim();
      if(/^#[0-9a-f]{6}$/i.test(color))surface.style.setProperty('--touch-tone',color);
      else surface.style.removeProperty('--touch-tone');
      response?.cancel();
      if(!matchMedia('(prefers-reduced-motion: reduce), (update: slow)').matches)
        response=reflection.current?.animate([{opacity:0},{opacity:.35,offset:.28},{opacity:0}],{duration:680,easing:'ease-out'});
    }
    document.addEventListener('click',illuminate,true);
    document.addEventListener('focusin',illuminate);
    return ()=>{response?.cancel();document.removeEventListener('click',illuminate,true);document.removeEventListener('focusin',illuminate);};
  },[]);
  return <div ref={field} className="app-atmosphere" aria-hidden="true"
    style={{'--context-tone':tone||'#94cbcb','--palette-tone':palette||tone||'#94cbcb'} as CSSProperties}><PearlField/><i ref={reflection}/></div>;
}
