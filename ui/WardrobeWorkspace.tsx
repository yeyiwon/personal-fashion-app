import {categoryLabel} from '../domain';
import {unavailable} from '../availability';
import RollingNumber from './RollingNumber';
import {useEffect,useLayoutEffect,useMemo,useRef,type PointerEvent} from 'react';
import {AnimatePresence,animate,motion,useReducedMotion} from 'motion/react';
import {PiCaretDown,PiCoatHanger,PiInfo,PiSparkle,PiArrowUpRight,PiPlus,PiArrowsOutSimple} from 'react-icons/pi';
import {useScopedState,useStudio,type StudioGarment} from '../studio';
import {arrange,firstConditions,type Conditions} from '../lookEngine';
import {fashionColor} from '../fashionColors';
import {useOutfitHistory} from '../outfitHistory';
import {GarmentPhoto} from '../presentation';
import OutfitCanvas from '../OutfitCanvas';
import type {WearEntry} from '../styleJournal';
import {useWorkContext,revisionOf,openContextChat} from '../agent/workContext';
import {BelloSymbol} from './BelloSymbol';
import {lookNote,pairReasons,purposeOf,shelfOrder} from './workspaceLayout';
import './wardrobeWorkspace.css';

export type WorkspaceStage='focus'|'detail'|'compose';
const spring={type:'spring',stiffness:420,damping:40,mass:.9} as const;

/**
 * One surface that grows out of the wardrobe and folds back into it:
 * focus (the chosen piece and three verbs) → detail → compose (the existing OutfitCanvas and
 * StylingDock). The wardrobe stays mounted underneath, so search, filters, scroll and the
 * chosen tile are where the user left them.
 */
export function WardrobeWorkspace({item,items,anchor,stage,setStage,close,go,add,remove,fold}:{
  item:StudioGarment;anchor:HTMLElement|null;stage:WorkspaceStage;setStage:(s:WorkspaceStage)=>void;close:()=>void;go:(page:string)=>void;
  /** Gathered pieces (STEP 07): one piece → focus, two → compare, more → a look being gathered. */
  items:StudioGarment[];add:(id:string)=>void;remove:(id:string)=>void;
  /** From the editor back to the shelf with the editor's current look, so the wardrobe itself is the picker. */
  fold:(ids:string[])=>void;
}){
  const reduced=!!useReducedMotion();
  const {notify,stylingGarments,outfits,setSelectedIds,setEditLookId,setActiveGarmentId,selectedIds}=useStudio();
  // A draft built around this piece is resumed rather than replaced.
  const draft=selectedIds.includes(item.id)&&selectedIds.length>1;
  const history=useOutfitHistory();
  const [pins,setPins]=useScopedState<string[]>('look.pinned',[]);
  const [,setFocusPiece]=useScopedState('look.focus','');
  const [conditions]=useScopedState<Conditions>('look.conditions',firstConditions);
  const [wear]=useScopedState<WearEntry[]>('look.wear',[]);
  const hero=useRef<HTMLDivElement>(null),surface=useRef<HTMLElement>(null);
  const drag=useRef<{y:number;dy:number}|null>(null);

  // Shared element: the tile's photo travels into the surface when the piece is first chosen.
  useLayoutEffect(()=>{
    const from=anchor?.querySelector('img'),to=hero.current;
    if(reduced||!from||!to||stage!=='focus'||items.length>1)return;
    const a=from.getBoundingClientRect(),b=to.getBoundingClientRect();
    if(!b.width)return;
    void animate(to,{x:[a.left+a.width/2-(b.left+b.width/2),0],y:[a.top+a.height/2-(b.top+b.height/2),0],scale:[Math.min(a.width/b.width,a.height/b.height),1]},spring);
  // Only when the chosen piece changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[item.id]);
  const shelf=useRef<HTMLDivElement>(null);
  const lastAdded=items.at(-1)?.id;
  useLayoutEffect(()=>{
    if(reduced||items.length<2||!lastAdded)return;
    const to=shelf.current?.querySelector<HTMLElement>('[data-shelf-id="'+CSS.escape(lastAdded)+'"] img');
    const from=document.querySelector<HTMLElement>('.living-wardrobe [data-piece-id="'+CSS.escape(lastAdded)+'"]')?.closest('button')?.querySelector('img');
    if(!to||!from)return;
    const a=from.getBoundingClientRect(),b=to.getBoundingClientRect();
    if(!b.width||!a.width)return;
    void animate(to,{x:[a.left+a.width/2-(b.left+b.width/2),0],y:[a.top+a.height/2-(b.top+b.height/2),0],scale:[Math.min(a.width/b.width,a.height/b.height),1]},spring);
  // Only when a piece joins.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[lastAdded,items.length]);
  useEffect(()=>{
    if(!anchor)return;
    anchor.dataset.toolsOpen='';
    return ()=>{delete anchor.dataset.toolsOpen;};
  },[anchor]);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.key!=='Escape'||e.defaultPrevented)return;
      if((e.target as HTMLElement|null)?.closest('[role=dialog],.garment-tools'))return;
      e.preventDefault();
      if(stage==='focus')close();else back();
    };
    document.addEventListener('keydown',key);
    return ()=>document.removeEventListener('keydown',key);
  },[stage,close,setStage]);
  useEffect(()=>{if(stage!=='focus')surface.current?.querySelector<HTMLElement>('.ws-fold')?.focus({preventScroll:true});},[stage]);

  const gathered=shelfOrder(items);
  const purpose=purposeOf(items.length);
  const gatheredIds=gathered.map(g=>g.id);
  const owned=stylingGarments.filter(g=>!g.ownership||g.ownership==='owned');
  function compose(withAi:boolean){
    const keep=gatheredIds.length?gatheredIds:[item.id];
    const blocked=withAi&&stylingGarments.find(g=>keep.includes(g.id)&&unavailable(g));
    if(blocked){notify(blocked.name+' · '+unavailable(blocked)+'. 다른 옷을 선택해 주세요.');return;}
    // The previous draft stays recoverable with undo, as in the direct page.
    if(selectedIds.length)history.checkpoint(withAi?'AI 코디 추천':'새 코디');
    setEditLookId(null);

    if(withAi){
      // Every gathered piece is kept (pinned); the engine only fills what is missing.
      const pool=stylingGarments.filter(g=>!g.ownership||g.ownership==='owned'||keep.includes(g.id));
      const ids=arrange(pool,conditions,{locked:keep,useWeather:false}).map(g=>g.id);
      setSelectedIds(Array.from(new Set([...keep,...ids])));
      setPins(keep);
    }else{
      setSelectedIds(keep);
      setPins([]);
    }
    setFocusPiece(item.id);
    setStage('compose');
  }
  // Folding the editor returns to the shelf with the look as it now is (pins, swaps and AI fills included).
  const back=()=>{if(stage==='compose')fold(selectedIds);else setStage('focus');};
  // Semantic relations for one piece: owned pieces the style engine would put with it, offered to gather.
  const showCompanions=!unavailable(item)&&purpose==='piece'&&stage==='focus';
  // The engine runs once per piece, not on every render of the surface.
  const companions=useMemo(()=>showCompanions
    ?arrange(owned.filter(g=>g.id!==item.id).concat(item),conditions,{locked:[item.id],useWeather:false}).filter(g=>g.id!==item.id).slice(0,3)
    :[],
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [showCompanions,item.id,stylingGarments,conditions]);
  const pair=purpose==='pair'?pairReasons(gathered[0]!,gathered[1]!)[0]:undefined;
  const note=purpose==='look'?lookNote(gathered):null;
  // Context for the shared conversation: this piece, and the look when one is being built.
  const look=stage==='compose'?selectedIds:items.length>1?gatheredIds:draft?selectedIds:[];
  const lookPins=pins.filter(id=>look.includes(id));
  const revision=revisionOf(look,lookPins);
  useWorkContext('wardrobe-workspace',{kind:'wardrobe-workspace',label:'옷장 · '+item.name,selection:{garmentId:item.id},
    outfit:look.length?{ids:look,pinned:lookPins,origin:'draft'}:undefined,revision,
    actions:{autoApply:true,
      applyOutfit:(ids,rev,nextPins)=>{
        if(rev!==revision)return {ok:false,message:'코디가 바뀌었어요. 다시 요청해 주세요.'};
        // Pins may change only through an explicit lock/unlock the model asked for; otherwise they must stay.
        if((!nextPins&&lookPins.some(id=>!ids.includes(id)))||ids.some(id=>!stylingGarments.some(g=>g.id===id)))return {ok:false,message:'고정한 옷이나 옷장이 달라 적용할 수 없어요.'};
        if(selectedIds.length)history.checkpoint('bello 제안 적용');
        setEditLookId(null);setSelectedIds(ids);if(nextPins)setPins(nextPins.filter(id=>ids.includes(id)));
        setFocusPiece(ids.includes(item.id)?item.id:ids[0]!);setStage('compose');
        return {ok:true,message:'작업 공간에 적용했어요. 되돌리기로 이전 코디로 돌아갈 수 있어요.'};
      },
      undo:()=>history.undo?(history.restore('past'),{ok:true,message:'되돌렸어요.'}):{ok:false,message:'되돌릴 변경이 없어요.'},
    }},surface.current);

  // Pull the top edge down to fold the workspace back to the piece.
  function down(e:PointerEvent<HTMLElement>){if(stage==='focus'||(e.target as HTMLElement).closest('button'))return;drag.current={y:e.clientY,dy:0};e.currentTarget.setPointerCapture(e.pointerId);}
  function move(e:PointerEvent<HTMLElement>){
    if(!drag.current||!surface.current)return;
    drag.current.dy=Math.max(0,e.clientY-drag.current.y);
    surface.current.style.translate='0 '+drag.current.dy*.6+'px';
  }
  function up(){
    if(!drag.current||!surface.current)return;
    const far=drag.current.dy>90;drag.current=null;
    surface.current.style.translate='';
    if(far)back();
  }

  const color=fashionColor(item.color,item);
  const worn=wear.filter(w=>w.garmentIds.includes(item.id)).map(w=>w.date).sort();
  const looks=outfits.filter(o=>o.garmentIds.includes(item.id)).length;
  const facts=[
    [categoryLabel(item.category),'분류'],[color.name,'대표색'],
    ...(item.material?[[item.material,'소재']]:[]),...(item.season?[[item.season,'시즌']]:[]),
    ...(item.brand?[[item.brand,'브랜드']]:[]),
  ] as [string,string][];

  return <>
    <motion.div className="ws-veil" aria-hidden="true" initial={false} animate={{opacity:stage==='compose'?1:0}} transition={{duration:reduced?0:.28}}
      onClick={()=>{if(stage==='compose')back();}} data-active={stage==='compose'}/>
    <motion.section ref={surface} layout={!reduced} transition={spring} className="wardrobe-workspace" data-stage={stage}
      role={stage==='compose'?'dialog':'region'} aria-modal={stage==='compose'||undefined} aria-label={(purpose==='piece'?item.name:items.length+'벌')+' 작업 공간'} data-purpose={stage==='focus'?purpose:undefined}
      style={{borderRadius:stage==='compose'?32:28}}>
      <motion.header layout="position" transition={spring} className="ws-head" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {stage!=='focus'&&<span className="ws-grabber" aria-hidden="true"/>}
        <div className="ws-hero" ref={hero} data-size={stage==='detail'?'large':'small'} hidden={items.length>1}><GarmentPhoto item={item} cutout/></div>
        <div className="ws-title">
          {stage==='compose'&&items.length>1
            ?<><small>코디 편집</small><h2><RollingNumber value={selectedIds.length||items.length}/>벌</h2></>
            :purpose==='piece'||stage!=='focus'
            ?<><small><i style={{background:item.color}}/>{color.name} · {categoryLabel(item.category)}</small><h2>{item.name}</h2></>
            :<><h2>{purpose==='pair'?'비교 중':'담은 옷'} · <RollingNumber value={items.length}/>벌</h2><small>사진을 누르면 빠져요</small></>}
        </div>
        <button className="ws-icon ws-ask" aria-label="이 옷에 대해 bello와 대화" onClick={openContextChat}><BelloSymbol/></button>
        {stage==='focus'
          ?<button className="ws-clear" onClick={close}>{items.length>1?'전체 해제':'닫기'}</button>
          :<button className="ws-icon ws-fold" aria-label="옷장으로 돌아가기" onClick={back}><PiCaretDown/></button>}
      </motion.header>
      <AnimatePresence mode="popLayout" initial={false}>
        {stage==='focus'&&purpose==='piece'&&<motion.div key="verbs" className="ws-verbs" initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} exit={{opacity:0,y:4}} transition={{duration:reduced?0:.2}}>
          <button onClick={()=>setStage('detail')}><PiInfo/><span>상세</span></button>
          <button onClick={()=>draft?setStage('compose'):compose(false)}><PiCoatHanger/><span>{draft?'이어서 코디':'코디하기'}</span></button>
          <button onClick={()=>compose(true)}><PiSparkle/><span>AI 추천</span></button>
        </motion.div>}
        {stage==='focus'&&purpose==='piece'&&companions.length>0&&<motion.div key="companions" className="ws-companions" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:reduced?0:.2}}>
          <span>함께 담기</span>
          {companions.map(g=><button key={g.id} onClick={()=>add(g.id)} aria-label={g.name+' 함께 담기'}><GarmentPhoto item={g} cutout/><PiPlus aria-hidden="true"/></button>)}
        </motion.div>}
        {stage==='focus'&&purpose!=='piece'&&<motion.div key="gather" className="ws-gather" data-purpose={purpose} initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:reduced?0:.2}}>
          <div className="ws-shelf" ref={shelf} role="list" aria-label="담은 옷">
            {gathered.map(g=><div key={g.id} role="listitem" className="ws-shelf-piece" data-shelf-id={g.id} data-focus={g.id===item.id||undefined}>
              <GarmentPhoto item={g} cutout/>
              <span>{g.name}</span>
              <button className="ws-shelf-remove" aria-label={g.name+' 빼기'} title={g.name+' 빼기'} onClick={()=>remove(g.id)}/>
            </div>)}
          </div>
          <p className="ws-note" data-tone={(pair??note)?.points!==undefined&&(pair??note)!.points<0?'caution':undefined}>
            {(pair??note)?.text??(purpose==='pair'?gathered.map(g=>fashionColor(g.color,g).name).join(' · '):'옷장에서 더 고르거나 바로 코디로 펼쳐 보세요.')}
          </p>
          <div className="ws-gather-actions">
            <button onClick={()=>compose(false)}><PiArrowsOutSimple/>{purpose==='pair'?'함께 코디':'코디로 펼치기'}</button>
            <button onClick={()=>compose(true)}><PiSparkle/>나머지 채우기</button>
          </div>
        </motion.div>}
        {stage==='detail'&&<motion.div key="detail" className="ws-detail" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:reduced?0:.22}}>
          <dl>{facts.map(([value,label])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <p className="ws-usage">{worn.length?`${worn.length}번 기록 · 마지막 ${worn.at(-1)!.slice(5).replace('-','월 ')}일`:'아직 입은 기록이 없어요'}{looks?` · 저장한 코디 ${looks}개`:''}</p>
          <div className="ws-detail-actions">
            <button onClick={()=>draft?setStage('compose'):compose(false)}><PiCoatHanger/>{draft?'이어서 코디':'코디하기'}</button>
            <button onClick={()=>compose(true)}><PiSparkle/>AI 추천</button>
            <button className="ws-quiet" onClick={()=>{setActiveGarmentId(item.id);go('garment');}}>전체 정보<PiArrowUpRight/></button>
          </div>
        </motion.div>}
        {stage==='compose'&&<motion.div key="compose" className="ws-compose" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:reduced?0:.24,delay:reduced?0:.08}}>
          <OutfitCanvas page="direct" go={go} embedded={{openDock:false,pickFromWardrobe:()=>fold(selectedIds)}}/>
        </motion.div>}
      </AnimatePresence>
    </motion.section>
  </>;
}
