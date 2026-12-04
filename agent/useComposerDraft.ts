import {useCallback,useSyncExternalStore} from 'react';
import {useStudio,type Mode} from '../studio';

interface Draft {text:string;itemId:string;photo:Blob|null;color:string}
const drafts=new Map<Mode,Draft>();
const listeners=new Set<()=>void>();
function subscribe(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};}
function current(mode:Mode):Draft{
  let draft=drafts.get(mode);
  if(!draft){
    let text='';
    try{text=sessionStorage.getItem('bello.composer.'+mode)??'';}catch{/* Storage is optional. */}
    draft={text,itemId:'',photo:null,color:''};drafts.set(mode,draft);
  }
  return draft;
}
export function useComposerDraft(){
  const {mode}=useStudio();
  const draft=useSyncExternalStore(subscribe,()=>current(mode));
  const change=useCallback((patch:Partial<Draft>)=>{
    const next={...current(mode),...patch};
    drafts.set(mode,next);
    if(patch.text!==undefined){
      try{sessionStorage.setItem('bello.composer.'+mode,next.text);}catch{/* Keep the current session usable. */}
    }
    for(const notify of listeners)notify();
  },[mode]);
  return {draft,change};
}
