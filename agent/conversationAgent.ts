import {canWear} from "../availability.ts";
// One conversation engine for every screen. Small talk stays small talk; a task turn reads the
// work context and answers with verified UI blocks built by the existing engines (lookEngine,
// paletteHarmony). With no model connected the text comes from rules and is labelled so.
import type {Garment,Outfit} from '../domain';
import {arrange,matchesOccasion,type Conditions} from '../lookEngine';
import {fashionColor} from '../fashionColors';
import {methods,paletteMatches,type Method} from '../paletteHarmony';
import {garmentTerms,match} from './outfitAgent';
import type {WearEntry} from '../styleJournal';
import type {ModelAdapter} from './llm/contract';
import {revisionOf,snapshotForModel,type ContextSnapshot,type TurnScope,type WorkContext} from './workContext';
import {validateBlocks,type UIBlock} from './uiBlocks';

export type Intent='greeting'|'thanks'|'feeling'|'identity'|'chat'|'pair'|'alternatives'|'palette'|'compare'|'purchase'|'describe'|'save'|'rewear';
export type ConversationEvent=
  |{type:'text';delta:string}
  |{type:'block';block:UIBlock}
  |{type:'done';source:string;model:boolean};
export interface ConversationDeps{
  /** owned plus the wishlist and temporary pieces the person can style */
  garments:Garment[];
  outfits:Outfit[];
  wear:WearEntry[];
  conditions:Conditions;
  /** a connected model for wording only; blocks always come from the engines */
  adapter?:ModelAdapter|null;
}
export const RULE_SOURCE='규칙으로 계산한 답 · AI 아님';
/** The same label with the reason a connected model did not answer. */
export const ruleSource=(failure?:string)=>failure?RULE_SOURCE+' ('+(failure==='timeout'?'AI가 제시간에 답하지 못함':'AI 연결 오류')+')':RULE_SOURCE;

const fashion=/옷|코디|입[을고기어었는혀]|어울|매치|같이|추천|색|컬러|배색|팔레트|바꿔|교체|대신|다른|비교|나아|살까|사도|구매|살지|소재|정보|몇 번|언제|저장|다시 입|신발|바지|하의|상의|아우터|가방|니트|셔츠|코트|재킷|원피스|스커트|여행|이날|날짜|날씨/;
const words:Record<string,RegExp>={상의:/상의|셔츠|니트|티셔츠|블라우스|탑/,하의:/하의|바지|팬츠|진|스커트|치마|슬랙스/,아우터:/아우터|코트|재킷|자켓|트렌치|패딩|겉옷/,원피스:/원피스|드레스/,신발:/신발|구두|스니커|로퍼|부츠|샌들/,가방:/가방|백|토트|숄더/};

export function classifyTurn(text:string,work:WorkContext|null):{scope:TurnScope;intent:Intent}{
  const t=text.trim();
  if(/^(안녕|하이|헬로|hi|hello|반가)/i.test(t)&&t.length<20)return {scope:'general',intent:'greeting'};
  if(/고마|감사|땡큐|thank/i.test(t)&&t.length<24)return {scope:'general',intent:'thanks'};
  if(/(너|넌|bello|벨로).*(누구|뭐 할|뭘 할|할 수 있)/i.test(t))return {scope:'general',intent:'identity'};
  const pointing=/이 옷|이거|이걸|이 코디|여기|지금 거|이날|이 상품/.test(t);
  if(!fashion.test(t)&&!pointing)return {scope:'general',intent:/피곤|힘들|우울|기분|행복|심심|좋[다아]|졸려|배고|지쳐/.test(t)?'feeling':'chat'};
  if(/저장/.test(t)&&!/저장한|저장된/.test(t))return {scope:'task',intent:'save'};
  if(/다시 입|또 입|그대로 입/.test(t))return {scope:'task',intent:'rewear'};
  if(/살까|사도|구매|살지|사면/.test(t))return {scope:'task',intent:'purchase'};
  if(/비교|뭐가 나아|어떤 게 나아|어느 게/.test(t))return {scope:'task',intent:'compare'};
  if(/색|컬러|배색|팔레트|톤/.test(t)&&!/어울리는 옷/.test(t))return {scope:'task',intent:'palette'};
  // "다른 코디" asks for a new whole look; "신발 바꿔줘" for one piece.
  if(!/다른 코디|딴 코디|코디.*바꿔|새 코디/.test(t)&&/바꿔|교체|대신|다른 (신발|바지|하의|상의|아우터|가방|거)|말고/.test(t))return {scope:'task',intent:'alternatives'};
  if(/소재|정보|몇 번|언제 입|얼마나 입/.test(t))return {scope:'task',intent:'describe'};
  return {scope:'task',intent:work?.kind==='wishlist'&&work.selection?'purchase':'pair'};
}

const owned=(g:Garment)=>!g.ownership||g.ownership==='owned';
const name=(g:Garment|undefined)=>g?.name??'';
function particle(word:string,pair:'와과'|'가이'|'는은'|'를을'){
  const code=word.trim().slice(-1).charCodeAt(0)-0xac00;
  return word+(code>=0&&code<=11171&&code%28?pair[1]:pair[0]);
}
const generalReplies:Record<'greeting'|'thanks'|'feeling'|'identity'|'chat',(t:string)=>string>={
  greeting:()=>'안녕하세요. 보고 있던 화면은 그대로 두고 이야기할 수 있어요.',
  thanks:()=>'천만에요.',
  feeling:t=>/피곤|힘들|지쳐|졸려/.test(t)?'오늘 많이 지쳤나 봐요. 무리하지 말고 쉬어요.':/우울|기분/.test(t)?'그런 날도 있죠. 이야기하고 싶으면 편하게 말해 줘요.':'좋은 일이 있었나 봐요.',
  identity:()=>'옷장과 코디, 여행 준비를 함께 보는 bello예요. 지금은 AI 언어 모델이 연결되지 않아 대화는 짧게, 옷과 코디는 내 옷장 기준으로 도울 수 있어요.',
  chat:()=>'지금은 AI 언어 모델이 연결되지 않아 자유로운 대화에는 짧게만 답할 수 있어요.',
};

/** The look a task starts from: the selected piece plus the pinned pieces on screen. */
function anchors(work:WorkContext|null){
  const pins=work?.outfit?.pinned??[];
  const sel=work?.selection?.garmentId;
  return [...new Set([...(sel?[sel]:[]),...pins])];
}
function lookFor(garments:Garment[],conditions:Conditions,locked:string[],variation=0){
  const pool=garments.filter(g=>owned(g)||locked.includes(g.id));
  return arrange(pool,conditions,{locked,useWeather:true,variation}).map(g=>g.id);
}

async function* rules(text:string,snapshot:ContextSnapshot,work:WorkContext|null,deps:ConversationDeps,intent:Intent,signal:AbortSignal):AsyncGenerator<ConversationEvent>{
  const byId=(id:string|undefined)=>deps.garments.find(g=>g.id===id);
  const say=(s:string):ConversationEvent=>({type:'text',delta:s});
  if(snapshot.scope==='general'){yield say(generalReplies[intent as keyof typeof generalReplies]?.(text)??generalReplies.chat(text));return;}
  const conditions:Conditions=work?.trip?.climate?{occasion:'여행',weather:work.trip.climate}:deps.conditions;
  const selected=byId(work?.selection?.garmentId);
  const outfit=work?.outfit?.ids.flatMap(id=>byId(id)??[])??[];
  const pinned=work?.outfit?.pinned??[];
  const revision=work?.revision??revisionOf([]);
  signal.throwIfAborted();
  switch(intent){
    case 'save':
      yield say(outfit.length?'저장은 화면의 저장 버튼으로 해 주세요. 대화에서는 저장하지 않아요.':'저장할 코디가 아직 없어요.');return;
    case 'describe':{
      const g=selected??outfit[0];
      if(!g){yield say('알려 줄 옷을 먼저 골라 주세요.');return;}
      const worn=deps.wear.filter(w=>w.garmentIds.includes(g.id)).map(w=>w.date).sort();
      const saved=deps.outfits.filter(o=>o.garmentIds.includes(g.id)).length;
      const facts=[g.category+' · '+fashionColor(g.color,g).name,g.material&&'소재 '+g.material,g.season&&g.season+' 시즌',
        worn.length?worn.length+'번 입었고 마지막은 '+worn.at(-1):'아직 입은 기록이 없어요',saved?'저장한 코디 '+saved+'개에 있어요':''].filter(Boolean);
      yield say(particle(g.name,'는은')+' '+facts.join(', ')+'.');return;
    }
    case 'rewear':{
      const ids=work?.outfit?.ids.filter(id=>byId(id))??[];
      if(!ids.length){yield say('다시 입을 착장을 먼저 골라 주세요.');return;}
      yield say('이 착장을 다시 입을 수 있게 담아 둘게요.');
      yield {type:'block',block:{type:'outfit',ids,pinned:[],revision,title:'다시 입기'}};return;
    }
    case 'palette':{
      const named=garmentTerms(text,deps.garments).filter(t=>!t.exclude);
      const mine=deps.garments.filter(owned);
      const base=selected??(named.length?mine.find(g=>named.every(t=>match(g,t))):undefined)??outfit.find(g=>['상의','원피스'].includes(g.category))??outfit[0]??mine.find(g=>g.category==='상의')??mine[0];
      if(!base){yield say('기준이 될 옷을 먼저 골라 주세요.');return;}
      const method=(methods.find(m=>text.includes(m))??'톤온톤') as Method;
      const pairs=paletteMatches(base,method,mine);
      const colors=pairs.map(p=>p.hex),matches=pairs.flatMap(p=>p.item?[p.item.id]:[]);
      yield say(particle(base.name,'를을')+' 기준으로 '+method+' 배색을 만들었어요.'+(matches.length?' 옷장에서 가까운 옷 '+matches.length+'벌을 찾았어요.':' 옷장에 가까운 색의 옷은 없어요.'));
      yield {type:'block',block:{type:'palette',baseId:base.id,base:base.color,method,colors,matches}};return;
    }
    case 'alternatives':{
      const category=Object.entries(words).find(([,rx])=>rx.test(text))?.[0];
      const target=(category?outfit.find(g=>g.category===category):undefined)??selected??outfit.find(g=>!pinned.includes(g.id));
      if(!target){yield say('바꿀 옷을 먼저 골라 주세요.');return;}
      if(pinned.includes(target.id)){yield say(particle(target.name,'는은')+' 고정되어 있어요. 고정을 풀면 바꿀 수 있어요.');return;}
      const others=outfit.filter(g=>g.id!==target.id).map(g=>g.id);
      const ids:string[]=[];
      for(let v=0;v<6&&ids.length<4;v++){
        const look=lookFor(deps.garments,conditions,others,v);
        const pick=look.find(id=>byId(id)?.category===target.category);
        if(pick&&pick!==target.id&&!ids.includes(pick))ids.push(pick);
      }
      for(const g of deps.garments)if(ids.length<4&&owned(g)&&g.category===target.category&&g.id!==target.id&&!ids.includes(g.id)&&!others.includes(g.id))ids.push(g.id);
      if(!ids.length){yield say('옷장에 '+particle(target.name,'를을')+' 대신할 '+target.category+'가 없어요.');return;}
      yield say(particle(target.name,'를을')+' 대신할 '+target.category+' '+ids.length+'벌이에요. 나머지는 그대로 둬요.');
      yield {type:'block',block:{type:'candidates',targetId:target.id,ids,revision}};return;
    }
    case 'compare':{
      const pool=selected?[selected,...deps.garments.filter(g=>owned(g)&&g.category===selected.category&&g.id!==selected.id)].slice(0,3):outfit.slice(0,3);
      if(pool.length<2){yield say('비교할 옷이 두 벌 이상 필요해요.');return;}
      const notes=Object.fromEntries(pool.map(g=>{
        const worn=deps.wear.filter(w=>w.garmentIds.includes(g.id)).length;
        return [g.id,[fashionColor(g.color,g).name,g.material,(g.ownership==='candidate'?'위시리스트':worn+'번 착용')].filter(Boolean).join(' · ')];
      }));
      yield say(pool.length+'벌을 나란히 놓았어요.');
      yield {type:'block',block:{type:'compare',ids:pool.map(g=>g.id),notes}};return;
    }
    case 'purchase':{
      const cand=selected?.ownership==='candidate'?selected:undefined;
      if(!cand){yield say('구매를 고민 중인 위시리스트 상품을 먼저 골라 주세요.');return;}
      const looks:string[][]=[];
      for(let v=0;v<4&&looks.length<3;v++){
        const look=lookFor(deps.garments,conditions,[cand.id],v);
        if(look.length>1&&!looks.some(l=>l.join()===look.join()))looks.push(look);
      }
      const partners=deps.garments.filter(g=>owned(g)&&g.category!==cand.category&&canWear(g));
      const categories=[...new Set(looks.flat().filter(id=>id!==cand.id).map(id=>byId(id)!.category))];
      const sameKind=deps.garments.filter(g=>owned(g)&&g.category===cand.category).length;
      yield say(looks.length?particle(cand.name,'는은')+' 내 옷으로 코디 '+looks.length+'개를 만들 수 있어요. 같은 분류의 옷은 이미 '+sameKind+'벌 있어요.':'내 옷장에서 '+particle(cand.name,'와과')+' 함께 입을 조합을 찾지 못했어요.');
      yield {type:'block',block:{type:'purchase-fit',candidateId:cand.id,looks,pairs:partners.length,categories}};return;
    }
    case 'pair':
    default:{
      const locked=anchors(work);
      const fresh=/다른 코디|딴 코디|코디.*바꿔|새 코디/.test(text);
      let ids=lookFor(deps.garments,conditions,locked);
      // A different look: step through variations until one differs from the look on screen.
      for(let v=1;fresh&&v<4&&ids.slice().sort().join()===(work?.outfit?.ids??[]).slice().sort().join();v++)ids=lookFor(deps.garments,conditions,locked,v);
      if(ids.length<2){yield say('옷장에서 함께 입을 옷을 찾지 못했어요.');return;}
      const fits=ids.flatMap(id=>byId(id)??[]).filter(g=>matchesOccasion(g,conditions.occasion)).slice(0,2);
      yield say((selected?selected.name+'에 맞춰 ':'')+conditions.occasion+' 코디를 골랐어요.'+(locked.length?' 고정한 옷은 그대로예요.':'')+(fits.length?' '+particle(fits.map(name).join(' · '),'가이')+' '+conditions.occasion+'에 맞아요.':''));
      if(work?.trip)yield {type:'block',block:{type:'trip-day',tripId:work.trip.id,date:work.trip.date,period:work.trip.period,ids,revision}};
      else yield {type:'block',block:{type:'outfit',ids,pinned:locked.filter(id=>ids.includes(id)),revision}};
    }
  }
}

/**
 * Answer one turn. Text streams as events; blocks are validated before they are emitted.
 * Cancelling the signal stops the generator at the next event.
 */
export async function* respond(text:string,snapshot:ContextSnapshot,work:WorkContext|null,deps:ConversationDeps,signal:AbortSignal):AsyncGenerator<ConversationEvent>{
  const {intent}=classifyTurn(text,work);
  const pending:UIBlock[]=[];let wording='';
  for await(const e of rules(text,snapshot,work,deps,intent,signal)){
    signal.throwIfAborted();
    if(e.type==='text')wording+=e.delta;else if(e.type==='block')pending.push(e.block);
  }
  const blocks=validateBlocks(pending,deps.garments);
  // A connected model may reword the facts; it never supplies garments or blocks.
  if(deps.adapter){
    try{
      if(await deps.adapter.available(signal)){
        const names=(id:string)=>deps.garments.find(g=>g.id===id)?.name;
        const system='너는 BELLO다. 한국어로 짧고 자연스럽게 답한다. 사실 목록에 없는 옷 이름, 가격, 기억을 지어내지 않는다. 옷과 관계없는 대화는 옷 이야기로 돌리지 않는다.\n맥락: '+snapshotForModel(snapshot,names)+'\n사실: '+wording;
        let streamed='';
        for await(const e of deps.adapter.run({system,messages:[...snapshot.conversation.turns.slice(-6).map(t=>({role:t.role,content:t.text})),{role:'user',content:text}],tools:[]},signal)){
          if(e.type==='text'){streamed+=e.delta;yield e;}
        }
        if(streamed.trim()){for(const block of blocks)yield {type:'block',block};yield {type:'done',source:deps.adapter.label,model:true};return;}
      }
    }catch(error){if(signal.aborted)throw error;/* fall back to the rule wording below */}
  }
  signal.throwIfAborted();
  yield {type:'text',delta:wording};
  for(const block of blocks)yield {type:'block',block};
  yield {type:'done',source:RULE_SOURCE,model:false};
}
