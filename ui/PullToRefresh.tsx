import {useEffect,useRef,useState} from 'react';
import './spinner.css';
import './pullToRefresh.css';

/** Pull down at the top of a tab to reload the screen. Touch only. The wardrobe and
 *  records are stored on the device, so a reload keeps them; it re-reads weather and resets a stuck view.
 *  It stays out of the way of sheets, chat, the wardrobe workspace and anything that drags sideways. */
const PAGES=/\bpage-(home|closet|wear|saved|travel)\b/;
const BLOCK='input,textarea,select,[contenteditable],[role=dialog],.wardrobe-workspace,.context-dock,.focus-layer[data-open=true],.record-deck,.journey-days,.journey-stage,.look-thumbnail,[data-piece-id]';
const TRIGGER=64,MAX=96;

function sideways(el:Element|null){
  for(let n=el;n&&n!==document.body;n=n.parentElement){
    const s=getComputedStyle(n);
    if(/(auto|scroll)/.test(s.overflowX)&&n.scrollWidth>n.clientWidth+1)return true;
  }
  return false;
}

export function PullToRefresh(){
  const [pull,setPull]=useState(0),[busy,setBusy]=useState(false);
  const g=useRef<{x:number;y:number;frame:HTMLElement;on:boolean}|null>(null);
  const pullRef=useRef(0);
  useEffect(()=>{
    const start=(e:TouchEvent)=>{
      g.current=null;
      if(busy||e.touches.length!==1||document.querySelector('[role=dialog]'))return;
      const t=e.target as Element;
      const frame=document.querySelector<HTMLElement>('.route-layer:not([hidden]) main.page-frame');
      if(!frame||!PAGES.test(frame.className)||!frame.contains(t)||frame.scrollTop>0)return;
      if(t.closest(BLOCK)||sideways(t))return;
      g.current={x:e.touches[0].clientX,y:e.touches[0].clientY,frame,on:false};
    };
    const move=(e:TouchEvent)=>{
      const s=g.current;if(!s)return;
      const dx=e.touches[0].clientX-s.x,dy=e.touches[0].clientY-s.y;
      if(!s.on){
        if(Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy)){g.current=null;return;}
        if(dy<8||s.frame.scrollTop>0){if(dy<0)g.current=null;return;}
        s.on=true;
      }
      if(e.cancelable)e.preventDefault();
      const next=Math.max(0,Math.min(MAX,(dy-8)*.5));
      pullRef.current=next;setPull(next);
    };
    const end=(e:TouchEvent)=>{
      const s=g.current;g.current=null;
      if(!s?.on)return;
      // An interrupted touch (call, system gesture) never reloads.
      if(e.type==='touchend'&&pullRef.current>=TRIGGER){setBusy(true);setPull(TRIGGER);window.setTimeout(()=>location.reload(),280);}
      else{pullRef.current=0;setPull(0);}
    };
    document.addEventListener('touchstart',start,{passive:true});
    document.addEventListener('touchmove',move,{passive:false});
    document.addEventListener('touchend',end);
    document.addEventListener('touchcancel',end);
    return ()=>{
      document.removeEventListener('touchstart',start);document.removeEventListener('touchmove',move);
      document.removeEventListener('touchend',end);document.removeEventListener('touchcancel',end);
    };
  },[busy]);
  const progress=Math.min(1,pull/TRIGGER);
  return <div className="pull-refresh" aria-hidden={!busy} data-active={pull>0||undefined} data-ready={progress>=1||undefined} data-busy={busy||undefined}
    style={{transform:`translate(-50%,${pull-44}px)`,opacity:Math.min(1,pull/24)}}>
    <span className="pull-refresh-ring" style={{transform:busy?undefined:`rotate(${progress*300}deg)`}}/>
    {busy&&<span className="visually-hidden" role="status">새로 불러오는 중</span>}
  </div>;
}
