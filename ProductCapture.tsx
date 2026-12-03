import {useEffect,useRef,useState} from 'react';
import {Select} from './ui/choices';
import {Button,TextField} from './ui/controls';
import {Spinner} from './ui/Spinner';
import {GarmentForm} from './GarmentForm';
import {IMAGE_ACCEPT,prepareImage} from './images';
import {fashionColor,swatches} from './fashionColors';
import {catalogSwatch,labelQueries,matchingOption,orderCandidates} from './captureSearch';
import {categoryFromText} from './localVision';
import {localCategory} from './photoTools';
import {message,usePhoto} from './presentation';
import {CATEGORIES,type Category,type Garment,type GarmentDraft} from './domain';
import type {ProductEvidence} from './productEvidence';

interface Option {id:string;label:string;sku:string;image:string;price:number|null;currency:string;color:string}
interface Product {url:string;title:string;vendor:string;brand?:string;type:string;material:string;description:string;images:{url:string;alt:string}[];options:Option[]}
interface Hit {url:string;title:string;shop:string;image:string;type?:string}
const endpoint=(url:string,index?:number)=>'/api/product?'+new URLSearchParams({url,...(index==null?{}:{image:String(index)})});
const categoryWords:Record<string,string>={'상의':'shirt','하의':'pants','아우터':'jacket','원피스':'dress','신발':'shoes','가방':'bag'};
interface Props {destination?:import("./productEvidence").Ownership;readOnSelect?:boolean;photo?:File;auto:boolean;onManual:(url:string)=>void;onSaved:(item:Garment)=>void;onClose:()=>void;onSaving?:(v:boolean)=>void}
export default function ProductCapture({photo,destination,readOnSelect=false,auto,onManual,onSaved,onClose,onSaving}:Props){
  const [url,setUrl]=useState(''),[q,setQ]=useState(''),[hits,setHits]=useState<Hit[]>([]);
  const [kind,setKind]=useState<Category|''>('');
  const orderedHits=orderCandidates(hits,categoryFromText,kind);
  const [product,setProduct]=useState<Product|null>(null),[choice,setChoice]=useState(''),[index,setIndex]=useState(0);
  const [related,setRelated]=useState(false);
  const [compared,setCompared]=useState<{url:string;index:number;capture:string;candidate:string}|null>(null);
  const [useRemote,setUseRemote]=useState(false),[reference,setReference]=useState(false),[personal,setPersonal]=useState<File>();
  const [status,setStatus]=useState(''),[busy,setBusy]=useState(''),[lines,setLines]=useState('');
  const [selection,setSelection]=useState<{draft:Partial<GarmentDraft>;file?:File;capture?:File}|null>(null);
  const run=useRef<AbortController|null>(null),label=useRef<HTMLInputElement>(null);
  const ownPhoto=usePhoto(photo??null);
  const clues=labelQueries(lines);
  function changeQuery(value:string){
    run.current?.abort();setQ(value);setHits([]);setProduct(null);setStatus('');
  }
  useEffect(()=>()=>run.current?.abort(),[]);
  async function task(kind:string,action:(signal:AbortSignal)=>Promise<void>){
    run.current?.abort();
    const controller=new AbortController();run.current=controller;setBusy(kind);setStatus('');
    try{await action(controller.signal);}
    catch(e){if(!controller.signal.aborted)setStatus(message(e));}
    finally{if(run.current===controller){run.current=null;setBusy('');}}
  }
  function lookup(value:string){
    setProduct(null);setReference(false);setRelated(false);setUseRemote(false);setIndex(0);setChoice('');setUrl(value);
    void task('상품 정보를 읽는 중',async signal=>{
      const r=await fetch(endpoint(value),{signal});const data=await r.json();signal.throwIfAborted();
      if(!r.ok){
        if(!photo && r.status===422 && /^https?:\/\//i.test(value)){onManual(value);return;}
        throw Error(data.error??'상품을 읽지 못했어요.');
      }
      const p:Product=data;setProduct(p);
      const v=matchingOption(p.options,value,q);
      if(v){setChoice(v.id);const pos=p.images.findIndex(i=>i.url===v.image);if(pos>=0)setIndex(pos);}
    });
  }
  function search(){
    setProduct(null);setHits([]);
    void task('상품 후보를 찾는 중',async signal=>{
      const r=await fetch('/api/product?'+new URLSearchParams({q:q.trim()}),{signal});const data=await r.json();signal.throwIfAborted();
      if(!r.ok)throw Error(data.error);
      setHits(data.items);
      setStatus(data.items.length?(data.partial?'응답한 판매처의 검색 후보예요.':'이름·품번 검색 결과예요. 디자인과 색상을 확인해 주세요.'):'연결된 판매처에서 후보를 찾지 못했어요. 다른 품번이나 직접 링크를 사용하세요.');
    });
  }
  function readPhoto(file:File){
    void task('사진에서 검색 단서를 읽는 중',async signal=>{
      const prepared=await prepareImage(file);signal.throwIfAborted();
      const {readLabel}=await import('./readLabel');
      const text=await readLabel(Math.max(prepared.width,prepared.height)>2000?prepared.preview:prepared.original,signal).catch(()=>'');signal.throwIfAborted();
      setHits([]);setProduct(null);
      setLines(text.slice(0,650));
      const [words]=labelQueries(text);
      if(words){setQ(words);setStatus('읽은 글자를 확인하고 검색해 주세요.');}
      else {
        const cat=await localCategory(prepared.original,signal).catch(()=>null);signal.throwIfAborted();
        const term=cat && categoryWords[cat];
        setQ(term??'');setKind(cat??'');
        setStatus(term?'사진에서 추정한 분류예요. 브랜드나 품번을 더하면 후보를 좁힐 수 있어요.':'읽을 수 있는 글자가 없어요. 라벨을 더 가까이 찍거나 직접 입력해 주세요.');
      }
    });
  }
  useEffect(()=>{
    if(readOnSelect && auto && photo)readPhoto(photo);
  },[readOnSelect,auto,photo]);
  function compareColor(){
    if(!photo||!product?.images[index])return;
    void task('두 사진의 대표색을 읽는 중',async signal=>{
      const response=await fetch(endpoint(product.url,index),{signal});
      if(!response.ok)throw Error('이 상품 사진의 색상을 읽지 못했어요.');
      const candidate=await response.blob();
      const [own,other]=await Promise.all([prepareImage(photo),prepareImage(candidate)]);
      signal.throwIfAborted();
      setCompared({url:product.url,index,capture:fashionColor(own.color).name,candidate:fashionColor(other.color).name});
    });
  }
  const variant=product?.options.find(o=>o.id===choice);
  function confirm(){
    if(!product)return;
    void task('등록할 사진을 준비하는 중',async signal=>{
      let file=personal??photo;
      const productImage=useRemote?product.images[index]:undefined;
      if(productImage){
        const r=await fetch(endpoint(product.url,index),{signal});if(!r.ok)throw Error('상품 이미지를 가져오지 못했어요. 내 사진을 선택해 주세요.');
        file=new File([await r.blob()],'상품 이미지',{type:r.headers.get('content-type')??''});
      }
      signal.throwIfAborted();
      const evidence:ProductEvidence={method:photo?'photo':'link',match:reference?'reference':'confirmed',url:product.url,
        ...(productImage?{imageUrl:productImage.url}:{}),
        ...(!reference?{title:product.title,variant:variant?.label,sku:variant?.sku,colorName:variant?.color,
          listedPrice:variant?.price??undefined,currency:variant?.currency}:{}),
      };
      const category=reference?undefined:categoryFromText(product.type+' '+product.title);
      const statedColor=reference?'':variant?.color?.trim()??'';
      const name=reference?undefined:catalogSwatch(statedColor,product.options.length<=1?product.title:'',swatches.map(s=>s.name));
      const color=/^#[0-9a-f]{6}$/i.test(statedColor)?statedColor:swatches.find(s=>s.name===name)?.hex;
      setSelection({draft:{color,name:reference?'':product.title.slice(0,80),product:evidence,category,
        ...(reference?{}:{brand:product.brand,material:product.material?.slice(0,80)})},file,capture:photo&&file!==photo?photo:undefined});
    });
  }
  if(selection)return <GarmentForm destination={destination} embedded files={selection.file?[selection.file]:[]} originalCapture={selection.capture} onChooseImage={()=>setSelection(null)}
    initial={selection.draft} manual={!selection.file} autoAnalyze={auto} onSaved={onSaved} onClose={onClose} onSaving={onSaving}/>;
  return <section className="adaptive-form product-capture" aria-label="상품 찾기">
    {photo&&<>
      {ownPhoto&&<img className="capture-original" alt="상품 검색 참고 사진" src={ownPhoto}/>}
      <label>브랜드·품번 또는 의류 특징<TextField value={q} maxLength={70} onChange={e=>changeQuery(e.target.value)} placeholder="라벨의 품번 또는 영문 상품명"/></label>
      <div className="capture-actions"><Button disabled={!!busy} onClick={()=>readPhoto(photo)}>사진에서 단서 읽기</Button>
      <Button disabled={!!busy} onClick={()=>label.current?.click()}>라벨 추가 촬영</Button></div>
      <input ref={label} hidden accept={IMAGE_ACCEPT} type="file" capture="environment" aria-label="라벨 사진" onChange={e=>{const f=e.target.files?.[0];if(f)readPhoto(f);e.target.value='';}}/>
      {clues.length>1&&<div className="capture-clues" role="group" aria-label="사진에서 읽은 검색어">{clues.map(clue=><Button key={clue} aria-pressed={q===clue} onClick={()=>changeQuery(clue)}>{clue}</Button>)}</div>}
      {lines&&<details><summary>사진에서 읽은 글자</summary><p>{lines}</p></details>}
      <Button disabled={!!busy||q.trim().length<2} onClick={search}>연결 판매처에서 상품 찾기</Button>
      {q.trim().length>=2&&<a href={'https://search.shopping.naver.com/search/all?query='+encodeURIComponent(q.trim())} target="_blank" rel="noreferrer">네이버 쇼핑에서 검색</a>}
      {!product&&hits.length>1&&<label>후보 정렬<Select aria-label="후보 정렬" value={kind} onValueChange={v=>setKind(v as Category|'')}><option value="">의류 먼저</option>{CATEGORIES.map(c=><option key={c} value={c}>{c} 먼저</option>)}</Select></label>}
      {!product&&!!hits.length&&<ul className="product-hits">{orderedHits.map(h=><li key={h.url}><button onClick={()=>lookup(h.url)}>{h.image&&<img decoding="async" loading="lazy" src={h.image} alt="" referrerPolicy="no-referrer"/>}<span>{h.title}<small>{h.shop}</small></span></button></li>)}</ul>}
    </>}
    <form className="adaptive-form" onSubmit={e=>{e.preventDefault();lookup(url.trim());}}>
      <label>상품 링크<TextField required type="url" maxLength={2048} value={url} onChange={e=>{run.current?.abort();setProduct(null);setStatus('');setUrl(e.target.value);}} placeholder="https://"/></label>
      <Button type="submit" disabled={!!busy||!url.trim()}>상품 정보 확인</Button>
    </form>
    {busy&&<p role="status"><Spinner/> {busy}</p>}{status&&<p role="status">{status}</p>}
    {product&&<>
      {hits.length>0&&<Button onClick={()=>{run.current?.abort();setProduct(null);setStatus('');setUrl('');}}>검색 후보 다시 보기</Button>}
      <h3>{product.title}</h3><a href={product.url} rel="noreferrer" target="_blank">{new URL(product.url).hostname} · 원본 상품 보기</a>
      {product.vendor&&<small>판매처 표기 · {product.vendor}</small>}
      {product.description&&<details><summary>상품 설명</summary><p>{product.description}</p></details>}
      {product.options.length>0&&<label>판매 옵션<Select aria-label="판매 옵션" value={choice} onValueChange={id=>{setChoice(id);const v=product.options.find(o=>o.id===id);const n=product.images.findIndex(i=>i.url===v?.image);if(n>=0)setIndex(n);}}><option value="">미확인</option>{product.options.map(v=><option key={v.id} value={v.id}>{v.label}</option>)}</Select></label>}
      {variant&&<small>{[variant.sku&&'품번 '+variant.sku,variant.color,variant.price!=null&&variant.currency&&'판매가 '+variant.price+' '+variant.currency].filter(Boolean).join(' · ')}</small>}
      {!!product.images.length&&<div className="capture-images" role="group" aria-label="상품 이미지 선택">{product.images.map((im,i)=><button aria-label={'상품 사진 '+(i+1)} key={im.url} aria-pressed={index===i} onClick={()=>setIndex(i)}><img src={im.url} referrerPolicy="no-referrer" loading="lazy" alt={im.alt}/></button>)}</div>}
      {photo&&product.images[index]&&<><Button disabled={!!busy} onClick={compareColor}>촬영 사진과 색상 비교</Button>
        {compared?.url===product.url&&compared.index===index&&<small>사진에서 읽은 대표색 · 촬영 {compared.capture} / 상품 {compared.candidate}</small>}</>}
      <label>상품과의 관계<Select aria-label="상품과의 관계" value={related?(reference?'reference':'confirmed'):''} onValueChange={v=>{setReference(v==='reference');setRelated(true);}}><option value="" disabled>일치 여부 선택</option><option value="confirmed">같은 상품으로 확인</option><option value="reference">유사 상품 · 이미지 참고만</option></Select></label>
      {!!product.images.length&&<label className="image-permission"><input type="checkbox" checked={useRemote} onChange={e=>setUseRemote(e.target.checked)}/>사용 권한이 있는 상품 이미지를 내 기기에 저장</label>}
      {!useRemote&&<label>내 대표 사진 {photo?'변경':'선택'}<input type="file" accept={IMAGE_ACCEPT} onChange={e=>setPersonal(e.target.files?.[0])}/></label>}
      <Button variant="primary" disabled={!!busy||!related} onClick={confirm}>확인하고 등록 정보 편집</Button>
    </>}
    <Button onClick={()=>{run.current?.abort();onManual(url);}}>{photo?'촬영 사진으로 직접 등록':'상품 정보 직접 입력'}</Button>
  </section>;
}
