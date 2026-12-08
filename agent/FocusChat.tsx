import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {useSwipeDismiss} from '../ui/useSwipeDismiss';
import {LivingSignature} from '../ui/LivingSignature';
import {IconButton} from '../ui/controls';
import {Icon} from '../presentation';
import './chatMessages.css';

export function useFocusHistory(scope:string,setOpen:(value:boolean)=>void){
  useEffect(()=>{
    const restore=()=>setOpen(history.state?.belloFocus===scope);
    restore();window.addEventListener('popstate',restore);
    return ()=>window.removeEventListener('popstate',restore);
  },[scope,setOpen]);
  return (value:boolean)=>{
    if(value && history.state?.belloFocus!==scope)history.pushState({...history.state,belloFocus:scope},'');
    if(!value && history.state?.belloFocus===scope)history.back();
    setOpen(value);
  };
}

export function FocusChat({open,close,subtitle,composer,suggestions,children,typing=false}:{typing?:boolean;open:boolean;close:()=>void;subtitle?:string;composer:ReactNode;suggestions?:ReactNode;children:ReactNode}){
  const anchor=useRef<HTMLDivElement>(null),input=useRef<HTMLDivElement>(null),log=useRef<HTMLDivElement>(null);
  const [host,setHost]=useState<HTMLElement|null>(null);
  const [exiting,setExiting]=useState(false);
  const [surface,setSurface]=useState<HTMLDivElement|null>(null);
  const lastOffset=useRef(0);
  useSwipeDismiss(surface,open,()=>{lastOffset.current=Number.parseFloat(surface?.style.getPropertyValue('--dismiss-offset')??'0')||0;close();},'chat');
  const wasOpen=useRef(false),greeted=useRef(false);
  useLayoutEffect(()=>{
    if(open){surface?.querySelector('.focus-glass')?.getAnimations().filter(a=>a instanceof Animation&&a.effect instanceof KeyframeEffect&&a.effect.getKeyframes().some(k=>'clipPath' in k)).forEach(a=>a.cancel());wasOpen.current=true;setExiting(false);return;}
    if(!wasOpen.current)return;
    wasOpen.current=false;
    if(document.activeElement instanceof HTMLElement && surface?.contains(document.activeElement))document.activeElement.blur();

    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    setExiting(true);
    const pane=surface?.querySelector<HTMLElement>('.focus-glass');
    const target=anchor.current?.getBoundingClientRect();
    if(pane&&target?.width&&surface){
      const rect=surface.getBoundingClientRect(),offset=lastOffset.current;
      const inset=[Math.max(0,target.top-rect.top),Math.max(0,rect.right-target.right),Math.max(0,rect.bottom-target.bottom),Math.max(0,target.left-rect.left)];
      pane.animate([{clipPath:'inset('+offset+'px 0 0 0 round 0px)',opacity:.96},{clipPath:'inset('+inset.map(n=>n+'px').join(' ')+' round 24px)',opacity:.12}],{duration:360,easing:'cubic-bezier(.2,.77,.25,1)',fill:'both'});
    }
    lastOffset.current=0;
    const timeout=window.setTimeout(()=>setExiting(false),380);
    return ()=>clearTimeout(timeout);
  },[open,surface]);
  const onClose=useRef(close);onClose.current=close;
  const followEnd=useRef(true),readingTop=useRef(0);
  useLayoutEffect(()=>setHost(anchor.current?.closest<HTMLElement>('.route-layer')??null),[]);
  useLayoutEffect(()=>{
    const slot=anchor.current,layer=surface,bar=input.current;
    if(!host||!slot||!layer||!bar)return;
    let frame=0;
    function place(){
      const r=slot!.getBoundingClientRect(),h=bar!.offsetHeight||48,v=window.visualViewport;
      const top=v?.offsetTop??0;
      if (!r.width || host?.hidden) { delete layer!.dataset.placed; return; }
      // Still being scaled into place (a JS-driven open has no layout resize or transition event):
      // measure again next frame until the drawn width matches the laid-out width.
      if (Math.abs(r.width - slot!.offsetWidth) > 1) { cancelAnimationFrame(frame); frame = requestAnimationFrame(place); }
      slot!.style.height=h+'px';
      if(slot!.closest('#direct-composer-slot,#travel-composer-slot'))host!.style.setProperty('--record-field-height',h+'px');
      layer!.style.setProperty('--focus-top',top+'px');
      layer!.style.setProperty('--view-height',(v?.height??innerHeight)+'px');
      layer!.style.setProperty('--idle-y',Math.max(0,r.top-top)+'px');
      layer!.style.setProperty('--field-left',r.left+'px');
      layer!.style.setProperty('--field-width',r.width+'px');
      const visibleLeft=v?.offsetLeft??0,visibleWidth=v?.width??document.documentElement.clientWidth;
      const openWidth=Math.min(r.width,Math.max(0,visibleWidth-24));
      const openLeft=Math.max(visibleLeft+12,Math.min(r.left,visibleLeft+visibleWidth-openWidth-12));
      layer!.style.setProperty('--open-field-left',openLeft+'px');
      layer!.style.setProperty('--open-field-width',openWidth+'px');
      layer!.style.setProperty('--visible-center',(visibleLeft+visibleWidth/2)+'px');
      layer!.style.setProperty('--field-height',h+'px');
      layer!.dataset.placed='true';
    }
    const observer=new ResizeObserver(place);observer.observe(slot);observer.observe(bar);
    const dock=document.querySelector('.bottom-navigation');
    const dockObserver=new ResizeObserver(()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(place);});
    if(dock)dockObserver.observe(dock);
    place();
    const trackPageScroll=(event:Event)=>{if(!(event.target instanceof Node)||!layer.contains(event.target))place();};
    window.addEventListener('resize',place);window.addEventListener('scroll',trackPageScroll,true);
    const viewport=window.visualViewport;
    viewport?.addEventListener('resize',place);viewport?.addEventListener('scroll',place);
    return ()=>{observer.disconnect();dockObserver.disconnect();cancelAnimationFrame(frame);window.removeEventListener('resize',place);window.removeEventListener('scroll',trackPageScroll,true);viewport?.removeEventListener('resize',place);viewport?.removeEventListener('scroll',place);};
  },[host,surface]);
  useLayoutEffect(()=>{
    if(!open||!host||host.hidden||!surface)return;
    const layer=surface,nav=document.querySelector<HTMLElement>('.bottom-navigation');
    const behind=Array.from(host.children).filter((el):el is HTMLElement=>el instanceof HTMLElement&&el!==layer);
    if(nav)behind.push(nav);
    const old=behind.map(el=>el.inert);
    behind.forEach(el=>el.inert=true);
    const html=document.documentElement,previous=html.style.overflow;html.style.overflow='hidden';
    function key(e:KeyboardEvent){
      if(e.isComposing||e.keyCode===229||document.querySelector('[data-headlessui-portal] [role=dialog]'))return;
      if(e.key==='Escape'){e.preventDefault();onClose.current();return;}
      if(e.key!=='Tab')return;
      const nodes=Array.from(layer.querySelectorAll<HTMLElement>('button:not(:disabled),textarea,a[href],[tabindex="0"]')).filter(el=>el.getClientRects().length&&!el.closest('[inert]'));
      const start=nodes[0],end=nodes.at(-1);
      if(e.shiftKey&&document.activeElement===start){e.preventDefault();end?.focus();}
      else if(!e.shiftKey&&document.activeElement===end){e.preventDefault();start?.focus();}
    }
    window.addEventListener('keydown',key);return ()=>{window.removeEventListener('keydown',key);behind.forEach((el,i)=>el.inert=old[i]);html.style.overflow=previous;};
  },[host,open,surface]);
  useLayoutEffect(()=>{
    const el=log.current;if(!open||!el)return;
    el.scrollTop=followEnd.current?el.scrollHeight:readingTop.current;
    const content=el.firstElementChild;if(!content)return;
    const observer=new ResizeObserver(()=>{if(followEnd.current)el.scrollTop=el.scrollHeight;});
    observer.observe(content);return ()=>observer.disconnect();
  },[open,host]);
  return <><div className="composer-anchor" ref={anchor}/>{host&&createPortal(
    <div className="focus-layer" ref={setSurface} data-open={open} data-exiting={exiting||undefined} role={open?'dialog':undefined} aria-modal={open||undefined} aria-label={open?'bello 대화':undefined}>
      <div className="focus-glass" aria-hidden="true" onClick={()=>{if(open)onClose.current();}}/>
      {(open||exiting)&&<section inert={!open} data-exiting={exiting||undefined} className="focus-thread bello-dialogue"><header>
        <IconButton onClick={close} aria-label="대화 닫고 돌아가기"><Icon name="back"/></IconButton>
        {subtitle&&<small>{subtitle}</small>}
      </header><div className="dialogue-scroll" ref={log} onScroll={e=>{const el=e.currentTarget;readingTop.current=el.scrollTop;followEnd.current=el.scrollHeight-el.scrollTop-el.clientHeight<48;}}>
        <div role="log" aria-live="polite" data-empty={suggestions?true:undefined}>
          {suggestions&&<div className="focus-welcome"><LivingSignature moment={typing?'typing':'greeting'} greeted={greeted}/><p>어떤 스타일을 원하세요?</p></div>}
          {children}
        </div>
      </div>{open&&suggestions}</section>}
      <div className="focus-input" ref={input}>{composer}</div>
    </div>,host)}</>;
}
