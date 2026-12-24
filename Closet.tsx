import PurchaseCandidates,{useWishlistCollection} from './PurchaseCandidates';
import { Button, Disclosure, SegmentedControl } from "./ui/controls";
import { BottomSheet } from './ui/choices';
import { removeGarments } from './storage';
import { useRecordedGarments } from './useRecordedGarments';

import WardrobeAnalysis from './WardrobeAnalysis';
import WardrobeTools from './ui/WardrobeTools';
import {WardrobeGrid} from './WardrobeGrid';
import LivingWardrobe from './ui/LivingWardrobe';
import RegistrationSheet from './RegistrationSheet';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { createPortal } from 'react-dom';
import RollingNumber from './ui/RollingNumber';
import MorphBar from './ui/MorphBar';
import { fly, settleFlights, sharedGroup } from './core/interaction/dom';
import GarmentDetail from './GarmentDetail';

import { GarmentPhoto, Icon, message } from './presentation';
import { useStudio,useScopedState, testWardrobe, type PageProps } from './studio';
import OutfitCanvas, { SavedOutfits } from './OutfitCanvas';
import { WardrobeWorkspace, type WorkspaceStage } from './ui/WardrobeWorkspace';
import { SHELF_LIMIT, toggleShelf } from './ui/workspaceLayout';
import { haptic as tactile } from './ui/haptics';
import { useWorkContext, revisionOf } from './agent/workContext';

import './closet.css';

const scenarios: Record<string, [string, string, string]> = {
  recognition: [
    'AI 인식·배경 제거',
    '사진의 분류·소재 제안과 배경 분리는 외부 서비스 연결을 기다리고 있어요. 현재는 원본을 보관하고 대표색을 기기에서 추출해요.',
    '옷 등록',
  ],
  'recognition-pending': [
    '의류 분석 대기',
    'AI 인식이 연결되면 여기에서 처리 상태를 확인해요. 지금은 직접 분류하여 등록할 수 있어요.',
    '직접 분류하기',
  ],
  'analysis-error': [
    '의류 분석 실패',
    '자동 분석에 실패해도 원본을 보관하고, 이름과 분류를 직접 정정해 등록하는 화면이에요.',
    '직접 분류하기',
  ],
  offline: [
    '오프라인 등록',
    '사진과 옷 정보는 이 기기에 저장할 수 있어요. 외부 분석을 사용하려면 인터넷 연결이 필요해요.',
    '기기에서 등록',
  ],
  'camera-denied': [
    '카메라 접근',
    '카메라 권한이 없을 때 브라우저의 사이트 설정에서 권한을 바꾸거나 앨범을 사용할 수 있어요.',
    '등록 방법 선택',
  ],
  duplicate: [
    '중복 의류 확인',
    '같은 파일이 이미 등록되어 있으면 기존 사진과 새 사진을 확인할 수 있어요. 중복 파일은 한 번만 저장해요.',
    '옷 등록',
  ],
  review: [
    '등록 확인',
    '등록할 사진을 선택하면 의류 이름·분류·대표색을 확인할 수 있어요.',
    '사진 선택하기',
  ],
};
function Recognition({ page, go }: PageProps) {
  const [title, desc, cta] = scenarios[page] ?? scenarios.recognition!;
  const { garments } = useStudio();
  const item = garments[0];
  return (
    <div className="wc wc-narrow">
      <div className="wc-title">
        <div>
          <h1>{title}</h1>
          <p>{page === 'recognition' ? '외부 API 연동 필요' : '화면 예시'}</p>
        </div>
      </div>
      {item && (
        <div className="wc-recognition">
          <GarmentPhoto item={item} />
          <span>
            <i style={{ background: item.color }} />
            등록된 대표색
          </span>
        </div>
      )}
      <p className="wc-description">{desc}</p>
      <Button variant="primary" className="wc-solid" onClick={() => go('register')}>
        {cta}
      </Button>
      {page === 'recognition' && (
        <Disclosure title={<> 등록 중 만날 수 있는 상태 </>} className="wc-states">

          {Object.entries(scenarios)
            .filter(([key]) => key !== 'recognition')
            .map(([key, [label]]) => (
              <Button key={key} onClick={() => go(key)}>
                {label}
                <Icon name="right" size={15} />
              </Button>
            ))}
        </Disclosure>
      )}
    </div>
  );
}
import {GarmentActions,GarmentInline} from './ui/GarmentActions';
import type {StudioGarment} from './studio';
function Shelf({ page, go }: PageProps) {
  const { garments, stylingGarments, mode, setMode,setSelectedIds,setEditLookId,setActiveGarmentId,notify,outfits,refresh } = useStudio();
  const wishlist=useWishlistCollection();
  const [picked,setPicked]=useScopedState<string[]|null>('closet.composeSelection',null);
  // The same selection bar gathers pieces for a look or for deletion.
  const [clearing,setClearing]=useState(false),[confirming,setConfirming]=useState(false),[deleting,setDeleting]=useState(false),[failure,setFailure]=useState('');
  useEffect(()=>{if(!picked)setClearing(false);},[picked]);
  const recorded=useRecordedGarments(),inLook=new Set(outfits.flatMap(o=>o.garmentIds)),keeping=(picked??[]).filter(id=>inLook.has(id)||recorded(id)).length;
  const [showArchived,setShowArchived]=useState(false),archived=stylingGarments.filter(g=>g.ownership==='archived');
  async function clear(){
    if(!picked||deleting)return;
    setDeleting(true);setFailure('');
    try{const gone=picked,{archived:kept}=await removeGarments(gone,recorded);
      setSelectedIds(ids=>ids.filter(id=>!gone.includes(id)));
      setWorkspace(old=>{const ids=old?.ids.filter(id=>!gone.includes(id))??[];return old&&ids.length?{...old,ids}:null;});
      await refresh();setConfirming(false);setPicked(null);
      notify(gone.length+'벌을 옷장에서 뺐어요.'+(kept.length?' 지난 코디와 착용 기록은 그대로예요.':''));
    }catch(e){setFailure(message(e));}finally{setDeleting(false);}
  }
  const [tools,setTools]=useState<{item:StudioGarment;anchor:HTMLButtonElement}|null>(null);
  const stackRef=useRef<HTMLSpanElement>(null),reducedMotion=useReducedMotion();
  const [inline,setInline]=useState('');
  useEffect(()=>setTools(null),[page,mode]);
  const deepLink=['register','recognition','camera','purchases','purchase-link'].includes(page);
  const [register,setRegister]=useState(false);
  const [arrival,setArrival]=useState('');
  useEffect(()=>{
    if(register || deepLink) return;
    let id: string | null = null;
    try {
      id=sessionStorage.getItem('bello.intake.arrival');
      if(!id || !garments.some(g=>g.id===id)) return;
      sessionStorage.removeItem('bello.intake.arrival');
    } catch { return; }
    setArrival(id);
  },[register,deepLink,garments]);
  const wish = page === 'candidates';
  // Owned pieces open the wardrobe workspace in place; wishlist keeps its floating tools.
  // Interface memory (STEP 07): what is gathered, which piece is in focus and the stage survive route
  // changes and reloads (scoped per wardrobe). Only ids are kept; the tile is found again on screen.
  const [workspace,setWorkspace]=useScopedState<{ids:string[];focus:string;stage:WorkspaceStage}|null>('closet.workspace',null);
  const gathered=workspace?workspace.ids.map(id=>garments.find(g=>g.id===id)).filter((g):g is StudioGarment=>!!g):[];
  const current=workspace&&(gathered.find(g=>g.id===workspace.focus)??gathered.at(-1)??null);
  const anchorOf=(id:string)=>shelf?.querySelector<HTMLElement>('[data-piece-id="'+CSS.escape(id)+'"]')?.closest('button')??null;
  // Context for the shared conversation. From the wardrobe, an applied look opens the workspace;
  // on the wishlist, the chosen product is the selection and a look opens in direct styling.
  const [shelf,setShelf]=useState<HTMLDivElement|null>(null);
  const [,setPins]=useScopedState<string[]>('look.pinned',[]);
  // The last tapped wishlist piece stays the conversation's subject after its floating tools close
  // (opening the chat closes them); the chat header names it, and a page change clears it.
  const [focusItem,setFocusItem]=useState<typeof stylingGarments[number]|null>(null);
  useEffect(()=>setFocusItem(null),[page,mode]);
  useEffect(()=>{if(tools?.item)setFocusItem(tools.item);},[tools]);
  const chosen=wish?(tools?.item??(focusItem&&stylingGarments.some(g=>g.id===focusItem.id&&g.ownership==='candidate')?focusItem:null)):null;
  useWorkContext('closet-shelf',wish?{kind:'wishlist',label:chosen?'위시리스트 · '+chosen.name:'위시리스트',
      selection:chosen?{garmentId:chosen.id}:undefined,wishlist:{ids:stylingGarments.filter(g=>g.ownership==='candidate').map(g=>g.id).slice(0,24)},revision:revisionOf([]),
      actions:{applyOutfit:ids=>{setTools(null);setEditLookId(null);setPins([]);setSelectedIds(ids);go('direct');return {ok:true,message:'직접 코디에서 입어 볼 수 있어요. 위시리스트 상품은 구매 후보로 표시돼요.'};}}}
    :{kind:'closet',label:'내 옷장',revision:revisionOf([]),
      actions:{applyOutfit:ids=>{
        const first=garments.find(g=>g.id===ids[0]);
        if(!first||ids.some(id=>!garments.some(g=>g.id===id)))return {ok:false,message:'옷장에 없는 옷이 있어 적용할 수 없어요.'};
        setEditLookId(null);setPins([]);setSelectedIds(ids);
        setWorkspace({ids:[...ids],focus:first.id,stage:'compose'});
        return {ok:true,message:'작업 공간에 담았어요.'};
      }}},shelf);
  function pick(item:StudioGarment,anchor:HTMLButtonElement){
    if(!picked&&page!=='candidates'&&(!item.ownership||item.ownership==='owned')){
      setTools(null);
      // Tapping more pieces gathers them on the same surface (compare → look); tapping a gathered piece lets it go.
      if(workspace&&!(workspace.stage==='detail'&&!workspace.ids.includes(item.id)))
        tactile(toggleShelf(workspace.ids,item.id).full?'warning':'selection');
      setWorkspace(old=>{
        if(!old||old.stage==='detail'&&!old.ids.includes(item.id))return {ids:[item.id],focus:item.id,stage:'focus'};
        const next=toggleShelf(old.ids,item.id);
        if(next.full){notify(SHELF_LIMIT+'벌까지 함께 담을 수 있어요.');return old;}
        if(!next.ids)return null;
        return {ids:next.ids,focus:next.ids.includes(old.focus)?(old.ids.includes(item.id)?old.focus:item.id):next.ids.at(-1)!,stage:'focus'};
      });
      void anchor;
      return;
    }
    // Wishlist pieces open in place (a row unfolds under the piece); the floating tools stay for the rest.
    if(!picked&&wish){setTools(null);setInline(old=>old===item.id?'':item.id);setFocusItem(item);return;}
    if(!picked){setTools(old=>old?.item.id===item.id?null:{item,anchor});return;}
    if(picked.includes(item.id)){settleFlights();setPicked(picked.filter(id=>id!==item.id));return;}
    if(picked.length>=32){notify('32벌까지 선택할 수 있어요.');return;}
    // The piece's photo flies into the bar's stack; the real tile stays put and gets its check mark.
    const photo=anchor.querySelector('.wc-piece-photo img, .wc-piece-photo')??anchor;
    setPicked([...picked,item.id]);
    requestAnimationFrame(()=>fly(photo,stackRef.current?.lastElementChild??stackRef.current,{ms:480}));
  }
  const empty = page === 'closet-empty' || !garments.length;
  return (
    <div className="wc" ref={setShelf}>
      <div className="wc-title">
        <div>
          <h1>{wish?'위시리스트':'내 옷장'}</h1>
          <p>
            {mode==='sample'?'샘플 · ':''}{wish?wishlist.items.length:empty?0:garments.length}벌
          </p>
        </div>
        <WardrobeTools hide={[...(wish||empty||mode!=='personal'?['clear']:[]),...(wish||!archived.length?['archived']:[])]} choose={key=>{
          if(key==='register')setRegister(true);
          else if(key==='direct'&&(wish||!empty)){setClearing(false);setPicked(old=>old??[]);}
          else if(key==='clear'){setWorkspace(null);setPicked([]);setClearing(true);}
          else if(key==='archived')setShowArchived(true);
          else go(key);
        }}/>
      </div>
      <SegmentedControl label="옷장 컬렉션" value={wish?'candidates':'closet'} change={go} options={[{value:'closet',label:'내가 가진 옷'},{value:'candidates',label:'위시리스트'}]}/>
      {testWardrobe && <div className="wc-switch" aria-label="옷장 선택">
        {(['sample', 'personal'] as const).map((m) => (
          <Button variant="custom"
            key={m}
            aria-pressed={m === mode}
            onClick={() => {
              setPicked(null);setMode(m);
              if (page === 'closet-empty') go('closet');
            }}
          >
            {m === 'sample' ? '샘플 옷장' : '개인 옷장'}
          </Button>
        ))}
      </div>}
      {wish ? <PurchaseCandidates collection={wishlist} onLegacy={()=>{setTools(null);setInline('');}} onChoose={pick} marked={picked??undefined} go={go} add={()=>setRegister(true)}
        open={picked?undefined:inline} expand={g=>'legacy' in g?null:<GarmentInline item={g} go={go} close={()=>setInline('')}/>}/> : empty ? (
        <div className="wc-empty">
          <Icon name="closet" size={44} />
          <Button variant="secondary" className="wc-outline" onClick={() => setRegister(true)}>
            첫 옷 등록하기
          </Button>
        </div>
      ) : (
        <LivingWardrobe items={garments} key={mode} selecting={picked!==null} arrival={arrival} marked={picked??(!wish&&workspace&&workspace.stage!=='compose'&&workspace.ids.length>1?workspace.ids:undefined)}
          onPick={pick}
        />
      )}
      {tools&&<GarmentActions {...tools} go={go} close={()=>setTools(null)}/>}
      {workspace&&current&&!wish&&<WardrobeWorkspace item={current} items={gathered} anchor={anchorOf(current.id)} stage={workspace.stage}
        setStage={stage=>setWorkspace(old=>old&&{...old,stage})} close={()=>setWorkspace(null)} go={go}
        add={id=>setWorkspace(old=>old&&{...old,ids:toggleShelf(old.ids.filter(x=>x!==id),id).ids??old.ids,focus:id})}
        remove={id=>setWorkspace(old=>{if(!old)return old;const ids=old.ids.filter(x=>x!==id);return ids.length?{...old,ids,focus:ids.includes(old.focus)?old.focus:ids.at(-1)!}:null;})}
        fold={ids=>setWorkspace(old=>{const kept=ids.filter(id=>garments.some(g=>g.id===id)).slice(0,SHELF_LIMIT);return kept.length?{ids:kept,focus:kept.includes(old?.focus??'')?old!.focus:kept[0]!,stage:'focus'}:old&&{...old,stage:'focus'};})}/>}
      {/* Choosing pieces is one task with one bar: cancel, how many, go. It sits above the Dock instead of
          floating over the garments, and cancel is no longer at the far end of the list. */}
      {/* Living selection bar: it grows out of the bottom edge, each picked piece flies into its stack,
          the count rolls, and "코디하기" carries the stacked photos into the workspace (shared elements). */}
      {createPortal(<AnimatePresence>{picked&&<motion.div key="compose" className="closet-compose is-morph" layout={false}
        initial={reducedMotion?false:{y:24,opacity:0}} animate={{y:0,opacity:1}} exit={reducedMotion?{opacity:0}:{y:24,opacity:0}}
        transition={{type:'spring',stiffness:420,damping:36}} data-count={picked.length}>
        {/* One liquid control: empty = a single pill; with picks the cancel drop splits off on the left and the ink
            "코디하기" drop swells out on the right (core/shape). Buttons ride the same springs as the form. */}
        <MorphBar label={clearing?'삭제할 옷 선택':'코디할 옷 선택'} segments={W=>{
          const n=picked.length,ids=picked;
          return [
            {key:'cancel',layer:'light',x:0,w:64,as:'button',label:'선택 취소',onClick:()=>setPicked(null),content:<span className="seg-text">취소</span>},
            {key:'mid',layer:'light',x:n?72:56,w:n?W-72-126:W-56,content:<span className="compose-mid">
              <span className="compose-stack" ref={stackRef} aria-hidden="true">{ids.slice(-3).map((id,i,arr)=>{const g=garments.find(x=>x.id===id)??stylingGarments.find(x=>x.id===id);return g&&<motion.span key={id} layout className="compose-thumb" data-thumb={id}
                style={{zIndex:i}} initial={{scale:.4,opacity:0}} animate={{scale:1,opacity:1}} transition={{type:'spring',stiffness:520,damping:34}}>
                <GarmentPhoto item={g} cutout/>{i===arr.length-1&&n>3&&<small>+{n-3}</small>}</motion.span>;})}</span>
              <span aria-live="polite" className="compose-count">{n?<><RollingNumber value={n}/>벌</>:clearing?'삭제할 옷을 골라 주세요':'코디할 옷을 골라 주세요'}</span></span>},
            {key:'go',layer:'ink',x:n?W-118:W-60,w:n?118:56,weight:n?1:0,as:'button',label:clearing?n+'벌 삭제':n+'벌로 코디하기',onClick:()=>{
              if(clearing){setFailure('');setConfirming(true);return;}
              const pairs=ids.map(id=>({id,el:stackRef.current?.querySelector<HTMLElement>(`[data-thumb="${CSS.escape(id)}"]`)??document.querySelector<HTMLElement>(`.route-layer:not([hidden]) [data-piece-id="${CSS.escape(id)}"]`)}));
              sharedGroup(pairs,'look',()=>{setEditLookId(null);setSelectedIds(ids);setPicked(null);go('direct');});
            },content:<span className="seg-text">{clearing?'삭제':'코디하기'}</span>},
          ];}}/>
      </motion.div>}</AnimatePresence>,document.getElementById('root')??document.body)}
      {confirming&&picked&&<BottomSheet title={picked.length+'벌을 삭제할까요?'} dismissible={!deleting} onClose={()=>setConfirming(false)}>
        <p>{keeping===picked.length?'코디나 착용 기록에 있는 옷이라 옷장과 추천에서만 빠지고, 지난 기록에는 그대로 보여요. 언제든 다시 넣을 수 있어요.'
          :(keeping?picked.length-keeping+'벌은 ':'')+'사진과 정보가 이 기기에서 지워지고 되돌릴 수 없어요.'+(keeping?' 코디나 착용 기록에 있는 '+keeping+'벌은 옷장에서만 빠지고 지난 기록에는 그대로 보여요.':'')}</p>
        {failure&&<p role="alert">{failure}</p>}
        <div className="photo-actions"><Button disabled={deleting} onClick={()=>setConfirming(false)}>취소</Button><Button variant="primary" disabled={deleting} busy={deleting} onClick={()=>void clear()}>{picked.length}벌 삭제하기</Button></div>
      </BottomSheet>}
      {showArchived&&archived.length>0&&<BottomSheet title="옷장에서 뺀 옷" onClose={()=>setShowArchived(false)}>
        <p>지난 코디와 착용 기록에만 보여요. 추천에는 나오지 않아요.</p>
        <WardrobeGrid compact items={archived} onPick={g=>{setShowArchived(false);setActiveGarmentId(g.id);go('garment');}}/>
      </BottomSheet>}
      {(register || deepLink) && <RegistrationSheet destination={wish?'candidate':'owned'} go={go} initialMethod={page==='purchase-link'?'link':undefined} camera={page==="camera"} onClose={()=>{setRegister(false);if(deepLink)go("closet");}}/>}
    </div>
  );
}
export default function Closet(props: PageProps) {
  const { mode } = useStudio();
  if(props.page==='wardrobe-analysis')return <WardrobeAnalysis go={props.go}/>;
  if (props.page === 'direct') return <OutfitCanvas key={mode} {...props} />;
  if (props.page === 'saved') return <SavedOutfits {...props} />;
  if (props.page === 'garment') return <GarmentDetail key={mode} {...props} />;
  if (['register', 'recognition', 'camera'].includes(props.page))
    return <Shelf {...props} />;
  if (scenarios[props.page]) return <Recognition {...props} />;
  return <Shelf {...props} />;
}
