import {canWear} from "./availability.ts";
import RollingNumber from './ui/RollingNumber';
import { openSession, addToSession, record, recordInGroup, exposeWhenSeen, currentSession } from './learning/recorder';
import { lookKey } from './outfitHarmony';
import { firstConditions } from './lookEngine';
import { haptic as tactile } from './ui/haptics';
import {RecordStack} from './ui/RecordStack';
import {MorphingSegmentedControl} from './ui/MorphingSegmentedControl';
import {GarmentTools} from './ui/GarmentTools';
import {motion,useReducedMotion,LayoutGroup} from 'motion/react';
import {tryOnHome} from './agent/homeSelection';
import {lookTitle} from './styleJournal';
import {localDate,shuffleLook,affinity} from './lookEngine';
import {rankReplacements} from './replacementRanking';
import type {WearEntry} from './styleJournal';
import {PiCardsThree,PiSquaresFour,PiSortAscending,PiDotsThree,PiArrowCounterClockwise,PiArrowClockwise,PiShuffle,PiCoatHanger,PiPushPinFill,PiPushPin,PiArrowsClockwise,PiMinus,PiSlidersHorizontal,PiSparkle,PiShoppingBagOpen,PiCaretLeft,PiCheck,PiArrowsInSimple,PiArrowsOutSimple,PiArrowLineUp,PiArrowLineDown} from 'react-icons/pi';
import { Button, TextField } from "./ui/controls";
import { BottomSheet, DropdownMenu } from './ui/choices';
import LookThumbnail from './LookThumbnail';
import { composeBest, silhouette, type Silhouette } from './outfitLayout';
import { design } from './design/runtime';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react';
import { useStudio, useScopedState, type PageProps } from './studio';
import { GarmentPhoto, Icon, Sheet, message } from './presentation';
import { groupName } from './core/interaction/dom';
import {GarmentStack,StylingDock} from './ui/StylingDock';
import {useOutfitHistory,type Spot,type Layout,type Layouts} from './outfitHistory';

const clamp = (n: number, low: number, high: number) =>
  Math.min(high, Math.max(low, n));
import {useGarmentStyling} from './ui/GarmentActions';
const savedSortLabels={newest:'최근 저장순',oldest:'오래된순',name:'이름순'} as const;
type SavedSort=keyof typeof savedSortLabels;
const collectionViews=[
  {value:'stack',label:<><PiCardsThree aria-hidden="true"/><span className="visually-hidden">스택 보기</span></>},
  {value:'gallery',label:<><PiSquaresFour aria-hidden="true"/><span className="visually-hidden">갤러리 보기</span></>},
];

export function SavedOutfits({go}:PageProps){
  const {outfits,stylingGarments:garments,mode,setSelectedIds,setEditLookId,removeLook,saveLook,notify}=useStudio();
  const [selected,setSelected]=useScopedState('look.stackSelection','');
  const [detail,setDetail]=useState(false),[gallery,setGallery]=useScopedState('look.stackGallery',false);
  const [order,setOrder]=useScopedState<SavedSort>('look.collectionSort','newest');
  const [removing,setRemoving]=useState(false);
  const [renaming,setRenaming]=useState(false),[newName,setNewName]=useState('');
  const [day,setDay]=useScopedState('look.day',localDate()),[,setDraft]=useScopedState('look.wearDraftId','');
  const style=useGarmentStyling(go);
  const [,setPins]=useScopedState<string[]>('look.pinned',[]);
  const [savedLocks]=useScopedState<Record<string,string[]>>('canvas-locks',{});
  const [layouts,setLayouts]=useScopedState<Layouts>('look-layouts',{});
  const [tool,setTool]=useState<{id:string;el:HTMLElement}|null>(null);
  const sorted=useMemo(()=>[...outfits].sort((a,b)=>{
    if(order==='name'){
      const byName=lookTitle(a).localeCompare(lookTitle(b),'ko',{numeric:true});
      if(byName)return byName;
    }
    return (order==='oldest'?1:-1)*a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id);
  }),[outfits,order]);
  const reduced=useReducedMotion();
  const currentIndex=Math.max(0,sorted.findIndex(o=>o.id===selected)),current=sorted[currentIndex];
  const itemsOf=(look:typeof outfits[number])=>look.garmentIds.flatMap(id=>garments.find(g=>g.id===id)??[]);
  const visibleItems=current?itemsOf(current):[];
  const activeItem=visibleItems.find(g=>g.id===tool?.id);
  const allOwned=visibleItems.length===current?.garmentIds.length&&visibleItems.every(g=>!g.ownership||g.ownership==='owned');
  const collection=useRef<HTMLElement>(null);
  const scrolls=useRef<Partial<Record<'gallery'|'stack',{window:number;main:number}>>>({});
  const previousGallery=useRef(gallery);
  function switchView(nextGallery:boolean){
    if(nextGallery===gallery)return;
    const main=collection.current?.closest('main');
    scrolls.current[gallery?'gallery':'stack']={window:window.scrollY,main:main?.scrollTop??0};
    setGallery(nextGallery);
  }
  useLayoutEffect(()=>{
    if(previousGallery.current===gallery)return;
    previousGallery.current=gallery;
    const saved=scrolls.current[gallery?'gallery':'stack'];
    const main=collection.current?.closest('main');
    if(saved){
      main?.scrollTo({top:saved.main,behavior:'instant'});
      window.scrollTo({top:saved.window,behavior:'instant'});
    }else if(gallery){
      collection.current?.querySelector('[aria-current="true"].record-card')?.scrollIntoView({block:'nearest',behavior:'instant'});
    }else{
      main?.scrollTo({top:0,behavior:'instant'});
      window.scrollTo({top:0,behavior:'instant'});
    }
  },[gallery]);
  const spring=reduced?{duration:0}:{type:'spring' as const,stiffness:365,damping:38};
  function restoreDraft(){
    if(!current)return;
    setEditLookId(null);setSelectedIds(visibleItems.map(g=>g.id));
    setLayouts(old=>({...old,draft:{...old[current.id]}}));setPins(savedLocks[current.id]??[]);
    setDetail(false);
  }
  function move(step:number){
    const next=sorted[currentIndex+step];
    if(next){setSelected(next.id);setRemoving(false);setRenaming(false);}
  }
  return <LayoutGroup id="saved-collection"><section className="collection" ref={collection}>
    <div className="saved-toolbar"><span>저장한 코디 <RollingNumber value={outfits.length}/>개</span><div>
      {current&&<MorphingSegmentedControl className="saved-view-switch" label="저장 코디 보기 방식" value={gallery?'gallery':'stack'} change={view=>switchView(view==='gallery')} options={collectionViews}/>}
      {sorted.length>1&&<DropdownMenu label={'저장한 코디 정렬 · '+savedSortLabels[order]} trigger={<PiSortAscending/>}
        items={(Object.keys(savedSortLabels) as SavedSort[]).map(key=>({label:savedSortLabels[key]+(key===order?' ✓':''),action:()=>{
          setSelected(current.id);setOrder(key);
        }}))}/>}
      <DropdownMenu label="컬렉션 관리" trigger={<PiDotsThree/>} items={[{label:'새 코디',action:()=>go('home')},...(outfits.length?[{label:'룩북 이미지 만들기',action:()=>go('lookbook')}]:[])]}/></div></div>
    {current&&<RecordStack rows={sorted} index={currentIndex} gallery={gallery} title={lookTitle} choose={i=>setSelected(sorted[i].id)}
      open={i=>{
        setSelected(sorted[i].id);
        if(gallery){switchView(false);return;}
        setDetail(true);setRemoving(false);setRenaming(false);
      }}
      render={o=>{
        const items=itemsOf(o);
        return <>
          <motion.div className="record-art" layoutId={reduced?undefined:'saved-image-'+o.id} transition={spring}>
            <LookThumbnail items={items} layout={layouts[o.id]} portrait/>
          </motion.div>
          <strong>{lookTitle(o)}</strong>
          <span className="mini-colors" aria-hidden="true">{[...new Set(items.map(g=>g.color))].slice(0,5).map(hex=><i key={hex} style={{background:hex}}/>)}</span>
        </>;
      }}/>}
    {detail&&current&&<BottomSheet title={lookTitle(current)} onClose={()=>{setDetail(false);setTool(null);}}>
      <div className="collection-detail" onKeyDown={e=>{
        if(e.key==='ArrowLeft')move(-1);else if(e.key==='ArrowRight')move(1);
      }}>
        <motion.div key={current.id} className="collection-stage" layoutId={reduced?undefined:'saved-image-'+current.id} transition={spring}
          drag={sorted.length>1?'x':false} dragConstraints={{left:0,right:0}} dragMomentum={false} dragElastic={.14}
          onDragEnd={(_,info)=>{if(Math.abs(info.offset.x)>45&&Math.abs(info.offset.x)>Math.abs(info.offset.y))move(info.offset.x<0?1:-1);}}>
          <LookThumbnail items={visibleItems} layout={layouts[current.id]} portrait select={(id,el)=>setTool({id,el})} selected={tool?.id}/>
        </motion.div>
        {tool?.el.isConnected&&activeItem&&<GarmentTools anchor={tool.el} close={()=>setTool(null)} label={activeItem.name+' 도구'}>
          <button aria-label="이 옷으로 AI 코디" onClick={()=>{setSelected('');style(activeItem,true,current.garmentIds);}}><Icon name="ai"/></button>
          <button aria-label="직접 코디" onClick={()=>{setSelected('');style(activeItem,false,current.garmentIds);}}><Icon name="closet"/></button>
        </GarmentTools>}
        {sorted.length>1&&<nav className="collection-pager" aria-label="코디 넘기기">
          <Button aria-label="이전 코디" disabled={currentIndex===0} onClick={()=>move(-1)}><Icon name="back"/></Button>
          <span aria-live="polite">{currentIndex+1} / {sorted.length}</span>
          <Button aria-label="다음 코디" disabled={currentIndex===sorted.length-1} onClick={()=>move(1)}><Icon name="right"/></Button>
        </nav>}
        <div className="look-detail-tones" aria-label="코디 색상">{[...new Set(visibleItems.map(g=>g.color))].slice(0,6).map(hex=><i key={hex} style={{background:hex}}/>)}</div>
        {!allOwned&&<small>위시리스트 또는 임시 의류가 있는 코디예요. 보유한 뒤 홈과 착장 기록에 적용할 수 있어요.</small>}
        <div className="collection-actions">
          <Button variant="primary" disabled={!visibleItems.length||!allOwned} onClick={()=>{restoreDraft();tryOnHome(mode,visibleItems.map(g=>g.id));go('home');}}>코디 적용<Icon name="check"/></Button>
          <Button disabled={!visibleItems.length||!allOwned} onClick={()=>{setDetail(false);setDraft(current.id);if(!day||day>localDate())setDay(localDate());go('wear');}}>착장 기록</Button>
          <DropdownMenu label="코디 관리" trigger={<PiDotsThree/>} items={[
            {label:'이름 변경',action:()=>{setNewName(current.name);setRenaming(true);setRemoving(false);}},
            {label:'직접 코디 편집',action:()=>{restoreDraft();go('direct');}},
            ...(visibleItems[0]?[{label:'AI로 수정',action:()=>{restoreDraft();style(visibleItems[0],true,current.garmentIds,savedLocks[current.id]??[],{savedId:current.id});}}]:[]),
            {label:'저장 해제',action:()=>setRemoving(true)}]}/>
          {renaming&&<form className="look-rename" onSubmit={async e=>{e.preventDefault();if(!newName.trim())return;try{await saveLook(newName.trim(),current.garmentIds,current.id);setRenaming(false);}catch(err){notify(message(err));}}}><TextField autoFocus aria-label="새 코디 이름" maxLength={60} value={newName} onChange={e=>setNewName(e.target.value)}/><Button type="submit" disabled={!newName.trim()}>이름 저장</Button><Button type="button" onClick={()=>setRenaming(false)}>취소</Button></form>}
          {removing&&<div><span>이 코디의 저장을 해제할까요?</span><Button onClick={()=>setRemoving(false)}>취소</Button><Button onClick={async()=>{try{await removeLook(current.id);setDetail(false);setSelected('');notify('저장을 해제했어요.');}catch(err){notify(message(err));}}}>해제 확인</Button></div>}
        </div>
      </div>
    </BottomSheet>}
    {!outfits.length&&<div className="wc-empty"><Icon name="outfit"/><h2>저장한 코디가 없어요</h2><Button onClick={()=>go('home')}>코디 만들기</Button></div>}
  </section></LayoutGroup>;
}
import {useOpenShopping} from './agent/openShopping';
// embedded: rendered inside the wardrobe workspace instead of the direct page. Same editor,
// the workspace supplies the heading and the way back to the wardrobe.
type Adjust='작게'|'크게'|'회전'|'앞으로'|'뒤로';
// Size, turn and stacking for the chosen piece: icons with a short word, the same form as the main tools.
const ADJUSTS:[Adjust,React.ReactNode,string][]=[
  ['작게',<PiArrowsInSimple key="s"/>,'작게'],['크게',<PiArrowsOutSimple key="l"/>,'크게'],
  ['회전',<PiArrowClockwise key="r"/>,'15도 회전'],['앞으로',<PiArrowLineUp key="f"/>,'맨 앞으로'],['뒤로',<PiArrowLineDown key="b"/>,'맨 뒤로'],
];
export default function OutfitCanvas({ go, embedded }: PageProps & { embedded?: { openDock?: boolean; pickFromWardrobe?: () => void } }) {
  const shop=useOpenShopping(go);
  const history=useOutfitHistory();
  const style=useGarmentStyling(go);
  const {
    stylingGarments:garments,mode,
    outfits,
    selectedIds: ids,
    setSelectedIds: setIds,
    setActiveGarmentId,
    editLookId,
    setEditLookId,
    saveLook,
    removeLook,
    notify,
  } = useStudio();
  useEffect(()=>{
    const id=sessionStorage.getItem('bello.intake.try');
    if(id&&garments.some(item=>item.id===id)){sessionStorage.removeItem('bello.intake.try');setEditLookId(null);setIds(prev=>Array.from(new Set([...prev,id])));}
  },[garments,setEditLookId,setIds]);
  useEffect(()=>{
    tryOnHome(mode,ids);
  },[mode,ids]);
  const members = useMemo(
    () =>
      ids
        .map((id) => garments.find((g) => g.id === id))
        .filter((g) => g !== undefined),
    [ids, garments],
  );
  const look = outfits.find((o) => o.id === editLookId);
  const [layouts, setLayouts] = useScopedState<Layouts>('look-layouts', {});
  const [dragLayout,setDragLayout]=useState<Layout|null>(null);
  const dragPositions=useRef<Layout|null>(null);
  const layout=dragLayout??layouts.draft??(editLookId?layouts[editLookId]:undefined)??{};
  const setLayout=(positions:Layout)=>setLayouts(old=>({...old,draft:positions}));
  const [active,setActive]=useScopedState('look.focus','');
  const [replacement,setReplacement]=useState<{target:string;candidate:string;ai?:boolean}|null>(null);
  // Pieces the AI changed in this look, kept apart from the person's own edits so the workspace can say which is which.
  const [aiTouched,setAiTouched]=useScopedState<string[]>('look.aiTouched',[]);
  const [wear]=useScopedState<WearEntry[]>('look.wear',[]);
  const [predictDismissed,setPredictDismissed]=useScopedState<string[]>('look.predictDismissed',[]);
  const [drawer,setDrawer]=useState(!!embedded?.openDock);
  const [allLocks, setAllLocks] = useScopedState<Record<string, string[]>>(
    'canvas-locks',
    {},
  );
  const [sharedPins,setSharedPins]=useScopedState<string[]>('look.pinned',[]);
  // Move previous draft locks to the shared draft once. Saved looks retain their own locks.
  useEffect(()=>{
    if(!allLocks.draft)return;
    const previous=allLocks.draft;
    setSharedPins(pins=>Array.from(new Set([...pins,...previous])));
    setAllLocks(current=>{const savedLocks={...current};delete savedLocks.draft;return savedLocks;});
  },[allLocks,setAllLocks,setSharedPins]);
  const locked=sharedPins.filter(id=>ids.includes(id));
  const [toolAnchor,setToolAnchor]=useState<HTMLButtonElement|null>(null);
  // The object bar has two faces in the same place: actions, and (after 조절) size and rotation.
  const [adjusting,setAdjusting]=useState(false);
  const focused = members.find((g) => g.id === active);
  const alternatives = focused
    ? garments.filter(
        (g) =>
          g.category === focused.category &&
          !ids.includes(g.id) &&
          canWear(g),
      )
    : [];
  // Candidates for the chosen slot, ranked against the pieces that stay (pinned ones included) by colour,
  // style and the person's saved/worn history. Same order for 교체 and AI 수정; AI 수정 also shows why.
  const history_=useMemo(()=>affinity(outfits,wear),[outfits,wear]);
  const ranked=useMemo(()=>focused?rankReplacements(alternatives,members.filter(g=>g.id!==focused.id),history_):[],[focused,alternatives,members,history_]);
  const rankedItems=useMemo(()=>ranked.map(r=>r.item),[ranked]);
  const aiInLook=aiTouched.filter(id=>ids.includes(id));
  // Predictive: a look with no shoes while the closet has some. Offered once in the row, never applied on its own.
  const shoeGap=useMemo(()=>{
    if(!members.length||members.some(g=>g.category==='신발'))return null;
    const shoes=garments.filter(g=>g.category==='신발'&&!ids.includes(g.id)&&(g.ownership??'owned')==='owned'&&canWear(g));
    if(!shoes.length)return null;
    const best=rankReplacements(shoes,members,history_)[0];
    return best&&!predictDismissed.includes(lookKey(ids))?best:null;
  },[members,garments,ids,history_,predictDismissed]);
  function toggleLock() {
    if (!focused) return;
    history.checkpoint('의류 고정');
    // Pinning changes what AI and shuffle may touch, never where anything stands: no re-layout here.
    setSharedPins(prev=>prev.includes(focused.id)?prev.filter(id=>id!==focused.id):[...prev,focused.id]);
    tactile(locked.includes(focused.id)?'selection':'commit'); // pin settles with a firm tick, unpin is lighter
    recordInGroup(mode,'canvas',locked.includes(focused.id)?'unpinned':'pinned',{ids:[focused.id]});
  }
  function swap(next: string) {
    if (
      !focused ||
      locked.includes(focused.id) ||
      !alternatives.some((g) => g.id === next)
    )
      return;
    const byAi=!!replacement?.ai;
    history.checkpoint(byAi?'AI 부분 교체':'부분 교체');
    setAiTouched(prev=>byAi?Array.from(new Set([...prev.filter(id=>id!==focused.id),next])):prev.filter(id=>id!==focused.id&&id!==next));
    const positions = { ...layout };
    locked.forEach((id) => { if (!positions[id] && auto[id]) positions[id] = arranged(id); });
    if (layout[focused.id]) positions[next] = layout[focused.id]!;
    delete positions[focused.id];
    setIds(ids.map((id) => (id === focused.id ? next : id)));
    setLayout(positions);
    setReplacement(null);
    setActive(next);
    tactile('selection');
    recordInGroup(mode,'canvas','swapped',{from:focused.id,to:next,ids:ids.map(id=>id===focused.id?next:id)});
    setToolAnchor(null);
  }
  const [sheet, setSheet] = useState<
    null | 'delete' | 'reset'
  >(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // The save button says when what is on the canvas is exactly what was last saved, so a second tap is never a guess.
  const signature=(list:readonly string[],positions:Layout)=>JSON.stringify([list,Object.entries(positions).filter(([id])=>list.includes(id)).sort()]);
  const [savedSig,setSavedSig]=useState<string|null>(null);
  const lock = useRef(false);
  const board = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState({
    w: 340,
    h: 410,
    spread: design.spread,
    scale: design.scale,
  });
  const [shapes, setShapes] = useState<Record<string, Silhouette>>({});
  // The composition is laid out once at the board's full size. When the board gets shorter (the wardrobe drawer
  // or a replacement preview opens), the same composition is scaled down as one picture instead of being
  // re-arranged, so no piece jumps to a new place while the interface around it grows or shrinks.
  const stageEl = useRef<HTMLDivElement>(null);
  const full = useRef({ w: 340, h: 410 });
  const [fit, setFit] = useState(1);
  useEffect(() => {
    const el = board.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth || 340, h = el.clientHeight || 410;
      const shrunk = el.dataset.drawer === 'true' || el.dataset.replacing === 'true';
      if (!shrunk) full.current = { w, h };
      setFit(shrunk ? Math.min(1, h / full.current.h, w / full.current.w) : 1);
      setStage({
        w: shrunk ? full.current.w : w,
        h: shrunk ? full.current.h : h,
        spread: design.spread,
        scale: design.scale,
      });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    window.addEventListener('bello-design-change', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('bello-design-change', measure);
    };
  }, []);
  // Composition engine: the previous automatic layout is a candidate too, so a swap or an added piece keeps
  // everything else where it was unless that would clearly look worse (outfitLayout.composeBest).
  const compositionChoice = useRef('');
  const previousAuto = useRef<{ w: number; h: number; spread: number; poses: Record<string, import('./outfitLayout').Pose>; shapes: Record<string, unknown> } | null>(null);
  const reference = useRef({ w: 0, h: 0 });
  const auto = useMemo(() => {
    // Compose in a reference frame (the largest board seen at this width) and scale that picture into the
    // current board. Panels that briefly shrink the board then only scale the composition, never re-plan it,
    // and the previous composition (same frame) is a continuity candidate for the next change.
    if (reference.current.w !== stage.w || stage.h > reference.current.h) reference.current = { w: stage.w, h: Math.max(stage.h, reference.current.w === stage.w ? reference.current.h : 0) };
    const W = reference.current.w, H = reference.current.h;
    const pa = previousAuto.current;
    // A pose only carries over while its piece's measured silhouette is the one it was placed with.
    const kept = pa && pa.w === W && pa.h === H && pa.spread === stage.spread ? Object.entries(pa.poses).filter(([id]) => pa.shapes[id] === shapes[id]) : [];
    const prev = kept.length ? Object.fromEntries(kept) : undefined;
    const k = Math.min(stage.w / W, stage.h / H);
    const toRef = (p: Spot) => ({ x: W / 2 + ((p.x * stage.w) / 100 - stage.w / 2) / k, y: H / 2 + ((p.y * stage.h) / 100 - stage.h / 2) / k });
    const r = composeBest(
      members.map((g) => ({ ...g, shape: shapes[g.id] })),
      W, H, stage.spread,
      Object.fromEntries(Object.entries(layout).map(([id, p]) => [id, toRef(p)])),
      'studio', prev, [], { change: 4 },
    );
    previousAuto.current = { w: W, h: H, spread: stage.spread, poses: { ...prev, ...r.layout }, shapes: { ...shapes } };
    const scaled = Object.fromEntries(Object.entries(r.layout).map(([id, q]) => [id, { ...q, x: stage.w / 2 + (q.x - W / 2) * k, y: stage.h / 2 + (q.y - H / 2) * k, width: q.width * k, height: q.height * k }]));
    compositionChoice.current = r.chosen;
    if (typeof window !== 'undefined' && (window as unknown as { __belloDebug?: boolean }).__belloDebug) console.log('composition', r.chosen, stage.w, stage.h, JSON.stringify(Object.fromEntries(Object.entries(r.layout).map(([k, q]) => [k.slice(-6), [Math.round(q.x), Math.round(q.y), Math.round(q.width)]]))));
    return scaled;
  }, [members, shapes, stage, layout]);
  function arranged(id: string): Spot {
    return (
      layout[id] ?? {
        x: (100 * auto[id]!.x) / stage.w,
        y: (100 * auto[id]!.y) / stage.h,
      }
    );
  }
  function arrangeAgain(){
    history.checkpoint('자동 배치');
    setLayout(Object.fromEntries(locked.filter(id=>auto[id]).map(id=>[id,arranged(id)])));
  }
  function shuffle(){
    const next=shuffleLook(members,garments.filter(g=>g.ownership==='owned'||!g.ownership||ids.includes(g.id)),locked);
    if(next.every((g,i)=>g.id===ids[i])){notify('교체할 수 있는 다른 옷이 없어요.');return;}
    history.checkpoint('다른 코디');
    const positions={...layout};
    // Pinned pieces keep the exact place they have now while the others change around them.
    locked.forEach(id=>{if(!positions[id]&&auto[id])positions[id]=arranged(id);});
    next.forEach((g,i)=>{if(g.id!==ids[i]&&layout[ids[i]]){positions[g.id]=layout[ids[i]];delete positions[ids[i]];}});
    setLayout(positions);setIds(next.map(g=>g.id));setToolAnchor(null);setActive('');
    // ML 02: a shuffle on the canvas is a recommendation; the outfit before it was skipped, not disliked.
    const nextIds=next.map(g=>g.id),c=currentSession('canvas');
    const added=c?addToSession(mode,'canvas',nextIds):null;
    if(added)record(mode,added.sessionId,'skipped',{candidateId:lookKey(ids)});
    const sid=added?.sessionId??openSession(mode,{surface:'canvas-shuffle',garments,candidates:[ids,nextIds],conditions:firstConditions,weatherSource:'default',
      options:{locked},wear:[],feedback:[],tastePoints:{},personalize:false});
    if(!added)record(mode,sid,'exposed',{candidateId:lookKey(ids)}); // the outfit already on the canvas was seen
    canvasExposure.current?.();canvasExposure.current=exposeWhenSeen(mode,sid,lookKey(nextIds));
  }
  const canvasExposure=useRef<(()=>void)|null>(null);
  const drag = useRef<{ id: string; x: number; y: number; spot: Spot } | null>(
    null,
  );
  function move(id: string, pos: Spot, dragging=false) {
    if (locked.includes(id)) return;
    const pose = auto[id];
    if (!pose) return;
    const scale = pos.scale ?? arranged(id).scale ?? 1,
      angle = ((pos.angle ?? arranged(id).angle ?? pose.angle) * Math.PI) / 180;
    const marginX = Math.min(
      49,
      (50 *
        scale *
        (Math.abs(Math.cos(angle)) * pose.width +
          Math.abs(Math.sin(angle)) * pose.height)) /
        stage.w,
    );
    const marginY = Math.min(
      49,
      (50 *
        scale *
        (Math.abs(Math.sin(angle)) * pose.width +
          Math.abs(Math.cos(angle)) * pose.height)) /
        stage.h,
    );
    const point = {
      ...arranged(id),
      ...pos,
      x: clamp(pos.x, marginX, 100 - marginX),
      y: clamp(pos.y, marginY, 100 - marginY),
    };
    const positions={...layout,[id]:point};
    if(dragging){dragPositions.current=positions;setDragLayout(positions);}
    else {history.checkpoint('의류 배치');setLayout(positions);}
  }
  function finishDrag(cancel=false){
    const draggedId=drag.current?.id;
    drag.current=null;
    if(dragPositions.current&&!cancel){
      history.checkpoint('의류 배치');
      const point=draggedId?dragPositions.current[draggedId]:undefined;
      if(point){let snapped=false;if(Math.abs(point.x-50)<1.6){point.x=50;snapped=true;}if(Math.abs(point.y-50)<1.6){point.y=50;snapped=true;}if(snapped)tactile('snap');}
      setLayout(dragPositions.current);
    }
    dragPositions.current=null;setDragLayout(null);
  }
  const dragged=useRef(false);
  function pointerDown(
    e: PointerEvent<HTMLButtonElement>,
    id: string,
    spot: Spot,
  ) {
    dragged.current=false;
    if(replacement||locked.includes(id))return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id, x: e.clientX, y: e.clientY, spot };
  }
  function pointerMove(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || !board.current) return;
    if(!dragged.current&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<4)return;
    if(!dragged.current){dragged.current=true;setActive(d.id);setToolAnchor(null);tactile('lightImpact');}
    const { width, height } = (stageEl.current ?? board.current).getBoundingClientRect();
    move(d.id, {
      x: d.spot.x + ((e.clientX - d.x) * 100) / width,
      y: d.spot.y + ((e.clientY - d.y) * 100) / height,
    },true);
  }
  function toggle(id: string) {
    if (ids.includes(id) && locked.includes(id)) {
      notify('고정을 풀면 이 옷을 뺄 수 있어요.');
      return;
    }
    if (ids.includes(id)) {
      history.checkpoint('의류 제거');
      setIds(ids.filter((member) => member !== id));
      if (active === id) setActive('');
    } else if (ids.length < 32) {
      history.checkpoint('의류 추가');
      setIds([...ids, id]);
      setActive(id);
    } else notify('코디 한 개에 32벌까지 담을 수 있어요.');
  }
  async function commit(remove = false) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      if (remove && editLookId) {
        await removeLook(editLookId);
        setLayouts((prev) =>
          Object.fromEntries(
            Object.entries(prev).filter(([id]) => id !== editLookId),
          ),
        );
        setIds([]);
        setEditLookId(null);
        go('saved');
        tactile('warning'); // deleting a saved look is not the same as taking one piece out
        notify('코디를 삭제했어요.');
      } else {
        const saved = await saveLook(look?.name??(localDate()+' 코디'), ids, editLookId ?? undefined);
        const positions: Layout = Object.fromEntries(
          Object.entries(layout).filter(([id]) => ids.includes(id)),
        );
        setLayouts((prev) => ({ ...prev, [saved.id]: positions }));
        setAllLocks((old) => ({
          ...old,
          [saved.id]: locked.filter((id) => ids.includes(id)),
        }));
        setEditLookId(saved.id);
        setLayout(positions);
        setSavedSig(signature(ids,positions));
        tactile('success'); // only after the save resolved
        recordInGroup(mode,'canvas','saved',{ids,candidateId:lookKey(ids)});
        notify('코디를 저장했어요.');
      }
      setSheet(null);
    } catch (err) {
      tactile('error');
      setError(message(err));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  // Pieces new since the last committed change (shuffle, swap, add) arrive in order; the first paint does not animate.
  const seen=useRef<string[]|null>(null);
  const entering=useMemo(()=>new Set(seen.current?ids.filter(id=>!seen.current!.includes(id)):[]),[ids]);
  const enterOrder=useMemo(()=>new Map([...entering].map((id,i)=>[id,i])),[entering]);
  useEffect(()=>{seen.current=ids;},[ids]);
  const saved=!busy&&savedSig!==null&&savedSig===signature(ids,layout);
  function newLook() {
    history.checkpoint('새 코디');
    setSharedPins([]);
    setIds([]);
    setEditLookId(null);
    setActive('');
    setLayout({});
    setSheet(null);
  }
  return (
    <div className={'wc magnetic-canvas'+(embedded?' embedded-canvas':'')}>
      <div className="wc-title"><div>{embedded?<h3 className="sr-only">코디 편집</h3>:<h1>직접 코디</h1>}
        {members.length>0&&<small className="canvas-mixed">{members.length}벌{members.some(g=>g.ownership==='candidate')?' · 위시리스트 포함':''}{members.some(g=>g.ownership==='temporary')?' · 임시 상품 포함':''}</small>}</div>
        <div className="canvas-header-actions">
          {(history.undo||history.redo)&&<><button aria-label="되돌리기" title={history.undo} disabled={!history.undo||!!replacement} onClick={()=>{setToolAnchor(null);history.restore('past');}}><PiArrowCounterClockwise/></button>
          <button aria-label="다시 실행" title={history.redo} disabled={!history.redo||!!replacement} onClick={()=>{setToolAnchor(null);history.restore('future');}}><PiArrowClockwise/></button></>}
          {!!ids.length&&<Button variant="primary" className="canvas-save" busy={busy} data-saved={saved||undefined}
            aria-label={saved?'저장됨, 다시 저장':'코디 저장'} disabled={!!replacement} onClick={()=>void commit()}>
            {saved?<><PiCheck aria-hidden="true" className="morph-done"/>저장됨</>:'저장'}</Button>}
        </div></div>
        {error&&!sheet&&<p role="alert">{error}</p>}
      <div className="wc-editor">
        <div>
          <div
            className="wc-board composed-board"
            ref={board}
            aria-label="코디 캔버스" data-composition={compositionChoice.current} data-drawer={drawer} data-replacing={!!replacement} data-dragging={dragLayout?true:undefined}
            onClick={e=>{if(!(e.target as HTMLElement).closest('[data-tool-target]')){setToolAnchor(null);setActive('');setAdjusting(false);}}}
          >
            {replacement&&<div className="wc-board-label">교체 미리보기</div>}
            {members.length ? (
              <div className="board-stage" ref={stageEl} style={{width:stage.w,height:stage.h,transform:`translateX(-50%) scale(${fit})`}}>{members.map((g) => {
                const displayed=replacement?.target===g.id?alternatives.find(item=>item.id===replacement.candidate)??g:g;
                const spot = arranged(g.id),
                  pose = auto[g.id]!;
                return (
                  <Button variant="custom"
                    key={g.id}
                    className={'wc-cutout' + (active === g.id ? ' active' : '')}
                    data-pinned={locked.includes(g.id)||undefined}
                    data-enter={entering.has(g.id)||undefined} data-swap={replacement?.target===g.id||undefined}
                    aria-label={g.name + (locked.includes(g.id)?', 고정됨':'') + ' 위치 조절'}
                    aria-pressed={active === g.id}
                    style={
                      {
                        left: spot.x + '%',
                        top: spot.y + '%',
                        width: pose.width * (spot.scale ?? 1) * stage.scale,
                        height: pose.height * (spot.scale ?? 1) * stage.scale,
                        '--layer': spot.layer ?? pose.layer,
                        '--piece-angle': (spot.angle ?? pose.angle) + 'deg',
                        '--i': enterOrder.get(g.id) ?? 0,
                      } as CSSProperties
                    }
                    disabled={!!replacement}
                    onLoadCapture={(e) => {
                      if(replacement)return;
                      const img = e.target as HTMLImageElement;
                      if (img.naturalWidth) {
                        const shape = silhouette(img);
                        setShapes((old) =>
                          old[g.id] === shape ? old : { ...old, [g.id]: shape },
                        );
                      }
                    }}
                    onPointerDown={(e) => pointerDown(e, g.id, spot)}
                    onPointerMove={pointerMove}
                    onPointerUp={()=>finishDrag()} onPointerCancel={()=>finishDrag(true)}
                    data-tool-target=""
                    onClick={e=>{
                      if(e.detail&&dragged.current)return;
                      const next=toolAnchor===e.currentTarget?null:e.currentTarget;
                      setActive(next?g.id:'');setToolAnchor(next);setAdjusting(false);
                    }}
                    onKeyDown={(e) => {
                      const d: Record<string, [number, number]> = {
                        ArrowLeft: [-3, 0],
                        ArrowRight: [3, 0],
                        ArrowUp: [0, -3],
                        ArrowDown: [0, 3],
                      };
                      if (d[e.key]) {
                        e.preventDefault();
                        move(g.id, {
                          x: spot.x + d[e.key]![0],
                          y: spot.y + d[e.key]![1],
                        });
                      }
                    }}
                  >
                    {/* Destination of the wardrobe → workspace shared-element transition (core/interaction/dom.ts). */}
                    <span className="piece-vt" style={{viewTransitionName:groupName('look',g.id)}}><GarmentPhoto key={displayed.id} item={displayed} cutout shared /></span>
                  </Button>
                );
              })}</div>
            ) : (
              <div className="wc-board-empty">
                <PiCoatHanger aria-hidden="true"/>
              </div>
            )}
          </div>
          {/* The adjust row keeps its place even with nothing chosen, so tapping a piece never pushes the
              controls below it (they used to slide under the composer). */}
          {!!members.length && !replacement && !(focused && toolAnchor) && (
            <div className="canvas-context" data-idle="">
              {/* Pinned pieces are named here instead of marking the photographs. */}
              {shoeGap
                ? <span className="predict-note"><button className="predict-add" onClick={()=>{toggle(shoeGap.item.id);setAiTouched(prev=>Array.from(new Set([...prev,shoeGap.item.id])));}}>
                    신발 추가 · {shoeGap.item.name}</button><button className="predict-dismiss" aria-label="신발 제안 닫기" onClick={()=>setPredictDismissed(prev=>[...prev.slice(-30),lookKey(ids)])}>×</button></span>
                : locked.length||aiInLook.length
                ? <span className="pinned-note">{locked.length>0&&<><PiPushPinFill aria-hidden="true"/>고정 · {members.filter(g=>locked.includes(g.id)).map(g=>g.name).join(', ')}</>}
                    {aiInLook.length>0&&<em className="ai-note">{locked.length?' · ':''}AI 교체 {aiInLook.length}</em>}</span>
                : <span>옷을 누르면 크기와 회전을 바꿀 수 있어요</span>}
            </div>
          )}
          {/* One object bar for the chosen piece, docked where the adjust row always is: nothing floats over the
              other garments and nothing below the canvas moves when a piece is chosen. Pinned pieces keep 고정
              and AI 수정; replacing, removing and adjusting wait until the pin is released. */}
          {focused && toolAnchor && !replacement && (()=>{
            const pinned=locked.includes(focused.id);
            const adjust=(action:Adjust)=>{
              const p = arranged(focused.id), pose = auto[focused.id]!;
              const layerOf=(id:string)=>layout[id]?.layer ?? auto[id]!.layer;
              if (action === '회전') move(focused.id, {...p, angle: ((p.angle ?? pose.angle) + 15) % 360});
              else if (action === '앞으로') move(focused.id, {...p, layer: 1 + Math.max(...members.map((g) => layerOf(g.id)))});
              else if (action === '뒤로') {
                // Under everything else: the others step up one layer so no layer goes below the board.
                history.checkpoint('의류 배치');
                const positions={...layout};
                members.forEach(g=>{if(g.id!==focused.id)positions[g.id]={...arranged(g.id),layer:layerOf(g.id)+1};});
                positions[focused.id]={...p,layer:Math.min(...members.map(g=>layerOf(g.id)))};
                setLayout(positions);
              }
              else move(focused.id, {...p, scale: clamp((p.scale ?? 1) + (action === '크게' ? 0.1 : -0.1), 0.55, 1.45)});
            };
            const anchor=(arranged(focused.id).x-50)/100*stage.w*fit; // px from the board's centre to the chosen piece
            return <div className="canvas-context object-bar" role="toolbar" aria-label={focused.name+' 도구'} data-pinned={pinned||undefined} data-adjusting={adjusting&&!pinned||undefined}
              style={{'--anchor':anchor+'px'} as CSSProperties}>
              {adjusting&&!pinned?<>
                <button className="object-back" style={{'--i':0} as CSSProperties} aria-label="도구로 돌아가기" onClick={()=>setAdjusting(false)}><PiCaretLeft/><span>조절</span></button>
                {ADJUSTS.map(([action,icon,label],i)=><button key={action} style={{'--i':i+1} as CSSProperties} aria-label={label} onClick={()=>adjust(action)}>{icon}<small>{action}</small></button>)}
              </>:<>
                <b style={{'--i':0} as CSSProperties}>{focused.name}{aiInLook.includes(focused.id)&&<em className="ai-tag" title="AI가 바꾼 옷">AI</em>}</b>
                <button style={{'--i':1} as CSSProperties} aria-pressed={pinned} aria-label={pinned?'고정 해제':'이 옷 고정'} onClick={toggleLock}>{pinned?<PiPushPinFill/>:<PiPushPin/>}<small>{pinned?'고정됨':'고정'}</small></button>
                <button style={{'--i':2} as CSSProperties} disabled={pinned||!alternatives.length} aria-label="같은 분류로 교체" onClick={()=>{setReplacement({target:focused.id,candidate:rankedItems[0]!.id});setToolAnchor(null);setDrawer(false);}}><PiArrowsClockwise/><small>교체</small></button>
                <button style={{'--i':3} as CSSProperties} disabled={pinned} aria-label="코디에서 빼기" onClick={()=>{tactile('lightImpact');toggle(focused.id);setToolAnchor(null);setActive('');}}><PiMinus/><small>빼기</small></button>
                <button style={{'--i':4} as CSSProperties} disabled={pinned} aria-label="크기와 회전 조절" onClick={()=>setAdjusting(true)}><PiSlidersHorizontal/><small>조절</small></button>
                {focused.ownership&&focused.ownership!=='owned'&&focused.ownership!=='archived'
                  ?<button style={{'--i':5} as CSSProperties} aria-label="구매 판단" onClick={()=>{setToolAnchor(null);shop(focused.id);}}><PiShoppingBagOpen/><small>구매</small></button>
                  :<button style={{'--i':5} as CSSProperties} aria-label={pinned||!rankedItems.length?'AI에게 나머지 수정 요청':'AI 교체 제안'} onClick={()=>{
                    // Unpinned piece with candidates: the AI works here, in the workspace. Otherwise (pinned piece,
                    // or nothing to swap) the request goes to the conversation with every pin kept.
                    if(!pinned&&rankedItems.length){setReplacement({target:focused.id,candidate:rankedItems[0]!.id,ai:true});setToolAnchor(null);setDrawer(false);return;}
                    setLayout(layout);setToolAnchor(null);style(focused,true,ids,locked);}}><PiSparkle/><small>AI</small></button>}
              </>}
            </div>;
          })()}

          {!!members.length&&!replacement&&<div className="canvas-footer">
            <button aria-label="옷장에서 옷 추가" onClick={()=>embedded?.pickFromWardrobe?embedded.pickFromWardrobe():setDrawer(true)}><PiCoatHanger/></button>
            <button aria-label="다른 코디" onClick={shuffle}><PiShuffle/></button>
            <DropdownMenu label="코디 옵션" trigger={<PiDotsThree/>} items={[
              {label:'자동 배치',action:arrangeAgain},{label:'피팅으로 보기',action:()=>go('fitting')},
              {label:'저장한 코디',action:()=>go('saved')},{label:'새 코디',action:()=>setSheet('reset')},
              ...(look?[{label:'저장한 코디 삭제',action:()=>setSheet('delete')}]:[])]}/>
          </div>}
        </div>
        {replacement&&focused&&<div className="swap-stage" data-ai={replacement.ai||undefined}>
          {(()=>{const current=ranked.find(r=>r.item.id===replacement.candidate);
            // Show only what tells this candidate apart: a reason every candidate shares (a neutral kept piece
            // "goes with anything") explains nothing about the choice, and repeated sentences are said once.
            const everywhere=new Set((ranked[0]?.reasons??[]).map(r=>r.text).filter(t=>ranked.every(c=>c.reasons.some(r=>r.text===t))));
            const shown=[...new Map((current?.reasons??[]).filter(r=>r.points>0&&!everywhere.has(r.text)&&r.ids.includes(replacement.candidate)&&!!current&&r.text.includes(current.item.name)).map(r=>[r.text,r])).values()].slice(0,2);
            return <div className="swap-why">
              <p className="swap-title">{replacement.ai?'AI 제안':'교체 후보'}<small>{locked.length?`고정 ${locked.length}벌은 그대로 · `:''}{focused.name} 자리</small></p>
              {replacement.ai&&<ul aria-live="polite">{shown.length?shown.map(r=><li key={r.text}>{r.text}</li>):<li>남은 옷과의 색·분위기 근거가 뚜렷하지 않아요</li>}</ul>}
              {replacement.ai&&<small className="swap-basis">규칙 기반 · 색 조화·분위기·저장/착용 기록으로 순서를 정했어요</small>}
            </div>;})()}
          <GarmentStack items={rankedItems} value={replacement.candidate} change={candidate=>setReplacement({...replacement,candidate})}/>
          <div className="swap-confirm"><button onClick={()=>setReplacement(null)}>취소</button><button onClick={()=>swap(replacement.candidate)}>교체 확정</button></div></div>}
          {embedded?.pickFromWardrobe
            // In the wardrobe workspace the wardrobe itself is the picker: fold back to it instead of opening a second one.
            ?<div className="styling-dock" hidden={!!replacement||!!members.length}><button className="styling-dock-handle" onClick={embedded.pickFromWardrobe}><PiCoatHanger/>옷장에서 고르기</button></div>
            :<StylingDock hidden={!!replacement||(!drawer&&!!members.length)} items={garments} ids={ids} open={drawer} setOpen={setDrawer} toggle={toggle} register={()=>go('register')}/>}
      </div>
      {(sheet === 'delete' || sheet === 'reset') && (
        <Sheet
          title={
            sheet === 'delete'
              ? '이 코디를 삭제할까요?'
              : '새 조합을 시작할까요?'
          }
          onClose={() => {
            if (!busy) setSheet(null);
          }}
        >
          <p>
            {sheet === 'delete'
              ? '옷장에 있는 개별 의류는 보관돼요.'
              : '저장하지 않은 캔버스 편집은 사라져요.'}
          </p>
          {error && (
            <p role="alert" className="wc-alert">
              {error}
            </p>
          )}
          <div className="wc-actions">
            <Button variant="secondary" className="wc-outline" onClick={() => setSheet(null)}>
              취소
            </Button>
            <Button variant="primary"
              className="wc-solid"
              disabled={busy}
              onClick={() =>
                sheet === 'delete' ? void commit(true) : newLook()
              }
            >
              {sheet === 'delete' ? '삭제하기' : '새 코디 시작'}
            </Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
