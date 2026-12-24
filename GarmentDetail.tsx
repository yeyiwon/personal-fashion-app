import {categoryLabel} from './domain';
import {canWear,unavailable} from "./availability.ts";
import {licensedProduct} from './licensedProduct';
import {useOpenShopping} from './agent/openShopping';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {PiDotsThreeBold} from 'react-icons/pi';
import {Button,Disclosure,IconButton,ListRow} from './ui/controls';
import {BottomSheet} from './ui/choices';
import PhotoActions from './ui/PhotoActions';
import {GarmentForm} from './GarmentForm';
import {GarmentPhoto,Icon,message,usePhoto} from './presentation';
import {useStudio,useScopedState,type PageProps} from './studio';
import {deleteGarment,removeGarments,replaceGarmentPhoto,updateGarment,getImage} from './storage';
import {prepareImage,type PreparedImage} from './images';
import {separatePhoto} from './photoTools';
import {useGarmentStyling} from './ui/GarmentActions';
import {placements} from './productEvidence';
import {useRecordedGarments} from './useRecordedGarments';
import {fashionColor} from './fashionColors';

export default function GarmentDetail({go}:PageProps){
  const {stylingGarments,garments,outfits,mode,activeGarmentId,setSelectedIds,refresh,notify}=useStudio();
  const [,setStack]=useScopedState('look.stackSelection','');
  const [washing,setWashing]=useScopedState<string[]>('laundry',[]);
  const style=useGarmentStyling(go);
  const shop=useOpenShopping(go);
  const recorded=useRecordedGarments();
  const [,setFitting]=useScopedState('fitting.garment','');
  const item=stylingGarments.find(g=>g.id===activeGarmentId)??garments[0];
  const [panel,setPanel]=useState<''|'manage'|'edit'|'photo'|'delete'>('');
  const [header,setHeader]=useState<HTMLElement|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [draft,setDraft]=useState<PreparedImage&{palette?:typeof item.palette}|null>(null),preview=usePhoto(draft?.preview??null);
  const [maskReview,setMaskReview]=useState<'required'|'confirmed'|null>(null);
  const preparing=useRef<AbortController|null>(null);
  useLayoutEffect(()=>setHeader(document.getElementById('garment-header-tools')),[]);
  useEffect(()=>()=>preparing.current?.abort(),[]);
  const [capture,setCapture]=useState<Blob|null>(null);
  const captureUrl=usePhoto(capture);
  useEffect(()=>{setCapture(null);},[item?.id]);
  if(!item)return <div className="wc wc-empty"><h2>선택할 옷이 없어요</h2><Button onClick={()=>go('closet')}>옷장으로</Button></div>;
  const selected=item;
  const color=fashionColor(item.color,item).name;
  const fit=item.style?.match(/(?:슬림|레귤러|오버|루즈)\s?핏/)?.[0];
  const purchase=item.purchase;
  const looks=outfits.filter(o=>o.garmentIds.includes(selected.id));
  // Archived pieces live only in past looks and records. Deleting one of those is final.
  const archived=item.ownership==='archived',remains=!archived&&(looks.length>0||recorded(item.id)),blocked=archived&&looks.length>0;
  function close(){if(!busy){setPanel('');setError('');setDraft(null);}}
  async function photo(file:File){
    preparing.current?.abort();const controller=new AbortController();preparing.current=controller;
    setBusy(true);setDraft(null);setError('');setMaskReview(null);
    try{const image=await prepareImage(file);controller.signal.throwIfAborted();
      const matte=await separatePhoto(image.original,controller.signal,selected.category==='가방');
      controller.signal.throwIfAborted();
      setMaskReview(matte.needsReview?'required':null);
      setDraft({...image,preview:matte.preview,color:matte.color,palette:matte.palette,maskStatus:'ready'});
    }catch(e){if(!controller.signal.aborted)setError(message(e));}finally{if(!controller.signal.aborted)setBusy(false);}
  }
  async function save(remove:boolean){
    if(busy||(!remove&&(!draft||maskReview==='required')))return;
    setBusy(true);setError('');
    try{if(remove&&archived)await deleteGarment(selected.id);else if(remove)await removeGarments([selected.id],recorded);else await replaceGarmentPhoto(selected.id,draft!);
      await refresh();setPanel('');setDraft(null);
      if(remove){setSelectedIds(ids=>ids.filter(id=>id!==selected.id));go('closet');}
      notify(remove?remains?'옷장에서 뺐어요. 지난 코디와 착용 기록은 그대로예요.':'의류를 삭제했어요.':'사진을 변경했어요.');
    }catch(e){setError(message(e));}finally{setBusy(false);}
  }
  return <article className="detail-view garment-view">
    {header&&mode==='personal'&&createPortal(<IconButton aria-label="의류 더보기" onClick={()=>setPanel('manage')}><PiDotsThreeBold/></IconButton>,header)}
    <figure className="garment-hero" data-shared-garment={item.id}><GarmentPhoto item={item} shared cutout/></figure>
    <div className="garment-identity"><small>{categoryLabel(item.category)}</small><div><h1>{item.name}</h1><span><i style={{background:item.color}}/>{color}</span></div>
      <div className="garment-tags">{[item.material,fit,item.ownership && item.ownership!=='owned'?placements[item.ownership]:(unavailable(item)||item.condition)].filter(Boolean).map(s=><small key={s}>{s}</small>)}</div></div>
    {(!item.ownership||item.ownership==='owned')&&<div className="wash-state">
      <small>{unavailable(item)?'오늘 추천에서 제외':'오늘 코디에 사용 가능'}</small>
      <Button variant="secondary" aria-pressed={washing.includes(item.id)} onClick={()=>{
        try{setWashing(prev=>prev.includes(item.id)?prev.filter(id=>id!==item.id):[...prev,item.id])}
        catch(e){notify(message(e))}
      }}>{washing.includes(item.id)?'세탁 완료':'세탁 중으로 표시'}</Button>
    </div>}
    <Disclosure title="의류 정보"><dl>{[['분류',item.category],['대표색',color],['브랜드',item.brand],['소재',item.material],['계절',item.season],['스타일',item.style]].filter(([,v])=>v).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Disclosure>
    {item.product&&<Disclosure title={item.product.match==='confirmed'?'확인한 상품':item.product.match==='reference'?'참고 상품':'상품 미식별'}><dl>
      {Object.entries({'상품명':item.product.title,'판매처 품번':item.product.sku,'옵션':item.product.variant,'색상':item.product.colorName,'판매처 표시 가격':item.product.listedPrice!=null?String(item.product.listedPrice)+' '+(item.product.currency??''):''}).filter(([,v])=>v).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {item.product.url&&<a href={item.product.url} target="_blank" rel="noreferrer">상품 페이지 열기</a>}
      {item.product.method==='photo'&&<Button onClick={()=>void getImage(item.id,'capture').then(b=>b?setCapture(b):getImage(item.id,'original').then(setCapture)).catch(e=>notify(message(e)))}>촬영 원본 보기</Button>}
      {licensedProduct(item.product.url)?.source===item.product.imageUrl && item.product.imageUrl&&<small>상품 사진 및 배경 분리본 · Daniel Furon / Wikimedia Foundation · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a> · <a href={item.product.imageUrl}>원본</a></small>}
      {captureUrl&&<img src={captureUrl} style={{maxWidth:'100%'}} alt="상품 검색에 사용한 촬영 원본"/>}</Disclosure>}
    <Disclosure title="구매 정보">{purchase||item.price!=null?<dl>{[['구매일',purchase?.purchasedAt],['판매처',purchase?.shop],['가격',item.price!=null?item.price.toLocaleString('ko-KR')+'원':'']].filter(([,v])=>v).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}{purchase?.url&&<div><dt>상품 링크</dt><dd><a href={purchase.url} target="_blank" rel="noreferrer">판매처 열기</a></dd></div>}</dl>:<p>등록한 구매 정보가 없어요.</p>}</Disclosure>
    {archived?<footer className="detail-actions"><Button variant="primary" onClick={async()=>{try{await updateGarment(item.id,{...item,ownership:'owned'});await refresh();notify('내 옷장에 다시 넣었어요.');}catch(e){notify(message(e));}}}>내 옷장에 다시 넣기</Button></footer>:<footer className="detail-actions"><Button variant="primary" disabled={!canWear(item)} onClick={()=>style(item,true)}><Icon name="ai"/>이 옷으로 AI 코디</Button>
      <Button variant="secondary" onClick={()=>style(item,false)}>직접 코디</Button>
      <Button variant="secondary" onClick={()=>shop(item.id)}>구매 판단</Button>
      {item.ownership&&item.ownership!=='owned'?<Button variant="primary" onClick={async()=>{try{await updateGarment(item.id,{...item,ownership:'owned'});await refresh();notify('같은 사진과 정보로 내 옷장에 추가했어요.');}catch(e){notify(message(e));}}}>보유 의류로 전환</Button>:<Button variant="secondary" onClick={()=>{setFitting(item.id);go('fitting');}}>가상 피팅</Button>}</footer>}
    {panel==='manage'&&<BottomSheet title="의류 관리" onClose={close}>{([['edit','의류 정보 수정','edit'],['photo','사진 변경','camera'],['delete',archived?'완전히 삭제':'의류 삭제','delete']] as const).map(([p,label,icon])=><ListRow key={p} label={label} icon={<Icon name={icon}/>} open={()=>setPanel(p)}/>)}</BottomSheet>}
    {panel==='edit'&&<GarmentForm files={[]} edit={item} onClose={close} onSaved={()=>{void refresh();setPanel('');notify('변경사항을 저장했어요.');}}/>}
    {panel==='photo'&&<BottomSheet title="사진 변경" editing dismissible={!busy} onClose={close}><div className="photo-review">{preview?<img src={preview} alt="변경할 의류 사진"/>:<GarmentPhoto item={item} cutout/>}</div><PhotoActions choose={photo} disabled={busy}/>{draft&&maskReview&&<label className="mask-confirm"><input type="checkbox" checked={maskReview==='confirmed'} onChange={e=>setMaskReview(e.target.checked?'confirmed':'required')}/>사람이나 주변 물체 없이 옷만 남았어요</label>}{error&&<p role="alert">{error}</p>}<Button variant="primary" className="photo-save" disabled={busy||!draft||maskReview==='required'} onClick={()=>void save(false)}>{busy?'사진 처리 중':'사진 저장'}</Button></BottomSheet>}
    {panel==='delete'&&<BottomSheet title="이 의류를 삭제할까요?" dismissible={!busy} onClose={close}><p>{blocked?'저장한 코디 '+looks.length+'개에 들어 있어요. 코디에서 이 옷을 빼거나 코디를 지운 다음 완전히 삭제할 수 있어요.':remains?'옷장과 추천에서 빠지고, 지난 코디와 착용 기록에는 그대로 보여요. 언제든 다시 넣을 수 있어요.':item.name+'의 사진과 정보가 이 기기에서 지워지고 되돌릴 수 없어요.'+(recorded(item.id)?' 착용 기록에서도 이 옷이 보이지 않게 돼요.':'')}</p>{error&&<p role="alert">{error}</p>}<div className="photo-actions"><Button disabled={busy} onClick={close}>취소</Button>{blocked?<Button variant="primary" onClick={()=>{setStack(looks[0]!.id);setPanel('');go('saved');}}>저장한 코디 보기</Button>:<Button variant="primary" disabled={busy} onClick={()=>void save(true)}>삭제하기</Button>}</div></BottomSheet>}
  </article>;
}
