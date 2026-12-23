// The one place screens get a language model from: home chat and the chat on every other screen share it.
import {useEffect,useMemo,useState} from 'react';
import {useScopedState} from '../studio';
import {browserRouter,type LocalModelSetting} from './llm/runtimes';

export const CLOUD_CONSENT='agent.externalConsent';

export function useModelRouter(){
  const [localModel]=useScopedState<LocalModelSetting>('agent.localModel',null);
  const [externalConsent]=useScopedState(CLOUD_CONSENT,false);
  return useMemo(()=>browserRouter({localModel,externalConsent}),[localModel,externalConsent]);
}

/** Whether this server has a cloud model configured. Asks only that: nothing personal is sent. null while checking. */
export function useCloudModel(active=true){
  const [ready,setReady]=useState<boolean|null>(null);
  useEffect(()=>{
    if(!active)return;
    const stop=new AbortController();
    fetch('/api/llm/models',{signal:stop.signal}).then(r=>r.ok?r.json():null).then(d=>setReady(d?.available===true),()=>{if(!stop.signal.aborted)setReady(false);});
    return ()=>stop.abort();
  },[active]);
  return ready;
}
