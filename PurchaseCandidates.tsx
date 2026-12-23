import {useOpenShopping} from './agent/openShopping';
import {GarmentTools} from './ui/GarmentTools';
import {PiInfo,PiCoatHanger,PiBagSimple} from 'react-icons/pi';
import {GarmentForm} from './GarmentForm';
import type {GarmentDraft} from './domain';
import {DateRangePicker} from './ui/DateRangePicker';
import {useRef,useState,type FormEvent} from 'react';
import {BottomSheet,Select} from './ui/choices';
import {Button,TextField} from './ui/controls';
import {useScopedState,useStudio,type PageProps,type StudioGarment} from './studio';
import {CATEGORIES,categoryLabel,WardrobeError,type Category} from './domain';
import {addGarment,addGarmentWithoutPhoto,listGarments,storedPhoto,updateGarment} from './storage';
import {prepareImage,IMAGE_ACCEPT} from './images';
import {smallPhoto} from './photoTools';
import {productLinkDetails} from './purchaseReview';
import {localDate,arrange} from './lookEngine';
import {SignatureResponse} from './ui/SignatureResponse';
import {GarmentPhoto,Icon,message} from './presentation';
import LookThumbnail from './LookThumbnail';
import LivingWardrobe,{type DraftPiece} from './ui/LivingWardrobe';
import {WardrobeGrid} from './WardrobeGrid';
import {fashionColor,swatches} from './fashionColors';

export interface CandidateInput {url?:string;image?:string;photoKey?:string;color?:string;note?:string}
interface Candidate {id:string;name:string;category:Category|'';color:string;price:string;url:string;note:string;image:string;photoKey:string;ownedId?:string}
const blank=():Candidate=>({id:crypto.randomUUID(),name:'',category:'',color:'',price:'',url:'',note:'',image:'',photoKey:''});

const sourceKey=(c:Candidate)=>'candidate:'+c.id;
export function useWishlistCollection(){
 const {stylingGarments}=useStudio();
 const [rows,setRows]=useScopedState<Candidate[]>('purchase.candidates',[]);
 const bySource=new Map(stylingGarments.filter(g=>g.purchase?.sourceKey).map(g=>[g.purchase!.sourceKey!,g]));
 const items:(StudioGarment|DraftPiece)[]=stylingGarments.filter(g=>g.ownership==='candidate');
 const legacyById=new Map<string,Candidate>();
 const purchased:Candidate[]=[];
 for(const row of rows){
   const linked=bySource.get(sourceKey(row));
   if(row.ownedId || (linked && (linked.ownership??'owned')==='owned')){
     purchased.push(row);
     continue;
   }
   if(linked){
     if(linked.ownership==='temporary')items.push(linked);
     legacyById.set(linked.id,row);
     continue;
   }
   const key=sourceKey(row);
   items.push({legacy:true,id:key,name:row.name,category:row.category,color:row.color,image:row.image});
   legacyById.set(key,row);
 }
 return {rows,setRows,bySource,items,legacyById,purchased};
}
export default function PurchaseCandidates({go,add,onChoose,onLegacy,marked,collection,open,expand}:Pick<PageProps,'go'>&{open?:string;expand?:(g:StudioGarment|DraftPiece)=>import('react').ReactNode;add:()=>void;marked?:string[];onLegacy:()=>void;onChoose:(item:StudioGarment,anchor:HTMLButtonElement)=>void;collection:ReturnType<typeof useWishlistCollection>}){
 const {stylingGarments,garments,mode,refresh,notify,setActiveGarmentId}=useStudio();
 const {rows,setRows,items,legacyById,bySource,purchased}=collection;
 const openShopping=useOpenShopping(go);
 async function review(row:Candidate){
   const linked=bySource.get(sourceKey(row));
   if(linked){close();setLegacy(null);openShopping(linked.id);return;}
   try{
     let photoKey=row.photoKey?'purchase.'+row.photoKey:undefined;
     if(!photoKey&&/^data:image\/(jpeg|png|webp);base64,/i.test(row.image)){
       photoKey='shopping.'+mode+'.legacy.'+row.id;
       await storedPhoto(photoKey,await (await fetch(row.image)).blob());
     }
     close();setLegacy(null);openShopping({id:sourceKey(row),name:row.name,at:new Date().toISOString(),
       category:row.category||undefined,color:row.color,photoKey,legacy:true,url:productLinkDetails(row.url)?row.url:undefined});
   }catch(e){notify(message(e));}
 }
 const [incoming,setIncoming]=useScopedState<CandidateInput|null>('purchase.candidateDraft',null);
 const [draft,setDraft]=useState<Candidate|null>(()=>incoming?{...blank(),...incoming}:null);
 const [active,setActive]=useState(''),[panel,setPanel]=useState<'analyze'|'convert'|''>('');
 const [day,setDay]=useState(localDate()),[selected,setSelected]=useState<string[]>([]);
 const [working,setWorking]=useState(false),[error,setError]=useState('');
 const file=useRef<HTMLInputElement>(null),origin=useRef<HTMLButtonElement|null>(null);
 const [registration,setRegistration]=useState<{fields:Partial<GarmentDraft>;files:File[]}|null>(null);
 const [legacy,setLegacy]=useState<{row:Candidate;anchor:HTMLButtonElement}|null>(null);
 const savedItem=useRef<StudioGarment|null>(null);
 async function registerCandidate(c:Candidate){
   if(working)return;
   setWorking(true);setError('');
   try{
     let blob=c.photoKey?await storedPhoto('purchase.'+c.photoKey):null;
     if(!blob&&/^data:image\/(png|jpeg|webp);base64,/i.test(c.image))blob=await (await fetch(c.image)).blob();
     if(!blob&&c.photoKey)throw Error('저장된 사진을 찾지 못했어요. 후보 정보에서 사진을 다시 선택해 주세요.');
     setRegistration({fields:{name:c.name,category:c.category||undefined,color:c.color||undefined,price:c.price?Number(c.price):null,
       purchase:{url:c.url,shop:productLinkDetails(c.url)?.shop??'',purchasedAt:'',sourceKey:sourceKey(c)}},
       files:blob?[new File([blob],c.name,{type:blob.type})]:[]});
   }catch(e){setError(message(e));}finally{setWorking(false);}
 }
 function finishRegistration(){
   const saved=savedItem.current;savedItem.current=null;setRegistration(null);
   if(!saved)return;
   close();void refresh().then(()=>{
     if(onChoose&&origin.current?.isConnected)onChoose(saved,origin.current);
     else {setActiveGarmentId(saved.id);go('garment');}
   }).catch(e=>notify(message(e)));
 }
 const item=rows.find(c=>c.id===active);
 const linkedItem=item?bySource.get(sourceKey(item)):undefined;
 const editingLinked=draft?bySource.get(sourceKey(draft)):undefined;
 function close(){setRegistration(null);setDraft(null);setIncoming(null);setPanel('');setError('');}
 async function photo(blob?:File){
   if(!blob||!draft)return;setWorking(true);
   try{const prepared=await prepareImage(blob);const key=mode+'.'+crypto.randomUUID();await storedPhoto('purchase.'+key,prepared.original);
     const image=await smallPhoto(prepared.preview);setDraft(current=>current?.id===draft.id?{...current,image,photoKey:key,color:current.color||prepared.color}:current);}
   catch(e){setError(message(e));}finally{setWorking(false);}
 }
 function save(e:FormEvent){e.preventDefault();if(!draft)return;
   if(draft.url&&!productLinkDetails(draft.url)){setError('상품 링크를 확인해 주세요.');return;}
   const row={...draft,name:draft.name.trim()};
   if(!row.name){setError('상품 이름을 입력해 주세요.');return;}
   try{setRows(prev=>[row,...prev.filter(c=>c.id!==row.id)]);close();setActive(row.id);}
   catch(e){setError(message(e));}
 }
 async function convert(e:FormEvent){e.preventDefault();if(!item||working||mode!=='personal')return;
   const category=linkedItem?.category||item.category;
   if(!category||(!linkedItem&&!item.color))return;
   setWorking(true);setError('');
   const sourceKey='candidate:'+item.id;
   const fields={name:item.name,category,color:item.color,price:item.price?Number(item.price):null,purchase:{sourceKey,url:item.url,shop:productLinkDetails(item.url)?.shop??'',purchasedAt:day}};
   try{const linked=stylingGarments.find(g=>g.purchase?.sourceKey===sourceKey);
     let id=linked?.id;
     if(linked&&linked.ownership==='candidate')await updateGarment(linked.id,{...linked,ownership:'owned',purchase:{...(linked.purchase??fields.purchase),purchasedAt:day}});
     if(!id){const original=item.photoKey?await storedPhoto('purchase.'+item.photoKey):null;
       if(item.photoKey&&!original)throw Error('원본 사진을 다시 선택해 주세요.');
       try{id=(original?await addGarment(fields,await prepareImage(original)):await addGarmentWithoutPhoto(fields)).id;}
       catch(e){
         if(!(e instanceof WardrobeError&&e.code==='DUPLICATE'))throw e;
         const linked=(await listGarments()).find(g=>g.purchase?.sourceKey===sourceKey);
         if(!linked)throw e;
         id=linked.id;
       }
     }
     await refresh();setRows(prev=>prev.map(c=>c.id===item.id?{...c,ownedId:id}:c));close();setActiveGarmentId(id);go('garment');
   }catch(e){setError(message(e));}finally{setWorking(false);}
 }
 const candidatePiece:StudioGarment|undefined=item?.image&&item.category?{...item,id:'candidate-'+item.id,category:item.category,price:item.price?Number(item.price):null,color:item.color,condition:'보관 중',createdAt:'',updatedAt:''}:undefined;
 const companions=garments.filter(g=>selected.includes(g.id));
 const similar=item?.category?garments.filter(g=>g.category===item.category):[];
 const compareText=companions.length?'보유한 '+companions.slice(0,2).map(g=>g.name).join(' · ')+' 중심의 조합이에요.':
    item?.category?'옷장에 같은 분류의 옷이 '+similar.length+'벌 있어요.':'상품 분류를 입력하면 같은 종류의 옷을 비교할 수 있어요.';
 function suggest(){if(!candidatePiece)return;const mix=arrange([...garments,candidatePiece],{occasion:'일상',weather:'선선함'},{locked:[candidatePiece.id],useWeather:false});
   const rest=mix.filter(g=>g.id!==candidatePiece.id);setSelected(rest.map(g=>g.id));if(!rest.length)notify('함께 조합할 보유 의류가 없어요.');}

 function inspect(c:Candidate){setActive(c.id);setSelected([]);setPanel('analyze');setError('');}
 return <section className="candidates-page" data-empty={!items.length||undefined}>
 {items.length ? <LivingWardrobe scope="wish" items={items} marked={marked} selecting={!!marked} open={open} expand={expand}
   onPick={(g,el)=>{origin.current=el;if('legacy' in g){const row=legacyById.get(g.id);if(row){onLegacy();if(marked)inspect(row);else setLegacy(old=>old?.row.id===row.id?null:{row,anchor:el});}}else{setLegacy(null);onChoose(g,el);}}}
   extra={g=>{const row=legacyById.get(g.id);return row && !('legacy' in g)?<button className="identity-action" onClick={()=>inspect(row)}>후보 정보</button>:null;}}/>
 : <div className="wc-empty"><Icon name="save" size={40}/><Button variant="secondary" className="wc-outline" onClick={add}>위시리스트에 추가하기</Button></div>}
 {legacy&&<GarmentTools anchor={legacy.anchor} label={legacy.row.name+' 도구'} close={()=>setLegacy(null)}>
   <button onClick={()=>void review(legacy.row)}><PiBagSimple/><small>살말 판단</small></button>
   <button onClick={()=>{inspect(legacy.row);setLegacy(null);}}><PiInfo/><small>후보 정보</small></button>
   {mode==='personal'&&<><button onClick={()=>{inspect(legacy.row);void registerCandidate(legacy.row);setLegacy(null);}}><PiCoatHanger/><small>코디에 사용</small></button>
   <button onClick={()=>{inspect(legacy.row);setPanel('convert');setLegacy(null);}}><PiBagSimple/><small>옷장 이동</small></button></>}
 </GarmentTools>}
 {purchased.length>0&&<details className="wish-purchased"><summary>구매한 상품 {purchased.length}개</summary>{purchased.map(c=><Button key={c.id} onClick={()=>inspect(c)}>{c.name}</Button>)}</details>}
 {(draft||(item&&panel))&&<BottomSheet editing={!!draft||panel==='convert'} title={registration?'코디에 사용할 옷':draft?'위시리스트 편집':panel==='convert'?'구매한 옷으로 등록':item?.name??''} dismissible={!working} onClose={close}>
 {draft&&<form className="adaptive-form" onSubmit={save}>
 {!editingLinked&&<><button type="button" className="candidate-photo" disabled={working} onClick={()=>file.current?.click()}>{draft.image?<img src={draft.image} alt="후보 상품"/>:<><Icon name="photo"/> 상품 사진 추가</>}</button>
 <input type="file" hidden ref={file} accept={IMAGE_ACCEPT} onChange={e=>void photo(e.target.files?.[0])}/>
 <label>상품명<TextField required maxLength={80} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
 <label>상품 링크<TextField type="url" maxLength={2048} value={draft.url} onChange={e=>setDraft({...draft,url:e.target.value})}/></label>
 <div className="adaptive-fieldpair"><label>분류<Select value={draft.category} onValueChange={v=>setDraft({...draft,category:v as Category})}><option value="">선택</option>{CATEGORIES.map(v=><option key={v} value={v}>{categoryLabel(v)}</option>)}</Select></label>
 <label>가격 (원)<TextField type="number" min="0" max="9999999999" value={draft.price} onChange={e=>setDraft({...draft,price:e.target.value})}/></label></div>
 <label>대표색<Select value={draft.color} onValueChange={color=>setDraft({...draft,color})}><option value="">미입력</option>{draft.color&&!swatches.some(s=>s.hex===draft.color)&&<option value={draft.color}>{fashionColor(draft.color).name}</option>}{swatches.map(s=><option key={s.name} value={s.hex}>{s.name}</option>)}</Select></label></>}
 <label>메모<TextField maxLength={400} value={draft.note} onChange={e=>setDraft({...draft,note:e.target.value})}/></label>
 {error&&<p role="alert">{error}</p>}<Button type="submit" variant="primary" disabled={working}>후보 저장</Button></form>}
 {registration&&<GarmentForm embedded destination="candidate" initial={registration.fields} files={registration.files}
    manual={!registration.files.length} onSaving={setWorking} onSaved={g=>{savedItem.current=g;}} onClose={finishRegistration}/>}
 {!registration&&!draft&&item&&panel==='analyze'&&<div className="candidate-detail">
 {mode==='personal'&&!item.ownedId&&!bySource.has(sourceKey(item))&&<Button variant="primary" disabled={working} onClick={()=>void registerCandidate(item)}>코디에 사용</Button>}
 {error&&<p role="alert">{error}</p>}
 {item.image&&<img className="candidate-hero" src={item.image} alt={item.name}/>}
 <p>{[item.category,item.price&&Number(item.price).toLocaleString()+'원',item.note].filter(Boolean).join(' · ')}</p>
 {item.url&&<a href={item.url} target="_blank" rel="noreferrer">상품 페이지 열기</a>}
 <h3>내 옷과 조합</h3><SignatureResponse text={compareText} identity={'purchase:'+item.id+selected.join('/')} phase="complete"/><Button onClick={()=>void review(item)}>내 옷과 구매 비교</Button>
 {candidatePiece&&<Button onClick={suggest}>예상 코디 보기</Button>}
 {companions.length>0&&<LookThumbnail items={candidatePiece?[candidatePiece,...companions]:companions}/>}
 <details><summary>함께 입을 옷 선택</summary><WardrobeGrid compact marked={selected} onPick={g=>setSelected(s=>s.includes(g.id)?s.filter(id=>id!==g.id):[...s.slice(-11),g.id])}/></details>
 {item.category&&<details><summary>같은 분류의 보유 의류</summary><div className="profile-color-match">{garments.filter(g=>g.category===item.category).slice(0,12).map(g=><button key={g.id} aria-label={g.name} onClick={()=>{setActiveGarmentId(g.id);go('garment');}}><GarmentPhoto item={g} cutout/></button>)}</div></details>}
 <button className="identity-action" onClick={()=>{setPanel('');setDraft(item);}}>{linkedItem?'메모 수정':'후보 정보 수정'}</button>
 {linkedItem&&<Button onClick={()=>{close();setActiveGarmentId(linkedItem.id);go('garment');}}>의류 상세 보기</Button>}
 {item.ownedId?<Button onClick={()=>{setActiveGarmentId(item.ownedId!);go('garment');}}>등록한 옷 보기</Button>:mode==='personal'?<Button variant="primary" onClick={()=>setPanel('convert')}>구매한 옷으로 등록</Button>:<small>개인 옷장에서 구매한 옷으로 전환할 수 있어요.</small>}</div>}
 {!draft&&item&&panel==='convert'&&<form className="adaptive-form" onSubmit={convert}><strong>{item.name}</strong><DateRangePicker label="구매일" single start={day} end={day} change={setDay}/>
 {!linkedItem&&(!item.category||!item.color)&&<button type="button" onClick={()=>{setPanel('');setDraft(item);}}>분류와 대표색 입력</button>}{error&&<p role="alert">{error}</p>}
 <Button variant="primary" disabled={working||(!linkedItem&&(!item.category||!item.color))}>옷장에 추가하기</Button></form>}
 </BottomSheet>}
 </section>;
}
