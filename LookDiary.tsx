import { recordInGroup } from './learning/recorder';
import { lookKey } from './outfitHarmony';
import {useGarmentStyling} from './ui/GarmentActions';
import {WardrobeGrid} from './WardrobeGrid';
import {BottomSheet} from './ui/choices';
import {lookTitle} from './styleJournal';
import {WeatherArt} from './ui/WeatherArt';
import { Select } from "./ui/choices";

import {fashionColor} from './fashionColors';
import CalendarGrid from './ui/Calendar';
import { Button, IconButton } from './ui/controls';
import { useEffect, useRef, useState, useMemo, type FormEvent } from 'react';
import {
  useStudio,
  useScopedState,
  type PageProps } from './studio';
import { Icon } from './presentation';
import LookThumbnail from './LookThumbnail';
import type {StudioGarment} from './studio';
import type {Layout,Layouts} from './outfitHistory';
import {

  dateAtNoon,
  dayParts,
  dayText,
  idsToItems,
  localDate,
} from './lookEngine';
import TripWorkspace from './TripWorkspace';
import {useJourneys,includesDay,outfitAt} from './journeys';
import { motion, AnimatePresence } from 'motion/react';
import { LookHead } from './Looks';

import { outfitLensColor, wornDays, plansForDate, type OutfitPlan, type WearEntry as WearEvent } from './styleJournal';
import {loadHomeWeather, weatherSource, freshReading, type Reading, type Source} from './homeWeatherData';
import {PiSuitcaseRolling,PiDotsThree,PiNoteBlank,PiCalendarBlank,PiCalendarPlus} from 'react-icons/pi';
import {DropdownMenu} from './ui/choices';
const dayTitle = dayText;
/** Names saved before the weekday lost its brackets ("12월 7일 (월)") still count as the default name. */
const legacyTitle = (date: string) => dateAtNoon(date).toLocaleDateString('ko-KR',{month:'long',day:'numeric',weekday:'short'});
/** The day heading stays mounted while the date changes; only the text rolls, in the direction of travel. */
function DayHeading({date}:{date:string}){
  const prev=useRef(date);const dir=date>=prev.current?1:-1;
  useEffect(()=>{prev.current=date;},[date]);
  const p=dayParts(date);
  return <h2 className="day-heading" aria-live="polite"><AnimatePresence initial={false} mode="popLayout" custom={dir}>
    <motion.span key={date} custom={dir} variants={{enter:(d:number)=>({y:d*18,opacity:0}),center:{y:0,opacity:1},exit:(d:number)=>({y:-d*18,opacity:0})}}
      initial="enter" animate="center" exit="exit" transition={{duration:.2,ease:[.2,.8,.2,1]}}>
      {p.date}<small>{p.weekday}</small></motion.span></AnimatePresence></h2>;
}
function WearCollage({items,layout}:{items:StudioGarment[];layout?:Layout}){
  if(!items.length)return null;
  return <div className="journal-collage"><LookThumbnail items={items} layout={layout}/></div>;
}
type WearDraft={date:string;editingId?:string;ids:string[];name:string;note:string};
function Wear({ go, editing, finish }: Pick<PageProps, 'go'> & {editing?:WearEvent; finish?:(day:string)=>void}) {
  const { garments, outfits, selectedIds, notify, mode } = useStudio();
  const [entries, setEntries] = useScopedState<WearEvent[]>('look.wear', []);
  const [selectedDay,setSelectedDay] = useScopedState('look.day', localDate());
  const day=editing?.date ?? selectedDay;
  const [savedDraft,storeDraft]=useScopedState<WearDraft|null>('look.pendingWear',null);
  const resume=savedDraft?.date===day&&savedDraft.editingId===editing?.id?savedDraft:null;
  const [picker,setPicker]=useState(false), [choosing,setChoosing]=useState(false), [memo,setMemo]=useState(!!(resume?.note||editing?.note));
  const [observed, setObserved] = useScopedState<Reading|null>('home.weather.observed',null);
  const [savedSource] = useScopedState<Source|null>('home.weather.source',null);
  const source = weatherSource(savedSource);
  const stored = editing?.weather ?? entries.find(row=>row.date===day && row.weather)?.weather;
  const fresh = freshReading(observed,source);
  useEffect(()=>{
    if (stored || day!==localDate() || fresh) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(()=>controller.abort(),16000);
    void loadHomeWeather(source,controller.signal).then(data=>{
      if (!controller.signal.aborted) setObserved(data);
    }).catch(()=>{}).finally(()=>window.clearTimeout(timeout));
    return ()=>{ controller.abort(); window.clearTimeout(timeout); };
  },[day,source,stored,fresh,setObserved]);
  const [draftId,setDraftId]=useScopedState('look.wearDraftId','');
  const fromSaved=!editing && outfits.find(o=>o.id===draftId);
  const initialIds=idsToItems(fromSaved?fromSaved.garmentIds:selectedIds,garments).map(g=>g.id);
  useEffect(()=>{if (draftId) setDraftId('');},[draftId,setDraftId]);
  const [picked, setPicked] = useState<string[]>(fromSaved?initialIds:resume?.ids??editing?.garmentIds??initialIds);
  const [name, setName] = useState(fromSaved?fromSaved.name:resume?.name??editing?.name??'');
  const [note, setNote] = useState(fromSaved?'':resume?.note??editing?.note??'');
  const wearable=outfits.filter(o=>o.garmentIds.length>0&&o.garmentIds.every(id=>garments.some(g=>g.id===id)));
  function updateDraft(ids:string[],title:string,memo:string) {
    setPicked(ids);setName(title);setNote(memo);
    storeDraft({date:day,editingId:editing?.id,ids,name:title,note:memo});
  }
  function cancel(){storeDraft(null);finish?.(selectedDay);}
  function chooseOutfit(id: string) {
    const outfit = wearable.find((o) => o.id === id);
    if (outfit) {
      updateDraft(idsToItems(outfit.garmentIds, garments).map(g=>g.id),outfit.name,note);
    }
  }
  const weather=stored ?? (fresh && observed && localDate(new Date(observed.at))===day ? observed : undefined);
  function save(event: FormEvent) {
    event.preventDefault();
    const items = idsToItems(picked, garments);
    if (!items.length || !day || day > localDate()) return;
    const row: WearEvent = {
      id: editing?.id ?? crypto.randomUUID(),
      weather,
      wornColor: editing?.wornColor && editing.garmentIds.join()===items.map(g=>g.id).join() ? editing.wornColor : outfitLensColor(items),
      date: day,
      name: name.trim() || dayTitle(day),
      note: note.trim(),
      garmentIds: items.map((g) => g.id),
    };
    setEntries(prev => editing ? prev.map(old=>old.id===editing.id?row:old) : [...prev,row]);
    // Wearing a recommended look is an outcome of that session (when one is open on home).
    if(!editing)recordInGroup(mode,'home','worn',{ids:row.garmentIds,candidateId:lookKey(row.garmentIds)});
    storeDraft(null);setSelectedDay(day);
    notify('착용 기록을 저장했어요.');
    if(finish) finish(day); else go('wear');
  }
  return (
    <>
      {!finish && <LookHead
        title="착용 기록"
        text="그날 입은 옷과 기억하고 싶은 한 줄을 남겨요."
      />}
      {garments.length ? (
        <form className="lk-diaryform" onSubmit={save}>
          {!finish && <h2>{dayTitle(day)}</h2>}
          {weather && <div className="wear-weather"><WeatherArt reading={weather}/>{weather.label} · {weather.degrees}° {weather.condition}</div>}
          <div className="wear-piece-heading"><b>입은 옷</b><small>{picked.length}벌</small></div>
          <WearCollage items={idsToItems(picked,garments)}/>
          <div className="wear-tools"><Button type="button" onClick={()=>setPicker(true)}>{picked.length?'의류 변경':'입은 옷 선택'}</Button>
            {!!wearable.length&&<Button type="button" onClick={()=>setChoosing(!choosing)}>저장한 코디 불러오기</Button>}
          </div>
          {choosing&&<Select aria-label="저장한 코디 선택" value="" onValueChange={id=>{chooseOutfit(id);setChoosing(false);}}><option value="" disabled>코디 선택</option>{wearable.map(o=><option key={o.id} value={o.id}>{lookTitle(o)}</option>)}</Select>}
          {memo ? <label className="lk-label">메모<textarea value={note} maxLength={300} onChange={e=>updateDraft(picked,name,e.target.value)} /></label> : <button className="wear-memo" type="button" onClick={()=>setMemo(true)}><PiNoteBlank/>메모 남기기</button>}
          {picker && <BottomSheet title="입은 옷 변경" onClose={()=>setPicker(false)}><div className="wc wear-picker"><WardrobeGrid compact marked={picked} onPick={g=>updateDraft(picked.includes(g.id)?picked.filter(id=>id!==g.id):[...picked,g.id],name,note)}/></div><Button type="button" onClick={()=>setPicker(false)}>선택 완료</Button></BottomSheet>}
          <footer className="wear-commit">{finish&&<Button type="button" onClick={cancel}>취소</Button>}<Button variant="primary"
            className="lk-main"
            disabled={!picked.length || !day || day > localDate()}
          >
            착용 기록 저장
          </Button></footer>
        </form>
      ) : (
        <div className="lk-empty">
          <h2>먼저 옷을 등록해 주세요</h2>
          <Button variant="primary" className="lk-main" onClick={() => go('register')}>
            옷 등록
          </Button>
        </div>
      )}
      {!garments.length&&finish&&<Button onClick={cancel}>취소</Button>}
    </>
  );
}

function Calendar({ go }: Pick<PageProps, 'go'>) {
  const style=useGarmentStyling(go);
  const { garments, outfits, notify, setSelectedIds, setEditLookId } = useStudio();
  const [entries, setEntries] = useScopedState<WearEvent[]>('look.wear', []);
  const [selected, setSelected] = useScopedState('look.day', localDate());
  const {rows:journeys}=useJourneys();
  const [,setFocus]=useScopedState('look.journeyFocus','');
  const [,setTravelDay]=useScopedState('look.journeyDay','');
  const [removing,setRemoving]=useState('');
  const active=selected || localDate();
  const [draftId]=useScopedState('look.wearDraftId','');
  const [pending]=useScopedState<WearDraft|null>('look.pendingWear',null);
  const [editor,setEditor]=useState<WearEvent|'new'|null>(()=>draftId?'new':pending?.date===active?(pending.editingId?entries.find(e=>e.id===pending.editingId)??null:'new'):null);
  useEffect(()=>{if(draftId)setEditor('new');},[draftId]);
  const [plans,setPlans]=useScopedState<OutfitPlan[]>('look.plans',[]);
  const [planning,setPlanning]=useState(false);
  const days=useMemo(()=>wornDays(entries,garments),[entries,garments]);
  const chosen=entries.filter(row=>row.date===active);
  const [wearId,setWearId]=useState('');
  const visibleWear=chosen.find(row=>row.id===wearId)??chosen.at(-1);
  const wornColor=days.get(active)?.color;
  const scheduled=plansForDate(active,plans,outfits);
  const dayTrips=journeys.filter(trip=>includesDay(trip,active));
  function select(date:string){setSelected(date);setEditor(null);setRemoving('');}
  const [layouts]=useScopedState<Layouts>('look-layouts',{});
  function photos(ids:string[],layout?:Layout) {
    return <WearCollage items={idsToItems(ids,garments)} layout={layout}/>;
  }
  return <>
    <div className="journal-month"><CalendarGrid value={active} change={select} dayTitle={dayTitle} trips={journeys}
      countForDay={date=>days.get(date)?.count??0} colorForDay={date=>days.get(date)?.color} planned={date=>plansForDate(date,plans,outfits).length>0}
      thumbForDay={date=>{
        // Worn first; a plan shows only when nothing was worn, and is drawn as a plan.
        const worn=entries.filter(row=>row.date===date).at(-1);
        if(worn&&idsToItems(worn.garmentIds,garments).length)return {node:<LookThumbnail items={idsToItems(worn.garmentIds,garments)}/>,planned:false};
        const plan=plansForDate(date,plans,outfits)[0];
        return plan?{node:<LookThumbnail items={idsToItems(plan.garmentIds,garments)} layout={layouts[plan.id]}/>,planned:true}:null;
      }}/></div>
    <section className="journal-day">
      <header><DayHeading date={active}/>{active<=localDate() && !editor &&
        <IconButton aria-label="착장 기록 추가" onClick={()=>setEditor('new')}><Icon name="plus"/></IconButton>}</header>
      {editor ? <Wear key={editor==='new'?'new':editor.id} editing={editor==='new'?undefined:editor} go={go} finish={select}/> : <motion.div key={active} className="journal-day-body" initial={{opacity:.4}} animate={{opacity:1}} transition={{duration:.18,ease:[.2,.7,.2,1]}}>
        {wornColor&&<p className="journal-worn-color"><i aria-hidden="true" style={{backgroundColor:wornColor}}/>착장 대표색 · {fashionColor(wornColor).name}</p>}
        {dayTrips.map(trip=>{
          const ids=outfitAt(trip,active,'day');
          return <div className="travel-day-preview" key={trip.id}>
            <button type="button" className="trip-return" onClick={()=>{setFocus(trip.id);setTravelDay(active);go('travel');}}><PiSuitcaseRolling/><span>{trip.destination} 여행<small>{trip.start} – {trip.end}</small></span><Icon name="right"/></button>
            {idsToItems(ids,garments).length>0&&<><small>여행 추천 코디</small>{photos(ids)}</>}
          </div>;
        })}
        {chosen.length>1&&<nav className="wear-sequence" aria-label="이날의 착장">{chosen.map((entry,i)=><Button key={entry.id} aria-pressed={entry.id===visibleWear?.id} onClick={()=>setWearId(entry.id)}>착장 {i+1}</Button>)}</nav>}
        {(visibleWear?[visibleWear]:[]).map(row=><article className="journal-entry" key={row.id}>
          <div className="journal-entry-top"><strong>{row.name===dayTitle(active)||row.name===legacyTitle(active)?'':row.name}</strong>
            <DropdownMenu label="기록 더보기" trigger={<PiDotsThree/>} items={[...(row.garmentIds.some(id=>garments.some(g=>g.id===id))?[{label:'이 착장 다시 입기',action:()=>{setEditLookId(null);setSelectedIds(idsToItems(row.garmentIds,garments).map(g=>g.id));go('direct');}},
            {label:'이 착장을 AI로 수정',action:()=>{const pieces=idsToItems(row.garmentIds,garments);setEditLookId(null);style(pieces[0],true,pieces.map(g=>g.id),[],{date:row.date,wearId:row.id,weather:row.weather?.condition});}}]:[]),
            {label:'기록 수정',action:()=>setEditor(row)},{label:'기록 삭제',action:()=>setRemoving(row.id)}]}/></div>
          {photos(row.garmentIds)}
          {row.weather && <p>{row.weather.label} · {row.weather.condition} {row.weather.degrees}°</p>}
          {row.note && <p><PiNoteBlank/>{row.note}</p>}
          {removing===row.id && <div><Button onClick={()=>setRemoving('')}>유지</Button><Button onClick={()=>{setEntries(prev=>prev.filter(r=>r.id!==row.id));setRemoving('');notify('기록을 삭제했어요.');}}>삭제 확인</Button></div>}
        </article>)}
        {scheduled.map(o=><article key={o.id} className="journal-entry journal-plan"><div className="journal-entry-top"><small>예정 코디 · {lookTitle(o)}</small>
            <DropdownMenu label="계획 더보기" trigger={<PiDotsThree/>} items={[{label:'코디 편집',action:()=>{setEditLookId(o.id);setSelectedIds(o.garmentIds);go('direct');}},
              {label:'계획 삭제',action:()=>{setPlans(prev=>prev.filter(p=>!(p.date===active&&p.outfitId===o.id)));notify('계획을 지웠어요.');}}]}/></div>
          {photos(o.garmentIds,layouts[o.id])}
          {active<=localDate() && <Button onClick={()=>{setSelectedIds(o.garmentIds);setEditor('new');}}>입었어요 · 착용 기록으로 남기기</Button>}</article>)}
        {/* Planning a day: choose one of the saved looks. Plans stay plans until recorded as worn. */}
        {active>=localDate()&&outfits.length>0&&<Button className="journal-plan-add" onClick={()=>setPlanning(true)}><PiCalendarPlus/>{scheduled.length?'다른 코디도 계획하기':'이날 입을 코디 계획하기'}</Button>}
        {planning&&<BottomSheet title={dayTitle(active)+' 코디 계획'} onClose={()=>setPlanning(false)}>
          <div className="plan-picker">{outfits.filter(o=>!scheduled.some(s=>s.id===o.id)).map(o=><button type="button" key={o.id} onClick={()=>{setPlans(prev=>[...prev,{date:active,outfitId:o.id}]);setPlanning(false);notify(dayTitle(active)+'에 계획했어요.');}}>
            <LookThumbnail items={idsToItems(o.garmentIds,garments)} layout={layouts[o.id]}/><span>{lookTitle(o)}</span></button>)}</div>
        </BottomSheet>}
        {!chosen.length && !scheduled.length && <div className="journal-empty"><PiCalendarBlank/><p>{active>localDate()&&!dayTrips.length?(outfits.length?'예정된 코디가 없어요. 저장한 코디로 계획할 수 있어요.':'예정된 코디가 없어요. 코디를 저장하면 날짜에 계획할 수 있어요.'):'이날 남긴 착장이 없어요.'}</p></div>}
      </motion.div>}
    </section>

  </>;
}

export function DiaryPage({ page, go,active }: PageProps & {active?:boolean}) {
  return (
    <section className="lk-screen">
      {page === 'wear-add' ? (
        <Wear go={go} />
      ) : page === 'wear' ? (
        <Calendar go={go} />
      ) : (
        <TripWorkspace active={active} go={go}/>
      )}
    </section>
  );
}
