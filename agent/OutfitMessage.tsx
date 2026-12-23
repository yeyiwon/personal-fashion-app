import {categoryLabel} from '../domain';
import {BelloSymbol} from '../ui/BelloSymbol';
import {useEffect,useState} from 'react';
import {streamDescription} from './modelRouter';
import {fashionColor} from '../fashionColors';
import type {Garment} from '../domain';
import type {Reading} from '../homeWeatherData';
import {SignatureResponse} from '../ui/SignatureResponse';

function objectName(name:string){
  const last=name.trim().charCodeAt(name.trim().length-1)-0xac00;
  return name+(last>=0&&last<11172&&last%28!==0?'을':'를');
}

function summary(pieces:Garment[],inventory:Garment[],weather:Reading|null,compact:boolean){
  if(compact)return '바꾸고 싶은 옷을 골라 주세요.';
  if(inventory.length===1){const only=inventory[0];return '지금 옷장에는 '+fashionColor(only.color,only).name+' '+categoryLabel(only.category)+(['기타','가방','신발'].includes(only.category)?' 하나가 있어요.':' 한 벌이 있어요.')+' 직접 코디에서 위시리스트의 옷도 함께 골라 보세요.';}
  if(inventory.length&&!inventory.some(g=>g.category==='원피스')&&!['상의','하의'].every(c=>inventory.some(g=>g.category===c))){
    return '옷장에 '+[...new Set(inventory.map(g=>categoryLabel(g.category)))].slice(0,2).join('·')+' 등 '+inventory.length+'벌이 있어요.';
  }
  if(!pieces.length)return '내 옷을 등록하면 첫 코디를 골라드릴게요.';
  const top=pieces.find(g=>g.category==='상의'||g.category==='원피스')??pieces[0];
  const outer=pieces.find(g=>g.category==='아우터');
  const fresh=weather&&Math.abs(Date.now()-weather.at)<90*60000?weather:null;
  const piece=(g:Garment)=>g.name.length<=16?g.name:fashionColor(g.color,g).name+' '+g.category;
  let reason='';
  if(fresh){
    if(['rain','storm','snow'].includes(fresh.sky))reason='현재 '+fresh.condition+' 소식이 있어요.';
    else if(fresh.high!=null && fresh.low!=null && fresh.high-fresh.low>=9)reason='최저 '+fresh.low+'°, 최고 '+fresh.high+'°로 일교차가 커요.';
    else if((fresh.windKph??0)>=23)reason='지금은 바람이 강해요.';
    else reason=(fresh.feels!=null?'체감 '+fresh.feels:'현재 '+fresh.degrees)+'°예요.';
  }
  const core=piece(top), companion=outer??pieces.find(g=>g.category==='하의')??pieces.find(g=>g.id!==top.id);
  if(!companion)return (reason?reason+' ':'')+core+' 중심으로 골랐어요.';
  const layer=outer&&fresh&&((fresh.feels??fresh.degrees)<12||(fresh.low??20)<8);
  if(layer)return reason+' '+objectName(piece(outer))+' 겹쳐 입어 보세요.';
  return (reason?reason+' ':'')+core+'에 '+objectName(piece(companion))+' 맞췄어요.';
}

const descriptions=new Map<string,string>();
type LiveDescription={key:string;text:string;phase:'thinking'|'streaming'|'complete';streamed:boolean};

export function OutfitMessage({pieces,inventory,weather,compact,active,scope}:{pieces:Garment[];inventory:Garment[];weather:Reading|null;compact:boolean;active:boolean;scope:string}){
  const fact=summary(pieces,inventory,weather,compact);
  const identity=JSON.stringify([scope,pieces.map(g=>g.id),fact]);
  const canStream=active&&!compact&&pieces.length>1&&!!weather&&['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  const [response,setResponse]=useState<LiveDescription|null>(null);
  useEffect(()=>{
    if(!canStream||descriptions.has(identity))return;
    const controller=new AbortController();
    setResponse({key:identity,text:fact,phase:'thinking',streamed:false});
    void streamDescription('오늘 날씨와 이 코디가 어울리는 이유를 알려줘.',[fact],controller.signal,text=>{
      if(!controller.signal.aborted)setResponse({key:identity,text,phase:'streaming',streamed:false});
    }).then(answer=>{
      if(controller.signal.aborted)return;
      if(answer){
        descriptions.set(identity,answer);
        if(descriptions.size>48)descriptions.delete(descriptions.keys().next().value!);
      }
      setResponse({key:identity,text:answer??fact,phase:'complete',streamed:!!answer});
    }).catch(()=>{if(!controller.signal.aborted)setResponse({key:identity,text:fact,phase:'complete',streamed:false});});
    return ()=>controller.abort();
  },[identity,canStream,fact]);
  const live=canStream&&response?.key===identity?response:null;
  const cached=descriptions.get(identity);
  const text=live?.text??cached??fact;
  return <div className="outfit-message"><BelloSymbol/><SignatureResponse text={text} identity={'home:'+identity+(live?.phase==='streaming'?':live':'')} historical={!active||(!live&&!!cached)} streamed={live?.streamed} phase={live?.phase??'idle'}/></div>;
}
