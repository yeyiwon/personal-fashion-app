import {useEffect,useRef,useState} from 'react';
import {useScopedState,useStudio} from '../studio';
import {readShoppingLink} from '../shoppingAttachment';
import {defaultDelivery,verifiedQuote,type Quotes} from './proactive';

export function ProactiveSettings(){
  const {stylingGarments,mode}=useStudio();
  const [settings,set]=useScopedState('agent.delivery',defaultDelivery);
  const [,setQuotes]=useScopedState<Quotes>('agent.quotes',{});
  const [status,report]=useState(''),[busy,setBusy]=useState(false);
  const request=useRef<AbortController|null>(null);
  useEffect(()=>()=>{request.current?.abort();request.current=null;},[mode]);
  const candidates=stylingGarments.filter(g=>g.ownership==='candidate'&&g.product?.match==='confirmed'&&g.product.url);
  async function refresh(){
    if(request.current)return;
    const control=new AbortController();request.current=control;setBusy(true);
    let count=0;
    try{
      for(const g of candidates){
        try{
          const page=await readShoppingLink(g.product!.url!,AbortSignal.any([control.signal,AbortSignal.timeout(10000)]));
          control.signal.throwIfAborted();
          if(!verifiedQuote(g,page,undefined,Date.now()))continue;
          setQuotes(prev=>({...prev,[g.id]:verifiedQuote(g,page,prev[g.id],Date.now())!}));count++;
        }catch{if(control.signal.aborted)return;}
      }
      report(count+'개 옵션의 가격을 확인했어요.'+(count<candidates.length?' 나머지는 판매처 또는 옵션을 확인할 수 없어요.':''));
    }finally{if(request.current===control){request.current=null;setBusy(false);}}
  }
  return <div className="proactive-settings"><fieldset><legend>앱을 열었을 때 제안</legend>
    {[0,1,3].map(limit=><button type="button" key={limit} aria-pressed={settings.limit===limit} onClick={()=>set(prev=>({...prev,limit}))}>{limit?'하루 '+limit+'회':'끄기'}</button>)}</fieldset>
    {!!settings.limit&&<fieldset><legend>방해 금지 시간</legend>{(['start','end'] as const).map(k=><label key={k}>{k==='start'?'시작':'종료'}<input type="time" value={settings[k]} onChange={e=>{const v=e.target.value;if(v)set(prev=>({...prev,[k]:v}));}}/></label>)}<small>시작과 종료가 같으면 하루 종일 제안을 받을 수 있어요.</small></fieldset>}
    {!!candidates.length&&<button type="button" disabled={busy} onClick={()=>void refresh()}>{busy?'판매처 확인 중…':'위시리스트 가격 확인'}</button>}
    {status&&<p role="status">{status}</p>}<p>제안은 이 기기에서 홈을 볼 때 표시돼요. 백그라운드 푸시는 연결 전이에요.</p></div>;
}
