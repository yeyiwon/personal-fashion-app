import {useRef,useState} from 'react';
import {useScopedState,useStudio} from '../studio';
import {localDate} from '../lookEngine';
import type {WearEntry} from '../styleJournal';
import {useOutfitHistory,type Layouts} from '../outfitHistory';
import {requestGarmentChat,tryOnHome} from './homeSelection';
import {ChatSuggestions} from './ChatSuggestions';
import Composer from './Composer';
import {FocusChat,useFocusHistory} from './FocusChat';

export function RecordComposer({page,active,go}:{page:string;active:boolean;go:(page:string)=>void}){
 const {mode,stylingGarments,outfits,setSelectedIds,setEditLookId}=useStudio();
 const [day]=useScopedState('look.day',localDate()),[entries]=useScopedState<WearEntry[]>('look.wear',[]);
 const [savedId]=useScopedState('look.stackSelection',''),[locks]=useScopedState<Record<string,string[]>>('canvas-locks',{});
 const [,setPins]=useScopedState<string[]>('look.pinned',[]),[,setLayouts]=useScopedState<Layouts>('look-layouts',{});
 const journal=useOutfitHistory();
 const [draft,setDraft]=useScopedState('records.chat.draft',''),[open,show]=useState(false);
 const setOpen=useFocusHistory('timeline',show),input=useRef<HTMLTextAreaElement>(null),sending=useRef(false);
 const wear=entries.filter(e=>e.date===day).at(-1);
 const saved=page==='saved'?(outfits.find(o=>o.id===savedId)??[...outfits].sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0]):undefined;
 const contextIds=saved?.garmentIds??wear?.garmentIds??[];
 const replacement=stylingGarments.filter(g=>contextIds.includes(g.id)&&!(saved&&locks[saved.id]?.includes(g.id)))
   .sort((a,b)=>Number(b.category==='신발')-Number(a.category==='신발'))
   .find(g=>stylingGarments.some(other=>!contextIds.includes(other.id)&&other.category===g.category&&other.condition!=='수선 필요'&&(!other.ownership||other.ownership==='owned')));
 const prompts=[...(saved||wear?replacement?['이 코디에서 '+replacement.category+'만 바꿔 줘']:[]:[]),
   saved?'이 코디의 색 조합 보여줘':wear?'이날 입은 코디 보여줘':'지난번에 입었던 코디 다시 보여줘'];
 function send(question:string){
   if(sending.current||!question.trim())return;
   sending.current=true;
   const row=saved?undefined:/지난번|최근/.test(question)?entries.filter(e=>e.date<=day).sort((a,b)=>a.date.localeCompare(b.date)).at(-1):wear;
   const ids=(saved?.garmentIds??row?.garmentIds??[]).filter(id=>stylingGarments.some(g=>g.id===id));
   const record={date:row?.date??day,wearId:row?.id,savedId:saved?.id,weather:row?.weather?.condition,source:page==='saved'?'saved' as const:'wear' as const,prompt:question.trim()};
   if(ids.length){
     journal.checkpoint('기록 코디 불러오기');setSelectedIds(ids);setEditLookId(null);
     setPins(saved?(locks[saved.id]??[]).filter(id=>ids.includes(id)):[]);
     setLayouts(old=>({...old,draft:saved?{...old[saved.id]}:{}}));tryOnHome(mode,ids);
   }
   requestGarmentChat(mode,ids[0]??'',true,record);
   setDraft('');input.current?.blur();
   if(history.state?.belloFocus==='timeline')history.replaceState({...history.state,belloFocus:undefined},'');
   show(false);go('home');sending.current=false;
 }
 return <FocusChat open={open&&active} close={()=>setOpen(false)} typing={!!draft}
   subtitle={saved?.name??day} suggestions={<ChatSuggestions prompts={prompts} choose={send}/>}
   composer={<Composer field={input} text={draft} change={setDraft} expanded={open} open={()=>setOpen(true)} busy={false} reading={false}
   submit={()=>send(draft)} cancel={()=>{}} listening={false} hasGarments={false} pickGarment={()=>{}} remove={()=>{}}/>}>{null}</FocusChat>;
}
