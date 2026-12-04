import {useEffect,useRef,useState} from 'react';
import {GarmentForm} from './GarmentForm';
import ProductCapture from './ProductCapture';
import {categoryFromText} from './localVision';
import {portableSha256} from './images';
import {receiptItems} from './purchaseReview';
import {readLabel} from './readLabel';
import {Button} from './ui/controls';
import {PhotoPicker} from './ui/PhotoPicker';
import {Spinner} from './ui/Spinner';
import type {Garment,GarmentDraft} from './domain';

export type OrderItem=ReturnType<typeof receiptItems>[number]&{key:string};
type Props={destination?:'owned'|'candidate';active:boolean;onSaved:(item:Garment)=>void;onClose:()=>void;onSaving:(busy:boolean)=>void;onManual:()=>void;backRef:{current:(()=>boolean)|null};onStage:(stage:string)=>void};
export default function OrderCapture({destination,active,onSaved,onClose,onSaving,onManual,backRef,onStage}:Props){
  const [source,setSource]=useState<File>(),[rows,setRows]=useState<OrderItem[]>([]),[selected,setSelected]=useState<OrderItem>();
  const [manual,setManual]=useState<Partial<GarmentDraft>>(),[reading,setReading]=useState(false),[error,setError]=useState('');
  const [registered,setRegistered]=useState<string[]>([]);
  const request=useRef<AbortController|null>(null),innerBack=useRef<(()=>boolean)|null>(null),didSave=useRef(false);
  useEffect(()=>()=>request.current?.abort(),[]);
  useEffect(()=>{
    if(!active)return;
    if(!selected)onStage('');
    backRef.current=()=>{
      if(manual){setManual(undefined);return true;}
      if(innerBack.current?.())return true;
      if(selected){setSelected(undefined);return true;}
      return false;
    };
    return ()=>{backRef.current=null;};
  },[selected,manual,backRef,active,onStage]);
  async function read(file:File){
    request.current?.abort();const run=new AbortController();request.current=run;
    setSource(file);setRows([]);setRegistered([]);setSelected(undefined);setError('');setReading(true);
    try{
      if(file.size>16*1024*1024)throw Error('16MB 이하의 주문서를 선택해 주세요.');
      const [text,hash]=await Promise.all([readLabel(file,run.signal),file.arrayBuffer().then(portableSha256)]);
      run.signal.throwIfAborted();
      const items=receiptItems(text,name=>!!categoryFromText(name)).map((row,i)=>({...row,key:hash+':item:'+i}));
      setRows(items);
      if(!items.length)setError('확인할 수 있는 상품명이 없어요. 상품명이 보이는 캡처를 선택하거나 직접 입력해 주세요.');
    }catch(e){if(!run.signal.aborted)setError(e instanceof Error && e.message.includes('16MB')?e.message:'주문서의 글자를 읽지 못했어요. 다시 시도하거나 직접 입력해 주세요.');}
    finally{if(!run.signal.aborted)setReading(false);}
  }
  function saved(item:Garment){didSave.current=true;onSaved(item);}
  function done(){
    if(selected&&didSave.current){
      didSave.current=false;const next=[...registered,selected.key];setRegistered(next);
      if(next.length===rows.length){onClose();return;}
    }
    setSelected(undefined);setManual(undefined);
  }
  if(selected){
    if(manual)return <GarmentForm embedded productFlow manual autoAnalyze files={[]} initial={manual} destination={destination} onSaved={saved} onClose={done} onSaving={onSaving}/>;
    return <ProductCapture key={selected.key} active={active} auto order={selected} destination={destination} onSaved={saved} onClose={done} onStage={onStage} backRef={innerBack} onSaving={onSaving}
      onManual={()=>{setManual({name:selected.name,category:categoryFromText(selected.name)??undefined,price:selected.price,purchase:{shop:selected.shop,url:'',purchasedAt:'',sourceKey:selected.key}});onStage('주문 상품 확인');}}/>;
  }
  return <div className="order-capture">
    <PhotoPicker label={source?'다른 주문서 선택':'구매 내역 캡처 선택'} choose={files=>void read(files[0])}/>
    {reading&&<p role="status"><Spinner/> 주문서에서 상품을 읽고 있어요</p>}
    {error&&<p role="alert">{error} {source&&<Button onClick={()=>void read(source)}>다시 읽기</Button>}</p>}
    {rows.length>0&&<ul aria-label="주문서에서 읽은 상품">{rows.map(row=><li key={row.key}><button disabled={registered.includes(row.key)} onClick={()=>setSelected(row)}>
      <strong>{row.name}</strong><small>{[row.shop,row.price!==null?row.price.toLocaleString('ko-KR')+'원':'',registered.includes(row.key)?'저장됨':'상품 확인'].filter(Boolean).join(' · ')}</small>
    </button></li>)}</ul>}
    <Button onClick={onManual}>구매 정보 직접 입력</Button>
  </div>;
}
