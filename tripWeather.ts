import {destinations,type ForecastCity} from './forecast';
import {describe,type Reading} from './homeWeatherData';

export type ForecastPlace={name:string;label:string;country?:string;admin1?:string;lat:number;lon:number;zone:string;source?:'geonames'};
type GeoResult={name:string;country?:string;admin1?:string;country_code?:string;feature_code?:string;latitude:number;longitude:number;timezone:string};
const aliases:Record<string,string[]>={'제주':['Jeju','Seogwipo'],'제주도':['Jeju','Seogwipo'],'서귀포':['Seogwipo'],'동경':['Tokyo'],'뉴욕시':['New York'],'뉴욕':['New York'],'대만':['Taipei']};
async function geocode(name:string,signal:AbortSignal):Promise<ForecastPlace[]>{
 const url=new URL('https://geocoding-api.open-meteo.com/v1/search');
 url.search=new URLSearchParams({name,count:'8',language:'ko',format:'json'}).toString();
 const response=await fetch(url,{signal,credentials:'omit'});
 if(!response.ok)throw Error('지역 검색에 연결할 수 없어요.');
 const data=await response.json();
 return (Array.isArray(data.results)?data.results:[]).filter((p:GeoResult)=>Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)&&p.name&&p.timezone&&!p.feature_code?.startsWith('AIR'))
   .filter((p:GeoResult)=>!['제주','제주도','서귀포'].includes(name)||p.country_code==='KR')
   .map((p:GeoResult)=>({name:p.name==='Seogwipo'&&p.country_code==='KR'?'서귀포시':p.name,country:p.country,admin1:p.admin1,lat:p.latitude,lon:p.longitude,zone:p.timezone,source:'geonames' as const,
     label:[...new Set([p.name,p.admin1,p.country].filter(Boolean))].join(' · ')}));
}
type PlaceCache = Map<string,{expires:number;rows:ForecastPlace[]}>;
const queryResults:PlaceCache = new Map();
const cityResults:PlaceCache = new Map();
const pending = new Map<string,{controller:AbortController;promise:Promise<ForecastPlace[]>;readers:number}>();
const normalize = (name:string) => name.trim().normalize('NFKC').toLowerCase().replace(/\s+/g,' ');

function read(cache:PlaceCache,key:string) {
  const hit=cache.get(key);
  if(hit && hit.expires>Date.now())return hit.rows;
  cache.delete(key);
}
function remember(cache:PlaceCache,key:string,rows:ForecastPlace[]) {
  if(cache.size>=80)cache.delete(cache.keys().next().value!);
  cache.set(key,{rows,expires:Date.now()+(rows.length?1800000:60000)});
  return rows;
}
export const cachedForecastPlaces=(query:string)=>read(queryResults,normalize(query));
function searchCity(name:string,signal:AbortSignal):Promise<ForecastPlace[]> {
  signal.throwIfAborted();
  const key=normalize(name),hit=read(cityResults,key);
  if(hit)return Promise.resolve(hit);
  let current=pending.get(key);
  if(!current || current.controller.signal.aborted){
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),8000);
    const promise=geocode(name,controller.signal)
      .then(rows=>remember(cityResults,key,rows)).finally(()=>{
        clearTimeout(timeout);
        if(pending.get(key)?.controller===controller)pending.delete(key);
      });
    current={controller,promise,readers:0};
    pending.set(key,current);
  }
  const job=current;
  job.readers++;
  return new Promise((resolve,reject)=>{
    let finished=false;
    function release(){
      if(finished)return;
      finished=true;signal.removeEventListener('abort',abort);
      if(--job.readers===0)job.controller.abort();
    }
    function abort(){release();reject(signal.reason);}
    signal.addEventListener('abort',abort,{once:true});
    job.promise.then(rows=>{release();resolve(rows);},err=>{release();reject(err);});
  });
}
const countryNames:Record<string,string>={japan:'일본',korea:'대한민국',한국:'대한민국',france:'프랑스',usa:'미국',uk:'영국',taiwan:'대만'};
export function localPlaces(query:string):ForecastPlace[]{
  const name=normalize(query);
  if(!name)return [];
  return Object.entries(destinations).filter(([id,p])=>[id,p.name,p.country].some(v=>normalize(v).includes(name))||
    countryNames[name]===p.country || aliases[name]?.some(term=>normalize(term)===id)).map(([,p])=>({...p,label:p.name+' · '+p.country}));
}
export async function findForecastPlaces(query:string,signal:AbortSignal):Promise<ForecastPlace[]>{
  signal.throwIfAborted();
  const name=normalize(query);
  if(name.length<2)return localPlaces(name);
  const hit=cachedForecastPlaces(name);
  if(hit)return hit;
  const known=aliases[name]??Object.entries(destinations).filter(([,p])=>p.name===name).map(([id])=>id);
  const terms=known.length?known:[name];
  const groups=await Promise.allSettled(terms.map(term=>searchCity(term,signal)));
  signal.throwIfAborted();
  const complete=groups.every(group=>group.status==='fulfilled');
  const lists=groups.flatMap(group=>group.status==='fulfilled'?[group.value]:[]);
  const places=new Map<string,ForecastPlace>();
  const jeju=name==='제주'||name==='제주도';
  for(let i=0;lists.some(rows=>i<rows.length);i++){
    for(const rows of lists){
      const p=rows[i];
      if(p&&(!jeju||/제주|jeju/i.test(p.admin1??'')))places.set(p.lat+','+p.lon,p);
    }
  }
  const local=localPlaces(name);
  if(!local.length && !places.size && known.length && !terms.map(normalize).includes(name)){
    for(const p of await searchCity(name,signal))places.set(p.lat+','+p.lon,p);
  }else if(!local.length && !lists.length)throw Error('지역 검색에 연결할 수 없어요.');
  const rows=[...places.values()];
  for(const p of local){
    if(!rows.some(row=>row.zone===p.zone&&Math.abs(row.lat-p.lat)<.12&&Math.abs(row.lon-p.lon)<.12))rows.push(p);
  }
  rows.splice(16);
  return complete?remember(queryResults,name,rows):rows;
}
export type ClimateRange={basis:'historical-climate';source:string;referenceYears:[number,number];typicalLow:number;typicalHigh:number};
export type Period='day'|'night';
export type TripForecastDay={high:number;low:number;day?:Reading;night?:Reading;rain?:number;source:string};
type Series={time:string[];[key:string]:Array<number|null>|string[]};
const number=(series:Series,k:string,i:number)=>{const v=series[k]?.[i];return typeof v==='number'&&Number.isFinite(v)?v:undefined;};
export function parseTripForecast(hourly:Series,daily:Series,label:string){
  const result:Record<string,TripForecastDay>={};
  daily.time.forEach((day,i)=>{
    const high=number(daily,'temperature_2m_max',i),low=number(daily,'temperature_2m_min',i);
    if(high!==undefined&&low!==undefined)result[day]={high:Math.round(high),low:Math.round(low),rain:number(daily,'precipitation_probability_max',i),source:'Open-Meteo'};
  });
  const distances:Record<string,number>={};
  hourly.time.forEach((time,i)=>{
    const date=time.slice(0,10),entry=result[date],temp=number(hourly,'temperature_2m',i),code=number(hourly,'weather_code',i),sun=number(hourly,'is_day',i);
    if(!entry||temp===undefined||code===undefined||sun===undefined)return;
    const period=sun===1?'day':'night',hour=Number(time.slice(11,13));
    const key=date+period,dist=Math.abs(hour-(sun===1?14:21));
    if((distances[key]??Infinity)<=dist)return;
    try{const [sky,condition]=describe(code,sun===1),feels=number(hourly,'apparent_temperature',i),wind=number(hourly,'wind_speed_10m',i);
      entry[period]={label,sky,condition,code,isDay:sun===1,degrees:Math.round(temp),feels:feels===undefined?undefined:Math.round(feels),windKph:wind,at:0};
      distances[key]=dist;
    }catch{/* An unrecognized weather code leaves this period unavailable. */}
  });
  return result;
}
export async function travelWeather(city:ForecastCity|ForecastPlace,signal:AbortSignal){
 const place=typeof city==='string'?destinations[city]:city;const url=new URL('https://api.open-meteo.com/v1/forecast');
 url.search=new URLSearchParams({latitude:String(place.lat),longitude:String(place.lon),timezone:place.zone,forecast_days:'16',
   hourly:'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day',
   daily:'temperature_2m_max,temperature_2m_min,precipitation_probability_max',wind_speed_unit:'kmh'}).toString();
 const response=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(8500)]),credentials:'omit'});
 if(!response.ok)throw Error('예보를 불러오지 못했어요.');
 const data=await response.json();return parseTripForecast(data.hourly,data.daily,place.name);
}
