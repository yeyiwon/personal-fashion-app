// The conversation outside home: one small entry, one surface that grows with the conversation.
// idle  → a small bello lens above the navigation (or the button a workspace provides)
// peek  → the composer and the latest answer over the screen; the screen stays usable
// full  → the existing FocusChat thread (shared with home through agent.conversation)
// Closing returns to the screen exactly as it was; the draft and the thread are kept.
import {useEffect,useMemo,useRef,useState} from 'react';
import {AnimatePresence,motion,useReducedMotion} from 'motion/react';
import {PiArrowsOutSimple,PiX} from 'react-icons/pi';
import {useScopedState,useStudio} from '../studio';
import {firstConditions,localDate,type Conditions} from '../lookEngine';
import {BelloSymbol} from '../ui/BelloSymbol';
import {SignatureResponse} from '../ui/SignatureResponse';
import type {WearEntry} from '../styleJournal';
import {FocusChat} from './FocusChat';
import Composer from './Composer';
import {Conversation,type Exchange} from './Conversation';
import {useComposerDraft} from './useComposerDraft';
import {stylingMemories} from './declaredTaste';
import {BlockView} from './BlockView';
import {classifyTurn,respond,RULE_SOURCE} from './conversationAgent';
import {OPEN_EVENT,useCurrentWorkContext,useWorkContext,revisionOf,type ContextSnapshot,type WorkContext} from './workContext';
import type {UIBlock} from './uiBlocks';
import './contextChat.css';

type Stage='idle'|'peek'|'full';

// Pages whose state lives in scoped storage publish their context here, so those screens need no changes.
function useStoredPageContext(page:string,element:HTMLElement|null,go:(page:string)=>void){
  const {outfits,stylingGarments,setSelectedIds,setEditLookId}=useStudio();
  const [savedId]=useScopedState('look.stackSelection','');
  const [day]=useScopedState('look.day',localDate());
  const [wear]=useScopedState<WearEntry[]>('look.wear',[]);
  const [,setPins]=useScopedState<string[]>('look.pinned',[]);
  let context:WorkContext|null=null;
  if(page==='saved'){
    const look=outfits.find(o=>o.id===savedId)??outfits[0];
    const ids=look?.garmentIds.filter(id=>stylingGarments.some(g=>g.id===id))??[];
    context=look?{kind:'saved',label:'저장한 코디 · '+look.name,outfit:{ids,pinned:[],origin:'saved',refId:look.id},revision:revisionOf(ids),
      actions:{applyOutfit:(next,rev)=>{
        if(rev!==revisionOf(ids))return {ok:false,message:'저장한 코디가 바뀌었어요. 다시 요청해 주세요.'};
        setEditLookId(null);setPins([]);setSelectedIds(next);go('direct');return {ok:true,message:'새 코디 초안으로 열었어요. 원래 저장한 코디는 그대로예요.'};
      }}}:{kind:'saved',label:'저장한 코디',revision:revisionOf([])};
  }else if(page==='wear'){
    const entry=wear.filter(w=>w.date===day).at(-1);
    const ids=entry?.garmentIds.filter(id=>stylingGarments.some(g=>g.id===id))??[];
    context={kind:'records',label:'기록 · '+Number(day.slice(5,7))+'월 '+Number(day.slice(8))+'일',outfit:ids.length?{ids,pinned:[],origin:'record',refId:entry?.id}:undefined,revision:revisionOf(ids),
      actions:{applyOutfit:(next,rev)=>{
        if(rev!==revisionOf(ids))return {ok:false,message:'기록이 바뀌었어요. 다시 요청해 주세요.'};
        setEditLookId(null);setPins([]);setSelectedIds(next);return {ok:true,message:'오늘 코디로 담았어요. 기록은 그대로예요.'};
      }}};
  }else if(page==='travel')context={kind:'travel',label:'여행',revision:revisionOf([])};
  // closet and wishlist publish from Closet.tsx, where their selection lives.
  useWorkContext('page:'+page,context,element);
}

export function ContextChat({page,go}:{page:string;go:(page:string)=>void}){
  const reduced=!!useReducedMotion();
  const root=useRef<HTMLDivElement>(null);
  const [element,setElement]=useState<HTMLDivElement|null>(null);
  useStoredPageContext(page,element,go);
  const work=useCurrentWorkContext();
  const {stylingGarments,outfits,notify}=useStudio();
  const [exchanges,setExchanges]=useScopedState<Exchange[]>('agent.conversation',[]);
  const [conditions]=useScopedState<Conditions>('look.conditions',firstConditions);
  const [wear]=useScopedState<WearEntry[]>('look.wear',[]);
  const [personalize]=useScopedState('agent.personalize',true);
  const [notes]=useScopedState<string[]>('agent.notes',[]),[omitted]=useScopedState<string[]>('agent.omittedMemories',[]);
  const [prefs]=useScopedState<{style?:string;color?:string}>('look.preferences',{});
  const {draft,change}=useComposerDraft();
  const [stage,setStage]=useState<Stage>('idle');
  const [includeWork,setIncludeWork]=useState(true);
  const [pending,setPending]=useState(''),[busy,setBusy]=useState(false);
  const run=useRef<AbortController|null>(null);
  const field=useRef<HTMLTextAreaElement>(null);
  const sessionStart=useRef(exchanges.length);
  const latest=exchanges.length>sessionStart.current?exchanges.at(-1):undefined;

  // A request from a workspace control opens this surface only on the visible screen.
  useEffect(()=>{
    const open=()=>{if(element&&!element.closest('.route-layer[hidden]'))setStage(s=>s==='idle'?'peek':s);};
    window.addEventListener(OPEN_EVENT,open);return ()=>window.removeEventListener(OPEN_EVENT,open);
  },[element]);
  useEffect(()=>()=>run.current?.abort(),[]);
  useEffect(()=>{if(stage==='peek')requestAnimationFrame(()=>field.current?.focus({preventScroll:true}));},[stage]);
  // Long conversations get room: the third question in one sitting opens the full thread.
  // Only a new answer expands; closing the thread back to peek must not reopen it.
  const seen=useRef(exchanges.length);
  useEffect(()=>{
    const grew=exchanges.length>seen.current;seen.current=exchanges.length;
    if(grew&&stage==='peek'&&exchanges.length-sessionStart.current>=3)setStage('full');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[exchanges.length]);

  const usable=useMemo(()=>stylingGarments.filter(g=>g.condition!=='수선 필요'),[stylingGarments]);
  async function send(text=draft.text){
    const question=text.trim();
    if(!question||run.current)return;
    const {scope}=classifyTurn(question,work);
    const shared=scope==='task'&&includeWork?work:null;
    const {actions:_actions,...visibleWork}=shared??{actions:undefined};void _actions;
    const snapshot:ContextSnapshot={scope,work:shared?visibleWork as ContextSnapshot['work']:null,
      preferences:personalize?{style:prefs.style,color:prefs.color,stated:stylingMemories(notes.filter(n=>!omitted.includes(n)))}:null,
      conversation:{id:'agent.conversation',turns:exchanges.slice(-3).flatMap(e=>[{role:'user' as const,text:e.question},{role:'assistant' as const,text:e.answer}])}};
    const controller=new AbortController();run.current=controller;
    change({text:''});setPending(question);setBusy(true);
    let answer='',source=RULE_SOURCE,model=false;const blocks:UIBlock[]=[];
    try{
      for await(const e of respond(question,snapshot,shared,{garments:usable,outfits,wear,conditions},controller.signal)){
        if(e.type==='text')answer+=e.delta;else if(e.type==='block')blocks.push(e.block);else{source=e.source;model=e.model;}
      }
      setExchanges(prev=>[...prev.slice(-59),{id:crypto.randomUUID(),question,answer,source,streamed:model,scope,
        context:shared?{kind:shared.kind,label:shared.label}:undefined,blocks:blocks.length?blocks:undefined}]);
    }catch{
      setExchanges(prev=>[...prev.slice(-59),{id:crypto.randomUUID(),question,answer:controller.signal.aborted?'응답을 중단했어요.':'답하지 못했어요. 다시 요청해 주세요.',retry:true,scope}]);
    }finally{
      if(run.current===controller)run.current=null;
      setPending('');setBusy(false);
    }
  }
  function cancel(){run.current?.abort();}
  const applied=(r:{ok:boolean;message:string})=>{notify(r.message);if(r.ok)setStage('idle');};

  const hidden=!!work?.ownsChat;
  const composer=<Composer field={field} text={draft.text} change={text=>change({text})} expanded={stage==='full'} open={()=>{}} busy={busy} reading={false}
    submit={()=>void send()} cancel={cancel} listening={false} hasGarments={false} pickGarment={()=>{}} remove={()=>{}} placeholder="bello에게 말하기"/>;

  return <div className="context-chat" ref={el=>{root.current=el;setElement(el);}} data-stage={stage} hidden={hidden}>
    <AnimatePresence initial={false}>
      {stage==='idle'&&work?.kind!=='wardrobe-workspace'&&<motion.button key="entry" className="context-entry" type="button" aria-label="bello와 대화"
        initial={reduced?false:{opacity:0,scale:.9}} animate={{opacity:1,scale:1}} exit={{opacity:0,scale:.9}} transition={{duration:reduced?0:.18}}
        onClick={()=>setStage('peek')}><BelloSymbol/></motion.button>}
    </AnimatePresence>
    {stage!=='idle'&&<div className="context-dock">
      <motion.div className="context-peek" layout={!reduced} initial={reduced?false:{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{type:'spring',stiffness:420,damping:38}}>
        <div className="context-peek-head">
          {work&&work.kind!=='closet'&&work.kind!=='travel'?<button type="button" className="context-chip" aria-pressed={includeWork} onClick={()=>setIncludeWork(v=>!v)}
            title={includeWork?'이 화면의 옷과 코디를 함께 보내요':'화면 정보 없이 대화해요'}>{includeWork?work.label:'화면 정보 없이'}</button>:<span className="context-chip" data-static>{work?.label??'bello'}</span>}
          <button type="button" className="context-icon" aria-label="대화 크게 보기" onClick={()=>setStage('full')}><PiArrowsOutSimple/></button>
          <button type="button" className="context-icon" aria-label="대화 닫기" onClick={()=>{field.current?.blur();setStage('idle');}}><PiX/></button>
        </div>
        {(latest||pending)&&<div className="context-latest" aria-live="polite">
          {pending?<p className="context-pending">{busy?'답을 만들고 있어요…':''}</p>:latest&&<>
            <SignatureResponse identity={latest.id} text={latest.answer} phase="complete" streamed={latest.streamed}/>
            {latest.source===RULE_SOURCE&&<small className="answer-source">{RULE_SOURCE}</small>}
            {latest.blocks?.slice(0,1).map((b,i)=><BlockView key={i} block={b} work={work} applied={applied}/>)}
          </>}
        </div>}
      </motion.div>
      <FocusChat open={stage==='full'} close={()=>{field.current?.blur();setStage('peek');}} subtitle={work?.label} typing={!!draft.text} composer={composer}>
        <Conversation rows={exchanges} pending={pending} partial="" busy={busy} close={()=>setStage('peek')} navigate={go}
          apply={ids=>{const r=work?.actions?.applyOutfit?.(ids,work.revision);if(r)applied(r);return !!r?.ok;}}
          ask={q=>void send(q)} update={(id,patch)=>setExchanges(prev=>prev.map(row=>row.id===id?{...row,...patch}:row))}/>
      </FocusChat>
    </div>}
  </div>;
}
