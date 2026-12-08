import {Fragment,useLayoutEffect,useRef,useState} from 'react';
import {dateAtNoon,localDate,shiftDate} from '../lookEngine';
import {fashionColor} from '../fashionColors';
import {livingMaterial,softTiming} from './livingMaterial';
import {Button,IconButton} from './controls';
import {PiCaretDown,PiCaretLeft,PiCaretRight} from 'react-icons/pi';
import {AnimatePresence,motion,useReducedMotion} from 'motion/react';
import {flipChildren} from '../core/interaction/dom';
export default function Calendar({value:active,change:setSelected,countForDay,colorForDay,dayTitle,planned,tripsForDay,trips=[],thumbForDay}:{
  /** Week view only: the day's look, so the archive shows clothes and not just dots. */
  thumbForDay?:(day:string)=>{node:import('react').ReactNode;planned:boolean}|null;
  value:string;change:(day:string)=>void;countForDay:(day:string)=>number;colorForDay:(day:string)=>string|undefined;dayTitle:(day:string)=>string;planned?:(day:string)=>boolean;tripsForDay?:(day:string)=>string[];trips?:readonly {id:string;destination:string;start:string;end:string}[];
}) {
  const month=active.slice(0,7);
  const first = dateAtNoon(month + '-01');
  const count = new Date(
    first.getFullYear(),
    first.getMonth() + 1,
    0,
  ).getDate();
  const [weekly,setWeeklyState]=useState(false);
  const reduced=useReducedMotion();
  // Month ↔ week is one continuous change: the chosen day's week stays under the finger and the other
  // weeks fold into it (or grow out of it); the selection never moves.
  const setWeekly=(next:boolean)=>{if(next===weekly)return;flipChildren(datesRef.current,'button[data-day],.trip-ribbon',()=>setWeeklyState(next),
    {key:el=>el.dataset.day??('trip:'+el.textContent+':'+el.style.gridRow),anchor:active});};
  const datesRef=useRef<HTMLDivElement>(null);
  const destination=useRef('');
  const travel=useRef<Animation|null>(null);
  const stretch=useRef<Animation|null>(null);
  const today = localDate();
  const selectedColor = countForDay(active) ? colorForDay(active) : undefined;
  const selectedFill = active === today ? '#242628' : selectedColor
    ? `color-mix(in srgb, ${selectedColor} 43%, transparent)`
    : 'var(--brand-opal)';
  const offset=dateAtNoon(active).getDay();
  const visibleDates=Array.from({length:weekly?7:count},(_,i)=>weekly?shiftDate(active,i-offset):month+'-'+String(i+1).padStart(2,'0'));
  const leading=weekly?0:first.getDay();
  const weeks=Array.from({length:Math.ceil((leading+visibleDates.length)/7)},(_,index)=>{
    const dates=visibleDates.slice(Math.max(0,index*7-leading),(index+1)*7-leading);
    const firstCol=index===0?leading:0;
    const ends:number[]=[];
    const ribbons=trips.filter(t=>t.start<=dates[dates.length-1]&&t.end>=dates[0]).sort((a,b)=>a.start.localeCompare(b.start)||a.id.localeCompare(b.id)).map(trip=>{
      const left=firstCol+dates.findIndex(date=>date>=trip.start);
      const right=firstCol+dates.filter(date=>date<=trip.end).length;
      let track=ends.findIndex(end=>end<=left);
      if(track<0)track=ends.length;
      ends[track]=right;
      return {trip,left,right,track};
    });
    return {dates,firstCol,ribbons,tracks:ends.length};
  });
  // Reserve a small ribbon lane even in a week with no trips. Overlapping trips
  // grow only the week that needs additional lanes.
  const gridTemplateRows = ['auto', ...weeks.flatMap(({tracks}) => [
    'var(--calendar-day-height)', ...Array<string>(Math.max(1,tracks)).fill(tracks ? '17px' : '12px')
  ])].join(' ');
  let nextRow=2;
  useLayoutEffect(()=>{
    const grid=datesRef.current;if(!grid)return;
    const draw=()=>{
      const items=Array.from(grid.querySelectorAll<HTMLButtonElement>('button[data-day]'));
      const selected=items.find(b=>b.getAttribute('aria-pressed')==='true');
      const lens=grid.querySelector<HTMLElement>('.calendar-lens');
      if (!selected || !lens) return;
      const x=selected.offsetLeft, y=selected.offsetTop;
      const key=[x,y,selected.offsetWidth,selected.offsetHeight].join('/');
      if (destination.current===key) return;
      const previous=lens.getBoundingClientRect(), bounds=grid.getBoundingClientRect();
      const dx=previous.left-bounds.left-x, dy=previous.top-bounds.top-y;
      travel.current?.cancel();stretch.current?.cancel();
      Object.assign(lens.style,{width:selected.offsetWidth+'px',height:selected.offsetHeight+'px',transform:`translate(${x}px,${y}px)`});
      if(destination.current && Math.hypot(dx,dy)>1 && !matchMedia('(prefers-reduced-motion: reduce)').matches){
        const time={duration:livingMaterial.dateTravel,easing:softTiming};
        travel.current=lens.animate([{transform:`translate(${x+dx}px,${y+dy}px)`},{transform:lens.style.transform}],time);
        const angle=Math.atan2(dy,dx);
        const elongated=`rotate(${angle}rad) scale(${livingMaterial.dateStretch},.985) rotate(${-angle}rad)`;
        stretch.current=lens.firstElementChild!.animate([{transform:'none'},{transform:elongated,offset:.34},{transform:'none'}],time);
      }
      destination.current=key;
    };
    draw();const resize=new ResizeObserver(draw);resize.observe(grid);return ()=>resize.disconnect();
  });
  function move(delta: number) {
    const d = weekly?dateAtNoon(shiftDate(active,7*delta)):new Date(first.getFullYear(), first.getMonth() + delta, 1, 12);
    setSelected(localDate(d));

  }
  return (
    <>
      <div className="lk-month">
        <IconButton aria-label={weekly?'이전 주':'이전 달'} onClick={()=>move(-1)}><PiCaretLeft/></IconButton>
        <h2><Button type="button" aria-label={first.getFullYear()+'년 '+(first.getMonth()+1)+'월 · '+(weekly?'월간 보기':'주간 보기')} aria-expanded={!weekly} onClick={()=>setWeekly(!weekly)}>
          <span>{first.getFullYear()}년 {first.getMonth()+1}월</span><PiCaretDown size={14}/>
        </Button></h2>
        <IconButton aria-label={weekly?'다음 주':'다음 달'} onClick={()=>move(1)}><PiCaretRight/></IconButton>
        {/* The month/week switch is a visible control, not a hidden tap on the title. Switching keeps the chosen day. */}
        <div className="calendar-scale" role="group" aria-label="보기 단위">
          <button type="button" aria-pressed={!weekly} onClick={()=>setWeekly(false)}>월</button>
          <button type="button" aria-pressed={weekly} onClick={()=>setWeekly(true)}>주</button>
        </div>
      </div>
      <div className="lk-dates" ref={datesRef} style={{gridTemplateRows}} data-weekly={weekly||undefined}>
        <span className="calendar-lens" aria-hidden="true"><i style={{backgroundColor:selectedFill}}/></span>
        {['일', '월', '화', '수', '목', '금', '토'].map((w) => (
          <span className="lk-wday" key={w}>
            {w}
          </span>
        ))}
        {weeks.map(({dates,firstCol,ribbons,tracks})=>{
          const row=nextRow;nextRow+=Math.max(1,tracks)+1;
          return <Fragment key={dates[0]}>{dates.map((date,column) => {
          const names=tripsForDay?.(date)??trips.filter(t=>t.start<=date&&t.end>=date).map(t=>t.destination);
          const records = countForDay(date);
          const color=records ? colorForDay(date) : undefined;
          const isToday=date===today;
          const isSelected=date===active;

          return (
            <button
              type="button"
              key={date} data-day={date} data-travel={names.length>0||undefined} style={{gridRow:row,gridColumn:firstCol+column+1}}
              aria-label={
                dayTitle(date) + ' 착용 기록 ' + records + '개' + (names.length?' · '+names.join(', ')+' 여행':'') + (planned?.(date)?' · 예정 코디 있음':'') + (color?' · 착장 대표색 '+fashionColor(color).name:'')
              }
              aria-current={isToday?'date':undefined} aria-pressed={isSelected}
              className={isToday ? 'is-today' : undefined}
              onClick={() => {
                setSelected(date);

              }}
            >
              {!isSelected && (isToday || color) && <span className="journal-date-tint" aria-hidden="true"
                style={{backgroundColor:isToday?'#242628':`color-mix(in srgb, ${color} 30%, transparent)`}}/>}
              {records>0&&<i aria-hidden="true" className="day-wear-mark" style={{backgroundColor:color??"var(--brand-silver)"}}/>}
              {/* Planned only: an open ring, never the filled worn mark, so plans never read as wear. */}
              {!records&&planned?.(date)&&<i aria-hidden="true" className="day-plan-mark"/>}
              <span className="day-number">{Number(date.slice(-2))}</span>

            </button>
          );
        })}{ribbons.map(({trip,left,right,track})=><span key={trip.id} className="trip-ribbon" aria-hidden="true"
          data-start={dates.includes(trip.start)||undefined} data-end={dates.includes(trip.end)||undefined}
          style={{gridColumn:(left+1)+' / '+(right+1),gridRow:row+1+track}}>{trip.destination}</span>)}</Fragment>;
        })}
      </div>
      {/* Week: the looks of the seven days in a row under the dates, worn or planned (a plan is drawn faint). */}
      <AnimatePresence initial={false}>{weekly&&thumbForDay&&<motion.div key="week-looks" className="week-looks" role="group" aria-label="이번 주 코디"
        initial={reduced?{opacity:0}:{opacity:0,height:0,y:-8}} animate={{opacity:1,height:'auto',y:0}} exit={reduced?{opacity:0}:{opacity:0,height:0,y:-8}}
        transition={{duration:reduced?.1:.36,ease:[.3,.7,.2,1]}} style={{overflow:'hidden'}}>{visibleDates.map(date=>{
        const thumb=thumbForDay(date);
        return <button type="button" key={date} aria-pressed={date===active} data-planned={thumb?.planned||undefined} data-empty={!thumb||undefined}
          aria-label={dayTitle(date)+(thumb?(thumb.planned?' 예정 코디':' 착용 코디'):' 기록 없음')} onClick={()=>setSelected(date)}>{thumb?.node}</button>;})}</motion.div>}</AnimatePresence>
    </>
  );
}
