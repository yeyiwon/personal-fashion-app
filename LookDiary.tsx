import {WardrobeGrid} from './WardrobeGrid';
import {BottomSheet} from './ui/choices';
import {lookTitle} from './styleJournal';
import {WeatherArt} from './ui/WeatherArt';
import { Select } from "./ui/choices";

import {fashionColor} from './fashionColors';
import CalendarGrid from './ui/Calendar';
import { Button, IconButton } from './ui/controls';
import { useEffect, useState, useMemo, type FormEvent } from 'react';
import {
  useStudio,
  useScopedState,
  type PageProps } from './studio';
import { GarmentPhoto, Icon } from './presentation';
import {

  dateAtNoon,
  idsToItems,
  localDate,
} from './lookEngine';
import TripWorkspace from './TripWorkspace';
import {useJourneys,includesDay,outfitAt} from './journeys';
import { motion } from 'motion/react';
import { LookHead } from './Looks';

import { outfitLensColor, wornDays, plansForDate, type OutfitPlan, type WearEntry as WearEvent } from './styleJournal';
import {loadHomeWeather, weatherSource, freshReading, type Reading, type Source} from './homeWeatherData';
import {PiSuitcaseRolling,PiDotsThree,PiNoteBlank,PiCalendarBlank} from 'react-icons/pi';
import {DropdownMenu} from './ui/choices';
const dayTitle = (date: string) =>
  dateAtNoon(date).toLocaleDateString('ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  });
function Wear({ go, editing, finish }: Pick<PageProps, 'go'> & {editing?:WearEvent; finish?:(day:string)=>void}) {
  const { garments, outfits, selectedIds, notify } = useStudio();
  const [entries, setEntries] = useScopedState<WearEvent[]>('look.wear', []);
  const [selectedDay,setSelectedDay] = useScopedState('look.day', localDate());
  const day=editing?.date ?? selectedDay;
  const [picker,setPicker]=useState(false), [choosing,setChoosing]=useState(false), [memo,setMemo]=useState(!!editing?.note);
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
  const [picked, setPicked] = useState<string[]>(editing?.garmentIds ?? initialIds);
  const [name, setName] = useState(editing?.name || (fromSaved?fromSaved.name:''));
  const [note, setNote] = useState(editing?.note ?? '');
  function chooseOutfit(id: string) {
    const outfit = outfits.find((o) => o.id === id);
    if (outfit) {
      setPicked(idsToItems(outfit.garmentIds, garments).map((g) => g.id));
      setName(outfit.name);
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
    setSelectedDay(day);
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
          <div className="wear-piece-heading"><b>입은 옷</b><Button type="button" onClick={()=>setPicker(true)}>의류 변경</Button></div>
          <div className="journal-photos">{idsToItems(picked,garments).map(g=><figure key={g.id}><GarmentPhoto item={g} cutout/><figcaption>{g.name}</figcaption></figure>)}</div>
          {!picked.length && <p>기록할 옷을 골라 주세요.</p>}
          {!!outfits.length && (choosing?<Select aria-label="저장한 코디 불러오기" value="" onValueChange={id=>{chooseOutfit(id);setChoosing(false);}}><option value="" disabled>저장한 코디 선택</option>{outfits.map(o=><option key={o.id} value={o.id}>{lookTitle(o)}</option>)}</Select>:<Button type="button" onClick={()=>setChoosing(true)}>저장한 코디 불러오기</Button>)}
          {memo ? <label className="lk-label">메모<textarea value={note} maxLength={300} onChange={e=>setNote(e.target.value)} /></label> : <Button type="button" onClick={()=>setMemo(true)}><PiNoteBlank/>메모 남기기</Button>}
          {picker && <BottomSheet title="입은 옷 변경" onClose={()=>setPicker(false)}><div className="wc wear-picker"><WardrobeGrid compact marked={picked} onPick={g=>setPicked(ids=>ids.includes(g.id)?ids.filter(id=>id!==g.id):[...ids,g.id])}/></div><Button type="button" onClick={()=>setPicker(false)}>선택 완료</Button></BottomSheet>}
          <Button variant="primary"
            className="lk-main"
            disabled={!picked.length || !day || day > localDate()}
          >
            착용 기록 저장
          </Button>
        </form>
      ) : (
        <div className="lk-empty">
          <h2>먼저 옷을 등록해 주세요</h2>
          <Button variant="primary" className="lk-main" onClick={() => go('register')}>
            옷 등록
          </Button>
        </div>
      )}
      {finish && <Button onClick={()=>finish(selectedDay)}>취소</Button>}
    </>
  );
}

function Calendar({ go }: Pick<PageProps, 'go'>) {
  const { garments, outfits, notify, setSelectedIds } = useStudio();
  const [entries, setEntries] = useScopedState<WearEvent[]>('look.wear', []);
  const [selected, setSelected] = useScopedState('look.day', localDate());
  const {rows:journeys}=useJourneys();
  const [,setFocus]=useScopedState('look.journeyFocus','');
  const [,setTravelDay]=useScopedState('look.journeyDay','');
  const [removing,setRemoving]=useState('');
  const active=selected || localDate();
  const [draftId]=useScopedState('look.wearDraftId','');
  const [editor,setEditor]=useState<WearEvent|'new'|null>(draftId?'new':null);
  const [plans]=useScopedState<OutfitPlan[]>('look.plans',[]);
  const days=useMemo(()=>wornDays(entries,garments),[entries,garments]);
  const chosen=entries.filter(row=>row.date===active);
  const wornColor=days.get(active)?.color;
  const scheduled=plansForDate(active,plans,outfits);
  const dayTrips=journeys.filter(trip=>includesDay(trip,active));
  function select(date:string){setSelected(date);setEditor(null);setRemoving('');}
  function photos(ids:string[]) {
    return <div className="journal-photos">{idsToItems(ids,garments).map(g=><figure key={g.id}><GarmentPhoto item={g} cutout/><figcaption>{g.name}</figcaption></figure>)}</div>;
  }
  return <>
    <div className="journal-month"><CalendarGrid value={active} change={select} dayTitle={dayTitle} trips={journeys}
      countForDay={date=>days.get(date)?.count??0} colorForDay={date=>days.get(date)?.color} planned={date=>plansForDate(date,plans,outfits).length>0}/></div>
    <motion.section className="journal-day" key={active} initial={{opacity:.6,y:4}} animate={{opacity:1,y:0}} transition={{duration:.16}}>
      <header><h2>{dayTitle(active)}</h2>{active<=localDate() && !editor &&
        <IconButton aria-label="착장 기록 추가" onClick={()=>setEditor('new')}><Icon name="plus"/></IconButton>}</header>
      {editor ? <Wear key={editor==='new'?'new':editor.id} editing={editor==='new'?undefined:editor} go={go} finish={select}/> : <>
        {wornColor&&<p className="journal-worn-color"><i aria-hidden="true" style={{backgroundColor:wornColor}}/>착장 대표색 · {fashionColor(wornColor).name}</p>}
        {dayTrips.map(trip=>{
          const ids=outfitAt(trip,active,'day');
          return <div className="travel-day-preview" key={trip.id}>
            <button type="button" className="trip-return" onClick={()=>{setFocus(trip.id);setTravelDay(active);go('travel');}}><PiSuitcaseRolling/><span>{trip.destination} 여행<small>{trip.start} – {trip.end}</small></span><Icon name="right"/></button>
            {idsToItems(ids,garments).length>0&&<><small>여행 추천 코디</small>{photos(ids)}</>}
          </div>;
        })}
        {chosen.map(row=><article className="journal-entry" key={row.id}>
          <div className="journal-entry-top"><strong>{row.name===dayTitle(active)?'':row.name}</strong>
            <DropdownMenu label="기록 더보기" trigger={<PiDotsThree/>} items={[{label:'기록 수정',action:()=>setEditor(row)},{label:'기록 삭제',action:()=>setRemoving(row.id)}]}/></div>
          {photos(row.garmentIds)}
          {row.weather && <p>{row.weather.label} · {row.weather.condition} {row.weather.degrees}°</p>}
          {row.note && <p><PiNoteBlank/>{row.note}</p>}
          {removing===row.id && <div><Button onClick={()=>setRemoving('')}>유지</Button><Button onClick={()=>{setEntries(prev=>prev.filter(r=>r.id!==row.id));setRemoving('');notify('기록을 삭제했어요.');}}>삭제 확인</Button></div>}
        </article>)}
        {scheduled.map(o=><article key={o.id} className="journal-entry"><small>예정 코디</small>{photos(o.garmentIds)}
          {active<=localDate() && <Button onClick={()=>{setSelectedIds(o.garmentIds);setEditor('new');}}>착용 기록으로 남기기</Button>}</article>)}
        {!chosen.length && !scheduled.length && <div className="journal-empty"><PiCalendarBlank/><p>{active>localDate()&&!dayTrips.length?'예정된 코디가 없어요.':'이날 남긴 착장이 없어요.'}</p></div>}
      </>}
    </motion.section>

  </>;
}

export function DiaryPage({ page, go }: PageProps) {
  return (
    <section className="lk-screen">
      {page === 'wear-add' ? (
        <Wear go={go} />
      ) : page === 'wear' ? (
        <Calendar go={go} />
      ) : (
        <TripWorkspace />
      )}
    </section>
  );
}
