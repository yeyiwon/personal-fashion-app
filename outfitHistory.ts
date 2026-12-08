import {useScopedState,useStudio,wardrobePrefix} from './studio';
import {firstConditions,type Conditions} from './lookEngine';
import {tryOnHome} from './agent/homeSelection';
import {recordInGroup} from './learning/recorder';

export type Spot={x:number;y:number;scale?:number;angle?:number;layer?:number};
export type Layout=Record<string,Spot>;
export type Layouts=Record<string,Layout>;
type Snapshot={ids:string[];pins:string[];positions:Layout;focus:string;conditions:Conditions;editor:string|null};
type Entry={label:string;state:Snapshot};
type Journal={past:Entry[];future:Entry[]};
const empty:Journal={past:[],future:[]};

export function useOutfitHistory(group:'home'|'canvas'='canvas'){
  const {mode,stylingGarments,outfits,setSelectedIds,setEditLookId,notify}=useStudio();
  const [,setPins]=useScopedState<string[]>('look.pinned',[]);
  const [,setLayouts]=useScopedState<Layouts>('look-layouts',{});
  const [,setFocus]=useScopedState('look.focus','');
  const [,setConditions]=useScopedState('look.conditions',firstConditions);
  const [journal,setJournal]=useScopedState('look.history',empty);
  function read<T>(key:string,fallback:T):T{
    try{return JSON.parse(localStorage.getItem(wardrobePrefix+mode+'.'+key)??'null')??fallback;}catch{return fallback;}
  }
  // The journal snapshots the existing editor keys at the action boundary, including edits from chat.
  function capture():Snapshot{
    const ids=read<string[]>('selection',[]),layout=read<Layouts>('look-layouts',{}).draft??{};
    return {ids,pins:read<string[]>('look.pinned',[]).filter(id=>ids.includes(id)),
      positions:Object.fromEntries(ids.filter(id=>layout[id]).map(id=>[id,layout[id]])),
      focus:read('look.focus',''),conditions:read('look.conditions',firstConditions),editor:read('editor',null)};
  }
  function checkpoint(label:string){
    const state=capture();
    setJournal(j=>({past:[...j.past.slice(-39),{label,state}],future:[]}));
  }
  function restore(direction:'past'|'future'){
    const j=read('look.history',empty),entry=j[direction].at(-1);
    if(!entry)return;
    const now=capture(),prior=entry.state,available=new Set(stylingGarments.map(g=>g.id));
    const ids=prior.ids.filter(id=>available.has(id)),pins=prior.pins.filter(id=>ids.includes(id));
    const other=direction==='past'?'future':'past';
    setJournal({...j,[direction]:j[direction].slice(0,-1),[other]:[...j[other],{label:entry.label,state:now}]});
    setSelectedIds(ids);setLayouts(old=>({...old,draft:Object.fromEntries(Object.entries(prior.positions).filter(([id])=>ids.includes(id)))}));
    setPins(pins);setFocus(ids.includes(prior.focus)?prior.focus:'');setConditions(prior.conditions);
    setEditLookId(outfits.some(o=>o.id===prior.editor)?prior.editor:null);tryOnHome(mode,ids);
    recordInGroup(mode,group,direction==='past'?'undo':'edited',{ids});
    const pinsChanged=pins.length!==now.pins.length||pins.some(id=>!now.pins.includes(id));
    notify(entry.label+(direction==='past'?' 되돌림':' 다시 실행')+(pinsChanged?' · 고정 상태도 복원했어요.':'')+(ids.length!==prior.ids.length?' · 삭제된 의류는 제외했어요.':''));
  }
  return {capture,checkpoint,restore,undo:journal.past.at(-1)?.label,redo:journal.future.at(-1)?.label};
}
