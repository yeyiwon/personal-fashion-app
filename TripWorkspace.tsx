import {WeatherArt} from './ui/WeatherArt';
import RollingNumber from './ui/RollingNumber';
import {canWear,forJourney} from "./availability.ts";
import {useOutfitHistory,type Layouts} from './outfitHistory';
import {BelloSymbol} from './ui/BelloSymbol';
import {tripSuggestions} from './agent/contextualSuggestions';
import {ChatSuggestions} from './agent/ChatSuggestions';
import {Spinner} from './ui/Spinner';
import {declaredTastes} from './agent/declaredTaste';
import {buildStyleMemory} from './styleMemory';
import {PlaceSearch} from './ui/PlaceSearch';
import {FocusChat,useFocusHistory} from './agent/FocusChat';
import {createPortal} from 'react-dom';
import {useLayoutEffect,useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {useReducedMotion} from 'motion/react';
import {PiPushPin,PiPushPinFill,PiSparkle,PiX,PiPlus,PiDotsThree,PiArrowsClockwise,PiBookmarkSimple,PiCheck,PiLockSimple,PiLockSimpleOpen} from 'react-icons/pi';
import {useStudio,useScopedState,type StudioGarment} from './studio';
import {arrange,dayParts,idsToItems,localDate,shiftDate,tripLength,type Climate} from './lookEngine';
import {destinations,type ForecastCity} from './forecast';
import {homeClimate} from './homeWeatherData';
import {travelWeather,type TripForecastDay,type ForecastPlace} from './tripWeather';
import {useWorkContext,revisionOf} from './agent/workContext';
import {boundedDate,includesDay,outfitAt,packingIds,pinsAt,changeDayLook,toggleDayLock,useJourneys,type Journey} from './journeys';
import {Button,IconButton} from './ui/controls';
import {DropdownMenu,BottomSheet} from './ui/choices';
import {TripWeatherSlider} from './ui/TripWeatherSlider';
import {WardrobeGrid} from './WardrobeGrid';
import {SignatureResponse} from './ui/SignatureResponse';
import Composer from './agent/Composer';
import {streamDescription} from './agent/modelRouter';
import LookThumbnail from './LookThumbnail';
import {usePhoto,message,GarmentPhoto} from './presentation';
import {prepareImage} from './images';
import {UserMessage} from './agent/UserMessage';
import {useComposerDraft} from './agent/useComposerDraft';
import {requestGarmentChat} from './agent/homeSelection';
import {sharedURL} from './ui/LinkInput';
import {useVoiceInput} from './agent/useVoiceInput';
import {DateRangePicker} from './ui/DateRangePicker';
import './ui/travel.css';

const cities=Object.entries(destinations) as [ForecastCity,typeof destinations.seoul][];
function forecastKey(t:Journey){return t.place?[t.place.lat,t.place.lon,t.place.zone].join('/'):t.city;}
function tripClimate(f:TripForecastDay,period:'day'|'night'):Climate{
 const r=f[period]??f.night;
 if((f.rain??0)>=60)return '비·눈';
 if(!r)return '선선함';
 const base=homeClimate({...r,low:f.low,high:f.high,rain:f.rain});
 if(base==='비·눈'||base==='추움')return base;
 if((r.windKph??0)>=25&&(r.feels??r.degrees)<17)return '추움';
 return period==='day'&&f.high>=26&&f.low>=16?'따뜻함':base;
}
function useTravelPreferences(){
 const [enabled]=useScopedState('agent.personalize',true);
 const [prefs]=useScopedState('look.preferences',{style:'',color:''});
 const [fit]=useScopedState<{fit?:string}>('body.fitProfile',{});
 const [notes]=useScopedState<string[]>('agent.notes',[]),[omitted]=useScopedState<string[]>('agent.omittedMemories',[]);
 const active=enabled?notes.filter(n=>!omitted.includes(n)):[];
 // What the user said stays explicit taste in the look engine, apart from learned affinity.
 const key=active.join('\n');
 const memory=useMemo(()=>buildStyleMemory({notes:key?key.split('\n'):[]}),[key]);
 return {options:enabled?{...prefs,fit:fit.fit,memory}:{},avoidRepeats:active.some(n=>/(같은 옷|옷.*반복|여러 날.*같은).*(싫|피하|않|안 입)/.test(n))};
}
const reusable=(items:StudioGarment[],avoid:boolean)=>avoid?[]:items.filter(g=>['아우터','신발','가방'].includes(g.category)).map(g=>g.id);
const shortDate=(s:string)=>Number(s.slice(5,7))+'월 '+Number(s.slice(-2))+'일';
function TripForm({trip,prompt,save,cancel}:{trip?:Journey;prompt:string;save:(name:string,start:string,end:string,place?:ForecastPlace)=>void;cancel?:()=>void}){
 const found=cities.find(([,c])=>prompt.includes(c.name))?.[0],named=prompt.match(/(?:^|\s)([가-힣A-Za-z]{2,20})(?:으로|에서|로)?\s*(?:\d+박|여행)/);
 const dates=prompt.match(/\d{4}-\d{2}-\d{2}/g)??[],nights=prompt.match(/(\d+)\s*박/);
 const [name,setName]=useState(trip?.destination??(found?destinations[found].name:named?.[1]??'')),[start,setStart]=useState(trip?.start??dates[0]??(nights?localDate():''));
 const [end,setEnd]=useState(trip?.end??dates[1]??(nights?shiftDate(start,Number(nights[1])):''));
 const [place,setPlace]=useState<ForecastPlace|undefined>(trip?.place);
 const validPlace=!!place||Boolean(trip&&trip.destination===name);
 function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();if(validPlace&&start&&end>=start)save(name.trim(),start,end,place);}
 return <form className="journey-form adaptive-form" onSubmit={submit}><h2>{trip?'여행 수정':'새로운 여행'}</h2>
 <PlaceSearch value={name} change={v=>{setName(v);setPlace(undefined);}} choose={p=>{setName(p.name);setPlace(p);}}/>
 <DateRangePicker label="여행 기간" start={start} end={end} change={(a,b)=>{setStart(a);setEnd(b);}}/>
 <div className="journey-form-actions">{cancel&&<Button type="button" onClick={cancel}>취소</Button>}<Button disabled={!validPlace||!start||end<start} variant="primary">여행 저장</Button></div></form>;
}
export default function TripWorkspace({active=true,go}:{active?:boolean;go:(page:string)=>void}){
 const {rows,update}=useJourneys(),[focus,setFocus]=useScopedState('look.journeyFocus',''),[day,setDay]=useScopedState('look.journeyDay','');
 const [request,setRequest]=useScopedState('look.tripRequest',''),[prompt]=useState(request);
 const [form,setForm]=useState<'add'|'edit'|null>(request?'add':null),[confirm,setConfirm]=useState(false);
 const {garments,notify}=useStudio();
 const prefs=useTravelPreferences();
 const current=rows.find(t=>t.id===focus)??rows[0];
 useEffect(()=>{if(request)setRequest('');},[request,setRequest]);
 function save(name:string,start:string,end:string,place?:ForecastPlace){
   const editing=form==='edit'?current:undefined;
   if(!place&&(!editing||name!==editing.destination))return;
   const base=(variation:number,locked:string[]=[])=>arrange(garments,{occasion:'여행',weather:'선선함'},{...prefs.options,variation,locked,useWeather:false}).map(g=>g.id);
   const anchors=reusable(idsToItems(base(0),garments),prefs.avoidRepeats);
   const defaults=Array.from({length:Math.min(3,tripLength(start,end))},(_,i)=>({day:base(i,anchors)}));
   const previousPlace=editing?.place??(editing?.city?destinations[editing.city]:undefined);
   const samePlace=place?previousPlace?.lat===place.lat&&previousPlace.lon===place.lon&&previousPlace.zone===place.zone:editing?.destination===name;
   const next:Journey=editing?{...editing,destination:name,start,end,city:place?undefined:editing.city,place:place??editing.place,defaults:editing.defaults.length?editing.defaults:defaults,
     climateRange:samePlace?editing.climateRange:undefined,forecast:samePlace?editing.forecast:undefined,forecastLooks:samePlace?editing.forecastLooks:undefined,
     forecastAt:samePlace&&editing.start===start&&editing.end===end?editing.forecastAt:undefined}:
     {id:crypto.randomUUID(),destination:name,place,start,end,defaults,looks:{},packed:[],extra:[],excluded:[],messages:[]};
   update(old=>editing?old.map(t=>t.id===editing.id?next:t):[next,...old]);setFocus(next.id);setDay(start);setForm(null);notify('여행을 저장했어요.');
 }
 function patch(fn:(trip:Journey)=>Journey){if(current)update(old=>old.map(t=>t.id===current.id?fn(t):t));}
 return <div className="journey-workspace">
 {rows.length>1&&<nav className="journey-switch" aria-label="저장된 여행">{rows.map(t=><button key={t.id} aria-pressed={t.id===current?.id} onClick={()=>{setFocus(t.id);setDay(t.start);setForm(null);setConfirm(false);}}>{t.destination}<small>{shortDate(t.start)}</small></button>)}</nav>}
 {form||!current?<TripForm key={form==='edit'?current.id:'new'} trip={form==='edit'?current:undefined} prompt={form==='add'?prompt:''} save={save} cancel={current?()=>setForm(null):undefined}/>:<>
 <header className="journey-title"><div><h2>{current.destination}</h2><p>{shortDate(current.start)} {dayParts(current.start).short} – {shortDate(current.end)} {dayParts(current.end).short} · {tripLength(current.start,current.end)-1}박 {tripLength(current.start,current.end)}일</p></div>
 <div><IconButton aria-label="여행 추가" onClick={()=>setForm('add')}><PiPlus/></IconButton><DropdownMenu label="여행 관리" trigger={<PiDotsThree/>} items={[{label:'기간·여행지 수정',action:()=>setForm('edit')},{label:'여행 삭제',action:()=>setConfirm(true)}]}/></div></header>
 {confirm&&<div className="journey-confirm" role="group" aria-label="여행 삭제 확인"><span>{current.destination} 여행을 삭제할까요?</span><Button onClick={()=>setConfirm(false)}>유지</Button><Button onClick={()=>{update(old=>old.filter(t=>t.id!==current.id));setFocus('');setConfirm(false);notify('여행을 삭제했어요.');}}>삭제 확인</Button></div>}
 <JourneyDetail go={go} active={active} key={current.id} trip={current} date={boundedDate(day,current)} setDate={setDay} patch={patch}/>
 </>}</div>;
}
function JourneyDetail({trip,date,setDate,patch,active,go}:{go:(page:string)=>void;active:boolean;trip:Journey;date:string;setDate:(s:string)=>void;patch:(fn:(t:Journey)=>Journey)=>void}){
 const [personalize]=useScopedState('agent.personalize',true);
 const {mode,garments:owned,stylingGarments:allPieces,saveLook,notify,outfits,selectedIds,setSelectedIds,setEditLookId}=useStudio();
 const garments=useMemo(()=>forJourney(owned,trip.id),[owned,trip.id])
 const stylingGarments=useMemo(()=>forJourney(allPieces,trip.id),[allPieces,trip.id])
 const journal=useOutfitHistory(),[,setDraftPins]=useScopedState<string[]>('look.pinned',[]),[,setLayouts]=useScopedState<Layouts>('look-layouts',{});
 const prefs=useTravelPreferences();
 const [tool,setTool]=useState<{id:string;el:HTMLElement}|null>(null),[swap,setSwap]=useState('');
 const weather=trip.forecast?.[date];
 const period="day" as const;
 const dayLocked=!!trip.lockedDays?.includes(date),pins=pinsAt(trip,date,period);
 const [,setNotes]=useScopedState<string[]>('agent.notes',[]);
 const [picker,setPicker]=useState(false);
 const {draft:shared,change}=useComposerDraft();
 const draft=shared.text,photo=shared.photo,attached=stylingGarments.find(g=>g.id===shared.itemId);
 const setDraft=(text:string)=>change({text}),setPhoto=(photo:Blob|null)=>change({photo}),setAttached=(item:StudioGarment|null)=>change({itemId:item?.id??''});
 const [packing,setPacking]=useState(false);
 const [editing,setEditing]=useState(false),[chatOpen,showChat]=useState(false);
 const setChatOpen=useFocusHistory('trip:'+trip.id,showChat);
 const [photoBusy,setPhotoBusy]=useState(false),preview=usePhoto(photo);
 const [voiceConsent,setVoiceConsent]=useState(false);
 const [legacy,setLegacy]=useScopedState('trip.chat.draft.'+trip.id,'');
 useEffect(()=>{if(editing&&active&&legacy&&!draft){change({text:legacy});setLegacy('');}},[editing,active,draft,legacy,change,setLegacy]);
 const [pending,setPending]=useState(''),[partial,setPartial]=useState('');
 const [status,setStatus]=useState(''),[attempt,retry]=useState(0),[saving,setSaving]=useState(false);
 const voice=useVoiceInput(setDraft,notify);
 async function attachPhoto(file:File){setPhotoBusy(true);try{const image=await prepareImage(file);change({photo:image.original,color:image.color,itemId:''});}
   catch(e){notify(message(e));}finally{setPhotoBusy(false);}}
 const [composerSlot,setComposerSlot]=useState<HTMLElement|null>(null);
 useLayoutEffect(()=>setComposerSlot(document.getElementById('travel-composer-slot')),[]);
 const field=useRef<HTMLTextAreaElement>(null),run=useRef<AbortController|null>(null),history=useRef(new Set(trip.messages.map(m=>m.id)));
 useEffect(()=>{if(!chatOpen)history.current=new Set(trip.messages.map(m=>m.id));},[chatOpen,trip.messages]);
 const latest=useRef({patch,garments,prefs,personalize});latest.current={patch,garments,prefs,personalize};
 const placeKey=forecastKey(trip);
 const reduced=useReducedMotion(),city=trip.place??trip.city;
 const zone=trip.place?.zone??(trip.city?destinations[trip.city].zone:undefined);
 const today=zone?new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()):localDate();
 const inRange=trip.end>=today&&trip.start<=shiftDate(today,15);
 useEffect(()=>()=>run.current?.abort(),[]);
 useEffect(()=>{
   if(!city||!inRange){setStatus('');return;}
   if(!attempt&&trip.forecastAt&&Date.now()-trip.forecastAt<3600000)return;
   const controller=new AbortController();setStatus('조회 중');
   void travelWeather(city,controller.signal).then(data=>{
     if(controller.signal.aborted)return;
     const {patch,garments,prefs}=latest.current;
     patch(t=>{if(forecastKey(t)!==placeKey)return t;const suggestions:NonNullable<Journey['forecastLooks']>={};
       Object.entries(data).forEach(([day,forecast])=>{if(!includesDay(t,day))return;
         if(forecast.day||forecast.night){
           const anchors=reusable(idsToItems(t.defaults[0]?.day??[],garments),prefs.avoidRepeats).filter(id=>tripClimate(forecast,period)!=='따뜻함'||!garments.some(g=>g.id===id&&g.category==='아우터'));
           const options=arrange(garments.filter(g=>!t.excluded.includes(g.id)),{occasion:'여행',weather:tripClimate(forecast,period)},{...prefs.options,locked:anchors,variation:(tripLength(t.start,day)-1)%3});
           (suggestions[day]??={})[period]=options.map(g=>g.id);
         }
       });return {...t,forecast:data,forecastAt:Date.now(),forecastLooks:suggestions};
     });setStatus('');
   }).catch(()=>{if(!controller.signal.aborted)setStatus('조회 실패');});
   return ()=>controller.abort();
 },[placeKey,trip.start,trip.end,inRange,attempt]);
 const reading=weather?.day??weather?.night;
 const ids=outfitAt(trip,date,period),past=(day:string)=>day<localDate()?stylingGarments:garments,items=idsToItems(ids,past(date)),bag=idsToItems(packingIds(trip,['day']),past(trip.end));
 const editBar=useRef<HTMLDivElement>(null);
 const selected=items.find(item=>item.id===tool?.id);
 useEffect(()=>{
   if(!tool)return;
   if(!active||!selected){setTool(null);return;}
   const dismiss=(e:PointerEvent)=>{
     if(e.target instanceof Element&&!e.target.closest('.journey-stage button,.journey-item-tools'))setTool(null);
   };
   const escape=(e:KeyboardEvent)=>{
     if(e.key==='Escape'){setTool(null);tool.el.focus({preventScroll:true});}
   };
   const bar=editBar.current;
   if(tool.el.matches(':focus-visible'))bar?.querySelector<HTMLButtonElement>('button:enabled')?.focus({preventScroll:true});
   bar?.scrollIntoView({block:'nearest',behavior:reduced?'instant':'smooth'});
   document.addEventListener('pointerdown',dismiss);
   document.addEventListener('keydown',escape);
   return ()=>{document.removeEventListener('pointerdown',dismiss);document.removeEventListener('keydown',escape);};
 },[tool,active,selected?.id,reduced]);
 const saved=items.length>0&&outfits.some(o=>o.garmentIds.length===items.length&&items.every(g=>o.garmentIds.includes(g.id)));
 // Context for the shared conversation (agent/workContext.ts): this day, its look and pins.
 const tripDays=(t:Journey)=>Array.from({length:tripLength(t.start,t.end)},(_,i)=>shiftDate(t.start,i));
 const [detailHost,setDetailHost]=useState<HTMLElement|null>(null);
 const dayRevision=revisionOf(ids,pins);
 useWorkContext('trip-day',active?{kind:'travel',label:trip.destination+' · '+shortDate(date),
   outfit:{ids,pinned:pins,origin:'trip',refId:trip.id},
   trip:{id:trip.id,destination:trip.destination,date,period,climate:weather?tripClimate(weather,period):undefined,locked:dayLocked},
   revision:dayRevision,ownsChat:editing||chatOpen,
   actions:{applyOutfit:(next,rev)=>{
     if(rev!==dayRevision)return {ok:false,message:'이 날짜의 코디가 바뀌었어요. 다시 요청해 주세요.'};
     if(changeDayLook(trip,date,next,period)===trip)return {ok:false,message:dayLocked?'이 날짜는 잠겨 있어요.':'고정하거나 제외한 옷 때문에 적용할 수 없어요.'};
     patch(t=>changeDayLook(t,date,next,period));return {ok:true,message:shortDate(date)+' 코디에 적용했어요.'};
   },
   applyToTrip:(day,_when,next)=>{
     if(changeDayLook(trip,day,next,period)===trip)return {ok:false,message:trip.lockedDays?.includes(day)?'그 날짜는 잠겨 있어요.':'고정하거나 제외한 옷 때문에 적용할 수 없어요.'};
     patch(t=>changeDayLook(t,day,next,period));return {ok:true,message:shortDate(day)+' 코디에 적용했어요.'};
   },
   trip:{start:trip.start,end:trip.end,days:tripDays(trip),locked:trip.lockedDays??[],lookOn:day=>outfitAt(trip,day,period)}}}:null,detailHost);
 function chooseOutfit(climate?:Climate,locked:string[]=[],variation=0,at=date,when=period){
   const forecast=trip.forecast?.[at],fixed=pinsAt(trip,at,when);
   return arrange(garments.filter(g=>!trip.excluded.includes(g.id)),{occasion:'여행',weather:climate??(forecast?tripClimate(forecast,when):'선선함')},{...prefs.options,variation,useWeather:!!forecast?.[when]||!!climate,locked:[...fixed,...locked]}).map(g=>g.id);
 }
 function shuffle(){
   if(dayLocked)return;
   const anchors=reusable(idsToItems(trip.defaults[0]?.day??[],garments),prefs.avoidRepeats).filter(id=>!weather||tripClimate(weather,period)!=='따뜻함'||!garments.some(g=>g.id===id&&g.category==='아우터'))
     .filter(id=>!items.some(g=>pins.includes(g.id)&&garments.find(x=>x.id===id)?.category===g.category));
   const count=Math.max(1,...garments.map(g=>garments.filter(other=>other.category===g.category).length));
   for(let i=1;i<=count;i++){
     const result=chooseOutfit(undefined,anchors,i);
     if(result.length&&result.join()!==ids.join()&&pins.every(id=>result.includes(id))){patch(t=>changeDayLook(t,date,result,period));return;}
   }
   notify('고정 조건을 유지할 수 있는 다른 조합이 없어요.');
 }
 function setPin(id:string){
   patch(t=>{
     if(t.lockedDays?.includes(date))return t;
     const key='pins';
     const current=outfitAt(t,date,period),previous=pinsAt(t,date,period);
     if(!current.includes(id))return t;
     const next=previous.includes(id)?previous.filter(p=>p!==id):[...previous,id];
     return {...t,looks:{...t.looks,[date]:{...t.looks[date],[period]:current}},[key]:{...t[key],[date]:next}};
   });setTool(null);
 }
 const alternatives=(id:string)=>garments.filter(g=>g.category===items.find(x=>x.id===id)?.category&&!ids.includes(g.id)&&!trip.excluded.includes(g.id)&&canWear(g));
 async function send(value=draft){
   const q=value.trim()||(attached?attached.name+' 함께 입기':photo?'이 사진처럼 내 옷으로 코디해 줘':'');if(run.current||!q)return;
   if(photo||sharedURL(q)){
     requestGarmentChat(mode,attached?.id??'',true,{returnPage:'travel',date,prompt:q,place:trip.destination,tripId:trip.id});
     if(window.history.state?.belloFocus==='trip:'+trip.id)window.history.replaceState({...window.history.state,belloFocus:undefined},'');
     showChat(false);go('home');return;
   }
   const declarations=declaredTastes(q);
   if(personalize&&declarations.length)setNotes(previous=>[...new Set([...previous,...declarations])]);
   const controller=new AbortController();run.current=controller;setPending(q);setPartial('');change({text:'',itemId:'',photo:null,color:''});setChatOpen(true);
   const at=/첫날|첫째\s*날|1일차/.test(q)?trip.start:date;
   const forecast=trip.forecast?.[at],fixed=pinsAt(trip,at,period),frozen=!!trip.lockedDays?.includes(at);
   const current=idsToItems(outfitAt(trip,at,period),garments).filter(canWear);
   let text='',next:string[]|undefined,remove:string[]=[];
   if(photo&&!attached){text='사진과 비교할 옷이 옷장에 없어요.';}else if(attached){next=chooseOutfit(undefined,[attached.id],0,at,period);text=next.includes(attached.id)?(photo?'사진 색과 가까운 ':'')+attached.name+' 중심으로 조합했어요.':'이 옷을 현재 조합에 넣을 수 없어요.';}
   else if(/같은.*(아우터|겉옷)|(?:아우터|겉옷).*그대로/.test(q)){
     const outer=current.find(g=>g.category==='아우터')??idsToItems(trip.defaults[0]?.day??[],garments).find(g=>g.category==='아우터'&&canWear(g)&&!trip.excluded.includes(g.id));
     if(outer){next=chooseOutfit(undefined,[outer.id],tripLength(trip.start,at),at,period);
       text=next.includes(outer.id)?outer.name+'를 유지한 '+shortDate(at)+' 조합이에요.':'고정한 의류와 함께 구성할 수 없어요.';}
     else text='이 여행에 정해 둔 아우터가 없어요. 내 옷에서 함께 입을 아우터를 선택해 주세요.';
   }else if(/(짐|가방).*(줄|가볍|최소)/.test(q)){
     const optional=bag.filter(g=>['가방','기타'].includes(g.category)&&!current.some(c=>c.id===g.id));
     remove=optional.map(g=>g.id);text=remove.length?'이번 코디에 필요 없는 가방·소품 '+remove.length+'개를 가져갈 옷에서 제외할 수 있어요.':'여러 날짜에 쓰는 옷은 한 번만 담았어요. 지금 더 줄일 여분의 가방·소품이 없어요.';
   }else if(/가져갈|가져가|챙길|챙겨|짐 목록/.test(q)){
     text=bag.length?'이번 여행 코디에 함께 쓰는 옷은 '+bag.map(g=>g.name).join(', ')+'예요.':'여행 날짜에 코디를 선택하면 함께 쓸 옷을 확인할 수 있어요.';
   }else if(/신발만|바지만|상의만|아우터만/.test(q)){
     const category=q.includes('신발만')?'신발':q.includes('바지만')?'하의':q.includes('상의만')?'상의':'아우터';
     const target=current.find(g=>g.category===category);
     const candidate=garments.find(g=>g.category===category&&canWear(g)&&!trip.excluded.includes(g.id)&&!current.some(item=>item.id===g.id));
     if(target&&candidate&&!fixed.includes(target.id)){next=current.map(g=>g.id===target.id?candidate.id:g.id);text=target.name+' 대신 '+candidate.name+'로 교체할 수 있어요.';}
     else text=target&&fixed.includes(target.id)?'이 옷의 고정을 먼저 해제해 주세요.':'교체할 보유 의류가 없어요.';
   }else if(/걷|걸을|편한 신발|운동화/.test(q)){
     const shoe=garments.find(g=>g.category==='신발'&&canWear(g)&&!trip.excluded.includes(g.id)&&/스니커|운동화|워킹|러닝|트레이너/.test(g.name));
     if(shoe){next=[...current.filter(g=>g.category!=='신발').map(g=>g.id),shoe.id];text='코디의 신발을 '+shoe.name+'로 골랐어요.';}
     else text='옷장에서 운동화로 확인할 수 있는 신발을 찾지 못했어요. 함께 신을 신발을 내 옷에서 선택해 주세요.';
   }else if(/따뜻|따듯|춥|추울|쌀쌀|비 오는|비가|비 오|우천|비올/.test(q)){
     const rainy=/비|우천/.test(q);next=chooseOutfit(rainy?'비·눈':'추움',current.filter(g=>['상의','하의','원피스'].includes(g.category)).map(g=>g.id),0,at,period);
     const outer=garments.find(g=>next?.includes(g.id)&&g.category==='아우터');
     text=next.length?(outer?'겹쳐 입도록 '+outer.name+' 중심으로 골랐어요.':'이날 입을 옷을 골랐어요. 추가로 겹쳐 입을 아우터는 옷장에서 찾지 못했어요.'):'먼저 옷장에 옷을 추가해 주세요.';
   }else if(/날씨|기온|예보/.test(q)){const r=(forecast?.day??forecast?.night);text=r?shortDate(at)+' 예보는 '+r.condition+', '+r.degrees+'°예요.':'이 날짜와 지역의 예보를 아직 확인할 수 없어요.';}
   else if(/코디|추천|바꿔|저녁|밤에|(?:뭐|무엇을|어떻게)\s*입|입을까/.test(q)){next=chooseOutfit((forecast?.day??forecast?.night)?tripClimate(forecast!,period):undefined,[],1,at,period);text=next.length===1?'함께 입을 다른 옷이 더 필요해요.':next.length?shortDate(at)+'에 입을 조합을 내 옷에서 골랐어요.':'먼저 옷장에 옷을 추가해 주세요.';}
   else text=shortDate(at)+' 코디에서 원하는 점을 알려주세요. 따뜻한 겉옷이나 걷기 편한 신발처럼 말해 주시면 돼요.';
   if(next&&(frozen||fixed.some(id=>!next!.includes(id)))){next=undefined;text='고정된 코디나 의류를 바꾸려면 먼저 고정을 해제해 주세요.';}
   const context={
     tripId:trip.id,destination:trip.destination,from:trip.start,to:trip.end,date:at,period,
     weather:forecast?{high:forecast.high,low:forecast.low,rain:forecast.rain,reading:forecast.day??forecast.night}:null,
     pins:fixed,dateLocked:frozen,outfit:current.map(g=>({id:g.id,name:g.name.slice(0,60),ownership:g.ownership??'owned'})),bag:bag.map(g=>g.name.slice(0,60)),bagCount:bag.length,
     previous:trip.messages.slice(-4).map(m=>[m.date,m.question.slice(0,220),m.answer.slice(0,240)]),
   };
   // Keep a parseable context within the on-device model's input budget.
   while(JSON.stringify(context).length>1800&&context.previous.length>1)context.previous.shift();
   while(JSON.stringify(context).length>1800&&context.bag.length)context.bag.pop();
   try{
     const written=await streamDescription(q,[text],controller.signal,setPartial,JSON.stringify(context));controller.signal.throwIfAborted();
     patch(t=>({...t,messages:[...t.messages,{id:crypto.randomUUID(),date:at,period,question:q,answer:written??text,source:written?'기기 언어 모델':'옷장 규칙',proposal:next?.length||remove.length?{base:current.map(g=>g.id),ids:next,remove}:undefined}]}));

   }catch{if(!controller.signal.aborted)notify('요청을 처리하지 못했어요. 다시 보내 주세요.');}
   finally{if(run.current===controller){run.current=null;setPending('');setPartial('');}}
 }
 const climateRange=!weather?trip.climateRange?.[date]:undefined;
 const withinHorizon=date>=today&&date<=shiftDate(today,15);
 const unavailable=!city?'날씨를 조회할 지역이 지정되지 않았어요.':!withinHorizon?'예보 제공 기간 밖이에요.':status==='조회 중'?'예보를 조회하고 있어요.':status==='조회 실패'?'예보를 불러오지 못했어요.':'이 날짜에 제공된 예보가 없어요.';
 const dayMetrics=[
   {label:'체감',value:reading?.feels,unit:'°'},
   {label:'바람',value:reading?.windKph==null?undefined:Math.round(reading.windKph/3.6*10)/10,unit:' m/s'},
   {label:'강수확률',value:weather?.rain,unit:'%'},
 ].filter(m=>m.value!=null);
 const weatherApplied=!!reading&&!!trip.forecastLooks?.[date]?.[period]&&!trip.looks[date]?.[period];
 const summary=items.slice(0,2).map(g=>g.name).join(' · ');
 const reason=items.length===1?'지금은 '+items[0]!.name+' 한 점만 있어요. 함께 입을 옷을 더 골라 주세요.':items.length?(weatherApplied?'예보에 맞춰 '+summary+' 조합을 골랐어요.':
   trip.looks[date]?.[period]?summary+' 중심으로 저장한 조합이에요.':summary+' 중심으로 골랐어요. 날씨는 아직 반영하지 않았어요.'):
   garments.length?'다른 여행 코디를 눌러 내 옷에서 조합을 골라 보세요.':'옷을 등록하면 이 여행에 입을 코디를 고를 수 있어요.';
 return <section className="journey-detail" ref={setDetailHost}>
 <TripWeatherSlider trip={trip} date={date} select={d=>{setTool(null);setSwap('');setDate(d);}}/>
 <article className="journey-day-card" aria-label={shortDate(date)+' 여행 코디'}>
 <div className="journey-day-detail" aria-label="선택한 날짜의 날씨" data-date={date}>
   <header><h3>{shortDate(date)} {dayParts(date).weekday} <span>{tripLength(trip.start,date)}일차 {weather?'예보':climateRange?'과거 기후':'날씨'}</span></h3>
   </header>
   {weather?<>{reading&&<p className="journey-reading"><WeatherArt reading={reading}/><b>{reading.degrees}°</b> {reading.condition}</p>}
     {dayMetrics.length>0&&<dl>{dayMetrics.map(m=><div key={m.label}><dt>{m.label}</dt><dd>{m.value}{m.unit}</dd></div>)}</dl>}</>:
     climateRange?<p>{climateRange.referenceYears.join('–')}년 기준 · 통상 최저 {climateRange.typicalLow}° · 최고 {climateRange.typicalHigh}°</p>:
     <p role="status">{withinHorizon&&status==='조회 중'&&<Spinner/>}{unavailable}</p>}
   {withinHorizon&&status==='조회 실패'&&<Button onClick={()=>retry(n=>n+1)}>{weather?'저장된 예보 · 다시 조회':'다시 조회'}</Button>}
 </div>
 {items.length>0&&<div className="journey-stage" data-date={date} data-period={period} ><LookThumbnail items={items} portrait selected={tool?.id} pinned={pins} select={(id,el)=>setTool(tool?.id===id?null:{id,el})}/></div>}
 {tool&&selected?<div ref={editBar} className="journey-item-tools" role="group" aria-label={selected.name+' 편집'}>
   <button type="button" disabled={dayLocked} aria-pressed={pins.includes(tool.id)} onClick={()=>setPin(tool.id)}>
     {pins.includes(tool.id)?<PiPushPinFill/>:<PiPushPin/>}{pins.includes(tool.id)?'고정 해제':'고정'}
   </button>
   <button type="button" disabled={dayLocked||pins.includes(tool.id)||!alternatives(tool.id).length} onClick={()=>{setSwap(tool.id);setTool(null);}}><PiArrowsClockwise/>교체</button>
   <button type="button" onClick={()=>{setAttached(selected);setTool(null);setChatOpen(true);}}><PiSparkle/>AI 수정</button>
   <button type="button" aria-label="선택 해제" onClick={()=>{setTool(null);tool.el.focus({preventScroll:true});}}><PiX/></button>
 </div>:
 <div className="journey-outfit-actions"><Button aria-pressed={editing} onClick={()=>setEditing(v=>!v)}>{editing?'편집 마치기':'여행 코디 편집'}</Button>
 {(items.length>0||selectedIds.length>0||bag.length>0)&&<DropdownMenu label="날짜별 코디 편집" trigger={<PiDotsThree/>} items={[
   ...(bag.length?[{label:'준비물 보기',action:()=>setPacking(true)}]:[]),
   ...(items.length?[{label:'직접 코디에서 열기',action:()=>{journal.checkpoint('여행 코디 불러오기');setEditLookId(null);setSelectedIds(items.map(g=>g.id));setDraftPins(pins);setLayouts(old=>({...old,draft:{}}));go('direct');}}]:[]),
   ...(!dayLocked&&selectedIds.length&&selectedIds.every(id=>garments.some(g=>g.id===id)&&!trip.excluded.includes(id))&&pins.every(id=>selectedIds.includes(id))?[{label:'현재 편집 코디를 이 날짜에 적용',action:()=>patch(t=>changeDayLook(t,date,selectedIds,period))}]:[])
 ]}/>}
 {items.length>0&&<IconButton aria-label={dayLocked?'날짜 고정 해제':'날짜 고정'} title={dayLocked?'날짜 고정 해제':'날짜 고정'} aria-pressed={dayLocked} data-locked={dayLocked||undefined} onClick={()=>patch(t=>toggleDayLock(t,date))}>{dayLocked?<PiLockSimple/>:<PiLockSimpleOpen/>}</IconButton>}
 {garments.length>0&&<IconButton aria-label="다른 여행 코디" disabled={dayLocked} onClick={shuffle}><PiArrowsClockwise/></IconButton>}
 {items.length>0&&<IconButton aria-label={saved?'저장됨':'여행 코디 저장'} disabled={saving||saved} onClick={async()=>{setSaving(true);try{await saveLook(trip.destination+' · '+shortDate(date),items.map(g=>g.id));}catch{notify('코디 저장에 실패했어요.');}finally{setSaving(false);}}}>{saving?<Spinner/>:saved?<PiCheck className="morph-done"/>:<PiBookmarkSimple/>}</IconButton>}</div>}
 {swap&&<BottomSheet title="여행 의류 교체" onClose={()=>setSwap('')}><WardrobeGrid compact items={alternatives(swap)} onPick={g=>{patch(t=>changeDayLook(t,date,outfitAt(t,date,period).map(id=>id===swap?g.id:id),period));setSwap('');}}/></BottomSheet>}
 <SignatureResponse text={reason} identity={'trip-reason:'+trip.id+date} phase="complete"/>
 </article>
 {(weather||climateRange)&&<details className="journey-sources"><summary>날씨 출처</summary>
   {weather&&<p><a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a> · 기온 반올림{trip.forecastAt?' · '+new Date(trip.forecastAt).toLocaleString('ko-KR',{timeZone:zone,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})+' 현지 시각 조회':''}</p>}
   {climateRange&&<p>{climateRange.source} · {climateRange.referenceYears.join('–')}년</p>}
 </details>}
 {/* Packing list, derived from the day looks: one line per garment however many days use it, the days it is
     worn, and a check that is saved on the trip. Changing a day's look updates the list on the next render;
     checks for pieces no longer in any look are kept but not counted. */}
 {packing&&bag.length>0&&<BottomSheet title="여행 준비물" onClose={()=>setPacking(false)}>{(()=>{
   const usage=new Map<string,number[]>();
   tripDays(trip).forEach((day,i)=>{for(const id of outfitAt(trip,day,period)){const list=usage.get(id)??[];if(!list.includes(i+1))list.push(i+1);usage.set(id,list);}});
   const packed=bag.filter(g=>trip.packed.includes(g.id)).length;
   const order=['아우터','상의','원피스','하의','신발','가방','기타'];
   const sorted=[...bag].sort((a,b)=>order.indexOf(a.category)-order.indexOf(b.category));
   return <section className="journey-packing" aria-label="여행 준비물">
     <header><h3>준비물</h3><small aria-live="polite">{bag.length}벌 중 <RollingNumber value={packed}/>벌 챙김</small></header>
     <ul>{sorted.map(g=>{const done=trip.packed.includes(g.id),days=usage.get(g.id)??[];
       return <li key={g.id}><label data-done={done||undefined}>
         <input type="checkbox" checked={done} onChange={()=>patch(t=>({...t,packed:done?t.packed.filter(id=>id!==g.id):[...t.packed,g.id]}))}/>
         <span className="packing-photo"><GarmentPhoto item={g} cutout/></span>
         <span className="packing-name">{g.name}<small>{days.length?days.map(d=>d+'일차').join(' · '):'추가한 옷'}{days.length>1?' · '+days.length+'번 입어요':''}</small></span>
       </label></li>;})}</ul>
   </section>;
 })()}</BottomSheet>}
 {active&&(editing||chatOpen)&&composerSlot&&createPortal(<FocusChat typing={!!draft} open={chatOpen&&active} close={()=>{field.current?.blur();setChatOpen(false);}} subtitle={trip.destination+' · '+shortDate(date)} suggestions={!trip.messages.length&&!pending&&<ChatSuggestions prompts={tripSuggestions({destination:trip.destination,dateLabel:shortDate(date),period,sky:reading?.sky,hasAttachment:!!attached,hasOutfit:!!items.length,hasGarments:!!garments.length,hasBag:!!bag.length,locked:dayLocked})} choose={prompt=>{void send(prompt);}}/>} composer={<Composer field={field} text={draft} change={setDraft} placeholder="bello와 여행 준비하기" expanded={chatOpen} open={()=>setChatOpen(true)} busy={!!pending} reading={photoBusy} submit={()=>void send()} cancel={()=>{run.current?.abort();setDraft(pending);}} preview={preview} attach={attachPhoto} voice={voice.supported?()=>{if(voice.listening||voice.localVoice.current)voice.dictate();else setVoiceConsent(true);}:undefined} listening={voice.listening} pickGarment={()=>setPicker(true)} hasGarments={!!garments.length} attachment={photo?(attached?'사진 색과 가까운 옷 · '+attached.name:'참고 사진'):attached?.name} remove={()=>{setAttached(null);setPhoto(null);}}/>}>{trip.messages.at(-1)?.source==='옷장 규칙'&&<small className="focus-status">AI에 연결되지 않아 내 옷장 정보로 답했어요.</small>}{trip.messages.map(m=><article key={m.id}><UserMessage text={m.question}/><div className="dialogue-answer"><BelloSymbol/><SignatureResponse identity={m.id} text={m.answer} historical={history.current.has(m.id)} streamed={m.source==='기기 언어 모델'} phase="complete"/></div>{m.proposal&&<Button disabled={m.proposal.applied||!includesDay(trip,m.date)||!!trip.lockedDays?.includes(m.date)||(!!m.proposal.ids&&pinsAt(trip,m.date,period).some(id=>!m.proposal?.ids?.includes(id)))} onClick={()=>{patch(t=>{
   const offer=t.messages.find(turn=>turn.id===m.id)?.proposal;if(!offer||offer.applied||!includesDay(t,m.date))return t;
   const protectedIds=new Set([...(t.lockedDays??[]).flatMap(d=>[...outfitAt(t,d,'day'),...outfitAt(t,d,'night')]),...Object.values(t.pins??{}).flat(),...Object.values(t.nightPins??{}).flat()]);
   if(offer.remove?.some(id=>protectedIds.has(id))||offer.ids?.some(id=>!garments.some(g=>g.id===id&&canWear(g)))){notify('옷장이나 고정 상태가 바뀌었어요. 다시 요청해 주세요.');return t;}
   if(offer.base&&offer.base.join()!==outfitAt(t,m.date,period).join()){notify('이 날짜의 코디가 변경됐어요. 다시 요청해 주세요.');return t;}
   const changed=offer.ids?changeDayLook(t,m.date,offer.ids,period):t;
   if(offer.ids&&changed===t)return t;
   return {...changed,excluded:[...new Set([...changed.excluded.filter(id=>!offer.ids?.includes(id)),...(offer.remove??[])])],messages:t.messages.map(turn=>turn.id===m.id?{...turn,proposal:{...offer,applied:true}}:turn)};
 });setDate(m.date);}}>{m.proposal.applied?'적용됨':'제안 적용'}</Button>}</article>)}
 {pending&&<article><UserMessage text={pending}/><div className="dialogue-answer"><BelloSymbol/><SignatureResponse identity={'trip-stream:'+trip.id+trip.messages.length} text={partial||'여행 코디를 확인하고 있어요.'} phase={partial?'streaming':'thinking'}/></div></article>}</FocusChat>,composerSlot)}
 {voiceConsent&&<BottomSheet title="음성으로 요청" onClose={()=>setVoiceConsent(false)}><p>브라우저 음성 인식 서비스로 이번 음성을 보내 텍스트로 입력할까요?</p><Button onClick={()=>{setVoiceConsent(false);voice.dictate();}}>이번 요청에 음성 사용</Button></BottomSheet>}
 {picker&&<BottomSheet title="함께 입을 옷" onClose={()=>setPicker(false)}><WardrobeGrid compact colorFilter onPick={g=>{setAttached(g);setPhoto(null);setPicker(false);setChatOpen(true);}}/></BottomSheet>}
 </section>;
}
