import {useRef,useState} from 'react';
import {Camera,Images,Link,ReceiptText,Pencil,ArrowLeft} from 'lucide-react';
import {BottomSheet} from '../../ui/choices';
import {GarmentForm} from '../../GarmentForm';
import ProductCapture from '../../ProductCapture';
import PurchaseIntake from '../../PurchaseIntake';
import {IMAGE_ACCEPT} from '../../images';
import type {Garment} from '../../domain';

type Method='choose'|'photo'|'link'|'receipt'|'manual';
const titles:Record<Method,string>={choose:'새로운 옷',photo:'사진으로 옷 찾기',link:'상품 링크',receipt:'구매 내역',manual:'직접 등록'};
export function Intake({close,saved}:{close:()=>void;saved:(item?:Garment)=>void}){
  const [method,setMethod]=useState<Method>('choose'),[photo,setPhoto]=useState<File>();
  const [fallback,setFallback]=useState<string|null>(null),[locked,setLocked]=useState(false);
  const album=useRef<HTMLInputElement>(null),camera=useRef<HTMLInputElement>(null);
  const back=()=>{setMethod('choose');setPhoto(undefined);setFallback(null);};
  return <BottomSheet title={titles[method]} editing onClose={close} dismissible={!locked}>
    <div className="sp-intake">
      {method!=='choose'&&<button type="button" disabled={locked} className="sp-back" onClick={back}><ArrowLeft size={15}/>등록 방법</button>}
      {method==='choose'&&<div className="method-grid">
        <button className="photo-method" onClick={()=>setMethod('photo')}><Camera/><span><strong>사진으로 옷 찾기</strong><small>옷이나 라벨에서 상품 단서를 찾아요.</small></span></button>
        <button onClick={()=>setMethod('link')}><Link/><span>상품 링크</span></button>
        <button onClick={()=>setMethod('receipt')}><ReceiptText/><span>구매 내역</span></button>
        <button className="manual-method" onClick={()=>setMethod('manual')}><Pencil size={16}/>직접 등록</button>
      </div>}
      {method==='photo'&&!photo&&<div className="method-grid"><button onClick={()=>camera.current?.click()}><Camera/>사진 촬영</button><button onClick={()=>album.current?.click()}><Images/>앨범에서 선택</button>
        {[camera,album].map((r,i)=><input key={i} type="file" accept={IMAGE_ACCEPT} capture={i===0?'environment':undefined} hidden ref={r} aria-label={i===0?'카메라 파일':'앨범 파일'} onChange={e=>setPhoto(e.target.files?.[0])}/>)}</div>}
      {((method==='photo'&&photo)||(method==='link'))&&fallback===null&&<ProductCapture photo={photo} auto readOnSelect onManual={setFallback} onSaving={setLocked} onSaved={saved} onClose={close}/>}
      {(method==='manual'||(method==='photo'&&fallback!==null))&&<GarmentForm embedded autoAnalyze={false} files={photo?[photo]:[]} manual={!photo} initial={photo?{product:{match:'unidentified',method:'photo'}}:undefined} onSaved={saved} onClose={close} onSaving={setLocked}/>}
      {(method==='receipt'||(method==='link'&&fallback!==null))&&<PurchaseIntake embedded receiptEntry page={method==='receipt'?'purchases':'purchase-link'} manualUrl={fallback??undefined} go={()=>setMethod('link')} onSaving={setLocked} onComplete={()=>{saved();close();}}/>}
    </div>
  </BottomSheet>;
}
