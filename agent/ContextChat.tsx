import {wardrobeUsage} from './wardrobeUsage';
import {TypingDots} from '../ui/TypingDots';
import {buildStyleMemory} from '../styleMemory';
import {useWearToday} from './useWearToday';
import {useOutfitHistory} from '../outfitHistory';
import {tryOnHome} from './homeSelection';
import {completePair} from './completePair';
import {wardrobeTurn} from './wardrobeFollowup';
import {canWear,forJourney} from "../availability.ts";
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
import {classifyTurn,respond,ruleSource} from './conversationAgent';
import {AnswerSource,FoundRow} from './Conversation';
import {OPEN_EVENT,useCurrentWorkContext,useWorkContext,revisionOf,type ContextSnapshot,type WorkContext} from './workContext';
import {validateBlocks,type UIBlock} from './uiBlocks';
import {browserRouter,type LocalModelSetting} from './llm/runtimes';
import {buildAgentContext,historyFrom} from './llm/contextBuilder';
import {modelTurn,type TurnStatus} from './llm/agentTurn';
import {AgentError} from './llm/contract';
import {usePersonalContext} from './usePersonalContext';
import {plan,ruleAdapter,asksDeletion,DELETION_REPLY} from './llm/adapters';
import {runAgent,type AgentRun} from './llm/runAgent';
import {useAgentTasks,STATE_LABEL} from './agentTasks';
import type {TaskRecord} from '../core/agent/taskState';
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
  const {stylingGarments,outfits,notify,mode,setSelectedIds,setEditLookId}=useStudio();
  const homeHistory=useOutfitHistory('home');
  const reportWear=useWearToday();
  const [exchanges,setExchanges]=useScopedState<Exchange[]>('agent.conversation',[]);
  const [conditions]=useScopedState<Conditions>('look.conditions',firstConditions);
  const [wear]=useScopedState<WearEntry[]>('look.wear',[]);
  const [personalize]=useScopedState('agent.personalize',true);
  const [notes]=useScopedState<string[]>('agent.notes',[]),[omitted]=useScopedState<string[]>('agent.omittedMemories',[]);
  const [prefs]=useScopedState<{style?:string;color?:string}>('look.preferences',{});
  const {draft,change}=useComposerDraft();
  const [stage,setStage]=useState<Stage>('idle');
  const [includeWork,setIncludeWork]=useState(true);
  const [pending,setPending]=useState(''),[busy,setBusy]=useState(false),[status,setStatus]=useState<TurnStatus|''>('');
  const tasks=useAgentTasks();
  const [partial,setPartial]=useState('');
  const {personal,memoryCommand,log:logTaste}=usePersonalContext();
  const [localModel]=useScopedState<LocalModelSetting>('agent.localModel',null);
  const [externalConsent]=useScopedState('agent.externalConsent',false);
  const router=useMemo(()=>browserRouter({localModel,externalConsent}),[localModel,externalConsent]);
  // The latest published work, read when a slow answer arrives: a look that changed meanwhile is never overwritten.
  const workNow=useRef(work);workNow.current=work;
  const run=useRef<AbortController|null>(null);
  const field=useRef<HTMLTextAreaElement>(null);
  const sessionStart=useRef(exchanges.length);
  const latest=exchanges.length>sessionStart.current?exchanges.at(-1):undefined;
  // An answer assembles once; reopening the panel shows it at rest.
  const shown=useRef('');
  useEffect(()=>{if(stage!=='peek'&&latest)shown.current=latest.id;},[stage,latest]);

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


  async function send(text=draft.text){
    const question=text.trim();
    if(!question||run.current)return;
    const {scope}=classifyTurn(question,work);
    const shared=scope==='task'&&includeWork?work:null;
    const usable=(shared?.trip?forJourney(stylingGarments,shared.trip.id):stylingGarments).filter(canWear);
    const {actions:_actions,...visibleWork}=shared??{actions:undefined};void _actions;
    const snapshot:ContextSnapshot={scope,work:shared?visibleWork as ContextSnapshot['work']:null,
      preferences:personalize?{style:prefs.style,color:prefs.color,stated:stylingMemories(notes.filter(n=>!omitted.includes(n)))}:null,
      conversation:{id:'agent.conversation',turns:exchanges.slice(-3).flatMap(e=>[{role:'user' as const,text:e.question},{role:'assistant' as const,text:e.answer}])}};
    // Memory requests are answered here and never sent anywhere; sensitive text is refused, not stored.
    const command=memoryCommand(question);
    if(command.handled){change({text:''});setExchanges(prev=>[...prev.slice(-59),{id:crypto.randomUUID(),question,answer:command.answer,source:'bello 기억',scope}]);return;}
    const wearAnswer=reportWear(question,homeHistory.capture().ids,exchanges.at(-1),true);
    if(wearAnswer){
      change({text:''});
      setExchanges(prev=>[...prev.slice(-59),{id:crypto.randomUUID(),question,answer:wearAnswer,source:'착용 기록',scope:'task'}]);
      return;
    }
    const completed=completePair(question,exchanges.at(-1),stylingGarments,wear,homeHistory.capture());
    if(completed){
      change({text:''});
      setExchanges(prev=>[...prev.slice(-59),{id:crypto.randomUUID(),question,answer:completed.answer,
        kind:completed.ids.length?'outfit':undefined,ids:completed.ids,source:'내 옷장',scope:'task'}]);
      if(!completed.ids.length)return;
      homeHistory.checkpoint('AI 코디 변경');
      setEditLookId(null);
      setSelectedIds(completed.ids);
      tryOnHome(mode,completed.ids);
      setStage('idle');
      go('home');
      notify('선택한 조합을 홈에 적용했어요.');
      return;
    }
    const home=homeHistory.capture();
    const usage=wardrobeUsage(question,stylingGarments,wear,localDate(),home.ids,conditions,
      {locked:home.pins,useWeather:false,...prefs,memory:personalize?buildStyleMemory({notes,omitted,wear,today:localDate()}):undefined},personalize);
    if(usage){
      change({text:''});
      setExchanges(prev=>[...prev.slice(-59),{id:crypto.randomUUID(),question,...usage,...(usage.kind==='outfit'&&usage.ids?{kind:undefined,blocks:[{type:'outfit' as const,ids:usage.ids,pinned:[],revision:work?.revision??''}]}:{}),source:'내 옷장',scope:'task'}]);
      return;
    }
    const found=wardrobeTurn(question,exchanges.at(-1),stylingGarments,wear);
    if(found){
      change({text:''});
      setExchanges(prev=>[...prev.slice(-59),{id:crypto.randomUUID(),question,answer:found.answer,kind:'wardrobe',ids:found.ids,pairRequest:found.pairRequest,pair:found.pair,source:'내 옷장',scope:'task'}]);
      return;
    }
    // A plain "not this" about the look on screen is a rejection signal (weak; one look, not a style).
    if(work?.outfit?.ids.length&&/별로|마음에\s*안|맘에\s*안|싫어/.test(question)&&!/좋아|선호/.test(question))logTaste({kind:'rejected',ids:work.outfit.ids,occasion:conditions.occasion});
    // One task per request; a double tap on the same screen does not start a second one.
    const taskKey=question+'|'+(work?.revision??'');
    if(tasks.duplicate(taskKey)){notify('방금 같은 요청을 처리하고 있어요.');return;}
    const taskId=tasks.begin(taskKey,question);
    const onTool=(name:string,ok:boolean,code?:string)=>tasks.step(taskId,name,ok,code);
    const controller=new AbortController();run.current=controller;
    const requestId=crypto.randomUUID();let revision=shared?.revision;let target=shared;
    change({text:''});setPending(question);setBusy(true);setPartial('');setStatus('');
    // Streaming text is batched to one paint per frame so long answers do not re-render per token.
    let buffer='',frame=0;
    const flush=()=>{frame=0;setPartial(buffer);};
    const finishRow=(row:Omit<Exchange,'id'|'question'|'scope'|'context'>)=>setExchanges(prev=>[...prev.slice(-59),{id:requestId,question,scope,
      context:shared?{kind:shared.kind,label:shared.label}:undefined,...row}]);
    try{
      const ctx=buildAgentContext({work:shared,garments:usable,outfits,wear,conditions,approvals:new Set(),request:question,personal,
        preferences:personalize?{style:prefs.style,color:prefs.color,tastes:notes.filter(n=>!omitted.includes(n))}:null});
      const settle=(r:AgentRun,source:string,streamed:boolean)=>{
        let blocks=validateBlocks(r.blocks,usable,outfits);
        let answer=r.text||'답을 만들지 못했어요. 다시 요청해 주세요.';
        const proposal=r.proposal,current=workNow.current;
        // Draft edits apply in place where the screen allows it (undoable); stale results are not applied.
        if(proposal&&target&&current?.actions?.autoApply&&current.actions.applyOutfit){
          if(current.revision!==revision)answer+='\n\n화면의 코디가 그사이 바뀌어서 적용하지 않았어요.';
          else{
            const pinsChanged=proposal.pins.join()!==(current.outfit?.pinned??[]).join();
            const r2=current.actions.applyOutfit(proposal.ids,revision!,pinsChanged?proposal.pins:undefined);
            if(r2.ok&&pinsChanged){const added=proposal.pins.filter(id=>!(current.outfit?.pinned??[]).includes(id));if(added.length)logTaste({kind:'pinned',ids:added});}
            // Applied in place: the screen is the result, so the same look is not offered again below.
            if(r2.ok)blocks=blocks.filter(b=>b.type!=='outfit');else answer+='\n\n'+r2.message;
          }
        }else if(proposal&&!blocks.some(b=>b.type==='outfit'||b.type==='trip-day')){
          const b=validateBlocks([{type:'outfit',ids:proposal.ids,pinned:proposal.pins,revision:revision??''}],usable,outfits);blocks.push(...b);
        }
        finishRow({answer,source,streamed,blocks:blocks.length?blocks:undefined,taskId});
        tasks.finish(taskId,'completed');
      };
      // Requests the planner recognizes are computed: exact and instant, where the local models answered fewer
      // of them correctly and took seconds (docs/ai/llm-step03.md). A model gets what the rules cannot read.
      const turn=plan(question,ctx).length||asksDeletion(question)?null:await modelTurn({router,ctx,request:question,history:historyFrom(exchanges.slice(-6)),signal:controller.signal,
        onStatus:setStatus,onTool,onText:d=>{buffer+=d;if(!frame)frame=requestAnimationFrame(flush);}});
      if(turn&&'run' in turn){settle(turn.run,turn.source,true);return;}
      // Rule mode. Requests the STEP 03 tools cover (edits, records, trip, wishlist) run through the same
      // verified tool registry with the rule planner; the rest keep the STEP 02 rule answers.
      const ruled=ruleSource(turn&&'failed' in turn?turn.reason:undefined);
      if(asksDeletion(question)){finishRow({answer:DELETION_REPLY,source:ruled,streamed:false});tasks.finish(taskId,'completed');return;}
      // A request the planner maps to a tool is a wardrobe task even when the screen classified it as talk.
      const plannedCalls=plan(question,ctx),planned=plannedCalls.map(c=>c.name);
      // Requests that need the registry's own rules (recent-wear exclusion, several replacements at once) go through it too.
      const needsRegistry=plannedCalls.some(c=>/exclude_recent_days/.test(c.arguments))||planned.filter(n=>n==='replace_garment').length>1;
      if(planned.length&&(scope==='general'||needsRegistry||planned.some(n=>!['recommend_outfit','replace_garment','search_wardrobe','get_preferences','set_pin','save_outfit'].includes(n)))){
        // The planner recognized a wardrobe task, so the screen's work applies even if the turn read as talk.
        const taskWork=includeWork?work:null;
        target=taskWork;revision=taskWork?.revision;
        const ruleCtx=taskWork===shared?ctx:buildAgentContext({work:taskWork,garments:usable,outfits,wear,conditions,approvals:new Set(),request:question,personal,
          preferences:personalize?{style:prefs.style,color:prefs.color,tastes:notes.filter(n=>!omitted.includes(n))}:null});
        const r=await runAgent({adapter:ruleAdapter(ruleCtx),ctx:ruleCtx,request:question,signal:controller.signal,onEvent:e=>{if(e.type==='tool')onTool(e.name,e.ok,e.code);}});
        settle(r,ruled,false);return;
      }
      // No usable model, or it failed: the limited rule mode, labelled as such.
      let answer='',source=ruled;const blocks:UIBlock[]=[];
      for await(const e of respond(question,snapshot,shared,{garments:usable,outfits,wear,conditions},controller.signal)){
        if(e.type==='text')answer+=e.delta;else if(e.type==='block')blocks.push(e.block);else if(e.model)source=e.source;
      }
      finishRow({answer,source,streamed:false,blocks:blocks.length?blocks:undefined,taskId});
      tasks.finish(taskId,'completed');
    }catch(error){
      const cancelled=controller.signal.aborted||(error instanceof AgentError&&error.code==='cancelled');
      tasks.finish(taskId,cancelled?'cancelled':'failed',cancelled?undefined:error instanceof AgentError?error.code:'error');
      finishRow({answer:cancelled?'응답을 중단했어요.':'답하지 못했어요. 다시 요청해 주세요.',retry:true,taskId});
    }finally{
      if(frame)cancelAnimationFrame(frame);
      if(run.current===controller)run.current=null;
      setPending('');setBusy(false);setPartial('');setStatus('');
    }
  }
  function cancel(){run.current?.abort();}
  const applied=(r:{ok:boolean;message:string},ids?:string[])=>{notify(r.message);if(r.ok){setStage('idle');if(ids?.length)logTaste({kind:'accepted',ids,occasion:conditions.occasion});}};

  const hidden=!!work?.ownsChat;
  // The entry floats over scrolling content, so it steps aside while the person is reading and returns when they stop.
  const [reading,setReading]=useState(false);
  useEffect(()=>{
    let timer=0;
    const scrolled=(e:Event)=>{const t=e.target as HTMLElement|Document;if(t instanceof Element&&t.closest('.context-chat'))return;
      setReading(true);clearTimeout(timer);timer=window.setTimeout(()=>setReading(false),700);};
    document.addEventListener('scroll',scrolled,{capture:true,passive:true});
    return ()=>{document.removeEventListener('scroll',scrolled,{capture:true});clearTimeout(timer);};
  },[]);
  const composer=<Composer working={status||undefined} field={field} text={draft.text} change={text=>change({text})} expanded={stage==='full'} open={()=>{}} busy={busy} reading={false}
    submit={()=>void send()} cancel={cancel} listening={false} hasGarments={false} pickGarment={()=>{}} remove={()=>{}}/>;

  return <div className="context-chat" ref={el=>{root.current=el;setElement(el);}} data-stage={stage} hidden={hidden}>
    <AnimatePresence initial={false}>
      {stage==='idle'&&work?.kind!=='wardrobe-workspace'&&<motion.button key="entry" className="context-entry" type="button" aria-label="bello와 대화" data-reading={reading||undefined}
        initial={{opacity:0,scale:.88}} animate={{opacity:1,scale:1,transition:{duration:reduced?0:.2,delay:reduced?0:.14}}} exit={{opacity:0,scale:.88}} transition={{duration:reduced?0:.2}}
        onClick={()=>setStage('peek')}><BelloSymbol/></motion.button>}
      {stage!=='idle'&&<motion.div key="panel" className="context-dock"
        initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0,pointerEvents:'none',transition:{duration:reduced?0:.24,ease:'easeIn'}}}
        transition={{duration:reduced?0:.26,ease:[.22,.7,.3,1]}}>
      <motion.div className="context-peek" style={{transformOrigin:'right bottom'}}
        initial={{clipPath:'inset(0 0 0 65% round 26px)'}} animate={{clipPath:'inset(0 0 0 0% round 26px)'}}
        exit={{clipPath:'inset(0 0 0 65% round 26px)',transition:{duration:reduced?0:.24,ease:'easeIn'}}}
        transition={{duration:reduced?0:.32,ease:[.25,.8,.24,1]}}  data-has-answer={!!(latest||pending)||undefined}>
        <div className="context-peek-head">
          {work&&work.kind!=='closet'&&work.kind!=='travel'?<button type="button" className="context-chip" aria-pressed={includeWork} onClick={()=>setIncludeWork(v=>!v)}
            title={includeWork?'이 화면의 옷과 코디를 함께 보내요':'화면 정보 없이 대화해요'}>{includeWork?work.label:'화면 정보 없이'}</button>:<span className="context-chip" data-static>{work?.label??'bello'}</span>}
          <button type="button" className="context-icon" aria-label="대화 크게 보기" onClick={()=>setStage('full')}><PiArrowsOutSimple/></button>
          <button type="button" className="context-icon" aria-label="대화 닫기" onClick={()=>{field.current?.blur();setStage('idle');}}><PiX/></button>
        </div>
        {(latest||pending)&&<div className="context-latest" aria-live="polite" data-block={!pending&&!!latest?.blocks?.length||undefined} data-arrive={!pending&&!!latest&&shown.current!==latest.id||undefined}>
          {pending&&<TaskTrail task={tasks.tasks.at(-1)}/>}
          {pending?(partial?<SignatureResponse identity={'pending:'+pending} text={partial} phase="streaming" streamed/>:<p className="context-pending"><TypingDots/>{status&&<span>{status}</span>}</p>):latest&&<>
            <TaskTrail task={tasks.tasks.find(t=>t.id===latest.taskId)} done/>
            <SignatureResponse identity={latest.id} text={latest.answer} phase="complete" streamed={latest.streamed}/>
            <AnswerSource row={latest}/>
            {latest.blocks?.length?latest.blocks.slice(0,1).map((b,i)=><BlockView key={i} block={b} work={work} applied={applied}/>):latest.kind==='wardrobe'&&<FoundRow ids={latest.ids??[]}/>}
          </>}
        </div>}
        {!pending&&!latest&&(()=>{const cut=[...tasks.tasks].reverse().find(t=>t.interrupted&&t.state==="failed");return cut?<div className="task-resume" role="status">
          <span>중단된 작업 · {cut.title}</span><button type="button" onClick={()=>{tasks.drop(cut.id);void send(cut.title);}}>다시 시도</button>
          <button type="button" aria-label="중단된 작업 닫기" onClick={()=>tasks.drop(cut.id)}><PiX/></button></div>:null;})()}
        <FocusChat open={stage==='full'} close={()=>{field.current?.blur();setStage('peek');}} subtitle={work?.label} typing={!!draft.text} composer={<motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0,transition:{duration:reduced?0:.12}}}
          transition={{duration:reduced?0:.18,delay:reduced?0:.08}}>{composer}</motion.div>}>
          <Conversation rows={exchanges} pending={pending} partial={partial} status={status} busy={busy} close={()=>setStage('peek')} navigate={go}
            apply={ids=>{const r=work?.actions?.applyOutfit?.(ids,work.revision);if(r)applied(r);return !!r?.ok;}}
            ask={q=>void send(q)} update={(id,patch)=>setExchanges(prev=>prev.map(row=>row.id===id?{...row,...patch}:row))}/>
        </FocusChat>
      </motion.div>
      </motion.div>}
    </AnimatePresence>
  </div>;
}

/** The real steps of one agent task, in order; nothing is shown that did not happen. */
function TaskTrail({task,done}:{task?:TaskRecord;done?:boolean}){
  if(!task||!task.steps.length||(done&&task.steps.length<2&&task.state==='completed'))return null;
  return <ol className="task-trail" aria-label={'작업 · '+STATE_LABEL[task.state]} data-state={task.state}>
    {task.steps.map((s,i)=><li key={i} data-status={s.status}>{s.label}{s.status==='failed'&&s.code==='pin_violation'?' · 고정됨':s.status==='failed'&&s.code==='needs_approval'?' · 확인 필요':''}</li>)}
    {!done&&<li data-status="active" aria-hidden="true"/>}
  </ol>;
}
