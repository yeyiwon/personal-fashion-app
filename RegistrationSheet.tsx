import ProductCapture from './ProductCapture';
import type {Garment,GarmentDraft} from './domain';
const unidentifiedPhoto:Partial<GarmentDraft>={product:{match:'unidentified',method:'photo'}};
import {destinations} from './productEvidence';
import {Fragment,useId,useRef,useState} from 'react';
import {PiCamera,PiImages,PiPencilSimple,PiLink,PiReceipt} from 'react-icons/pi';
import {motion,useReducedMotion} from 'motion/react';
import {BottomSheet} from './ui/choices';
import {Button,Switch,interactionSpring} from './ui/controls';
import {GarmentForm} from './GarmentForm';
import {IMAGE_ACCEPT} from './images';
import {useStudio} from './studio';
import {agentPreview} from './agent/preview';
import Capture from './Capture';
import PurchaseIntake from './PurchaseIntake';
import './ui/registration.css';

const methods=[
  {key:'photo',name:'사진으로 옷 찾기',icon:PiCamera},{key:'camera',name:'사진 촬영',icon:PiCamera},{key:'album',name:'앨범에서 선택',icon:PiImages},
  {key:'link',name:'상품 링크',icon:PiLink},{key:'receipt',name:'구매 내역',icon:PiReceipt},
  {key:'manual',name:'직접 등록하기',icon:PiPencilSimple},
] as const;
type Method=typeof methods[number]['key']|'';
export default function RegistrationSheet({onClose,go,camera=false,initialMethod,destination}:{onClose:()=>void;go:(page:string)=>void;camera?:boolean;destination?:"owned"|"candidate";initialMethod?:'receipt'|'link'}){
  const {refresh,notify,mode,setMode,setSelectedIds,setEditLookId,selectedIds}=useStudio();
  const [method,setMethod]=useState<Method>(initialMethod??(camera?'camera':'')),[files,setFiles]=useState<File[]>([]);
  const backRef=useRef<(()=>boolean)|null>(null);
  const [stage,setStage]=useState(''),[visitedLink,setVisitedLink]=useState(initialMethod==='link');
  const [historyEntry,setHistoryEntry]=useState(initialMethod==='receipt');
  const [auto,setAuto]=useState(true),[saving,setSaving]=useState(false);
  const album=useRef<HTMLInputElement>(null),saved=useRef(0),reduced=useReducedMotion();
  const [position,setPosition]=useState(0),[manualPhoto,setManualPhoto]=useState(false),[manualUrl,setManualUrl]=useState<string>();
  const lastSaved=useRef<Garment|null>(null);
  function track(g:Garment){
    lastSaved.current=g;
    saved.current++;
    try{sessionStorage.setItem('bello.intake.arrival',g.id);}catch{/* optional motion */}
    notify(destinations[g.ownership??'owned']+'에 저장했어요 · '+g.name);
  }
  function advance(){if(position+1<files.length){setPosition(position+1);setManualPhoto(false);}else finish();}
  function review(items:File[]){if(items.length){setStage('');setPosition(0);setManualPhoto(false);setMethod('album');setFiles(items);}}
  function finish(){
    const item=lastSaved.current;
    const next=item?.ownership==='temporary'?'direct':(item?.ownership??destination)==='candidate'?'candidates':'closet';
    if(saved.current && agentPreview==='sample'){
      if(next==='direct'&&item)sessionStorage.setItem('bello.intake.try',item.id);
      location.assign('?agent-preview=first#/'+next);return;
    }
    if(saved.current){setMode('personal');void refresh();}
    if(item&&next==='direct'){setEditLookId(null);setSelectedIds([...new Set([...selectedIds,item.id])]);}
    onClose();if(item)go(next);
  }
  function choose(next:Method){
    setHistoryEntry(false);
    if(next==='album'){album.current?.click();return;}
    if(next==='link')setVisitedLink(true);
    setStage('');setMethod(next);
  }
  function back(){
    if(saving)return;
    if(method==='link'&&manualUrl!==undefined){setStage('');setManualUrl(undefined);return;}
    if(method==='album'&&manualPhoto){setStage('');setManualPhoto(false);return;}
    if((method==='link'||method==='album')&&backRef.current?.())return;
    setStage('');
    setMethod(method==='camera'||method==='album'?'photo':'');
  }
  const photoId=useId();
  const selecting=!method || method==='photo';
  const title=selecting?(destination==='candidate'?'위시리스트 추가':'새로운 옷'):methods.find(m=>m.key===method)?.name;
  return <BottomSheet registration editing dismissible={!saving} onBack={selecting?undefined:back} title={stage||title||'새로운 옷'} onClose={finish}>
    {selecting&&<div className="registration-choices" role="group" aria-label="등록 방법">
      {methods.filter(m=>['photo','link','receipt','manual'].includes(m.key)&&(destination!=='candidate'||m.key!=='receipt')).map(({key,name,icon:Glyph})=>
        <Fragment key={key}>
          <button type="button" data-method={key} aria-expanded={key==='photo'?method==='photo':undefined}
            aria-controls={key==='photo'?photoId:undefined} onClick={()=>choose(key==='photo' && method==='photo'?'':key)}>
            <Glyph aria-hidden="true"/><span>{name}</span>
          </button>
          {key==='photo'&&<div id={photoId} hidden={method!=='photo'} className="photo-sources">
            <Button onClick={()=>choose('camera')}><PiCamera/>사진 촬영</Button>
            <Button onClick={()=>choose('album')}><PiImages/>앨범에서 선택</Button>
            {files.length>0&&<Button onClick={()=>{setStage('');setMethod('album');}}>선택한 사진 계속</Button>}
            <details><summary>사진 옵션</summary><div className="intake-auto"><span>사진 자동 분석</span><Switch checked={auto} change={setAuto} label="AI 자동 분석"/></div></details>
          </div>}
        </Fragment>)}
    </div>}
    <input hidden type="file" accept={IMAGE_ACCEPT} multiple ref={album} aria-label="앨범 사진 파일" onChange={e=>{review(Array.from(e.target.files??[]));e.target.value='';}}/>
    <motion.div layout="position" transition={reduced?{duration:0}:interactionSpring} className="intake-review">
      {files.length>0&&auto&&<div key={position} hidden={method!=='album'}>
        {files.length>1&&<p>사진 {position+1} / {files.length}</p>}
        {manualPhoto&&<GarmentForm destination={destination} embedded initial={unidentifiedPhoto} files={[files[position]!]} autoAnalyze={auto} onSaved={track} onClose={advance} onSaving={setSaving}/>}
        <div hidden={manualPhoto}>
          <ProductCapture active={method==='album'&&!manualPhoto} backRef={backRef} onStage={setStage} destination={destination} readOnSelect photo={files[position]} auto={auto} onSaved={track} onClose={advance} onSaving={setSaving} onManual={()=>{setStage('등록 정보');setManualPhoto(true);}}/></div>
        {files.length>1&&<Button disabled={saving} onClick={advance}>이 사진 건너뛰기</Button>}
      </div>}
      {((method==='album'&&files.length>0&&!auto)||method==='manual')&&<GarmentForm destination={destination} onSaving={setSaving} key={files.map(f=>f.name+f.lastModified).join('|')||'manual'} embedded initial={method==='album'?unidentifiedPhoto:undefined} autoAnalyze={auto} manual={method==='manual'} files={method==='manual'?[]:files} onSaved={track} onClose={finish}/>}
      {visitedLink&&<div hidden={method!=='link'||manualUrl!==undefined}><ProductCapture active={method==='link'&&manualUrl===undefined} backRef={backRef} onStage={setStage} destination={destination} readOnSelect auto={auto} onSaved={track} onClose={finish} onSaving={setSaving} onManual={v=>{setStage('등록 정보');setManualUrl(v);}}/></div>}
      {method==='camera'&&<Capture onReview={review}/>}
      {((method==='link'&&manualUrl!==undefined)||method==='receipt')&&<PurchaseIntake destination={destination} receiptEntry={method==='receipt'&&!historyEntry} manualUrl={method==='link'?manualUrl:undefined} onSaving={setSaving} key={method} page={method==='link'?'purchase-link':'purchases'} go={page=>{if(page==='purchase-link')setMethod('link');else go(page);}} embedded autoAnalyze={auto}
        onComplete={()=>{saved.current++;finish();}}/>}
      {!method && mode==='sample' && <p className="intake-note">새로 등록한 옷은 개인 옷장에 저장해요.</p>}
    </motion.div>
  </BottomSheet>;
}
