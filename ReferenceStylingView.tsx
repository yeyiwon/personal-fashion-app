import {canWear} from "./availability.ts";
import {useEffect,useRef,useState,type PointerEvent} from 'react';
import {CATEGORIES,categoryLabel,type Category} from './domain';
import {fashionColor} from './fashionColors';
import {firstConditions,type Conditions} from './lookEngine';
import {useScopedState,useStudio} from './studio';
import {storedPhoto} from './storage';
import {GarmentPhoto,usePhoto,message} from './presentation';
import {Button} from './ui/controls';
import {Select} from './ui/choices';
import {ShoppingReview} from './agent/ShoppingReview';
import {readShoppingLink} from './shoppingAttachment';
import {wardrobeTools} from './agent/outfitAgent';
import {useOutfitHistory} from './outfitHistory';
import LookThumbnail from './LookThumbnail';
import {labelQueries} from './captureSearch';
import {readLabel} from './readLabel';
import {addReferenceRegion,croppedReference,normalizedBox,reconstructReference,referenceSummary,referenceDistances,referenceShopping,searchReferenceRegion,
  type RegionBox,type ReferenceSession,type ReferenceRegion,type RegionNotes} from './referenceStyling';
import './referenceStyling.css';

type Props={session:ReferenceSession;change:(value:ReferenceSession)=>void;openCanvas:()=>void;question?:string};
type Point={x:number;y:number};
const features:{key:keyof RegionNotes;label:string;options:string[]}[]=[
  {key:'shape',label:'실루엣',options:['오버핏','슬림핏','레귤러핏','와이드','스트레이트','플레어']},
  {key:'length',label:'기장',options:['크롭','허리선','힙을 덮는 길이','미니','미디','맥시']},
  {key:'layer',label:'레이어',options:['안쪽','겉에 걸침','단독']},
  {key:'pattern',label:'패턴',options:['무지','스트라이프','체크','도트','플로럴','그래픽']},
  {key:'mood',label:'분위기',options:['캐주얼','클래식','미니멀','스포티','포멀','로맨틱']},
  {key:'styling',label:'입은 방식',options:['넣어 입음','빼서 입음','소매를 걷음','단추를 열어 입음','어깨에 걸침']},
];
const kindLabel={model:'동일 모델 · 브랜드·품번 일치',sku:'동일 상품 후보 · 품번 일치',visual:'시각적으로 유사한 상품',catalog:'같은 종류의 검색 결과'};
const title=(r:ReferenceRegion)=>r.name||r.category||'의류 영역';

export function ReferenceStyling({session,change,openCanvas,question}:Props){
  const {garments,stylingGarments,selectedIds,setSelectedIds,setEditLookId,notify}=useStudio();
  const [pins]=useScopedState<string[]>('look.pinned',[]);
  const [conditions]=useScopedState<Conditions>('look.conditions',firstConditions);
  const journal=useOutfitHistory();
  const active=session.regions.find(r=>r.id===session.active)??session.regions[0];
  const [blob,setBlob]=useState<Blob|null>(null),photo=usePhoto(blob);
  const [error,setError]=useState(''),[busy,setBusy]=useState(''),[drawing,setDrawing]=useState(false);
  const [first,setFirst]=useState<Point>(),[box,setBox]=useState<RegionBox>(),[coords,setCoords]=useState(['','','','']);
  const [sellerPhotos,setSellerPhotos]=useState(false),[retailLink,setRetailLink]=useState('');
  const down=useRef<Point|undefined>(undefined),controller=useRef<AbortController|null>(null);
  const current=useRef(session);current.current=session;
  useEffect(()=>{
    let live=true;setBlob(null);setError('');
    void storedPhoto(session.photoKey).then(b=>{if(live){setBlob(b);if(!b)setError('이 기기에서 원본 사진을 찾을 수 없어요. 저장된 영역과 결과를 확인할 수 있어요.');}})
      .catch(e=>{if(live)setError(message(e));});
    return ()=>{live=false;controller.current?.abort();};
  },[session.photoKey]);
  async function run(label:string,work:(s:AbortSignal)=>Promise<Partial<ReferenceSession>|void>){
    if(controller.current)return;
    const control=new AbortController();controller.current=control;setBusy(label);setError('');
    try{const patch=await work(control.signal);control.signal.throwIfAborted();if(patch){
      const next={...current.current,...patch};
      if(patch.search||patch.shopping){
        next.regions=next.regions.map(r=>r.id===active?.id?{...r,...(patch.search?{search:patch.search}:{}),...(patch.shopping?{shopping:patch.shopping}:{})}:r);
      }
      change(next);
    }}
    catch(e){if(!control.signal.aborted)setError(message(e));}
    finally{if(controller.current===control){controller.current=null;if(!control.signal.aborted)setBusy('');}}
  }
  function patchRegion(patch:Partial<ReferenceRegion>){
    if(!active)return;
    change({...session,regions:session.regions.map(r=>r.id===active.id?{...r,...patch,search:undefined,shopping:undefined}:r),look:undefined,search:undefined,shopping:undefined});
  }
  function select(id:string){const r=session.regions.find(v=>v.id===id);change({...session,active:id,search:r?.search,shopping:r?.shopping});setError('');setRetailLink('');}
  function add(bounds:RegionBox){
    if(!blob||session.regions.length>=12)return;
    void run('영역 읽는 중',async signal=>{
      const region=await addReferenceRegion(blob,bounds,signal);
      signal.throwIfAborted();setDrawing(false);setFirst(undefined);setBox(undefined);setCoords(['','','','']);
      return {regions:[...session.regions,region],active:region.id,look:undefined,search:undefined,shopping:undefined};
    });
  }
  function point(e:PointerEvent<HTMLDivElement>){
    const rect=e.currentTarget.getBoundingClientRect();
    return {x:Math.min(1,Math.max(0,(e.clientX-rect.left)/rect.width)),y:Math.min(1,Math.max(0,(e.clientY-rect.top)/rect.height))};
  }
  function start(e:PointerEvent<HTMLDivElement>){
    if(!drawing||busy||e.button!==0)return;
    down.current=point(e);e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e:PointerEvent<HTMLDivElement>){
    if(!drawing||!down.current)return;
    const p=point(e),anchor=first??down.current;setBox(normalizedBox(anchor.x,anchor.y,p.x,p.y));
  }
  function finish(e:PointerEvent<HTMLDivElement>){
    if(!drawing||!down.current||busy)return;
    const p=point(e),anchor=first??down.current;down.current=undefined;
    const rect=normalizedBox(anchor.x,anchor.y,p.x,p.y);
    if(rect)add(rect);else{setFirst(p);setBox(undefined);}
  }
  const rebuild=()=>run('보유 옷 비교 중',async signal=>{
    const distances=await referenceDistances(session.regions,garments,signal);
    const look=reconstructReference(session.regions,garments,conditions,pins.filter(id=>selectedIds.includes(id)),distances);
    return {look};
  });
  function direct(){
    const ids=session.look?.ids??[],state=journal.capture(),pool=garments.filter(g=>canWear(g));
    if(!wardrobeTools.verify_outfit(ids,pool,state.pins)){notify('옷장이나 고정한 옷이 바뀌었어요. 코디를 다시 찾아 주세요.');return;}
    journal.checkpoint('참고 코디 재구성');setEditLookId(null);setSelectedIds(ids);openCanvas();
  }
  const lookup=session.search?.regionId===active?.id?session.search:undefined;
  const summary=referenceSummary(session.regions);
  const rows=session.look?.rows??[];
  const lookItems=session.look?.ids.flatMap(id=>garments.find(g=>g.id===id)??[])??[];
  const confirmed=session.regions.filter(r=>r.confirmed);
  const regionBox=(b:RegionBox)=>({left:b.x*100+'%',top:b.y*100+'%',width:b.width*100+'%',height:b.height*100+'%'});
  return <section className="reference-styling" aria-label="참고 사진 스타일링" aria-busy={!!busy}>
    <header><strong>참고 사진으로 코디하기</strong><small>{confirmed.length?confirmed.length+'개 의류 확인':'사진에서 비교할 옷을 골라 주세요.'}</small></header>
    {photo&&<div className={'reference-image'+(drawing?' is-drawing':'')} style={{aspectRatio:session.width+'/'+session.height,maxWidth:'min(100%, '+Math.min(680,session.width/session.height*390)+'px)'}}
      onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={()=>{down.current=undefined;setBox(undefined);}}>
      <img src={photo} alt="의류 영역을 선택할 참고 사진" draggable={false}/>
      {session.regions.map((r,i)=><button type="button" key={r.id} disabled={drawing||!!busy} className="reference-bound" data-active={active?.id===r.id}
        aria-label={(i+1)+'번 '+title(r)+' 선택'} aria-pressed={active?.id===r.id} onClick={()=>select(r.id)} style={regionBox(r.box)}><span>{i+1} {title(r)}</span></button>)}
      {drawing&&box&&<i className="reference-selection" style={regionBox(box)}/>}
      {drawing&&first&&!box&&<i className="reference-point" style={{left:first.x*100+'%',top:first.y*100+'%'}}/>}
    </div>}
    <div className="reference-actions">
      {blob&&session.regions.length<12&&<Button disabled={!!busy} aria-pressed={drawing} onClick={()=>{setDrawing(!drawing);setBox(undefined);setFirst(undefined);}}>{drawing?'영역 선택 취소':'사진에서 영역 추가'}</Button>}
      {confirmed.length>0&&<Button disabled={!!busy} onClick={()=>void rebuild()}>내 옷으로 재구성</Button>}
    </div>
    {drawing&&<div className="reference-instructions"><p>{first?'반대쪽 모서리를 눌러 주세요.':'옷의 두 모서리를 차례로 누르거나 드래그해 주세요.'}</p>
      <details><summary>숫자로 영역 지정</summary><div className="reference-form">{['왼쪽','위','오른쪽','아래'].map((label,i)=><label key={label}>{label} (%)<input type="number" min="0" max="100" value={coords[i]} onChange={e=>setCoords(prev=>prev.map((v,n)=>n===i?e.target.value:v))}/></label>)}</div>
      <Button disabled={!!busy||coords.some(v=>v.trim()==='')} onClick={()=>{const n=coords.map(v=>Number(v)/100),r=normalizedBox(n[0],n[1],n[2],n[3]);if(r)add(r);else setError('겹치지 않는 두 모서리를 입력해 주세요.');}}>지정한 영역 추가</Button></details></div>}
    {!!session.regions.length&&<div className="reference-tabs" aria-label="사진 속 의류">{session.regions.map((r,i)=><button type="button" key={r.id} aria-pressed={active?.id===r.id} disabled={!!busy} onClick={()=>select(r.id)}><i style={{background:r.color}}/>{i+1} {title(r)}</button>)}</div>}
    {active&&<fieldset disabled={!!busy} className="reference-region"><legend>{title(active)}</legend>
      <small>{active.origin==='pixel'?'사진의 분리된 색 영역':'직접 지정한 영역'} · 대표색 {fashionColor(active.color).name}{active.label?' · 기기 분류 제안 '+active.label:''}</small>
      <div className="reference-form">
        <label>의류 종류<Select aria-label="영역 의류 종류" value={active.category??''} onValueChange={v=>patchRegion({category:v as Category,confirmed:false})}><option value="">종류 선택</option>{CATEGORIES.map(c=><option key={c} value={c}>{categoryLabel(c)}</option>)}</Select></label>
        <label>보이는 옷 이름<input aria-label="영역 옷 이름" maxLength={65} placeholder="예: 크롭 재킷" value={active.name??''} onChange={e=>patchRegion({name:e.target.value})}/></label>
      </div>
      <details><summary>실루엣·레이어·스타일 단서</summary><div className="reference-form">{features.map(field=><label key={field.key}>{field.label}<Select aria-label={field.label} value={String(active[field.key]??'')} onValueChange={value=>patchRegion({[field.key]:value})}><option value="">확인 전</option>{field.options.map(o=><option key={o} value={o}>{categoryLabel(o)}</option>)}</Select></label>)}
        <label>확인한 소재 표기<input maxLength={60} value={active.material??''} onChange={e=>patchRegion({material:e.target.value})}/></label>
        <label>확인한 브랜드<input maxLength={60} value={active.brand??''} onChange={e=>patchRegion({brand:e.target.value})}/></label>
        <label>확인한 품번<input maxLength={60} value={active.sku??''} onChange={e=>patchRegion({sku:e.target.value})}/></label>
      </div>{blob&&<Button onClick={()=>void run('라벨 읽는 중',async signal=>{
        const text=await readLabel(await croppedReference(blob,active),signal);
        const code=labelQueries(text).find(v=>/^(?=.*[0-9])(?=.*[A-Za-z])[A-Za-z0-9._-]{4,40}$/.test(v));
        if(!code)throw Error('선택 영역에서 품번을 판독하지 못했어요.');
        signal.throwIfAborted();return {regions:session.regions.map(r=>r.id===active.id?{...r,sku:code,confirmed:false}:r),look:undefined,search:undefined,shopping:undefined};
      })}>영역에서 품번 읽기</Button>}</details>
      <div className="reference-actions">
        {!active.confirmed&&<Button disabled={!active.category} onClick={()=>patchRegion({confirmed:true})}>이 의류로 확인</Button>}
        {active.confirmed&&<small>종류 확인됨</small>}
        <Button onClick={()=>{const rest=session.regions.filter(r=>r.id!==active.id);change({...session,regions:rest,active:rest[0]?.id,look:undefined,search:undefined,shopping:undefined});}}>영역 제거</Button>
      </div>
      {active.confirmed&&<details className="reference-search"><summary>이 영역의 상품 찾기</summary>
        <label className="reference-check"><input type="checkbox" checked={sellerPhotos} onChange={e=>setSellerPhotos(e.target.checked)}/>판매처 사진도 선택 영역과 비교</label>
        <div className="reference-actions"><Button onClick={()=>void run('상품 찾는 중',async signal=>({search:await searchReferenceRegion(active,stylingGarments,sellerPhotos,signal)}))}>선택 영역으로 검색</Button>
          {blob&&<Button onClick={()=>void run('구매 후보 여는 중',async()=>({shopping:{attachment:await referenceShopping(session,active,blob)}}))}>이 옷 구매 판단·위시리스트</Button>}</div>
        <label>알고 있는 상품 링크<input type="url" value={retailLink} placeholder="https://" onChange={e=>setRetailLink(e.target.value)}/></label>
        {retailLink&&<Button onClick={()=>void run('판매처 확인 중',async signal=>({shopping:{attachment:await readShoppingLink(retailLink,signal)}}))}>링크의 상품 확인</Button>}
        {lookup&&<div className="reference-hits">{lookup.message&&<small>{lookup.message}</small>}{lookup.hits.map(hit=><article key={hit.url}><small>{kindLabel[hit.kind]}</small><strong>{hit.title}</strong><p>{hit.reason}</p>
          <a href={hit.url} target="_blank" rel="noreferrer">판매처 원문</a><Button onClick={()=>void run('상품 여는 중',async signal=>({shopping:hit.itemId?{itemId:hit.itemId}:{attachment:await readShoppingLink(hit.url,signal)}}))}>구매 판단·위시리스트</Button></article>)}</div>}
      </details>}
    </fieldset>}
    {!!summary.length&&<div className="reference-summary">{summary.map(s=><small key={s}>{s}</small>)}</div>}
    {session.look&&<section className="reference-result"><h4>내 옷으로 만든 코디</h4>
      {rows.map(row=>{const r=session.regions.find(x=>x.id===row.regionId),g=garments.find(x=>x.id===row.itemId);if(!r)return null;
        return <article key={r.id}>{g&&<GarmentPhoto item={g} cutout/>}<div><small>{title(r)}</small><strong>{g?.name??'대체할 보유 옷 없음'}</strong><p>{row.reasons.join(' · ')}</p>{row.differences.length>0&&<small>{row.differences.join(' ')}</small>}</div></article>;
      })}
      {session.look.message&&<p>{session.look.message}</p>}
      {!!lookItems.length&&lookItems.length===session.look.ids.length&&<><LookThumbnail items={lookItems}/><Button disabled={!!busy} onClick={direct}>직접 코디에서 열기</Button></>}
    </section>}
    {session.shopping&&<ShoppingReview subject={session.shopping} question={question??'이 옷을 사도 될까?'} change={shopping=>change({...session,shopping,regions:session.regions.map(r=>r.id===active?.id?{...r,shopping}:r)})} openCanvas={openCanvas}/>}
    {busy&&<p role="status">{busy}…</p>}{error&&<p role="alert">{error}</p>}
  </section>;
}
