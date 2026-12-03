import ProductCapture from './ProductCapture';
import type {Garment,GarmentDraft} from './domain';
const unidentifiedPhoto:Partial<GarmentDraft>={product:{match:'unidentified',method:'photo'}};
import {destinations} from './productEvidence';
import {useRef,useState} from 'react';
import {PiArrowLeft,PiCamera,PiImages,PiPencilSimple,PiLink,PiReceipt} from 'react-icons/pi';
import {motion,useReducedMotion} from 'motion/react';
import {BottomSheet} from './ui/choices';
import {Button,Switch,interactionSpring} from './ui/controls';
import {GarmentForm} from './GarmentForm';
import {IMAGE_ACCEPT} from './images';
import {useStudio} from './studio';
import {agentPreview} from './agent/preview';
import {message} from './presentation';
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
  const {refresh,notify,mode,setMode}=useStudio();
  const [method,setMethod]=useState<Method>(initialMethod??(camera?'camera':'')),[files,setFiles]=useState<File[]>([]);
  const [historyEntry,setHistoryEntry]=useState(initialMethod==='receipt');
  const [auto,setAuto]=useState(true),[saving,setSaving]=useState(false);
  const album=useRef<HTMLInputElement>(null),saved=useRef(0),reduced=useReducedMotion();
  const [position,setPosition]=useState(0),[manualPhoto,setManualPhoto]=useState(false),[manualUrl,setManualUrl]=useState<string>();
  function track(g:Garment){
    saved.current++;
    try{sessionStorage.setItem('bello.intake.arrival',g.id);}catch{/* optional motion */}
    notify(destinations[g.ownership??'owned']+'에 저장했어요 · '+g.name);
  }
  function advance(){if(position+1<files.length){setPosition(position+1);setManualPhoto(false);}else finish();}
  function review(items:File[]){if(items.length){setPosition(0);setManualPhoto(false);setMethod('album');setFiles(items);}}
  function finish(){
    if(saved.current && agentPreview==='sample'){location.assign('?agent-preview=first#/'+(destination==='candidate'?'candidates':'closet'));return;}
    if(saved.current){setMode('personal');void refresh();}
    onClose();
  }
  function choose(next:Method){
    setHistoryEntry(false);
    if(next==='album'){album.current?.click();return;}
    setFiles([]);setPosition(0);setManualPhoto(false);setManualUrl(undefined);setMethod(next);
  }
  async function example(){
    try{
      const response=await fetch('/media/capsule/dress.webp');
      if(!response.ok)throw Error('예시 사진을 열 수 없어요.');
      review([new File([await response.blob()],'와인 슬립 원피스.webp',{type:'image/webp'})]);
    }catch(err){notify(message(err));}
  }
  const title=methods.find(m=>m.key===method)?.name??(destination==='candidate'?'위시리스트 추가':'새로운 옷');
  return <BottomSheet editing dismissible={!saving} title={title} onClose={finish}>
    {method&&<button type="button" className="capture-back" disabled={saving} onClick={()=>choose('')}><PiArrowLeft/>등록 방법</button>}
    {!method&&<div className="registration-choices" role="group" aria-label="등록 방법">
      {methods.filter(m=>['photo','link','receipt','manual'].includes(m.key)&&(destination!=='candidate'||m.key!=='receipt')).map(({key,name,icon:Glyph})=>
        <button key={key} type="button" data-method={key} onClick={()=>choose(key)}><Glyph aria-hidden="true"/><span>{name}</span></button>)}
    </div>}
    {method==='photo'&&<div className="photo-sources">
      <Button onClick={()=>choose('camera')}><PiCamera/>사진 촬영</Button><Button onClick={()=>choose('album')}><PiImages/>앨범에서 선택</Button>
      <div className="intake-auto"><span>사진 분석</span><Switch checked={auto} change={setAuto} label="AI 자동 분석"/></div>
    </div>}
    <input hidden type="file" accept={IMAGE_ACCEPT} multiple ref={album} aria-label="앨범 사진 파일" onChange={e=>{review(Array.from(e.target.files??[]));e.target.value='';}}/>
    <motion.div layout="position" transition={reduced?{duration:0}:interactionSpring} className="intake-review">
      {files.length>0&&auto?<div key={position}>
        {files.length>1&&<p>사진 {position+1} / {files.length}</p>}
        {manualPhoto?<GarmentForm destination={destination} embedded initial={unidentifiedPhoto} files={[files[position]!]} autoAnalyze={auto} onSaved={track} onClose={advance} onSaving={setSaving}/>:
          <ProductCapture destination={destination} readOnSelect photo={files[position]} auto={auto} onSaved={track} onClose={advance} onSaving={setSaving} onManual={()=>setManualPhoto(true)}/>}
        {files.length>1&&<Button disabled={saving} onClick={advance}>이 사진 건너뛰기</Button>}
      </div>:files.length>0||method==='manual'?<GarmentForm destination={destination} onSaving={setSaving} key={files.map(f=>f.name+f.lastModified).join('|')||'manual'} embedded initial={files.length?unidentifiedPhoto:undefined} autoAnalyze={auto} manual={method==='manual'} files={files} onSaved={track} onClose={finish}/>:
      method==='link'&&manualUrl===undefined?<ProductCapture destination={destination} readOnSelect auto={auto} onSaved={track} onClose={finish} onSaving={setSaving} onManual={setManualUrl}/>:
      method==='camera'?<Capture go={()=>setMethod('')} onReview={review}/>:
      method==='link'||method==='receipt'?<PurchaseIntake destination={destination} receiptEntry={method==='receipt'&&!historyEntry} manualUrl={method==='link'?manualUrl:undefined} onSaving={setSaving} key={method} page={method==='link'?'purchase-link':'purchases'} go={page=>{if(page==='purchase-link')setMethod('link');else go(page);}} embedded autoAnalyze={auto}
        onComplete={()=>{saved.current++;finish();}}/>:
      <>{!method && mode==='sample' && <p className="intake-note">새로 등록한 옷은 개인 옷장에 저장해요.</p>}
        {method==='photo' && agentPreview==='first' && <Button type="button" onClick={()=>void example()}>예시 원피스로 등록 연습</Button>}
</>}
    </motion.div>
  </BottomSheet>;
}
