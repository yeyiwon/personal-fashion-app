import type {OrderItem} from './OrderCapture';
import {PhotoPicker} from './ui/PhotoPicker';
import {useEffect,useRef,useState} from 'react';
import {LinkInput,sharedURL} from './ui/LinkInput';
import {catalogViews,sameCatalogTone,cropCatalogView,inspectCatalogText,type CatalogView} from './catalogViews';
import {licensedProduct} from './licensedProduct';
import {Select} from './ui/choices';
import {Button,TextField} from './ui/controls';
import {Spinner} from './ui/Spinner';
import {GarmentForm} from './GarmentForm';
import {IMAGE_ACCEPT,prepareImage,readImageHeader} from './images';
import {fashionColor,swatches} from './fashionColors';
import {catalogSwatch,labelQueries,matchingOption,evidenceRank,garmentTypes,garmentType,brandCorrection} from './captureSearch';
import {categoryFromText} from './localVision';
import {photoClassification,separatePhoto} from './photoTools';
import {describePhoto,visualDistance} from './visualProduct';
import {getImage} from './storage';
import {useStudio} from './studio';
import {message,usePhoto} from './presentation';
import {CATEGORIES,type Category,type Garment,type GarmentDraft} from './domain';
import {productFitFields,type SizeChart} from './fitEvidence';
import type {ProductEvidence} from './productEvidence';

interface Option {size?:string;id:string;label:string;sku:string;image:string;price:number|null;currency:string;color:string}
interface Product {sizeChart?:SizeChart;url:string;title:string;vendor:string;brand?:string;type:string;material:string;description:string;images:{url:string;alt:string}[];options:Option[]}
interface Hit {url:string;title:string;shop:string;image:string;type?:string;sku?:string;brand?:string}
const endpoint=(url:string)=>'/api/product?'+new URLSearchParams({url});
const imageEndpoint=(product:Product,index:number)=>'/api/product?'+new URLSearchParams({url:product.url,image:String(index),source:product.images[index]!.url});
const closeUp=/확대|접사|close[ -]?up|zoomed detail/i;
const categoryWords:Record<string,string>={'상의':'shirt','하의':'pants','아우터':'jacket','원피스':'dress','신발':'shoes','가방':'bag'};
interface Props {order?:OrderItem;backRef?:{current:(()=>boolean)|null};onStage?:(stage:string)=>void;active?:boolean;destination?:import("./productEvidence").Ownership;readOnSelect?:boolean;photo?:File;auto:boolean;onManual?:(url:string,fields?:Partial<GarmentDraft>)=>void;onSaved:(item:Garment)=>void;onClose:()=>void;onSaving?:(v:boolean)=>void}
export default function ProductCapture({photo,order,backRef,onStage,active=true,destination,readOnSelect=false,auto,onManual,onSaved,onClose,onSaving}:Props){
  const {stylingGarments,garments,mode}=useStudio();
  const draftKey='bello.capture.link.'+mode+'.'+(destination??'owned');
  const [url,setUrl]=useState(()=>{try{return photo||order?'':sessionStorage.getItem(draftKey)??'';}catch{return '';}}),[q,setQ]=useState(''),[hits,setHits]=useState<Hit[]>([]);
  const [kind,setKind]=useState<Category|''>('');
  useEffect(()=>{if(photo||order)return;try{if(url)sessionStorage.setItem(draftKey,url);else sessionStorage.removeItem(draftKey);}catch{/* private browsing */}},[url,photo,order,draftKey]);
  function saved(item:Garment){
    if(!photo&&!order){try{sessionStorage.removeItem(draftKey);}catch{/* private browsing */}}
    onSaved(item);
  }
  const [fine,setFine]=useState(''),[tone,setTone]=useState(''),[searched,setSearched]=useState('');
  const [near,setNear]=useState<{id:string;url:string;title:string;distance:number}[]>([]);
  const [publicImage,setPublicImage]=useState(false);
  const [imageRights,setImageRights]=useState(false);
  const [failedImages,setFailedImages]=useState<Set<string>>(()=>new Set());
  const ranked=evidenceRank(hits,categoryFromText,kind,{type:fine,color:tone,query:searched,imageDistances:new Map(near.map(n=>[n.url,n.distance]))});
  const orderedHits=fine?ranked.filter(hit=>garmentType(hit.title+' '+(hit.type??''))===fine || (hit.sku&&hit.sku.toLowerCase()===searched.toLowerCase())):ranked;
  const [product,setProduct]=useState<Product|null>(null),[choice,setChoice]=useState(''),[index,setIndex]=useState(0);
  type View=CatalogView & {index:number;file?:File};
  const [sheets,setSheets]=useState<File[]>([]);
  const [views,setViews]=useState<View[]>([]);
  const [pickedView,setPickedView]=useState<View|null>(null);
  const [viewStatus,setViewStatus]=useState('');
  const [editingLink,setEditingLink]=useState(false);
  const [blockedLink,setBlockedLink]=useState('');
  const [viewColor,setViewColor]=useState('');
  const manualImage=useRef(false);
  const [related,setRelated]=useState(false);
  const [compared,setCompared]=useState<{url:string;index:number;capture:string;candidate:string;distance:number}|null>(null);
  const [useRemote,setUseRemote]=useState(false),[reference,setReference]=useState(false),[personal,setPersonal]=useState<File>();
  const [status,setStatus]=useState(''),[busy,setBusy]=useState(''),[lines,setLines]=useState('');
  const [selection,setSelection]=useState<{draft:Partial<GarmentDraft>;file?:File;capture?:File}|null>(null);
  const run=useRef<AbortController|null>(null),label=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    if(!backRef||!active)return;
    onStage?.(selection?(photo?'등록 정보':'활용 방법'):product&&!editingLink?'상품 확인':order?'주문 상품 찾기':'');
    backRef.current=()=>{
      if(selection){setSelection(null);return true;}
      if(product&&!editingLink){if(photo||order)setProduct(null);else setEditingLink(true);return true;}
      return false;
    };
    return ()=>{backRef.current=null;};
  },[backRef,active,onStage,selection,product,editingLink,photo,order]);
  const ownPhoto=usePhoto(photo??null);
  const personalPhoto=usePhoto(personal??null);
  const measured=useRef<{file:File;preview:Blob;color:string}|null>(null);

  const clues=labelQueries(lines);
  const correction=brandCorrection(q);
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
  useEffect(()=>{
    const controller=new AbortController(),signal=controller.signal;
    setViews([]);setPickedView(null);setViewColor('');setViewStatus('');
    if(!product || (!sheets.length&&!imageRights))return;
    const current=product;
    async function inspect(){
      const results:View[]=[];
      const inputs=sheets.length?sheets.map((file,index)=>({file,index,alt:''})):
        current.images.map((image,index)=>({file:undefined,index,alt:image.alt}));
      let read=0;
      for(const input of inputs){
        if(signal.aborted)return;
        setViewStatus('전체 형태를 확인하는 중 '+(input.index+1)+' / '+inputs.length);
        if(/착용|모델|접사|확대|close.?up|worn by|on.?model/i.test(input.alt))continue;
        try{
          const response=input.file?null:await fetch(imageEndpoint(current,input.index),{signal});
          if(response&&!response.ok)continue;
          const source=input.file??await response!.blob();
          const found=await catalogViews(source,signal);read++;
          results.push(...found.map(v=>({...v,index:input.index,file:input.file})));
        }catch{if(signal.aborted)return;}
      }
      if(signal.aborted)return;
      results.sort((a,b)=>b.score-a.score);
      setViews(results);
      const selectedOption=current.options.find(o=>o.id===choice);
      const preferred=selectedOption?.color?catalogSwatch(selectedOption.color,'',swatches.map(s=>s.name)):undefined;
      const best=preferred?results.find(r=>sameCatalogTone(r.color,preferred)):results[0];
      if(!manualImage.current && best){setPickedView(best);if(!best.file)setIndex(best.index);}
      setViewStatus(results.length?'전체 형태 후보 '+results.length+'개 · 색상과 방향을 확인해 주세요.':
        read?'배경이 깨끗한 단독 영역을 찾지 못했어요.':'상품 사진을 읽을 수 없어요.');
    }
    void inspect();
    return ()=>controller.abort();
  },[product,imageRights,sheets]);
  function selectView(v:View){
    manualImage.current=true;setPickedView(v);setPublicImage(false);setPersonal(undefined);
    if(!v.file){setIndex(v.index);if(!photo&&imageRights)setUseRemote(true);}
  }
  function lookup(value:string){
    setEditingLink(false);
    if(!photo&&editingLink&&product&&value===url)return;
    setSheets([]);setBlockedLink('');manualImage.current=false;setProduct(null);setPersonal(undefined);setCompared(null);setFailedImages(new Set());setPublicImage(false);setImageRights(false);setReference(false);setRelated(!photo);setUseRemote(false);setIndex(0);setChoice('');setUrl(value);
    void task('상품 정보를 읽는 중',async signal=>{
      const r=await fetch(endpoint(value),{signal});const data=await r.json();signal.throwIfAborted();
      if(!r.ok){
        if(data.reason!=='private'&&r.status!==400)setBlockedLink(value);
        throw Error(data.error??'상품을 읽지 못했어요.');
      }
      const p:Product=data;setProduct(p);if(!photo&&licensedProduct(p.url))setPublicImage(true);
      const v=matchingOption(p.options,value,q);
      if(v){setChoice(v.id);const pos=p.images.findIndex(i=>i.url===v.image);if(pos>=0)setIndex(pos);}
    });
  }
  function search(query=q.trim()||fine){
    setProduct(null);setHits([]);setSearched(query);
    void task('상품 후보를 찾는 중',signal=>findCandidates(query,signal));
  }
  async function findCandidates(query:string,signal:AbortSignal){
    setSearched(query);
    const r=await fetch('/api/product?'+new URLSearchParams({q:query}),{signal});
    if(!r.ok)throw Error('판매처에서 후보를 가져오지 못했어요. 다시 검색하거나 사진을 선택해 주세요.');
    const data=await r.json();signal.throwIfAborted();setHits(data.items);
    setStatus(data.items.length?'검색 후보예요. 같은 상품인지 확인해 주세요.':'일치하는 상품을 찾지 못했어요. 검색어를 바꾸거나 촬영한 사진을 사용할 수 있어요.');
  }
  useEffect(()=>{
    if(order){const query=order.name.slice(0,70);setQ(query);if(query.length>=2)search(query);}
  },[order]);
  function readPhoto(file:File){
    void task('사진에서 검색 단서를 읽는 중',async signal=>{
      const prepared=await prepareImage(file);signal.throwIfAborted();
      const {readLabel}=await import('./readLabel');
      const [text,classification,matte]=await Promise.all([
        readLabel(Math.max(prepared.width,prepared.height)>2000?prepared.preview:prepared.original,signal).catch(()=>''),
        file===photo?photoClassification(prepared.original,signal).catch(()=>null):null,
        file===photo?separatePhoto(prepared.original,signal).catch(()=>null):null,
      ]);
      signal.throwIfAborted();
      setHits([]);setProduct(null);setLines(text.slice(0,650));
      const words=labelQueries(text)[0]??'';
      const type=classification?.labels.map(garmentType).find(Boolean) || garmentType(words);
      if(file===photo){
        setFine(type);setKind(classification?.category??(matte&&!matte.needsReview?matte.category??'':''));
        measured.current=matte&&!matte.needsReview?{file,preview:matte.preview,color:matte.color}:null;setTone(matte&&!matte.needsReview?fashionColor(matte.color).name:'');
      }
      const term=words || type || (classification?.category && categoryWords[classification.category]) || '';
      const outline=file===photo&&!classification?.category&&matte&&!matte.needsReview&&matte.categorySource==='outline'?matte:null;
      setQ(term);
      if(term.length>=2){setBusy('상품 후보를 찾는 중');await findCandidates(term.slice(0,70),signal);return;}
      setStatus(words?'읽은 글자를 확인해 주세요.':term?'사진에서 추정한 종류를 확인해 주세요.':outline?.category?`옷 모양으로 보면 ${outline.category}${outline.alternatives.length?`(또는 ${outline.alternatives.join('·')})`:''}예요. 브랜드·품번을 알면 입력하고, 아니면 이 사진으로 등록하세요.`:'브랜드·품번을 입력하거나 사진 속 종류를 선택해 주세요.');
    });
  }
  useEffect(()=>{
    if(readOnSelect && auto && photo)readPhoto(photo);
  },[readOnSelect,auto,photo]);
  const known=stylingGarments.filter(g=>g.product?.match==='confirmed'&&g.product.url&&!g.photoUnavailable);
  function findSavedPhoto(){
    if(!photo)return;
    void task('이 기기에 저장한 상품 사진을 비교하는 중',async signal=>{
      const query=await describePhoto(measured.current?.file===photo?measured.current.preview:photo);
      const matches:{id:string;url:string;title:string;distance:number}[]=[];
      for(const g of known){
        signal.throwIfAborted();
        const blob=await getImage(g.id,'preview');
        if(!blob)continue;
        const shape=await describePhoto(blob).catch(()=>null);
        if(shape)matches.push({id:g.id,url:g.product!.url!,title:g.name,distance:visualDistance(query,shape)});
      }
      signal.throwIfAborted();
      const seen=new Set<string>();
      const nearest=matches.sort((a,b)=>a.distance-b.distance).filter(row=>{
        if(seen.has(row.url))return false;
        seen.add(row.url);return true;
      }).slice(0,3);
      setNear(nearest);
      setStatus(nearest.length?'기기에 저장된 사진의 색 분포·명암 배치·비율로 비교했어요. 같은 모델인지는 상품 페이지에서 확인해 주세요.':'비교할 상품 사진이 없어요.');
    });
  }
  function compareColor(){
    if(!photo||!product?.images[index])return;
    void task('두 사진의 대표색을 읽는 중',async signal=>{
      const response=await fetch(imageEndpoint(product,index),{signal});
      if(!response.ok)throw Error('이 상품 사진의 색상을 읽지 못했어요.');
      const candidate=await response.blob();
      const [own,other]=await Promise.all([measured.current?.file===photo?measured.current:separatePhoto(photo,signal),separatePhoto(candidate,signal)]);
      signal.throwIfAborted();
      const [sourceDescriptor,candidateDescriptor]=await Promise.all([describePhoto(own.preview),describePhoto(other.preview)]);
      signal.throwIfAborted();
      setCompared({url:product.url,index,distance:visualDistance(sourceDescriptor,candidateDescriptor),capture:fashionColor(own.color).name,candidate:fashionColor(other.color).name});
    });
  }
  const licensed=licensedProduct(product?.url);
  const detailOnly=!!product?.images[index] && closeUp.test(product.images[index].alt);
  const [detailText,setDetailText]=useState<{source:string;text:string}|null>(null);
  const selectedImageAvailable=!!product?.images[index]&&!failedImages.has(product.images[index].url);
  const variant=product?.options.find(o=>o.id===choice);
  const needsOption=!!product && related && !reference && product.options.length>1 && !variant;
  function confirm(){
    if(!product || !related || needsOption)return;
    void task('등록할 사진을 준비하는 중',async signal=>{
      let file=reference?photo:personal??photo;
      const productImage=!reference && useRemote && !pickedView?.file && !failedImages.has(product.images[index]?.url)?product.images[index]:undefined;
      if(!reference && pickedView && (pickedView.file || useRemote)){
        const response=pickedView.file?null:await fetch(imageEndpoint(product,pickedView.index),{signal});
        if(response && !response.ok)throw Error('선택한 사진을 다시 읽지 못했어요.');
        const source=pickedView.file??await response!.blob();
        const cropped=await cropCatalogView(source,pickedView.bounds);
        const warning=await inspectCatalogText(cropped,signal);
        if(warning.startsWith('설명 문구'))throw Error(warning);
        file=new File([cropped],(product.title||'상품')+'.png',{type:'image/png'});
      }else if(!reference && licensed && publicImage){
        const response=await fetch(licensed.file,{signal});if(!response.ok)throw Error('공개 상품 사진을 불러오지 못했어요.');
        file=new File([await response.blob()],'Globe royal t-shirt.jpg',{type:'image/jpeg'});
      }else if(productImage){
        const r=await fetch(imageEndpoint(product,index),{signal});if(!r.ok)throw Error('상품 이미지를 가져오지 못했어요. 내 사진을 선택해 주세요.');
        const raw=await r.blob();
        const header=readImageHeader(await raw.arrayBuffer());
        if(detailOnly || header.height>header.width*2.5)
          throw Error('상세 사진에서 옷 전체가 보이는 영역을 선택해 주세요.');
        file=new File([raw],'상품 이미지',{type:raw.type});
      }
      signal.throwIfAborted();
      const evidence:ProductEvidence={method:photo?'photo':'link',match:reference?'reference':'confirmed',url:product.url,
        ...(!reference && licensed && publicImage?{imageUrl:licensed.source}:pickedView && !pickedView.file && product.images[pickedView.index]?{imageUrl:product.images[pickedView.index].url}:productImage?{imageUrl:productImage.url}:{}),
        ...(!reference?{...productFitFields(product,variant?.id),title:product.title,variant:variant?.label,sku:variant?.sku,colorName:variant?.color,
          listedPrice:variant?.price??undefined,currency:variant?.currency}:{}),
      };
      const category=reference?(kind||categoryFromText(fine)):categoryFromText(product.type+' '+product.title);
      const statedColor=reference?'':variant?.color?.trim()??'';
      const name=reference?undefined:catalogSwatch(statedColor,product.options.length<=1?product.title:'',swatches.map(s=>s.name));
      const color=reference&&photo&&measured.current?.file===photo?measured.current.color:/^#[0-9a-f]{6}$/i.test(statedColor)?statedColor:swatches.find(s=>s.name===name)?.hex;
      setSelection({draft:{...(order?{price:order.price,purchase:{shop:order.shop,url:product.url,purchasedAt:'',sourceKey:order.key}}:{}),color,name:reference?'':product.title.slice(0,80),product:evidence,category,
        ...(reference?{}:{brand:product.brand,material:product.material?.slice(0,80)})},file,capture:photo&&file!==photo?photo:undefined});
    });
  }
  // Same seller page (and, when both are known, the same option code) already in the wardrobe or wishlist.
  const sameProduct=product?.title?garments.filter(g=>{
    const e=g.product;if(!e?.url||e.match==='reference')return false;
    try{const a=new URL(e.url),b=new URL(product.url);
      return a.hostname===b.hostname&&a.pathname.replace(/\/$/,'')===b.pathname.replace(/\/$/,'')&&a.search===b.search&&(!variant?.sku||!e.sku||e.sku.toLowerCase()===variant.sku.toLowerCase());
    }catch{return false;}
  }):[];
  if(selection)return <GarmentForm productFlow={!photo} destination={destination} embedded files={selection.file?[selection.file]:[]} originalCapture={selection.capture} onChooseImage={()=>setSelection(null)}
    initial={selection.draft} manual={!selection.file} autoAnalyze={auto} onSaved={saved} onClose={onClose} onSaving={onSaving}/>;
  return <section className="adaptive-form product-capture" aria-label="상품 찾기">
    {photo&&!product&&<>
      {ownPhoto&&<img className="capture-original" alt="상품 검색 참고 사진" src={ownPhoto}/>}
      <details className="lookup-clues"><summary>사진 단서 확인 · 수정</summary><label>브랜드·품번 또는 의류 특징<TextField value={q} maxLength={70} onChange={e=>changeQuery(e.target.value)} placeholder="라벨의 품번 또는 영문 상품명"/></label>
      {correction&&<Button onClick={()=>changeQuery(correction)}>{correction}로 검색어 수정</Button>}
      <label>사진 속 종류<Select aria-label="사진 속 종류" value={fine} onValueChange={setFine}><option value="">미확인 · 전체 후보</option>{garmentTypes.map(t=><option key={t.term} value={t.term}>{t.name}</option>)}</Select></label>
      {known.length>0&&<Button disabled={!!busy} onClick={findSavedPhoto}>내가 확인한 상품과 사진 비교</Button>}
      {near.length>0&&<ul className="product-hits" aria-label="기기 사진 유사 후보">{near.map(h=><li key={h.id}><Button onClick={()=>lookup(h.url)}>{h.title} · 저장한 사진 비교</Button></li>)}</ul>}
      <div className="capture-actions"><Button disabled={!!busy} onClick={()=>readPhoto(photo)}>사진에서 단서 읽기</Button>
      <Button disabled={!!busy} onClick={()=>label.current?.click()}>라벨 추가 촬영</Button></div>
      <input ref={label} hidden accept={IMAGE_ACCEPT} type="file" capture="environment" aria-label="라벨 사진" onChange={e=>{const f=e.target.files?.[0];if(f)readPhoto(f);e.target.value='';}}/>
      {clues.length>1&&<div className="capture-clues" role="group" aria-label="사진에서 읽은 검색어">{clues.map(clue=><Button key={clue} aria-pressed={q===clue} onClick={()=>changeQuery(clue)}>{clue}</Button>)}</div>}
      {lines&&<details><summary>사진에서 읽은 글자</summary><p>{lines}</p></details>}
      <Button disabled={!!busy||(q.trim()||fine).length<2} onClick={()=>search()}>연결 판매처에서 상품 찾기</Button>
      </details>
      {q.trim().length>=2&&<a href={'https://search.shopping.naver.com/search/all?query='+encodeURIComponent(q.trim())} target="_blank" rel="noreferrer">네이버 쇼핑에서 검색</a>}
    </>}
    {order&&!product&&<><label>주문 상품명<TextField value={q} maxLength={70} onChange={e=>changeQuery(e.target.value)}/></label><Button disabled={!!busy||q.trim().length<2} onClick={()=>search()}>다시 검색</Button></>}
    {(photo||order)&&<>
      {!product&&hits.length>1&&<label>후보 정렬<Select aria-label="후보 정렬" value={kind} onValueChange={v=>setKind(v as Category|'')}><option value="">의류 먼저</option>{CATEGORIES.map(c=><option key={c} value={c}>{c} 먼저</option>)}</Select></label>}
      {!product&&hits.length>0&&!orderedHits.length&&<p role="status">판매처 후보 중 선택한 종류를 확인할 수 없어요. 종류를 바꾸거나 상품 링크를 입력해 주세요.</p>}
      {!product&&searched&&fine&&searched!==fine&&!orderedHits.length&&<Button disabled={!!busy} onClick={()=>{setQ(fine);search(fine);}}>선택한 종류로 다시 검색</Button>}
      {!product&&!!orderedHits.length&&<ul className="product-hits">{orderedHits.map(h=><li key={h.url}><button onClick={()=>lookup(h.url)}>{licensedProduct(h.url)&&<img src={licensedProduct(h.url)!.file} alt=""/>}<span>{h.title}<small>{[h.shop,h.sku&&h.sku.toLowerCase()===searched.toLowerCase()?'판매처 품번 일치':fine?'선택한 종류 일치':''].filter(Boolean).join(' · ')}</small></span></button></li>)}</ul>}
    </>}
    {!order&&(!product||editingLink)&&<form className="adaptive-form" onSubmit={e=>{e.preventDefault();const link=sharedURL(url);if(link)lookup(link);}}>
      <LinkInput hideLabel={!photo} value={url} change={value=>{run.current?.abort();setProduct(null);setStatus('');setUrl(value);}}/>
      <Button type="submit" disabled={!!busy||!sharedURL(url)} variant="primary">상품 가져오기</Button>
    </form>}
    {busy&&<p role="status"><Spinner/> {busy}</p>}{status&&<p role="status">{status}</p>}
    {!product && blockedLink===url && blockedLink && <PhotoPicker multiple label="사용할 수 있는 상세 사진 추가" choose={files=>{
      manualImage.current=false;setStatus('');setRelated(!photo);setSheets(files);setProduct({url:blockedLink,title:'',vendor:'',type:'',material:'',description:'',images:[],options:[]});
    }}/>}
    {product&&!editingLink&&<>
      {hits.length>0&&<Button onClick={()=>{run.current?.abort();setProduct(null);setStatus('');setUrl('');}}>검색 후보 다시 보기</Button>}
      {!photo&&(personalPhoto||pickedView?.thumbnail||(publicImage&&licensed?.file)||(imageRights&&selectedImageAvailable))&&<img className="product-hero" alt="선택한 상품 이미지" src={personalPhoto||pickedView?.thumbnail||(publicImage&&licensed?.file)||imageEndpoint(product,index)}/>}
      <h3>{product.title||'직접 선택한 상품'}</h3><a href={product.url} rel="noreferrer" target="_blank">{new URL(product.url).hostname} · 원본 상품 보기</a>
      {sameProduct.length>0&&<p className="same-product" role="status"><b>{sameProduct[0]!.ownership&&sameProduct[0]!.ownership!=='owned'?'위시리스트':'옷장'}에 같은 상품이 있어요</b> · {sameProduct.map(g=>g.name).join(', ')}<br/>다른 색·사이즈이거나 한 벌 더 가지고 있다면 그대로 등록하세요.</p>}
      {categoryFromText(product.type+' '+product.title)&&<small>{categoryFromText(product.type+' '+product.title)}</small>}
      {(product.brand||product.vendor)&&<small>{product.brand||product.vendor}</small>}
      {product.description&&<details><summary>상품 설명</summary><p>{product.description}</p></details>}
      {product.options.length>0&&<label>판매 옵션<Select aria-label="판매 옵션" value={choice} onValueChange={id=>{setChoice(id);manualImage.current=true;setPickedView(null);const v=product.options.find(o=>o.id===id);const n=product.images.findIndex(i=>i.url===v?.image);
        const color=catalogSwatch(v?.color??'','',swatches.map(s=>s.name));
        const best=views.find(view=>(n<0||view.index===n)&&(!color||sameCatalogTone(view.color,color)));
        if(best)selectView(best);else if(n>=0)setIndex(n);}}><option value="">미확인</option>{product.options.map(v=><option key={v.id} value={v.id}>{v.label}</option>)}</Select></label>}
      {variant&&<small>{[variant.sku&&'품번 '+variant.sku,variant.color,variant.price!=null&&variant.currency&&'판매가 '+variant.price+' '+variant.currency].filter(Boolean).join(' · ')}</small>}
      {!!product.images.length&&!licensed&&<label className="image-permission"><input type="checkbox" checked={imageRights} onChange={e=>{setImageRights(e.target.checked);setUseRemote(!photo&&e.target.checked);if(e.target.checked)setPublicImage(false);}}/>이 상품 사진을 표시·비교할 권한이 있어요</label>}
      <details className="product-photo-choices" open={photo?true:undefined}><summary>다른 이미지 선택</summary>
      {licensed&&!!product.images.length&&<label className="image-permission"><input type="checkbox" checked={imageRights} onChange={e=>{setImageRights(e.target.checked);setUseRemote(e.target.checked);setPublicImage(!e.target.checked);}}/>사용 권한이 있는 다른 판매처 사진 보기</label>}
      {licensed&&<div className="licensed-photo"><button type="button" aria-pressed={publicImage} onClick={()=>{manualImage.current=true;setPickedView(null);setPublicImage(!publicImage);setUseRemote(false);}}><img alt="Globe royal 티셔츠 상품 사진" src={licensed.file}/><span>{publicImage?'대표 이미지로 선택됨':'공개 상품 사진 선택'}</span></button><small>{licensed.author} · <a href={licensed.terms} target="_blank" rel="noreferrer">{licensed.license}</a> · <a href={licensed.source} target="_blank" rel="noreferrer">사진 출처</a></small></div>}

      {!!product.images.length&&imageRights&&<div className="capture-images" role="group" aria-label="상품 이미지 선택">{product.images.map((im,i)=><button aria-label={'상품 사진 '+(i+1)} key={im.url} aria-pressed={index===i} onClick={()=>{manualImage.current=true;setPickedView(null);setPublicImage(false);setIndex(i);setPersonal(undefined);if(!photo)setUseRemote(!failedImages.has(im.url)&&!closeUp.test(im.alt));else if(failedImages.has(im.url)||closeUp.test(im.alt))setUseRemote(false);}}>{failedImages.has(im.url)?<small>사진을 열 수 없어요</small>:<img src={imageEndpoint(product,i)} referrerPolicy="no-referrer" loading="lazy" alt={im.alt} onError={()=>setFailedImages(prev=>new Set(prev).add(im.url))}/> }</button>)}</div>}
      <PhotoPicker multiple label="사용할 수 있는 상세 사진 추가" choose={files=>{manualImage.current=false;setUseRemote(false);setPersonal(undefined);setPublicImage(false);setSheets(files);}}/>
      {(!publicImage||photo)&&<PhotoPicker label="내 대표 사진 선택" choose={files=>{manualImage.current=true;setPickedView(null);setUseRemote(false);setPersonal(files[0]);}}/>}
      {!!views.length&&<>
        <label>사진 속 색상<Select aria-label="사진 속 색상" value={viewColor} onValueChange={value=>{setViewColor(value);const v=views.find(v=>!value||v.color===value);if(v)selectView(v);}}>
          <option value="">전체 색상</option>{[...new Set(views.map(v=>v.color))].map(c=><option key={c}>{c}</option>)}</Select></label>
        <div className="capture-images" role="group" aria-label="상품 단독 영역 선택">{views.filter(v=>!viewColor||v.color===viewColor).map(v=><button type="button"
          key={v.index+':'+v.bounds.x+':'+v.bounds.y} aria-label={v.color+' 단독 영역 '+(views.indexOf(v)+1)} aria-pressed={pickedView===v} onClick={()=>selectView(v)}>
          <img src={v.thumbnail} alt={v.color+' 상품 영역'}/></button>)}</div>
      </>}
      {imageRights && detailOnly && !pickedView && <><small>확대 사진에서 소재나 장식 표기를 확인할 수 있어요.</small>
        <Button disabled={!!busy} onClick={()=>void task('디테일 문구를 읽는 중',async signal=>{
          const source=product.images[index].url;
          const r=await fetch(imageEndpoint(product,index),{signal});if(!r.ok)throw Error('상세 사진을 읽지 못했어요.');
          const {readLabel}=await import('./readLabel');const text=await readLabel(await r.blob(),signal);
          signal.throwIfAborted();setDetailText({source,text:text.slice(0,350)||'읽을 수 있는 표기가 없어요.'});
        })}>디테일 문구 읽기</Button>
        {detailText?.source===product.images[index].url&&<small>{detailText.text}</small>}</>}
      </details>
      {viewStatus.startsWith('전체 형태를 확인하는 중')&&<p role="status"><Spinner/> 상품 사진을 고르고 있어요</p>}
      {photo&&imageRights&&product.images[index]&&<><Button disabled={!!busy} onClick={compareColor}>촬영 사진과 색·형태 비교</Button>
        {compared?.url===product.url&&compared.index===index&&<small>촬영 사진은 {compared.capture}, 상품 사진은 {compared.candidate} 계열이에요.</small>}</>}
      {photo&&<label>촬영한 옷과 같은 상품인가요?<Select aria-label="촬영한 옷과 같은 상품인가요?" value={related?(reference?'reference':'confirmed'):''} onValueChange={v=>{setReference(v==='reference');if(v==='reference'){setUseRemote(false);setPublicImage(false);}setRelated(true);}}><option value="" disabled>선택해 주세요</option><option value="confirmed">같은 상품으로 확인</option><option value="reference">유사 상품 · 이미지 참고만</option></Select></label>}
      {photo&&!reference&&selectedImageAvailable&&imageRights&&(!detailOnly||pickedView)&&<label className="image-permission"><input type="checkbox" checked={useRemote} onChange={e=>{setUseRemote(e.target.checked);setPublicImage(false);}}/>사용 권한이 있는 상품 이미지를 내 기기에 저장</label>}
      {!selectedImageAvailable&&!publicImage&&!personal&&!pickedView?.file&&!sheets.length&&<small role="status">판매처 사진을 사용할 수 없어요. 내 사진을 선택하거나 상품 정보만 저장할 수 있어요.</small>}
      {needsOption&&<small role="status">색상이나 사이즈를 선택해 주세요.</small>}
      <Button variant="primary" disabled={!!busy||viewStatus.startsWith('전체 형태를 확인하는 중')||!related||needsOption||(sheets.length>0&&!pickedView&&!personal&&!photo&&!useRemote&&!publicImage)} onClick={confirm}>{photo?'확인하고 등록 정보 편집':'이 상품 사용하기'}</Button>
    </>}
    {onManual&&(photo||order)&&<Button onClick={()=>{run.current?.abort();onManual(url,photo?{category:kind||categoryFromText(fine)||undefined,color:measured.current?.file===photo?measured.current.color:undefined}:undefined);}}>{photo?'이 사진으로 등록':'주문서 정보로 등록'}</Button>}
  </section>;
}
