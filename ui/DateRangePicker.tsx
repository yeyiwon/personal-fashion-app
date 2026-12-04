import {useEffect,useId,useRef,useState,type KeyboardEvent} from 'react';
import {PiCalendarBlank,PiCaretLeft,PiCaretRight} from 'react-icons/pi';
import {dateAtNoon,localDate,shiftDate,tripLength} from '../lookEngine';

type Props={start:string;end:string;change:(start:string,end:string)=>void;label:string;single?:boolean};
export const shortDay=(date:string)=>dateAtNoon(date).toLocaleDateString('ko-KR',{month:'long',day:'numeric'});
export function DateRangePicker({start,end,change,label,single=false}:Props){
  const [open,setOpen]=useState(false),[month,setMonth]=useState('');
  const [first,setFirst]=useState(''),[last,setLast]=useState('');
  const trigger=useRef<HTMLButtonElement>(null),grid=useRef<HTMLDivElement>(null),body=useRef<HTMLDivElement>(null);
  // Once the calendar has expanded, lift its actions above the floating dock. Measure the dock
  // instead of relying on scroll-padding, which differs between scroll containers and browsers.
  useEffect(()=>{
    const el=body.current;if(!open||!el)return;
    const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scroller=()=>{for(let n=el.parentElement;n;n=n.parentElement){const o=getComputedStyle(n).overflowY;if((o==='auto'||o==='scroll')&&n.scrollHeight>n.clientHeight)return n;}return document.scrollingElement as HTMLElement|null;};
    const reveal=()=>{
      const dock=document.querySelector('.adaptive-dock')?.getBoundingClientRect();
      const limit=(dock&&dock.top>0&&dock.top<innerHeight?dock.top:innerHeight)-12;
      const over=el.getBoundingClientRect().bottom-limit;
      if(over>1)scroller()?.scrollBy({top:over,behavior:still?'auto':'smooth'});
    };
    const done=(e:TransitionEvent)=>{if(e.target===el)reveal();};
    el.addEventListener('transitionend',done);const fallback=setTimeout(reveal,still?0:520);
    return()=>{el.removeEventListener('transitionend',done);clearTimeout(fallback);};
  },[open]);
  const id=useId(),today=localDate(),anchor=dateAtNoon((month||today.slice(0,7))+'-01');
  const offset=anchor.getDay(),count=new Date(anchor.getFullYear(),anchor.getMonth()+1,0).getDate();
  function close(){setOpen(false);trigger.current?.focus({preventScroll:true});}
  function toggle(){
    if(open){close();return;}
    setFirst(start);setLast(end);setMonth((start||today).slice(0,7));setOpen(true);
  }
  function pick(day:string){
    if(single){change(day,day);close();return;}
    if(!first||last){setFirst(day);setLast('');}
    else{setFirst(day<first?day:first);setLast(day<first?first:day);}
  }
  function navigate(e:KeyboardEvent<HTMLButtonElement>,day:string){
    const step:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7};
    if(step[e.key]===undefined)return;
    e.preventDefault();const next=shiftDate(day,step[e.key]);setMonth(next.slice(0,7));
    requestAnimationFrame(()=>grid.current?.querySelector<HTMLButtonElement>('[data-date="'+next+'"]')?.focus());
  }
  const moveMonth=(direction:number)=>setMonth(localDate(new Date(anchor.getFullYear(),anchor.getMonth()+direction,1,12)).slice(0,7));
  const total=first&&last?tripLength(first,last):0;
  const summary=(a:string,b:string)=>a?(single||!b?shortDay(a):shortDay(a)+' – '+shortDay(b)):'날짜 선택';
  return <div className="date-surface" data-expanded={open} onKeyDown={e=>{if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();close();}}}>
    <span className="field-caption">{label}</span><button type="button" className="date-trigger" aria-label={label+' · '+summary(start,end)} aria-expanded={open} aria-controls={id} ref={trigger} onClick={toggle}>{summary(start,end)}<PiCalendarBlank/></button>
    <div id={id} ref={body} className="elastic-body date-expansion" data-open={open} inert={!open}><div>
    {month&&<section className="range-panel" aria-label={label+' 선택'}>
      <div className="range-month"><button type="button" aria-label="이전 달" onClick={()=>moveMonth(-1)}><PiCaretLeft/></button>
        <strong aria-live="polite">{anchor.getFullYear()}년 {anchor.getMonth()+1}월</strong><button type="button" aria-label="다음 달" onClick={()=>moveMonth(1)}><PiCaretRight/></button></div>
      <div className="range-grid" ref={grid}>{Array.from('일월화수목금토',w=><small key={w}>{w}</small>)}
        {Array.from({length:count},(_,i)=>{const d=month+'-'+String(i+1).padStart(2,'0'),from=d===first,to=d===last,inside=!!first&&d>=first&&d<=(last||first);
          return <button key={d} data-date={d} type="button" style={i===0?{gridColumnStart:offset+1}:undefined} data-edge={from&&(!last||to)?'both':from?'first':to?'last':undefined} aria-pressed={inside} aria-current={d===today?'date':undefined} aria-label={d} onKeyDown={e=>navigate(e,d)} onClick={()=>pick(d)}>{i+1}</button>;
        })}</div>
      {!single&&<><p className="range-summary" aria-live="polite"><span>{first&&!last?shortDay(first)+'부터 · 종료일 선택':summary(first,last)}</span>{total>0&&<span>{total-1}박 {total}일</span>}</p><div className="range-actions"><button type="button" className="range-reset" disabled={!first} onClick={()=>{setFirst('');setLast('');}}>초기화</button><button type="button" className="range-apply" disabled={!total} onClick={()=>{change(first,last);close();}}>기간 적용</button></div></>}
    </section>}</div></div>
  </div>;
}
