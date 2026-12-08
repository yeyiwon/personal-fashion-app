import PurchaseCandidates,{useWishlistCollection} from './PurchaseCandidates';
import { Button, Disclosure } from "./ui/controls";

import WardrobeAnalysis from './WardrobeAnalysis';
import WardrobeTools from './ui/WardrobeTools';
import LivingWardrobe from './ui/LivingWardrobe';
import RegistrationSheet from './RegistrationSheet';
import { useEffect, useState } from 'react';
import GarmentDetail from './GarmentDetail';

import { GarmentPhoto, Icon } from './presentation';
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
import {GarmentActions} from './ui/GarmentActions';
import type {StudioGarment} from './studio';
function Shelf({ page, go }: PageProps) {
  const { garments, stylingGarments, mode, setMode,setSelectedIds,setEditLookId,notify } = useStudio();
  const wishlist=useWishlistCollection();
  const [picked,setPicked]=useScopedState<string[]|null>('closet.composeSelection',null);
  const [tools,setTools]=useState<{item:StudioGarment;anchor:HTMLButtonElement}|null>(null);
  const [suggested,setSuggested]=useState<string[]>([]);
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
  const chosen=wish&&tools?tools.item:null;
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
    if(!picked){setTools(old=>old?.item.id===item.id?null:{item,anchor});return;}
    if(picked.includes(item.id)){setPicked(picked.filter(id=>id!==item.id));return;}
    if(picked.length<32)setPicked([...picked,item.id]);else notify('32벌까지 선택할 수 있어요.');
  }
  const empty = page === 'closet-empty' || !garments.length;
  return (
    <div className="wc" ref={setShelf}>
      <div className="wc-title">
        <div>
          <h1>내 옷장</h1>
          {mode==='sample'&&<p>샘플</p>}
        </div>
        <WardrobeTools choose={key=>{
          if(key==='register')setRegister(true);
          else if(key==='direct'&&(wish||!empty))setPicked(old=>old??[]);
          else go(key);
        }}/>
      </div>
      <nav className="closet-tabs" aria-label="옷장 컬렉션">
        {([['closet','가진 옷',empty?0:garments.length],['candidates','위시리스트',wishlist.items.length]] as const).map(([value,label,count])=>
          <button key={value} aria-current={(wish?'candidates':'closet')===value?'page':undefined} onClick={()=>go(value)}>{label}<small>{count}</small></button>)}
      </nav>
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
      {wish ? <PurchaseCandidates collection={wishlist} onLegacy={()=>setTools(null)} onChoose={pick} marked={picked??undefined} go={go} add={()=>setRegister(true)}/> : empty ? (
        <div className="wc-empty">
          <Icon name="closet" size={44} />
          <Button variant="secondary" className="wc-outline" onClick={() => setRegister(true)}>
            첫 옷 등록하기
          </Button>
        </div>
      ) : (
        <LivingWardrobe items={garments} key={mode} selecting={picked!==null} suggested={workspace?suggested:undefined} arrival={arrival} marked={picked??(!wish&&workspace&&workspace.stage!=='compose'?workspace.ids:undefined)}
          onPick={pick}
        />
      )}
      {tools&&<GarmentActions {...tools} go={go} close={()=>setTools(null)}/>}
      {workspace&&current&&!wish&&<WardrobeWorkspace item={current} items={gathered} anchor={anchorOf(current.id)} stage={workspace.stage} suggest={setSuggested}
        setStage={stage=>setWorkspace(old=>old&&{...old,stage})} close={()=>setWorkspace(null)} go={go}
        remove={id=>setWorkspace(old=>{if(!old)return old;const ids=old.ids.filter(x=>x!==id);return ids.length?{...old,ids,focus:ids.includes(old.focus)?old.focus:ids.at(-1)!}:null;})}
        fold={ids=>setWorkspace(old=>{const kept=ids.filter(id=>garments.some(g=>g.id===id)).slice(0,SHELF_LIMIT);return kept.length?{ids:kept,focus:kept.includes(old?.focus??'')?old!.focus:kept[0]!,stage:'focus'}:old&&{...old,stage:'focus'};})}/>}
      {picked&&<section className="wardrobe-workspace pick-tray" data-stage="focus" aria-label="직접 코디할 옷 고르기">
        <div className="tray">
          <div className="tray-row">
            {picked.length?<div className="tray-strip" role="list" aria-label={'고른 옷 '+picked.length+'벌'}>{picked.map(id=>{const g=[...garments,...stylingGarments].find(x=>x.id===id);return g&&<button key={id} role="listitem" className="tray-thumb" aria-label={g.name+' 빼기'} onClick={()=>setPicked(picked.filter(x=>x!==id))}><GarmentPhoto item={g} cutout/><i aria-hidden="true"/></button>;})}</div>
              :<div className="tray-title"><h2>직접 코디</h2><small>코디할 옷을 옷장에서 골라 주세요</small></div>}
            <button className="tray-icon" aria-label="고르기 취소" onClick={()=>setPicked(null)}><Icon name="close" size={19}/></button>
          </div>
          <div className="tray-actions" data-count="1">
            <button className="tray-primary" disabled={!picked.length} onClick={()=>{setEditLookId(null);setSelectedIds(picked);setPicked(null);go('direct');}}>{picked.length?picked.length+'벌로 코디하기':'옷을 골라 주세요'}</button>
          </div>
        </div>
      </section>}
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
