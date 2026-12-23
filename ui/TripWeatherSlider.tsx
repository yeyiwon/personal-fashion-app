import {useMemo,useRef} from 'react';
import {dayParts,shiftDate,tripLength} from '../lookEngine';
import type {Journey} from '../journeys';
import {WeatherArt} from './WeatherArt';
import {MorphingSelection} from './MorphingSegmentedControl';

export function TripWeatherSlider({trip,date,select}:{trip:Journey;date:string;select:(day:string)=>void}){
  const dates=useMemo(()=>Array.from({length:tripLength(trip.start,trip.end)},(_,i)=>shiftDate(trip.start,i)),[trip.start,trip.end]);
  const drag=useRef<{x:number;left:number;id:number}|null>(null),moved=useRef(false);
  // Without any forecast a row of dashes says nothing: show the dates only.
  const bare=!trip.climateRange&&!dates.some(d=>trip.forecast?.[d]);
  return <div className="journey-days" data-bare={bare||undefined} role="group" aria-label="여행 날짜"
    onKeyDown={e=>{
      const step=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
      if(!step)return;
      e.preventDefault();
      const next=dates[dates.indexOf(date)+step];
      if(!next)return;
      select(next);e.currentTarget.querySelector<HTMLButtonElement>('[data-segment="'+next+'"]')?.focus({preventScroll:true});
    }}
    onPointerDown={e=>{
      moved.current=false;
      if(e.pointerType==='mouse'&&e.button===0)drag.current={x:e.clientX,left:e.currentTarget.scrollLeft,id:e.pointerId};
    }}
    onPointerMove={e=>{
      const start=drag.current;if(!start||start.id!==e.pointerId||!e.buttons)return;
      const delta=e.clientX-start.x;
      if(!moved.current&&Math.abs(delta)<5)return;
      if(!moved.current)e.currentTarget.setPointerCapture(e.pointerId);
      moved.current=true;e.currentTarget.scrollLeft=start.left-delta;
    }}
    onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}
    onClickCapture={e=>{if(moved.current&&e.detail!==0){e.preventDefault();e.stopPropagation();moved.current=false;}}}>
    <MorphingSelection value={date} scrollable/>
    {dates.map(d=>{
      const f=trip.forecast?.[d],r=f?.day??f?.night,climate=trip.climateRange?.[d];
      const parts=dayParts(d),label=parts.date+' '+parts.weekday;
      return <button type="button" key={d} data-segment={d} aria-pressed={date===d} aria-label={label+(f?' · 예보 '+f.high+'도 / '+f.low+'도':climate?' · 과거 기후':' · 예보 없음')} onClick={()=>select(d)}>
        <b>{parts.date}<em>{parts.short}</em></b>{!bare&&<><span className="journey-sky">{r?<WeatherArt reading={r}/>:<span aria-hidden="true">—</span>}</span>
        <small>{f?f.high+'° / '+f.low+'°':climate?'과거 기후':'미제공'}</small></>}
      </button>;
    })}
  </div>;
}
