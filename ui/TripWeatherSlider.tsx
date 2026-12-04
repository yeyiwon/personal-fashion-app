import {useMemo,useRef} from 'react';
import {shiftDate,tripLength} from '../lookEngine';
import type {Journey} from '../journeys';
import {WeatherArt} from './WeatherArt';
import {MorphingSelection} from './MorphingSegmentedControl';

export function TripWeatherSlider({trip,date,select}:{trip:Journey;date:string;select:(day:string)=>void}){
  const dates=useMemo(()=>Array.from({length:tripLength(trip.start,trip.end)},(_,i)=>shiftDate(trip.start,i)),[trip.start,trip.end]);
  const drag=useRef<{x:number;left:number;id:number}|null>(null),moved=useRef(false);
  return <div className="journey-days" role="group" aria-label="여행 날짜"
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
    {dates.map(d=>{const f=trip.forecast?.[d],r=f?.day;return <button type="button" key={d} data-segment={d} aria-pressed={date===d} aria-label={d+(r?' '+r.condition:'')} onClick={()=>select(d)}>
      <b>{d===trip.start||d.endsWith('-01')?Number(d.slice(5,7))+'월 ':''}{Number(d.slice(-2))}일</b>
      {r&&<WeatherArt reading={r}/>}<small>{f?f.high+'° / '+f.low+'°':trip.climateRange?.[d]?'예상 기후':'예보 미제공'}</small>{f?.rain!=null&&<small>강수 {f.rain}%</small>}</button>;
    })}
  </div>;
}
