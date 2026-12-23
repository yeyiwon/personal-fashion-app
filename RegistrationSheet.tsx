import MultiScan from './MultiScanEditor';
import ProductCapture from './ProductCapture';
import type {Garment,GarmentDraft} from './domain';
import {destinations} from './productEvidence';
import {useRef,useState} from 'react';
import {PiCamera,PiImages,PiLink} from 'react-icons/pi';
import {motion,useReducedMotion} from 'motion/react';
import {BottomSheet} from './ui/choices';
import {Button,SegmentedControl,interactionSpring} from './ui/controls';
import {GarmentForm} from './GarmentForm';
import {IMAGE_ACCEPT} from './images';
import {useStudio} from './studio';
import {agentPreview} from './agent/preview';
import Capture from './Capture';
import {fly} from './core/interaction/dom';
import './ui/registration.css';

// Keep the unfinished photo batch in memory only, scoped to the active wardrobe.
type PhotoDraft={files:File[];position:number;fields:Partial<GarmentDraft>;manual:boolean};
const drafts=new Map<string,PhotoDraft>();
const unidentifiedPhoto:Partial<GarmentDraft>={product:{match:'unidentified',method:'photo'}};
function showPhotoStart(node:HTMLDivElement|null){
  const content=node?.closest('.intake-content');
  if(content)content.scrollTop=0;
}
const methods=[
  {key:'photo',name:'사진으로 옷 찾기',icon:PiCamera},{key:'camera',name:'사진 촬영',icon:PiCamera},{key:'album',name:'앨범에서 선택',icon:PiImages},
  {key:'link',name:'상품 링크',icon:PiLink},
] as const;
type Method=typeof methods[number]['key']|'';
export default function RegistrationSheet({onClose,go,camera=false,initialMethod,destination}:{onClose:()=>void;go:(page:string)=>void;camera?:boolean;destination?:"owned"|"candidate";initialMethod?:'link'}){
  const {refresh,notify,mode,setMode,setSelectedIds,setEditLookId,selectedIds}=useStudio();
  const [scene,setScene]=useState<File|null>(null);
  const [original,setOriginal]=useState<File|null>(null);
  const group=useRef<HTMLInputElement>(null);
  const draftKey=mode+':'+(destination??'owned');
  const previous=drafts.get(draftKey);
  const [method,setMethod]=useState<Method>(initialMethod??(camera?'camera':previous?.files.length?'album':'')),[files,setFiles]=useState<File[]>(previous?.files??[]);
  const backRef=useRef<(()=>boolean)|null>(null);
  const [stage,setStage]=useState(!initialMethod&&!camera&&previous?.files.length&&previous.manual?'등록 정보':''),[visitedLink,setVisitedLink]=useState(initialMethod==='link');
  const auto=true;
  const [saving,setSaving]=useState(false);
  const [photoFields,setPhotoFields]=useState(previous?.fields??unidentifiedPhoto);
  const album=useRef<HTMLInputElement>(null),saved=useRef(0),reduced=useReducedMotion();
  const [batch,setBatch]=useState(0);
  const [position,setPosition]=useState(previous?.position??0),[manualPhoto,setManualPhoto]=useState(previous?.manual??true);
  // Looking the product up is optional; the photo form comes first.
  const [lookup,setLookup]=useState(previous?.manual===false);
  const lastSaved=useRef<Garment|null>(null);
  function track(g:Garment){
    lastSaved.current=g;
    saved.current++;
    // Ask the browser not to evict the wardrobe when space runs low. Refusal changes nothing.
    if(saved.current===1)void navigator.storage?.persist?.().catch(()=>{});
    if(mode==='personal')void refresh();
    try{sessionStorage.setItem('bello.intake.arrival',g.id);}catch{/* optional motion */}
    notify(destinations[g.ownership??'owned']+'에 저장했어요 · '+g.name);
  }
  function openPhoto(items:File[],index:number){
    setPosition(index);
    setPhotoFields(unidentifiedPhoto);
    setManualPhoto(true);
    setLookup(false);
    setStage('등록 정보');
  }
  function advance(){
    if(position+1<files.length)openPhoto(files,position+1);
    else finish();
  }
  function review(items:File[]){
    if(!items.length)return;
    setOriginal(null);
    setBatch(i=>i+1);
    openPhoto(items,0);
    setMethod('album');
    setFiles(items);
  }
  function finish(){
    drafts.delete(draftKey);
    const item=lastSaved.current;
    const next=item?.ownership==='temporary'?'direct':(item?.ownership??destination)==='candidate'?'candidates':'closet';
    if(saved.current && agentPreview==='sample'){
      if(next==='direct'&&item)sessionStorage.setItem('bello.intake.try',item.id);
      location.assign('?agent-preview=first#/'+next);return;
    }
    if(saved.current){setMode('personal');void refresh();}
    if(item&&next==='direct'){setEditLookId(null);setSelectedIds([...new Set([...selectedIds,item.id])]);}
    // The last piece travels into the wardrobe tab; the sheet can close under it.
    if(item&&next==='closet')fly(document.querySelector('.photo-lift[data-lifted] .lift-piece'),document.querySelector('.bottom-navigation button,.bottom-navigation a'),{ms:620});
    onClose();if(item)go(next);
  }
  function choose(next:Method){
    if(next==='album'){album.current?.click();return;}
    if(next==='link')setVisitedLink(true);
    setStage('');setMethod(next);
  }
  function back(){
    if(saving)return;
    if((method==='link'||method==='album'&&!manualPhoto)&&backRef.current?.())return;
    if(method==='album'&&!manualPhoto){setStage('등록 정보');setManualPhoto(true);return;}
    setStage('');
    setOriginal(null);
    setMethod(method==='camera'||method==='album'?'photo':'');
  }
  const atEntry=!stage&&(!method||method==='photo'||method==='link');
  const title=method==='album'&&!manualPhoto?'상품 정보 찾기':atEntry?(destination==='candidate'?'위시리스트 추가':'새로운 옷'):methods.find(m=>m.key===method)?.name;
  if(scene)return <BottomSheet registration editing dismissible onBack={()=>setScene(null)} title="여러 벌 찾기" onClose={onClose}>
    <MultiScan file={scene} onCancel={()=>setScene(null)} onDone={items=>{setScene(null);review(items)}}/>
  </BottomSheet>;
  return <BottomSheet registration editing dismissible={!saving} onBack={atEntry?undefined:back} title={stage||title||'새로운 옷'} onClose={()=>{if(files.length){drafts.set(draftKey,{files,position,fields:photoFields,manual:manualPhoto});}onClose();}}>
    {atEntry&&<SegmentedControl label="등록 방법" value={method||'photo'} change={key=>choose(key as Method)}
      options={[{value:'photo',label:'사진'},{value:'link',label:'상품 링크'}]}/>}
    {(!method||method==='photo')&&<div className="smart-photo-sources">
      <Button onClick={()=>choose('camera')}><PiCamera/>사진 촬영</Button>
      <Button onClick={()=>choose('album')}><PiImages/>앨범에서 선택</Button>
      <Button onClick={()=>group.current?.click()}><PiImages/>한 장에서 여러 벌 찾기</Button>
      <input hidden ref={group} type="file" accept={IMAGE_ACCEPT} aria-label="여러 벌 사진 선택" onChange={e=>{setScene(e.target.files?.[0]??null);e.target.value=''}}/>
      {files.length>0&&<Button onClick={()=>{setStage(manualPhoto?'등록 정보':'');setMethod('album');}}>선택한 사진 계속</Button>}
    </div>}
    <input hidden type="file" accept={IMAGE_ACCEPT} multiple ref={album} aria-label="앨범 사진 파일" onChange={e=>{review(Array.from(e.target.files??[]));e.target.value='';}}/>
    <motion.div layout="position" transition={reduced?{duration:0}:interactionSpring} className="intake-review">
      {files.length>0&&<div key={batch+':'+position} ref={showPhotoStart} hidden={method!=='album'}>
        {files.length>1&&<p>사진 {position+1} / {files.length}</p>}
        {manualPhoto&&<GarmentForm productFlow destination={destination} embedded initial={photoFields} files={[files[position]!]} autoAnalyze={auto} onSaved={track} onClose={advance} onSaving={setSaving}/>}
        {manualPhoto&&<Button disabled={saving} onClick={()=>{setLookup(true);setManualPhoto(false);setStage('상품 정보 찾기');}}>상품 정보 찾기</Button>}
        {lookup&&<div hidden={manualPhoto}>
          <ProductCapture active={method==='album'&&!manualPhoto} backRef={backRef} onStage={setStage} destination={destination} readOnSelect photo={files[position]} auto={auto} onSaved={track} onClose={advance} onSaving={setSaving} onManual={(_,fields)=>{setPhotoFields({...unidentifiedPhoto,...fields});setStage('등록 정보');setManualPhoto(true);}}/></div>}
        {files.length>1&&<Button disabled={saving} onClick={advance}>이 사진 건너뛰기</Button>}
      </div>}
      {visitedLink&&<div hidden={method!=='link'}><ProductCapture active={method==='link'} backRef={backRef} onStage={setStage} destination={destination} readOnSelect auto={auto} onSaved={track} onClose={finish} onSaving={setSaving}/></div>}
      {method==='camera'&&<Capture initialShot={original} onScan={file=>{setOriginal(file);setScene(file)}} onReview={review}/>}
      {!method && mode==='sample' && <p className="intake-note">새로 등록한 옷은 개인 옷장에 저장해요.</p>}
    </motion.div>
  </BottomSheet>;
}
