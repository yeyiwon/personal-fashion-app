import {useRef,useState} from 'react';
import {PiCamera,PiImages,PiPencilSimple,PiLink,PiReceipt} from 'react-icons/pi';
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
  {key:'camera',name:'사진 촬영',icon:PiCamera},{key:'album',name:'앨범에서 선택',icon:PiImages},
  {key:'manual',name:'직접 입력',icon:PiPencilSimple},{key:'link',name:'상품 링크',icon:PiLink},
  {key:'receipt',name:'구매 내역',icon:PiReceipt},
] as const;
type Method=typeof methods[number]['key']|'';
export default function RegistrationSheet({onClose,go,camera=false,initialMethod}:{onClose:()=>void;go:(page:string)=>void;camera?:boolean;initialMethod?:'receipt'|'link'}){
  const {refresh,notify,mode,setMode}=useStudio();
  const [method,setMethod]=useState<Method>(initialMethod??(camera?'camera':'')),[files,setFiles]=useState<File[]>([]);
  const [auto,setAuto]=useState(true),[saving,setSaving]=useState(false);
  const album=useRef<HTMLInputElement>(null),saved=useRef(0),reduced=useReducedMotion();
  function review(items:File[]){if(items.length){setMethod('album');setFiles(items);}}
  function finish(){
    if(saved.current && agentPreview==='sample'){location.assign('?agent-preview=first#/closet');return;}
    if(saved.current){setMode('personal');void refresh();}
    onClose();
  }
  function choose(next:Method){
    if(next==='album'){album.current?.click();return;}
    setFiles([]);setMethod(next);
  }
  async function example(){
    try{
      const response=await fetch('/media/capsule/dress.webp');
      if(!response.ok)throw Error('예시 사진을 열 수 없어요.');
      review([new File([await response.blob()],'와인 슬립 원피스.webp',{type:'image/webp'})]);
    }catch(err){notify(message(err));}
  }
  return <BottomSheet editing dismissible={!saving} title="옷 추가하기" onClose={finish}>
    <div className="intake-auto"><span>AI 자동 분석</span><Switch checked={auto} change={setAuto} label="AI 자동 분석"/></div>
    <div className="intake-methods" role="group" aria-label="등록 방법">
      {methods.filter(m=>m.key!=='manual'&&m.key!=='link').map(({key,name,icon:Icon})=><Button type="button" variant="custom" key={key} aria-pressed={method===key} disabled={saving} onClick={()=>choose(key)}><Icon aria-hidden="true"/><span>{name}</span></Button>)}
    </div>
    <div className="intake-secondary">{methods.filter(m=>m.key==='manual'||m.key==='link').map(({key,name,icon:Icon})=><button key={key} type="button" disabled={saving} aria-pressed={method===key} onClick={()=>choose(key)}><Icon aria-hidden="true"/>{name}</button>)}</div>
    <input hidden type="file" accept={IMAGE_ACCEPT} multiple ref={album} aria-label="앨범 사진 파일" onChange={e=>{review(Array.from(e.target.files??[]));e.target.value='';}}/>
    <motion.div layout="position" transition={reduced?{duration:0}:interactionSpring} className="intake-review">
      {files.length>0 || method==='manual'?<GarmentForm onSaving={setSaving} key={files.length?files.map(f=>f.name+f.lastModified).join('|'):'manual'} embedded autoAnalyze={auto} manual={method==='manual'} files={files}
        onSaved={g=>{saved.current++;
          try { sessionStorage.setItem('bello.intake.arrival',g.id); } catch { /* Storage is optional for the entry animation. */ }
          notify('옷장에 추가했어요 · '+g.name);}} onClose={finish}/>:
      method==='camera'?<Capture go={()=>setMethod('')} onReview={review}/>:
      method==='link'||method==='receipt'?<PurchaseIntake onSaving={setSaving} key={method} page={method==='link'?'purchase-link':'purchases'} go={page=>{if(page==='purchase-link')setMethod('link');else go(page);}} embedded autoAnalyze={auto}
        onComplete={()=>{saved.current++;finish();}}/>:
      <>{mode==='sample' && <p className="intake-note">새로 등록한 옷은 개인 옷장에 저장해요.</p>}
        {agentPreview==='first' && <Button type="button" onClick={()=>void example()}>예시 원피스로 등록 연습</Button>}
</>}
    </motion.div>
  </BottomSheet>;
}
