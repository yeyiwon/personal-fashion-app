import {canWear} from "../availability.ts";
import type {Garment} from '../domain';

export interface Question {
  text:string;
  garmentId?:string;
  action?:'photo'|'link';
}

interface Context {
  record?:{date?:string;savedId?:string;wearId?:string};
  owned:Garment[];
  selected?:Garment;
  hasPhoto:boolean;
  hasPlan:boolean;
  hasFormula:boolean;
  hasMemory:boolean;
  hasLook:boolean;
  hasCandidate:boolean;
  weather?:{at:number;sky:string}|null;
  now:number;
}

export function contextualSuggestions(c:Context):Question[] {
  if(c.hasPhoto)return [{text:'이 사진처럼 내 옷으로 코디해 줘'},{text:'이 사진으로 구매 전 코디'}];
  const questions:Question[]=[];
  if(c.record&&c.hasLook)questions.push({text:"이 코디의 색 조합 보여줘"});
  if(c.selected)questions.push({text:c.selected.ownership==='candidate'?'이 위시리스트 옷으로 코디해 줘':'이 옷을 중심으로 코디해 줘',garmentId:c.selected.id});
  if(c.hasPlan)questions.push({text:'오늘 예정한 코디 보여줘'});
  if(!c.owned.length&&!c.selected)return [...questions,{text:'첫 옷을 어떻게 등록해?'},{text:'상품 링크로 구매 전 코디',action:'link' as const}].slice(0,3);
  const recent=c.owned.filter(g=>canWear(g)&&Date.parse(g.createdAt)<=c.now&&Date.parse(g.createdAt)>=c.now-7*86400000)
    .sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0];
  if(!c.selected&&recent)questions.push({text:'최근 등록한 '+recent.name.slice(0,22)+'로 코디해 줘',garmentId:recent.id});
  if(c.hasFormula)questions.push({text:'자주 입은 조합으로 코디해 줘'});
  else if(c.hasMemory)questions.push({text:'기억한 취향으로 코디해 줘'});
  if(c.weather&&Math.abs(c.now-c.weather.at)<90*60000){
    const hour=new Date(c.now).getHours();
    questions.push({text:c.weather.sky==='rain'?'비 오는 날 뭐 입지?':hour>=17?'지금 날씨에 맞는 저녁 코디':'오늘 날씨에 맞춰 코디해 줘'});
  }
  if(c.hasLook&&!c.record)questions.push({text:'이 코디의 색 조합 보여줘'});
  if(c.hasCandidate)questions.push({text:'위시리스트에서 함께 입을 옷 고르기'});
  if(!questions.length)questions.push({text:'내 옷으로 코디해 줘'});
  questions.push({text:'참고 사진으로 코디하기',action:'photo'});
  return questions.slice(0,3);
}

interface TripContext {
  destination:string;
  dateLabel:string;
  period:'day'|'night';
  sky?:string;
  hasAttachment:boolean;
  hasOutfit:boolean;
  hasGarments:boolean;
  hasBag:boolean;
  locked:boolean;
}

export function tripSuggestions(c:TripContext){
  const where=c.destination.split(' · ')[0];
  const when=c.period==='day'?'낮':'저녁';
  const prompts:string[]=[];
  if(!c.locked&&c.hasGarments){
    const moment=c.dateLabel+' '+when;
    if(c.hasAttachment)prompts.push(moment+'에 이 옷으로 코디해 줘');
    else if(c.sky==='rain'||c.sky==='storm')prompts.push(moment+' 비 오는 날 코디해 줘');
    else if(c.sky==='snow')prompts.push(moment+' 따뜻하게 코디해 줘');
    else prompts.push(moment+(c.hasOutfit?' 코디 바꿔 줘':'에 입을 코디 골라줘'));
  }
  if(c.sky||!prompts.length)prompts.push(c.dateLabel+' '+where+' '+when+' 예보 알려줘');
  if(c.hasBag)prompts.push(where+'에 가져갈 옷 보여줘');
  return prompts;
}
