import {useEffect,useRef,useState} from 'react';
import {useJourneys} from '../journeys';
import {localDate,shiftDate} from '../lookEngine';
import {useScopedState,useStudio,wardrobePrefix} from '../studio';
import type {Reading} from '../homeWeatherData';
import type {OutfitPlan,WearEntry} from '../styleJournal';
import {defaultDelivery,fashionSuggestions,mayDeliver,type Impression,type Quotes,type Suggestion} from './proactive';

export function ProactivePrompt({weather,open}:{weather:Reading|null;open:(s:Suggestion)=>void}){
  const {mode,stylingGarments,garments,outfits}=useStudio();
  const [settings]=useScopedState('agent.delivery',defaultDelivery);
  const [seen,write]=useScopedState<Impression[]>('agent.impressions',[]);
  const [prior]=useScopedState<Reading|null>('home.weather.prior',null);
  const [plans]=useScopedState<OutfitPlan[]>('look.plans',[]);
  const [wear]=useScopedState<WearEntry[]>('look.wear',[]);
  const [quotes]=useScopedState<Quotes>('agent.quotes',{});
  const {rows:trips}=useJourneys();
  const anchor=useRef<HTMLDivElement>(null),[visible,setVisible]=useState(false);
  const [now,clock]=useState(Date.now),[shown,show]=useState('');
  const day=localDate(new Date(now));
  const choices=fashionSuggestions({now,today:day,horizon:shiftDate(day,3),garments:stylingGarments,outfits,plans,wear,trips,weather,prior,quotes});
  const active=choices.find(s=>s.key===shown);
  const next=choices.find(s=>mayDeliver(settings,new Date(now),day,seen,s.key));
  useEffect(()=>{
    const el=anchor.current;if(!el||!settings.limit)return;
    const update=()=>{const rect=el.getBoundingClientRect();setVisible(!document.hidden&&rect.width>0&&rect.top<innerHeight&&rect.bottom>=0&&['','home'].includes(location.hash.replace(/^#\/?/,'')));clock(Date.now());};
    const io=new IntersectionObserver(update);io.observe(el);update();
    const timer=window.setInterval(update,30000);
    document.addEventListener('visibilitychange',update);window.addEventListener('hashchange',update);
    return ()=>{io.disconnect();clearInterval(timer);document.removeEventListener('visibilitychange',update);window.removeEventListener('hashchange',update);};
  },[settings.limit]);
  const key=next?.key;
  useEffect(()=>{
    if(!visible||active||!key||!settings.limit)return;
    let live=true;
    function claim(){
      if(!live||document.hidden)return;
      const time=new Date(),today=localDate(time);
      if(today!==day)return;
      let accepted=false;
      write(prev=>{
        if(!mayDeliver(settings,time,today,prev,key!))return prev;
        accepted=true;
        return [...prev.filter(r=>time.getTime()-r.at<90*86400000).slice(-269),{key:key!,day:today,at:time.getTime()}];
      });
      if(accepted)show(key!);
    }
    // Scope foreground delivery across same-origin tabs. Browsers without Web Locks
    // can still use the existing on-demand suggestions without duplicate notices.
    if(navigator.locks)void navigator.locks.request(wardrobePrefix+mode+'.agent.delivery',claim).catch(()=>{});
    return ()=>{live=false;};
  },[visible,active?.key,key,day,mode,settings,write]);
  const allowed=mayDeliver({...settings,limit:1},new Date(now),day,[],shown);
  return <div ref={anchor} className="proactive-prompt">
    {settings.limit>0&&visible&&allowed&&active&&<button type="button" onClick={()=>{show('');if(active.action!=='garment'||garments.some(g=>g.id===active.id))open(active);}}>{active.text}</button>}
  </div>;
}
