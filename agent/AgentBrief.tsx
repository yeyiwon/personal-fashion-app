import {wardrobeUsage} from './wardrobeUsage';
import {buildStyleMemory} from '../styleMemory';
import {useWearToday} from './useWearToday';
import {completePair} from './completePair';
import {wardrobeTurn} from './wardrobeFollowup';
import {canWear} from "../availability.ts";
import {ProactivePrompt} from './ProactivePrompt';
import {createPortal} from 'react-dom';
import {useComposerDraft} from './useComposerDraft';
import {readReferencePhoto} from '../referenceStyling';
import {contextualSuggestions,type Question} from './contextualSuggestions';
import {recurringFormula,styleSources} from '../styleEvidence';
import {ChatSuggestions} from './ChatSuggestions';
import {useMemo} from 'react';
import {declaredTastes,stylingMemories} from './declaredTaste';
import {FocusChat,useFocusHistory} from './FocusChat';
import { Button, IconButton, Disclosure } from "../ui/controls";
import {Conversation,type Exchange} from './Conversation';
import type {WearEntry,OutfitPlan} from '../styleJournal';
import {fashionColor,namedOutfitColor,swatches} from '../fashionColors';
import {harmony,methods,matchLook,paletteMatches} from '../paletteHarmony';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useScopedState, useStudio, testWardrobe } from '../studio';
import { localDate, shiftDate, firstConditions, matchesOccasion, type Conditions } from '../lookEngine';
import { Icon, Sheet, message, usePhoto } from '../presentation';
import { WardrobeGrid } from '../WardrobeGrid';
import type { Reading } from '../HomeWeather';
import { executeOutfit, reviseOutfit, garmentTerms, type ToolCall } from './outfitAgent';
import {takeWardrobeColor} from './homeSelection';
import { interpret, streamDescription } from './modelRouter';


import { prepareImage } from '../images';
import {purchaseQuestion,readShoppingLink,readShoppingPhoto,type ShoppingSubject} from '../shoppingAttachment';
import {LinkInput,sharedURL} from '../ui/LinkInput';
import {productLinkDetails} from '../purchaseReview';
import { deviceStylistAvailable } from '../stylistActions';
import { matchReference } from '../atelierData';
import './agentHome.css';
import Composer from './Composer';
import {usePersonalContext} from './usePersonalContext';
import {useModelRouter} from './useModelRouter';
import {buildAgentContext,historyFrom} from './llm/contextBuilder';
import {modelTurn,type TurnStatus} from './llm/agentTurn';
import {plan,ruleAdapter,ruleReply,asksDeletion,DELETION_REPLY} from './llm/adapters';
import {runAgent,type AgentRun} from './llm/runAgent';
import {RULE_SOURCE} from './conversationAgent';
import {validateBlocks} from './uiBlocks';
import {useTasteModel} from '../useStyleMemory';
import {useVoiceInput} from './useVoiceInput';

import {homeClimate} from '../homeWeatherData';
import {OutfitMessage} from './OutfitMessage';

import {useOutfitHistory} from '../outfitHistory';
import {takeGarmentChat} from './homeSelection';
type Proposal = { question: string; ids: string[]; occasion: string; climate: string; anchor: string; calls: ToolCall[]; reason?: string; model?:string };
type Props = {
  editor?:React.ReactNode; choices?:string[]; currentChoice?:string;
  directSlot?:HTMLDivElement|null;
  expanded:boolean;setExpanded:(open:boolean)=>void;palette:boolean; shuffle:()=>void; save:()=>void; saved:boolean; canSave:boolean;
  setDrawer: (open: boolean) => void;
  weather: Reading | null; worn: string[]; compact: boolean;
  apply: (ids: string[],record?:boolean) => void; navigate: (page: string) => void; resize: () => void;
};
export default function AgentBrief({ editor,choices,currentChoice,directSlot,expanded,setExpanded:setChatOpen,palette,shuffle,save,saved,canSave,setDrawer, weather, worn, compact, apply, navigate, resize }: Props) {
  const { mode, garments:owned,stylingGarments,selectedIds, outfits, saveLook,notify,setEditLookId } = useStudio();
  const garments=useMemo(()=>[...owned,...stylingGarments.filter(g=>g.ownership&&g.ownership!=='owned'&&selectedIds.includes(g.id))],[owned,stylingGarments,selectedIds]);
  const [pins,setPins]=useScopedState<string[]>('look.pinned',[]);
  const setExpanded=useFocusHistory('home',setChatOpen);
  const recordContext=useRef<import("./homeSelection").RecordContext|undefined>(undefined);
  const reportWear=useWearToday();
  const [exchanges,setExchanges]=useScopedState<Exchange[]>('agent.conversation',[]);
  const [pending,setPending]=useState(''),[partial,setPartial]=useState(''),[status,setStatus]=useState<TurnStatus|''>('');
  const journal=useOutfitHistory();
  const returnToCanvas=useRef(false);
  const [omitted]=useScopedState<string[]>('agent.omittedMemories',[]);
  const [notes]=useScopedState<string[]>('agent.notes',[]);
  const {memoryCommand,personalize:personalizing,personal}=usePersonalContext();
  const router=useModelRouter();
  const {points:tastePoints}=useTasteModel(personalizing);
  const [plans,setPlans]=useScopedState<OutfitPlan[]>('look.plans',[]);
  const [explicitPrefs]=useScopedState<{color?:string;style?:string}>('look.preferences',{});
  const [body]=useScopedState<{fit?:string}>('body.fitProfile',{});
  const footer=useRef<HTMLDivElement>(null);
  const respond=(question:string,answer:string,data:Partial<Exchange>={})=>{setExchanges(prev=>[...prev.slice(-59),{id:crypto.randomUUID(),question,answer,...data}]);setNotice('');};

  const [conditions,setConditions] = useScopedState<Conditions>('look.conditions', firstConditions);
  const [history] = useScopedState<WearEntry[]>('look.wear', []);
  const [favorites, setFavorites] = useScopedState<string[][]>('agent.favorites', []);
  const [personalize]=useScopedState('agent.personalize',true);
  const [learn] = useScopedState('agent.learnEdits', false);
  const [anchorId, setAnchor] = useScopedState('agent.anchor', '');
  const [proposal, setProposal] = useScopedState<Proposal | null>('agent.homeProposal', null);
  const occasion = conditions.occasion;

  const [,focusTrip]=useScopedState('look.journeyFocus','');
  const [,focusTripDay]=useScopedState('look.journeyDay','');
  const [,focusDay]=useScopedState('look.day',localDate());
  const [,setTripRequest]=useScopedState('look.tripRequest','');
  const [shoppingUrl,setShoppingUrl]=useState('');
  const [, setShopQuery] = useScopedState('agent.shopQuery','');
  const anchor = garments.find(g => g.id === anchorId);
  const albumField=useRef<HTMLInputElement>(null);
  const today=localDate();
  const todayPlan=outfits.find(o=>plans.some(p=>p.date===today&&p.outfitId===o.id));
  const formula=useMemo(()=>personalize&&learn?recurringFormula(styleSources(owned,history,[],{},today).worn):undefined,[personalize,learn,owned,history,today]);
  const activeNotes=personalize?notes.filter(note=>!omitted.includes(note)):[];
  const {draft,change:changeDraft}=useComposerDraft();
  const {text:query,itemId:attachedId,photo:photoBlob,color:photoColor}=draft;
  const setQuery=(text:string)=>changeDraft({text});
  const setAttachedId=(itemId:string)=>changeDraft({itemId});
  const setPhotoBlob=(photo:Blob|null)=>changeDraft({photo});
  const [notice, setNotice] = useState('');
  const [missing, setMissing] = useState('');
  const [sheet, setSheet] = useState<'anchor'|'reason'|'photo'|'voice'|'link'|null>(null);

  const [busy, setBusy] = useState(false);
  const activeRequest = useRef<AbortController | null>(null);
  const panel = useRef<HTMLElement>(null), input = useRef<HTMLTextAreaElement>(null);

  useEffect(()=>{
    function openRequested(){
      if(activeRequest.current||panel.current?.closest<HTMLElement>('.route-layer')?.hidden)return;
      const id=takeGarmentChat(mode);if(!id)return;const {prompt,...record}=id.record??{};recordContext.current=id.record?record:undefined;
      setAttachedId(id.item);returnToCanvas.current=id.direct||!!record.shopping;setExpanded(true);
      if(prompt&&!activeRequest.current){
        const item=stylingGarments.find(g=>g.id===id.item);
        const shopping:ShoppingSubject|undefined=record.shopping?(record.legacyAttachment?{attachment:record.legacyAttachment}:{itemId:id.item}):undefined;
        void runColorRequest.current(prompt,item,undefined,photoBlob?photoColor:undefined,shopping);
        if(record.tripId)changeDraft({photo:null,itemId:'',color:''});
      }
    }
    const frame=requestAnimationFrame(openRequested);
    window.addEventListener('bello-shopping-request',openRequested);
    return ()=>{cancelAnimationFrame(frame);window.removeEventListener('bello-shopping-request',openRequested);};
  });
  const attached=stylingGarments.find(g=>g.id===attachedId);
  const photoPreview=usePhoto(photoBlob);
  const [readingPhoto, setReadingPhoto] = useState(false);
  async function fromPhoto(file?: File) {
    if (!file) return;
    setReadingPhoto(true); setNotice('');
    try {
      const photo = await prepareImage(file);
      changeDraft({itemId:'',photo:photo.original,color:photo.color});setExpanded(true);
    } catch (error) { setNotice(message(error)); }
    finally { setReadingPhoto(false); }
  }
  const {supported:speech,listening,localVoice,dictate}=useVoiceInput(text=>{setQuery(text);void recommend(text);},setNotice);
  useEffect(()=>()=>activeRequest.current?.abort(),[]);
  const resizeRef = useRef(resize);
  resizeRef.current = resize;
  useLayoutEffect(() => {
    const el = panel.current, root = el?.closest<HTMLElement>('.space');
    if (!el || !root) return;
    const climate=root.querySelector<HTMLElement>('.home-climate');
    const measure = () => {
      const bounds=root.getBoundingClientRect();
      if(climate)root.style.setProperty('--brief-bottom',Math.ceil(climate.getBoundingClientRect().bottom-bounds.top+8)+'px');
      if(footer.current)root.style.setProperty('--brief-foot',Math.ceil(bounds.bottom-footer.current.getBoundingClientRect().top+5)+'px');
      resizeRef.current();
    };
    const observer = new ResizeObserver(measure);
    if(climate)observer.observe(climate);
    if(footer.current)observer.observe(footer.current);
    observer.observe(root);measure();
    return () => { observer.disconnect(); root.style.removeProperty('--brief-bottom'); root.style.removeProperty('--brief-foot'); };
  }, [compact,palette,expanded]);
  async function recommend(text: string, base = worn.includes(anchorId) ? anchor : undefined, selectedOccasion = occasion, requestedColor?:string, requestedShop?:ShoppingSubject) {
    const start=journal.capture(),currentIds=start.ids;
    function commit(ids:string[],locks=pins,situation=conditions){
      const latest=journal.capture();
      if(JSON.stringify(latest)!==JSON.stringify(start)){
        respond(question,'요청 중 코디가 바뀌었어요. 현재 조합으로 다시 요청해 주세요.');return false;
      }
      if(new Set(ids).size!==ids.length || ids.some(id=>!garments.some(g=>g.id===id)) || start.pins.some(id=>!ids.includes(id))){
        respond(question,'현재 옷장과 고정 조건에서 이 조합을 적용할 수 없어요.');return false;
      }
      const compositionChanged=ids.length!==currentIds.length||ids.some(id=>!currentIds.includes(id));
      const pinsChanged=locks.length!==pins.length||locks.some(id=>!pins.includes(id));
      const situationChanged=situation.occasion!==conditions.occasion||situation.weather!==conditions.weather;
      if(compositionChanged||pinsChanged||situationChanged){
        journal.checkpoint('AI 코디 변경');
        if(pinsChanged)setPins(locks);
        if(situationChanged)setConditions(situation);
        if(compositionChanged)apply(ids,false);
      }
      return true;
    }
    // What the rules above cannot read goes to a language model when one is usable; false means nobody answered.
    const usableNow=stylingGarments.filter(canWear);
    const agentContext=()=>buildAgentContext({work:{kind:'home',label:'홈',outfit:{ids:currentIds,pinned:pins,origin:'draft'},revision:'home',
        actions:{undo:()=>{if(!journal.undo)return {ok:false,message:'되돌릴 변경이 없어요.'};journal.restore('past');return {ok:true,message:'이전 코디로 되돌렸어요.'};}}},garments:usableNow,outfits,wear:history,conditions,
        approvals:new Set(),request:question,personal,preferences:personalize?{style:explicitPrefs.style,color:explicitPrefs.color,tastes:activeNotes}:null});
    // Edits land on home like the ones the rules make: undoable, pins and wardrobe checked again by commit().
    function settle({proposal,text:said,blocks:found}:AgentRun,source:string,streamed:boolean){
      if(proposal&&!commit(proposal.ids,proposal.pins))return;
      const blocks=validateBlocks(found,usableNow,outfits).filter(b=>!proposal||b.type!=='outfit');
      respond(question,said||'답을 만들지 못했어요. 다시 요청해 주세요.',{source,streamed,blocks:blocks.length?blocks:undefined,...(proposal?{kind:'outfit' as const,ids:proposal.ids}:{})});
    }
    async function askModel(){
      let streamed='';
      const turn=await modelTurn({router,ctx:agentContext(),request:question,history:historyFrom(exchanges.slice(-6)),signal:run.signal,onStatus:setStatus,onText:d=>{streamed+=d;setPartial(streamed);}});
      run.signal.throwIfAborted();
      if(!turn||!('run' in turn))return false;
      settle(turn.run,turn.source,true);
      return true;
    }
    const question = text.trim() || (base ? '이 옷으로 ' : '') + occasion + ' 코디를 추천해 줘';
    activeRequest.current?.abort();
    const run = new AbortController(); activeRequest.current = run;
    setQuery('');setPartial('');setStatus('');setBusy(true); setPending(question);setExpanded(true);setNotice('');setMissing('');
    try {
      const record=recordContext.current;
      if(record?.source==='wear'&&!/지난|저번|이번|어제|오늘|최근/.test(question)&&/입었던|입은 코디|착장.*보여/.test(question)){
        const entry=history.find(e=>e.id===record.wearId);
        const pieces=entry?.garmentIds.flatMap(id=>owned.find(g=>g.id===id)??[])??[];
        respond(question,entry?entry.date+'에 남긴 착장이에요.'+(pieces.length?' '+pieces.map(g=>g.name).join(' · '):' 현재 옷장에 남은 의류가 없어요.'):'선택한 날짜까지 남긴 착장 기록이 없어요.',pieces.length?{kind:'outfit',ids:pieces.map(g=>g.id),source:'착장 기록'}:{});return;
      }
      if(/첫 옷.*등록/.test(question)){respond(question,'사진이나 상품 링크로 첫 옷을 추가할 수 있어요.',{followup:'register'});return;}
      if(question==='구매 전 코디'){respond(question,'고민 중인 상품 링크나 사진을 보내 주세요. 이미 저장한 옷은 위시리스트에서 골라 주세요.',{followup:'candidates'});return;}
      if(question==='위시리스트에서 함께 입을 옷 고르기'){
        respond(question,'함께 입을 상품을 위시리스트에서 골라 주세요.',{followup:'candidates'});return;
      }
      if(question==='오늘 예정한 코디 보여줘'){
        const ids=todayPlan?.garmentIds.filter(id=>garments.some(g=>g.id===id))??[];
        respond(question,ids.length?'오늘 일정에 저장한 코디예요.':'오늘 확인할 수 있는 예정 코디가 없어요.',{kind:'wardrobe',ids});return;
      }
      const link=sharedURL(question);
      if(photoBlob&&!link&&!purchaseQuestion(question)){
        const reference=await readReferencePhoto(photoBlob,mode,run.signal);
        run.signal.throwIfAborted();
        respond(question,'사진에서 코디에 쓸 옷을 확인해 주세요.',{reference});return;
      }
      if(link||purchaseQuestion(question)){
        const currentCandidates=stylingGarments.filter(g=>currentIds.includes(g.id)&&g.ownership&&g.ownership!=='owned');
        let shopping:ShoppingSubject|undefined;
        if(link)shopping={attachment:await readShoppingLink(link,run.signal)};
        else if(photoBlob)shopping={attachment:await readShoppingPhoto(photoBlob,photoColor,mode,run.signal)};
        else if(requestedShop)shopping=requestedShop;
        else if(base&&attachedId===base.id)shopping={itemId:base.id};
        else shopping=exchanges.at(-1)?.shopping??(currentCandidates.length===1?{itemId:currentCandidates[0].id}:undefined);
        run.signal.throwIfAborted();
        if(!shopping){respond(question,'비교할 상품의 링크나 사진을 보내 주세요. 위시리스트에서도 상품을 고를 수 있어요.',{followup:'candidates'});return;}
        const shoppingWeather=weather&&Math.abs(Date.now()-weather.at)<90*60000?homeClimate(weather):undefined;
        respond(question,'이 상품을 기준으로 내 옷장을 살펴볼게요.',{shopping,shoppingWeather,source:'옷장 구매 분석'});return;
      }
      if(/짐\s*싸|패킹|여행\s*(준비|계획|일정|가방)|\d+\s*박|\d+\s*일.*여행|여행.*\d+\s*일/.test(question)){
        setTripRequest(question);respond(question,'여행 일정에 맞춰 날짜별 코디와 챙길 옷을 정리할 수 있어요.');navigate('travel');return;
      }
      // Shared memory commands (agent/usePersonalContext.ts): sensitive text is refused, notes get metadata.
      const declarations=personalize?declaredTastes(question):[];
      const command=memoryCommand(question);
      if(command.handled){respond(question,command.answer);return;}
      if(/기억|취향/.test(question)&&/알려|보여|뭐|확인/.test(question)&&!/코디/.test(question)){
        if(!personalize){respond(question,'개인화를 꺼 두었어요. MY에서 기억을 관리할 수 있어요.',{followup:'memory'});return;}
        const details=[explicitPrefs.style,explicitPrefs.color?fashionColor(explicitPrefs.color).name:'',...notes.filter(n=>!omitted.includes(n))].filter(Boolean);
        respond(question,details.length?details.join(' · '):'아직 직접 저장한 취향이나 기억이 없어요.',{followup:'memory'});return;
      }
      const wearAnswer=reportWear(question,worn,exchanges.at(-1));
      if(wearAnswer){respond(question,wearAnswer,{source:'착용 기록'});return;}
      const completed=completePair(question,exchanges.at(-1),stylingGarments,history,start);
      if(completed){
        if(!completed.ids.length){respond(question,completed.answer);return;}
        if(!commit(completed.ids))return;
        setEditLookId(null);
        respond(question,completed.answer,{kind:'outfit',ids:completed.ids,source:'내 옷장'});
        returnToCanvas.current=false;
        recordContext.current=undefined;
        closeChat();
        notify('선택한 조합을 홈에 적용했어요.');
        return;
      }
      const climateNow=weather&&Math.abs(Date.now()-weather.at)<90*60000?homeClimate(weather):undefined;
      const usage=wardrobeUsage(question,owned,history,today,currentIds,{...conditions,weather:climateNow??conditions.weather},
        {locked:start.pins,useWeather:!!climateNow,...explicitPrefs,memory:personalize?buildStyleMemory({notes,omitted,wear:history,today}):undefined},personalize);
      if(usage){
        if(usage.kind==='outfit'&&usage.ids&&!commit(usage.ids))return;
        respond(question,usage.answer,{kind:usage.kind,ids:usage.ids,blocks:usage.blocks,source:'내 옷장'});return;
      }
      const found=wardrobeTurn(question,exchanges.at(-1),stylingGarments,history);
      if(found){respond(question,found.answer,{kind:'wardrobe',ids:found.ids,pairRequest:found.pairRequest,pair:found.pair,source:'내 옷장'});return;}
      if(/저장/.test(question) && !/저장한|저장된|하지\s*마|말아/.test(question)){
        if(!currentIds.length){respond(question,'먼저 저장할 코디를 입혀 주세요.');return;}
        const day=shiftDate(localDate(),/모레/.test(question)?2:/내일/.test(question)?1:0);
        const title=day+' 코디';
        const known=outfits.some(o=>o.name===title && o.garmentIds.length===currentIds.length && currentIds.every(id=>o.garmentIds.includes(id)));
        const record=known?outfits.find(o=>o.name===title && o.garmentIds.length===currentIds.length && currentIds.every(id=>o.garmentIds.includes(id)))!:await saveLook(title,currentIds);
        run.signal.throwIfAborted();
        if(/내일|모레/.test(question)) setPlans(prev=>[...prev.filter(p=>p.outfitId!==record.id||p.date!==day),{outfitId:record.id,date:day}]);
        respond(question,Number(day.slice(5,7))+'월 '+Number(day.slice(8))+'일 코디를 '+(known?'이미 저장했어요.':'저장했어요.'));return;
      }
      if(/위시리스트/.test(question)&&!base&&!garments.some(g=>currentIds.includes(g.id)&&g.ownership==='candidate')){
        respond(question,'함께 입어 볼 상품을 위시리스트에서 선택해 주세요.',{followup:'candidates'});return;
      }
      if(/비슷하게/.test(question)&&base&&!requestedColor)requestedColor=base.color;
      if(/비슷하게/.test(question)&&!base&&!requestedColor){respond(question,'비교할 의류를 선택하거나 참고 사진을 첨부해 주세요.');return;}
      const edit=reviseOutfit(question,garments,currentIds,pins,base?.id);
      if(edit){
        if(!commit(edit.ids,edit.pins))return;
        respond(question,edit.message,{kind:'outfit',ids:edit.ids,source:'옷장 추천 엔진'});return;
      }
      if(asksDeletion(question)){respond(question,DELETION_REPLY,{source:RULE_SOURCE});return;}
      // Edits, records and lookups the shared planner reads work here exactly as they do on every other screen.
      const ctx=agentContext(),planned=requestedColor||base?[]:plan(question,ctx);
      if(planned.length&&!planned.some(c=>['recommend_outfit','get_weather','find_products'].includes(c.name))){
        settle(await runAgent({adapter:ruleAdapter(ctx),ctx,request:question,signal:run.signal}),RULE_SOURCE,false);return;
      }
      const unread=(ask:string)=>ruleReply(question,ctx)??(/빼|없애|바꿔|바꾸|추가|더해|걸쳐|넣어/.test(question)?'옷장이나 지금 코디에서 그 옷을 찾지 못했어요. 옷 이름을 다시 알려 주세요.':ask);
      // Talk that only mentions clothes ("요즘 옷 입는 게 재미가 없어") is not an order for a look.
      const asking=/줘|주세요|추천|골라|보여|찾아|알려|바꿔|바꾸|빼|넣|뭐|무슨|어떤|어때|어떻게|코디|입지|까요?[?.!]*$|[?？]/.test(question);
      if(!requestedColor&&!base&&!asking&&await askModel())return;
      setPartial('');
      if(!requestedColor && !/상품|코디|입[을고기지어는었혀]|차림|복장|걸칠|출근|미팅|회의|여행|데이트|소개팅|옷장|팔레트|배색|색|컬러|포멀|캐주얼|어울|스타일|밝[게은]|바꿔|다르게|날씨|기온|비가|눈이|가격|쇼핑|피팅|패킹|짐싸|^추천(?:해|해줘|해 줘|해 주세요)?[.!?]?$|원피스|코트|재킷|셔츠|바지|니트|입을까/i.test(question)){
        if(await askModel())return;
        setPartial('');
        respond(question,unread('어떤 옷이나 상황을 생각하고 있어요? 함께 입을 옷이나 입고 갈 곳을 알려주세요.'));return;
      }
      const later = /내일|모레|다음\s*주|주말/.test(question);
      const live = !later && weather && Math.abs(Date.now() - weather.at) < 90 * 60000 ? weather : null;
      const climate=live?homeClimate(live):conditions.weather;
      const useDevice = await deviceStylistAvailable();
      // Send recognized clothing attributes instead of transmitting private free-form notes.
      const preferenceContext=personalize?{
        fit:body.fit,style:explicitPrefs.style,color:explicitPrefs.color,
        stated:stylingMemories(activeNotes),
        observed:formula?.label,
      }:undefined;
      const outfitContext=JSON.stringify({record:recordContext.current?.shopping?undefined:recordContext.current,preferences:preferenceContext,attachment:base?.id,conditions:{occasion:selectedOccasion,weather:climate},items:currentIds.map(id=>{
        const g=garments.find(item=>item.id===id);return [id,g?.ownership??'owned',pins.includes(id)];
      })});
      const choice = await interpret(question, {occasion:selectedOccasion, weather:climate}, useDevice, run.signal,outfitContext);
      run.signal.throwIfAborted();
      if (/짐\s*(싸|목록)|짐싸|패킹/.test(question)) {navigate('travel');return;}
      if (/가상\s*피팅|입혀\s*봐/.test(question)) {navigate('fitting');return;}
      if ((!base || currentIds.includes(base.id)) && (choice.tools.includes('palette') || /팔레트|배색|색\s*조합/.test(question) || methods.some(m=>question.includes(m)))) {
        const owned=currentIds.filter(id=>garments.some(g=>g.id===id));
        const reference=base??garments.find(g=>g.id===anchorId&&owned.includes(g.id))??garments.find(g=>owned.includes(g.id)&&['원피스','상의'].includes(g.category))??garments.find(g=>g.id===owned[0]);
        if(reference){
          const method=methods.find(m=>question.includes(m))??'톤온톤';
          const named=namedOutfitColor(question);
          const target=requestedColor||named?.hex||reference.color;
          const colors=harmony(target,method);
          const ids=matchLook(garments,owned,colors,[...pins,base?.id??anchorId],.55).map(g=>g.id);
          const label=named?.name??fashionColor(target).name;
          if(!commit(ids))return;
          respond(question,label+' 기준 '+method+' 배색에 가까운 내 옷을 골랐어요.',{kind:'outfit',ids,method,colors,blocks:[{type:'palette',baseId:reference.id,base:reference.color,method,colors,matches:ids.filter(id=>id!==reference.id)}]});return;
        }
        const start=garments.find(g=>(g.ownership??'owned')==='owned'&&g.category==='상의'&&canWear(g))??garments.find(g=>(g.ownership??'owned')==='owned');
        if(start){
          const method=methods.find(m=>question.includes(m))??'톤온톤',pairs=paletteMatches(start,method,garments);
          respond(question,start.name+' 기준 '+method+' 배색이에요. 방식을 바꾸거나 쓰고 싶은 색만 골라 보세요.',{source:'내 옷장',
            blocks:[{type:'palette',baseId:start.id,base:start.color,method,colors:pairs.map(p=>p.hex),matches:pairs.flatMap(p=>p.item?.id??[])}]});return;
        }
      }
      if (!choice.tools.includes('outfit') && choice.tools.includes('weather')) {
        respond(question,live ? live.label+' · '+live.degrees+'° '+live.condition : later ? '요청한 날짜의 예보는 아직 확인하지 못했어요.' : '현재 날씨를 확인할 수 없어요. 홈에서 날씨 지역을 확인해 주세요.');return;
      }
      if (/상품\s*검색/.test(question)||(!choice.tools.includes('outfit') && choice.tools.includes('shopping'))) {
        const query=question.replace(/상품\s*검색|찾아\s*줘|검색해\s*줘|구매하고 싶어/g,'').trim().slice(0,70);
        if(query.length<2){respond(question,'찾을 상품명이나 품번을 알려 주세요.');return;}
        const response=await fetch('/api/product?'+new URLSearchParams({q:query}),{signal:run.signal});
        if(!response.ok){respond(question,'판매처 검색에 연결할 수 없어요.',{retry:true});return;}
        const data=await response.json();
        const products:{title:string;url:string}[]=Array.isArray(data.items)?data.items.flatMap((hit:{title?:string;url?:string})=>typeof hit?.title==='string'&&typeof hit.url==='string'&&productLinkDetails(hit.url)?[{title:hit.title,url:hit.url}]:[]).slice(0,6):[];
        respond(question,products.length?'판매처에서 찾은 상품이에요.':'해당 이름으로 확인된 상품이 없어요.',{products});return;
      }
      if (!choice.tools.includes('outfit') && !requestedColor) {
        if(await askModel())return;
        setPartial('');
        respond(question,unread('입을 상황이나 함께 입고 싶은 옷을 알려주세요.')); return;
      }
      const stated = /비\s*오|비가|눈\s*오|눈이|장마|춥|추운|한파|쌀쌀|덥|더운|폭염|따뜻|선선/.test(question);
      // Inferred taste: weighted, decaying taste model (tasteModel.ts), same as every other screen.
      const signals: Record<string, number> = personalize&&learn?{...tastePoints}:{};
      const positiveNotes = [...(personalize?notes:[]),...declarations].filter(note=>!omitted.includes(note) && /좋아|선호|즐겨/.test(note) && !/않|안\s*좋|싫|제외/.test(note));
      const rememberedStyle = positiveNotes.map(n=>n.match(/미니멀|캐주얼|클래식/)?.[0]).filter(Boolean).at(-1);
      const rememberedColor = positiveNotes.map(n=>swatches.find(s=>n.includes(s.name))?.hex).filter(Boolean).at(-1);
      if(formula&&question.includes('자주 입은 조합')){
        for(const item of garments){
          if(formula.colors.includes(fashionColor(item.color,item).name)||formula.materials.includes(item.material?.trim()??''))signals[item.id]=(signals[item.id]??0)+2;
        }
      }
      for(const item of garments){
        const description=[item.name,item.style,fashionColor(item.color,item).name].join(' ');
        for(const memory of preferenceContext?.stated??[]){
          const applies=memory.terms.some(term=>description.includes(term)&&!question.includes(term));
          if(applies)signals[item.id]=(signals[item.id]??0)+(memory.avoid?-18:8);
        }
      }
      const result = executeOutfit(question, garments, choice.conditions, {memory:personalize?{wear:history.filter(w=>w.comfort&&w.date<=today)}:undefined,fit:personalize?body.fit:undefined,style:(personalize&&explicitPrefs.style)||rememberedStyle||'',color:requestedColor||(personalize&&explicitPrefs.color)||rememberedColor||'', signals}, {
        anchorId:base?.id, lockedIds:pins.filter(id=>currentIds.includes(id)), useWeather:!!live || stated,
      });

      if (!result.ids.length) {
        respond(question,result.message);
        const absent = result.message.match(/옷장에서 ‘(.+?)’에 맞는 옷을 찾지 못했어요/);
        if (absent) setMissing(absent[1]);
        return;
      }
      const matching = garments.filter(g=>result.ids.includes(g.id) && matchesOccasion(g,choice.conditions.occasion));
      const reason = matching.length ? matching.slice(0,2).map(g=>g.name).join(' · ')+
        ' 조합은 '+choice.conditions.occasion+'에 어울려요.' :
        personalize?'옷장에 있는 분류와 저장한 취향·기록을 참고했어요.':'현재 요청과 옷장에 있는 분류를 참고했어요.';
      const lead=base?base.name+'에 맞춰 '+choice.conditions.occasion+' 코디를 골랐어요.':matching.length?matching[0].name+' 중심으로 '+choice.conditions.occasion+' 코디를 골랐어요.':choice.conditions.occasion+'에 입을 '+result.ids.length+'벌을 옷장에서 골랐어요.';
      const resultColors=[...new Set(result.ids.flatMap(id=>{
        const g=garments.find(item=>item.id===id);
        return g?[fashionColor(g.color,g).name]:[];
      }))];
      const facts=[lead];
      if(formula&&question.includes('자주 입은 조합'))facts.push('서로 다른 '+formula.days+'일의 착장에 기록된 '+formula.label+'을 참고했어요.');
      if(resultColors.length>=2)facts.push(resultColors[0]+' 톤에 '+resultColors[1]+' 컬러를 더했어요.');
      if(live)facts.push(live.label+'의 현재 기온은 '+live.degrees+'°예요. '+lead);
      const context=JSON.stringify({record:recordContext.current?.shopping?undefined:recordContext.current,preferences:preferenceContext,anchor:base?.id,items:garments.filter(g=>currentIds.includes(g.id)||result.ids.includes(g.id)).slice(0,12)
        .map(g=>({id:g.id,ownership:g.ownership??'owned',selected:currentIds.includes(g.id),pinned:pins.includes(g.id)}))});
      const written=choice.model==='Mac 기기 언어 모델'?await streamDescription(question,facts,run.signal,setPartial,context):null;
      run.signal.throwIfAborted();
      if(!commit(result.ids,pins,choice.conditions))return;
      respond(question,written??(formula&&question.includes('자주 입은 조합')?facts.slice(0,2).join(' '):lead),{kind:'outfit',ids:result.ids,reason,streamed:!!written,source:written?'기기 언어 모델':'옷장 추천 엔진',weather:live?live.label+' · '+live.degrees+'° '+live.condition:undefined});
      setProposal({question, model:choice.model, reason, ids:result.ids, occasion:choice.conditions.occasion, calls:result.calls,
        anchor:base?.name ?? garmentTerms(question, garments).filter(t=>!t.exclude).map(t=>t.value).join(', '),
        climate:stated ? '요청한 날씨 조건 · '+choice.conditions.weather : live ? live.label+' '+live.degrees+'° · '+live.condition : later ? '요청 날짜의 예보 미반영' : '날씨 미연결'});
    } catch (err) { if (!run.signal.aborted) respond(question,message(err),{retry:true}); }
    finally { if (activeRequest.current===run) {setBusy(false);setPending('');activeRequest.current = null;} }
  }
  function closeChat(){
    input.current?.blur();
    if(returnToCanvas.current){
      const destination=recordContext.current?.returnPage||recordContext.current?.source||(recordContext.current?.wearId?'wear':recordContext.current?.savedId?'saved':'direct');
      recordContext.current=undefined;returnToCanvas.current=false;
      if(window.history.state?.belloFocus==='home')window.addEventListener('popstate',()=>navigate(destination),{once:true});
      else navigate(destination);
    }
    setExpanded(false);
  }
  function applyExchange(ids:string[]){
    const now=journal.capture();
    if(now.pins.some(id=>!ids.includes(id))||ids.some(id=>!stylingGarments.some(g=>g.id===id))){
      setNotice('현재 고정 조건 또는 옷장이 달라 이 조합을 적용할 수 없어요.');return false;
    }
    apply(ids);return true;
  }
  function sendQuery(value:string,garmentId?:string) {
    if (activeRequest.current || readingPhoto) return;
    const item=attached ?? garments.find(g=>g.id===garmentId) ?? (photoBlob ? matchReference(photoColor,usable)[0] : undefined);
    const question=value.trim() || (photoBlob?'이 사진처럼 내 옷으로 코디해 줘':'이 옷을 기준으로 코디해 줘');
    void recommend(question,item,occasion,photoBlob ? photoColor : undefined);
    setPhotoBlob(null);
    setAttachedId('');
  }
  function cancel(){activeRequest.current?.abort();activeRequest.current=null;if(pending)respond(pending,'응답을 중단했어요.',{retry:true});setPartial('');setPending('');setBusy(false);setNotice('요청을 취소했어요.');}
  const same = !!proposal && worn.length === proposal.ids.length && worn.every(id=>proposal.ids.includes(id));
  const remembered = !!proposal && favorites.some(ids=>ids.length===proposal.ids.length && ids.every(id=>proposal.ids.includes(id)));
  const usable = garments.filter(g=>canWear(g));

  const questions:Question[]=expanded&&!exchanges.length&&!pending?contextualSuggestions({
    record:recordContext.current,owned,selected:attached??(selectedIds.includes(anchorId)?anchor:undefined),hasPhoto:!!photoBlob,
    hasPlan:!!todayPlan,hasFormula:!!formula,hasMemory:!!activeNotes.length,
    hasLook:worn.length>1,hasCandidate:stylingGarments.some(g=>g.ownership==='candidate'),weather,now:Date.now(),
  }):[];
  function chooseQuestion(text:string){
    const question=questions.find(q=>q.text===text);
    if(!question||activeRequest.current||readingPhoto)return;
    if(question.action==='photo'){albumField.current?.click();return;}
    if(question.action==='link'){
      setSheet('link');return;
    }
    sendQuery(text,question.garmentId);
  }
  const displayed=usable.filter(g=>worn.includes(g.id));
  const weatherNote=weather && (['rain','snow','storm'].includes(weather.sky) || (weather.windKph??0)>=23 ||
    (weather.high!=null && weather.low!=null && weather.high-weather.low>=9) ||
    (displayed.some(g=>g.category==='아우터') && (weather.feels??weather.degrees)<12));
  const completeLook=displayed.length>1 && (displayed.some(g=>g.category==='원피스')||['상의','하의'].every(category=>displayed.some(g=>g.category===category)));
  const runColorRequest=useRef(recommend);
  runColorRequest.current=recommend;
  useEffect(()=>{
    if(!garments.length)return;
    const frame=requestAnimationFrame(()=>{
      const request=takeWardrobeColor(mode);
      if(!request)return;
      const item=garments.find(g=>g.id===request.id);
      if(item)void runColorRequest.current(request.name+' 옷을 중심으로 코디를 추천해 줘.',item,undefined,request.hex);
    });
    return ()=>cancelAnimationFrame(frame);
  },[mode,garments]);
  const chat=<FocusChat typing={!!query} open={expanded} close={closeChat} suggestions={!exchanges.length&&!pending&&<ChatSuggestions prompts={questions.map(q=>q.text)} choose={chooseQuestion}/>} composer={<><div className="flat-input-slot" inert={!!editor}><Composer photoField={albumField} field={input} text={query} change={setQuery} expanded={expanded} open={()=>setExpanded(true)} busy={busy} reading={readingPhoto} listening={listening}
      submit={()=>sendQuery(query)} cancel={cancel} voice={speech?()=>{setExpanded(true);if(localVoice.current||listening)dictate();else setSheet('voice');}:undefined}
      pickLink={()=>setSheet('link')} attach={f=>void fromPhoto(f)} hasGarments={!!usable.length} pickGarment={()=>setSheet('anchor')} preview={photoPreview}
      attachment={(attached?((attached.ownership==='candidate'?'위시리스트 · ':attached.ownership==='temporary'?'임시 · ':'')+attached.name):'')||(photoBlob?'첨부한 상품 사진':'')} remove={()=>{setAttachedId('');setPhotoBlob(null);}}/></div>{editor}</>}><Conversation openShoppingCanvas={()=>{window.history.replaceState({...window.history.state,belloFocus:undefined},'');returnToCanvas.current=false;recordContext.current=undefined;setChatOpen(false);navigate('direct');}} navigate={navigate} rows={exchanges} pending={pending} partial={partial} status={status||undefined} busy={busy} close={closeChat} apply={applyExchange} ask={q=>void recommend(q)}
      update={(id,patch)=>{if(patch.ids&&!applyExchange(patch.ids))return;setExchanges(prev=>prev.map(row=>row.id===id?{...row,...patch}:row));}}/></FocusChat>;
  return <section className="agent-brief" aria-label="오늘의 스타일링" data-chat-open={expanded||undefined} ref={panel} data-hud>

    <div className="brief-footer" ref={footer} data-expanded={expanded}>
    {!compact && completeLook && !palette && <>
      <div className="look-actions">
        <IconButton aria-label="다른 코디" onClick={shuffle}><Icon name="shuffle" size={24}/><span aria-hidden="true" className="flat-pages">{choices?.map((id,i)=><i key={id} data-current={id===currentChoice||(!choices.includes(currentChoice??'')&&!i)||undefined}/>)}</span></IconButton>
        <IconButton aria-label={saved?'코디 저장 해제':'코디 저장'} aria-pressed={saved} onClick={save} disabled={!canSave}><Icon name={saved?'saved-mark':'save'} size={24}/></IconButton>
      </div>
    </>}
    {completeLook&&!palette&&!compact&&!expanded&&weatherNote&&<div className="brief-heading"><OutfitMessage scope={mode} key={worn.join('|')} inventory={usable} pieces={worn.flatMap(id=>garments.find(g=>g.id===id)??[])} weather={weather} compact={compact} active/></div>}
    {!compact&&!directSlot&&!expanded&&!palette&&!busy&&!query&&!attached&&!photoBlob&&<ProactivePrompt weather={weather} open={s=>{
      if(s.action==='trip'){focusTrip(s.id);focusTripDay(s.date);navigate('travel');}
      else if(s.action==='plan'){focusDay(s.date);navigate('wear');}
      else if(s.action==='price'){void recommend('이 위시리스트 상품 구매 판단해 줘',undefined,occasion,undefined,{itemId:s.id});}
      else if(s.action==='garment'){sendQuery('이 옷을 중심으로 코디해 줘',s.id);}
      else sendQuery('지금 날씨에 맞춰 코디해 줘');
    }}/>}
    {(!compact||directSlot)&&(directSlot?createPortal(chat,directSlot):chat)}
    {notice && <div className="brief-notice" role="status">{notice} {missing && <Button onClick={()=>{setShopQuery(missing);navigate('shop');}}>{missing} 상품 찾기</Button>}</div>}
    </div>
    {compact && <div className="drawer-caption"><Button onClick={()=>setDrawer(false)}>코디로 돌아가기</Button><Button onClick={()=>setSheet('anchor')}>기준 옷 선택</Button></div>}
    <span className="sr-only" role="status">{busy ? '옷장에서 코디를 고르는 중' : readingPhoto ? '사진 색상을 읽는 중' : proposal && !compact ? (same ? proposal.occasion+' 코디를 표시했어요.' : '수정한 코디를 표시했어요.') : ''}</span>
    {sheet==='link'&&<Sheet title="상품 링크로 구매 판단" onClose={()=>setSheet(null)}><LinkInput value={shoppingUrl} change={setShoppingUrl}/><Button disabled={busy||!sharedURL(shoppingUrl)} onClick={()=>{setSheet(null);sendQuery(shoppingUrl);setShoppingUrl('');}}>내 옷과 비교</Button></Sheet>}
    {sheet==='voice' && <Sheet title="음성으로 요청" onClose={()=>setSheet(null)}><p>이 기기에는 한국어 오프라인 인식이 준비되어 있지 않아요. 브라우저의 음성 인식 서비스로 음성을 보내 요청할까요?</p>
      <Button variant="primary" onClick={()=>{setSheet(null);dictate();}}>이번 요청에 음성 사용</Button></Sheet>}
    {sheet==='anchor' && <Sheet title="어떤 옷을 기준으로 할까요?" onClose={()=>setSheet(null)}>
      <div className="brief-picker wc">{anchor && <Button onClick={()=>{setAnchor('');setSheet(null);}}>기준 옷 해제</Button>}
        <WardrobeGrid compact marked={anchor ? [anchor.id] : []} onPick={g=>{setAttachedId(g.id);setPhotoBlob(null);setExpanded(true);setSheet(null);}}/></div>
    </Sheet>}
    {sheet==='reason' && proposal && <Sheet title="이 조합을 고른 이유" onClose={()=>setSheet(null)}>
      <div className="brief-reason"><blockquote>{proposal.question}</blockquote>
        <p>{proposal.reason ?? proposal.occasion+' 상황에서 입을 옷을 골랐어요.'}</p>
        {proposal.anchor && <p>기준으로 삼은 옷 · {proposal.anchor}</p>}
        <p>{proposal.climate}{proposal.climate==='날씨 미연결' ? ' · 날씨 가중치 제외' : ''}</p>
        <p>{proposal.ids.map(id=>garments.find(g=>g.id===id)?.name).filter(Boolean).join(' · ')}</p>
        {!same && <p>처음 추천한 조합이에요. 지금 화면에는 직접 바꾼 옷이 반영돼 있어요.</p>}
        <Button variant="custom" className="remember-look" aria-pressed={remembered} onClick={()=>{
          setFavorites(rows=>remembered ? rows.filter(ids=>!(ids.length===proposal.ids.length && ids.every(id=>proposal.ids.includes(id)))) : [...rows.slice(-49),proposal.ids]);
        }}>{remembered?'이 추천 기억 해제':'이 추천을 기억'}</Button>
        {proposal.occasion==='여행' && <Button onClick={()=>navigate('travel')}>여행 코디</Button>}
        {testWardrobe && <Disclosure title={<> 추천 과정 </>}><p>{proposal.model}</p>{proposal.calls.map((c,i)=><p key={c.name}>{['옷장 검색','코디 조합','보유 의류 확인'][i]} · {c.count}벌</p>)}</Disclosure>}
      </div></Sheet>}
  </section>;
}
