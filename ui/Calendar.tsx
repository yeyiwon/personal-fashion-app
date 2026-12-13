import {Fragment,useLayoutEffect,useRef} from 'react';
import {dateAtNoon,localDate} from '../lookEngine';
import {fashionColor} from '../fashionColors';
import {livingMaterial,softTiming} from './livingMaterial';
import {IconButton} from './controls';
import {PiCaretLeft,PiCaretRight} from 'react-icons/pi';
export default function Calendar({value:active,change:setSelected,countForDay,colorForDay,dayTitle,planned,tripsForDay,trips=[]}:{
  /** Unused: the calendar is month-only and never shows clothes in its cells (kept so callers stay valid). */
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
  // One view only: the month. No month/week split, no clothes in the cells (user decision 12-10, 12-13).
  const datesRef=useRef<HTMLDivElement>(null);
  const destination=useRef('');
  const travel=useRef<Animation|null>(null);
  const stretch=useRef<Animation|null>(null);
  const today = localDate();
  const selectedColor = countForDay(active) ? colorForDay(active) : undefined;
  const selectedFill = active === today ? '#242628' : selectedColor
    ? `color-mix(in srgb, ${selectedColor} 43%, transparent)`
    : 'var(--brand-opal)';
  const visibleDates=Array.from({length:count},(_,i)=>month+'-'+String(i+1).padStart(2,'0'));
  const leading=first.getDay();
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
    const d = new Date(first.getFullYear(), first.getMonth() + delta, 1, 12);
    setSelected(localDate(d));

  }
  return (
    <>
      <div className="lk-month">
        <IconButton aria-label='이전 달' onClick={()=>move(-1)}><PiCaretLeft/></IconButton>
        <h2><span>{first.getFullYear()}년 {first.getMonth()+1}월</span></h2>
        <IconButton aria-label='다음 달' onClick={()=>move(1)}><PiCaretRight/></IconButton>
      </div>
      <div className="lk-dates" ref={datesRef} style={{gridTemplateRows}}>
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
    </>
  );
}
