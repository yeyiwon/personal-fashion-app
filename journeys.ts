import {useMemo} from 'react';
import {useScopedState} from './studio';
import type {ForecastCity} from './forecast';
import type {TripForecastDay,Period,ForecastPlace,ClimateRange} from './tripWeather';
import {tripLength} from './lookEngine';
type DayLooks=Partial<Record<Period,string[]>>;
export type TripTurn={id:string;question:string;answer:string;date:string;period:Period;source:string;proposal?:{ids?:string[];remove?:string[];applied?:boolean}};
export type Journey={id:string;destination:string;start:string;end:string;city?:ForecastCity;place?:ForecastPlace;climateRange?:Record<string,ClimateRange>;defaults:DayLooks[];looks:Record<string,DayLooks>;packed:string[];extra:string[];excluded:string[];messages:TripTurn[];forecastAt?:number;forecastLooks?:Record<string,DayLooks>;forecast?:Record<string,TripForecastDay>;legacyNote?:string};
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
 const ids=trip.looks[date]?.[period]??trip.forecastLooks?.[date]?.[period]??trip.defaults[i%trip.defaults.length]?.[period]??(period==='night'?trip.looks[date]?.day:undefined)??[];
 return ids.filter(id=>!trip.excluded.includes(id));
}
export function packingIds(trip:Journey){
 const ids=new Set<string>(trip.extra);
 const count=tripLength(trip.start,trip.end), used=new Map<number,number>();
 // Count effective day looks without enumerating every date of a long trip.
 for(const date of new Set([...Object.keys(trip.looks),...Object.keys(trip.forecastLooks??{})])){
   const override=trip.looks[date]?.day??trip.forecastLooks?.[date]?.day;
   if(!override||!includesDay(trip,date))continue;
   override.forEach(id=>ids.add(id));
   const slot=(tripLength(trip.start,date)-1)%trip.defaults.length;
   used.set(slot,(used.get(slot)??0)+1);
 }
 trip.defaults.forEach((row,i)=>{
   if(Math.ceil((count-i)/trip.defaults.length)>(used.get(i)??0))row.day?.forEach(id=>ids.add(id));
 });
 return [...ids].filter(id=>!trip.excluded.includes(id));
}
export const boundedDate=(day:string,trip:Journey)=>includesDay(trip,day)?day:trip.start;
