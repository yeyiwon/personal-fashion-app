import {useMemo} from 'react';
import {useScopedState} from './studio';
import type {ForecastCity} from './forecast';
import type {TripForecastDay,Period,ForecastPlace,ClimateRange} from './tripWeather';
import {tripLength} from './lookEngine';
type DayLooks=Partial<Record<Period,string[]>>;
export type TripTurn={id:string;question:string;answer:string;date:string;period:Period;source:string;proposal?:{base?:string[];ids?:string[];remove?:string[];applied?:boolean}};
export type Journey={id:string;destination:string;start:string;end:string;city?:ForecastCity;place?:ForecastPlace;climateRange?:Record<string,ClimateRange>;lockedDays?:string[];pins?:Record<string,string[]>;nightPins?:Record<string,string[]>;defaults:DayLooks[];looks:Record<string,DayLooks>;packed:string[];extra:string[];excluded:string[];messages:TripTurn[];forecastAt?:number;forecastLooks?:Record<string,DayLooks>;forecast?:Record<string,TripForecastDay>;legacyNote?:string};
type OldPlan={destination:string;start:string;end:string;city?:ForecastCity;days:{date:string;ids:string[]}[];note?:string};
type Archive={plan:OldPlan;packed:string[]};
export const includesDay=(trip:Pick<Journey,'start'|'end'>,day:string)=>trip.start<=day&&trip.end>=day;
export function useJourneys(){
 const [trip]=useScopedState<OldPlan|null>('look.trip',null),[packed]=useScopedState<string[]>('look.packed',[]),[archive]=useScopedState<Archive[]>('look.tripArchive',[]);
 const [saved,write]=useScopedState<Journey[]|null>('look.journeys',null);
 const legacy=useMemo(()=>{const rows:Journey[]=[];
   for(const {plan,packed:checked} of [...(trip?[{plan:trip,packed}]:[]),...archive]){
     const id=[plan.destination,plan.start,plan.end].join('|');if(rows.some(row=>row.id===id))continue;
     const looks=Object.fromEntries(plan.days.map(d=>[d.date,{day:d.ids}]));
     rows.push({id,destination:plan.destination,start:plan.start,end:plan.end,city:plan.city,defaults:[],looks,packed:checked,extra:[],excluded:[],messages:[],legacyNote:plan.note});
   }return rows;
 },[trip,archive,packed]);
 return {rows:saved??legacy,update:(fn:(rows:Journey[])=>Journey[])=>write(prev=>fn(prev??legacy))};
}
export function outfitAt(trip:Journey,date:string,period:Period){
 const i=tripLength(trip.start,date)-1;
 const ids=trip.looks[date]?.[period]??trip.forecastLooks?.[date]?.[period]??trip.defaults[i%trip.defaults.length]?.[period]??(period==='night'?(trip.looks[date]?.day??trip.forecastLooks?.[date]?.day??trip.defaults[i%trip.defaults.length]?.day):undefined)??[];
 return ids.filter(id=>!trip.excluded.includes(id));
}
export function packingIds(trip:Journey,periods:readonly Period[]=['day','night']){
 const ids=new Set<string>(trip.extra);
 const count=tripLength(trip.start,trip.end);
 const explicit=new Set([...Object.keys(trip.looks),...Object.keys(trip.forecastLooks??{})]);
 for(const period of periods){
   const used=new Map<number,number>();
   for(const date of explicit){
     if(!includesDay(trip,date))continue;
     outfitAt(trip,date,period).forEach(id=>ids.add(id));
     const slot=(tripLength(trip.start,date)-1)%trip.defaults.length;
     used.set(slot,(used.get(slot)??0)+1);
   }
   trip.defaults.forEach((row,i)=>{
     if(Math.ceil((count-i)/trip.defaults.length)>(used.get(i)??0))(row[period]??row.day)?.forEach(id=>ids.add(id));
   });
 }
 return [...ids].filter(id=>!trip.excluded.includes(id));
}
export const boundedDate=(day:string,trip:Journey)=>includesDay(trip,day)?day:trip.start;

export function pinsAt(trip:Journey,date:string,period:Period='day'){
 const locks=period==='day'?trip.pins:trip.nightPins;
 return (locks?.[date]??[]).filter(id=>outfitAt(trip,date,period).includes(id));
}
export function changeDayLook(trip:Journey,date:string,ids:string[],period:Period='day'):Journey{
 if(!includesDay(trip,date)||trip.lockedDays?.includes(date)||pinsAt(trip,date,period).some(id=>!ids.includes(id))||ids.some(id=>trip.excluded.includes(id)))return trip;
 return {...trip,looks:{...trip.looks,[date]:{...trip.looks[date],[period]:[...new Set(ids)]}}};
}
export function toggleDayLock(trip:Journey,date:string):Journey{
 const locked=trip.lockedDays??[];
 if(locked.includes(date))return {...trip,lockedDays:locked.filter(d=>d!==date)};
 const day=outfitAt(trip,date,'day');
 if(!day.length)return trip;
 return {...trip,lockedDays:[...locked,date],looks:{...trip.looks,[date]:{day,night:outfitAt(trip,date,'night')}}};
}
