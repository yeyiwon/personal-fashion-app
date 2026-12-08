// BELLO context contract (docs/ai/conversation-contract.md).
// Screens publish what the person is working on; the conversation reads one snapshot.
// Work context (what is on screen) and conversation context (what was said) stay separate,
// and work context is sent to a model only for a task turn, never for small talk.
import {useEffect,useRef,useSyncExternalStore} from 'react';
import type {Climate} from '../lookEngine';

export type WorkspaceKind='home'|'closet'|'wardrobe-workspace'|'direct'|'saved'|'travel'|'records'|'wishlist';
export type Period='day'|'night';

/** What a screen can do with an answer. Each handler validates again and reports what happened. */
export type ApplyResult={ok:true;message:string}|{ok:false;message:string};
export interface WorkActions{
  /** replace the look on screen (keeps the person's pins); `pins` replaces them when given */
  applyOutfit?:(ids:string[],revision:string,pins?:string[])=>ApplyResult;
  /** a model's draft edits may be applied directly here (undoable); elsewhere the person taps apply */
  autoApply?:boolean;
  /** step the look on screen back once */
  undo?:()=>ApplyResult;
  /** travel screen: apply a look to any date of the trip */
  applyToTrip?:(date:string,period:Period,ids:string[])=>ApplyResult;
  trip?:{start:string;end:string;days:string[];locked:string[];lookOn:(date:string,period:Period)=>string[]};
}

export interface WorkContext{
  kind:WorkspaceKind;
  /** shown above the composer, e.g. "옷장 · 네이비 메리노 니트" */
  label:string;
  /** the piece the person chose on this screen */
  selection?:{garmentId:string};
  /** the look on screen */
  outfit?:{ids:string[];pinned:string[];origin:'draft'|'saved'|'trip'|'record';refId?:string};
  trip?:{id:string;destination:string;date:string;period:Period;climate?:Climate;locked:boolean};
  wishlist?:{ids:string[]};
  /** changes whenever the look or its pins change; proposals carry it and are refused when stale */
  revision:string;
  /** this screen already runs its own conversation surface (travel day editing) */
  ownsChat?:boolean;
  actions?:WorkActions;
}

export interface Turn{role:'user'|'assistant';text:string}
export interface ConversationContext{id:string;turns:Turn[]}
export interface PreferenceContext{style?:string;color?:string;fit?:string;stated:{terms:string[];avoid:boolean}[]}

export type TurnScope='task'|'general';
/** What one turn may see. `work` is null for general turns, so small talk never carries wardrobe data. */
export interface ContextSnapshot{
  scope:TurnScope;
  work:Omit<WorkContext,'actions'>|null;
  preferences:PreferenceContext|null;
  conversation:ConversationContext;
}

export const revisionOf=(ids:readonly string[],pinned:readonly string[]=[])=>[...ids].sort().join(',')+'#'+[...pinned].sort().join(',');

type Entry={context:WorkContext;element:HTMLElement|null;at:number};
const entries=new Map<string,Entry>();
const listeners=new Set<()=>void>();
let version=0;
const notify=()=>{version++;for(const l of listeners)l();};
// A publisher inside a hidden route layer (kept mounted for state) is not the current work.
const visible=(e:Entry)=>!e.element||(e.element.isConnected&&!e.element.closest('.route-layer[hidden]'));

export function publishWorkContext(owner:string,context:WorkContext|null,element:HTMLElement|null=null){
  if(!context){if(entries.delete(owner))notify();return;}
  const prev=entries.get(owner);
  if(prev&&prev.element===element&&JSON.stringify({...prev.context,actions:undefined})===JSON.stringify({...context,actions:undefined})){prev.context=context;return;}
  entries.set(owner,{context,element,at:++version});notify();
}
/** The newest visible publication wins: the wardrobe workspace over the wardrobe behind it. A page's
 *  generic context (owner `page:…`, published by the shared chat) is only a fallback: a screen that
 *  publishes its own work (a trip day, a workspace) wins even when it published earlier. */
export function currentWorkContext():WorkContext|null{
  let best:[string,Entry]|null=null;
  const rank=(owner:string)=>owner.startsWith('page:')?0:1;
  for(const [owner,e] of entries)if(visible(e)&&(!best||rank(owner)>rank(best[0])||(rank(owner)===rank(best[0])&&e.at>best[1].at)))best=[owner,e];
  return best?.[1].context??null;
}
function subscribe(l:()=>void){listeners.add(l);return ()=>{listeners.delete(l);};}
export function useCurrentWorkContext(){
  useSyncExternalStore(subscribe,()=>version);
  return currentWorkContext();
}
/** Publish while mounted; re-published whenever `context` changes. */
export function useWorkContext(owner:string,context:WorkContext|null,element?:HTMLElement|null){
  const latest=useRef(context);latest.current=context;
  const key=context?JSON.stringify({...context,actions:undefined}):'';
  useEffect(()=>{publishWorkContext(owner,latest.current,element??null);},[owner,key,element]);
  useEffect(()=>()=>publishWorkContext(owner,null),[owner]);
  // Keep handlers current without re-ordering publications.
  useEffect(()=>{const e=entries.get(owner);if(e&&latest.current)e.context=latest.current;});
}
export const OPEN_EVENT='bello-context-chat';
/** Open the shared conversation from a control a screen provides (the workspace header). */
export function openContextChat(){window.dispatchEvent(new Event(OPEN_EVENT));}
// Route changes hide layers without React updates; re-read on navigation.
if(typeof window!=='undefined')window.addEventListener('hashchange',()=>queueMicrotask(notify));

/** Compact, ID-based view of the snapshot for a model prompt. Names and IDs only, no free text notes. */
export function snapshotForModel(s:ContextSnapshot,names:(id:string)=>string|undefined){
  const piece=(id:string)=>({id,name:names(id)??'알 수 없음'});
  const w=s.work;
  return JSON.stringify({
    scope:s.scope,
    workspace:w?{kind:w.kind,label:w.label}:undefined,
    selection:w?.selection?piece(w.selection.garmentId):undefined,
    outfit:w?.outfit?{origin:w.outfit.origin,items:w.outfit.ids.map(piece),pinned:w.outfit.pinned}:undefined,
    trip:w?.trip?{destination:w.trip.destination,date:w.trip.date,period:w.trip.period,climate:w.trip.climate,locked:w.trip.locked}:undefined,
    wishlist:w?.wishlist?w.wishlist.ids.map(piece):undefined,
    preferences:s.scope==='task'?s.preferences??undefined:undefined,
    recent:s.conversation.turns.slice(-6),
  });
}
