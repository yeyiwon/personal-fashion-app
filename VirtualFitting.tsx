import {useEffect,useRef,useState} from 'react';
import {PiScan,PiPlusCircle} from 'react-icons/pi';
import {useScopedState,useStudio,type StudioGarment} from './studio';
import {WardrobeGrid} from './WardrobeGrid';
import {GarmentPhoto,Icon,message,usePhoto} from './presentation';
import {Button,Disclosure,ListRow,SegmentedControl} from './ui/controls';
import {BottomSheet} from './ui/choices';
import PhotoActions from './ui/PhotoActions';
import {BodyGuide} from './ui/BodyGuide';
import {prepareImage} from './images';
import {getImage,fittingPortrait} from './storage';
import {mediaUrl} from './media';
import type {Category} from './domain';
import type {FittingProvider,FittingInput} from './providers';
import type {GenerationState} from './provider-contracts';

// A connected adapter must explicitly authorize both photos and resolve the real generated asset.
export interface TryOnAdapter extends FittingProvider {
  categories:readonly Category[];
  prepare(input:{portrait:Blob;garment:Blob;id:string;category:Category},signal:AbortSignal):Promise<Pick<FittingInput,'modelId'|'garmentIds'|'consentId'>>;
  wait(jobId:string,signal:AbortSignal,onProgress:(state:GenerationState)=>void):Promise<Extract<GenerationState,{state:'ready'|'failed'}>>;
  download(assetId:string,signal:AbortSignal):Promise<Blob>;
}
const sources=['현재 코디','저장한 코디','내 옷장'];
export default function VirtualFitting({adapter}:{adapter?:TryOnAdapter}){
  const {garments,selectedIds,outfits,mode}=useStudio();
  const [legacy]=useScopedState<string>('model-reference',''),[boards]=useScopedState<{ids:string[];date:string}[]>('fit-boards',[]);
  const [choice,select]=useScopedState('fitting.garment','');
  const [portrait,setPortrait]=useState<Blob|null>(null),[draft,setDraft]=useState<Blob|null>(null);
  const [sheet,open]=useState<''|'photo'|'garment'>(''),[source,setSource]=useState(sources[2]),[look,setLook]=useState('');
  const [progress,setProgress]=useState<'idle'|'queued'|'running'|'failed'|'ready'>('idle'),[retryable,retry]=useState(true);
  const [result,setResult]=useState<Blob|null>(null),[error,setError]=useState(''),[photoBusy,processing]=useState(false);
  const request=useRef<AbortController|null>(null),photoVersion=useRef(0);
  const own=usePhoto(portrait)||legacy,review=usePhoto(draft),output=usePhoto(result);
  const current=selectedIds.flatMap(id=>garments.find(g=>g.id===id)??[]);
  const garment=garments.find(g=>g.id===choice)??current.find(g=>['원피스','상의','아우터','하의'].includes(g.category))??current[0];
  const busy=['queued','running'].includes(progress);
  useEffect(()=>{let alive=true;const n=photoVersion.current;fittingPortrait(mode).then(blob=>{if(alive&&photoVersion.current===n)setPortrait(blob);}).catch(e=>{if(alive)setError(message(e));});return ()=>{alive=false;request.current?.abort();photoVersion.current++;};},[mode]);
  function reset(){request.current?.abort();request.current=null;setResult(null);setProgress('idle');setError('');retry(true);}
  function pick(g:StudioGarment){reset();select(g.id);open('');}
  async function image(file:File){const version=++photoVersion.current;processing(true);setError('');
    try{const img=await prepareImage(file);if(version===photoVersion.current)setDraft(img.original);}
    catch(e){if(version===photoVersion.current)setError(message(e));}finally{if(version===photoVersion.current)processing(false);}}
  async function usePortrait(){if(!draft||photoBusy)return;processing(true);
    try{await fittingPortrait(mode,draft);reset();setPortrait(draft);setDraft(null);open('');}catch(e){setError(message(e));}finally{processing(false);}}
  function dismiss(){photoVersion.current++;setDraft(null);processing(false);open('');}
  async function run(){
    if(!adapter||!garment||!own||request.current||!adapter.categories.includes(garment.category))return;
    const controller=new AbortController();request.current=controller;const {signal}=controller;
    setError('');setProgress('queued');retry(true);
    try{
      const portraitImage=portrait??await (await fetch(own,{signal})).blob();
      const cloth=garment.image?await (await fetch(mediaUrl(garment.image.replace('/media/capsule/','/media/stage/')),{signal})).blob():await getImage(garment.id);
      if(!cloth?.type.startsWith('image/'))throw Error('의류 사진을 확인해 주세요.');
      const input=await adapter.prepare({portrait:portraitImage,garment:cloth,id:garment.id,category:garment.category},signal);
      signal.throwIfAborted();const job=await adapter.enqueue({...input,idempotencyKey:crypto.randomUUID()});
      signal.throwIfAborted();const state=await adapter.wait(job.jobId,signal,s=>{if(!signal.aborted&&(s.state==='running'||s.state==='queued'))setProgress(s.state);});
      signal.throwIfAborted();if(state.state==='failed'){retry(state.retryable);throw Error(state.reason);}
      const blob=await adapter.download(state.derivedAssetId,signal);signal.throwIfAborted();
      if(!blob.size||!blob.type.startsWith('image/'))throw Error('결과 이미지를 열 수 없어요.');
      setResult(blob);setProgress('ready');
    }catch(e){if(!signal.aborted){setError(message(e));setProgress('failed');}}finally{if(request.current===controller)request.current=null;}
  }
  const ids=source===sources[0]?selectedIds:outfits.find(o=>o.id===look)?.garmentIds??[];
  const unavailable=!adapter?'가상 피팅 모델 연결 후 이용할 수 있어요.':garment&&!adapter.categories.includes(garment.category)?'연결된 모델이 지원하지 않는 의류 분류예요.':!own?'전신 사진을 추가해 주세요.':!garment?'입어볼 옷을 골라 주세요.':'';
  return <section className="detail-view fitting-view">
    <div className="fit-pair"><Button variant="custom" aria-label={own?'전신 사진 변경':'내 전신 사진 추가'} onClick={()=>open('photo')}>{own?<img src={own} alt="내 전신 사진"/>:<span className="fit-silhouette"><BodyGuide guides={false}/><PiPlusCircle/></span>}<b>{own?'내 사진 변경':'내 사진 추가'}</b><small>전신 사진</small></Button>
      <Button variant="custom" onClick={()=>open('garment')}>{garment?<GarmentPhoto item={garment} cutout/>:<Icon name="closet"/>}<span>선택한 의류</span></Button></div>
    <ListRow label={garment?.name??'입어볼 옷 선택'} note={garment?'입어볼 옷 변경':undefined} open={()=>open('garment')}/>
    <section className="fitting-output" aria-live="polite">{output?<img src={output} alt="생성된 착용 결과"/>:<><PiScan/><strong>{progress==='running'?'착용 이미지를 만들고 있어요':progress==='queued'?'피팅 요청을 준비하고 있어요':progress==='failed'?'피팅 요청을 마치지 못했어요':'착용 결과가 여기에 표시돼요.'}</strong><small>{error||unavailable}</small></>}</section>
    {boards.length>0&&<Disclosure title="보관한 피팅 보드">{boards.map((b,i)=><div key={i} className="fitting-list">{garments.filter(g=>b.ids.includes(g.id)).map(g=><Button key={g.id} onClick={()=>pick(g)}>{g.name}</Button>)}</div>)}</Disclosure>}
    <footer className="detail-actions">{output&&<a className="fit-download" href={output} download="BELLO-fitting">결과 저장</a>}<Button variant="primary" disabled={!!unavailable||busy||!retryable} onClick={()=>void run()}>{busy?'피팅 처리 중':progress==='failed'||output?'다시 입어보기':'입어보기'}</Button><small>생성 이미지는 실제 사이즈와 착용감에 차이가 있을 수 있어요.</small></footer>
    {sheet==='photo'&&<BottomSheet title="내 전신 사진" dismissible={!photoBusy} editing onClose={dismiss}>{(review||own)&&<div className="photo-review"><img src={review||own} alt="전신 사진 미리보기"/></div>}<PhotoActions front choose={image} disabled={photoBusy}/>{error&&<p role="alert">{error}</p>}{draft&&<Button variant="primary" disabled={photoBusy} onClick={()=>void usePortrait()}>이 사진 사용</Button>}</BottomSheet>}
    {sheet==='garment'&&<BottomSheet title="입어볼 옷" onClose={dismiss}><SegmentedControl label="옷 가져오기" options={sources.map(value=>({value,label:value}))} value={source} change={setSource}/>
      {source===sources[2]?<WardrobeGrid compact colorFilter onPick={pick}/>:<>{source===sources[1]&&outfits.map(o=><ListRow key={o.id} label={o.name} open={()=>setLook(o.id)}/>)}<div className="fitting-list">{garments.filter(g=>ids.includes(g.id)).map(g=><Button key={g.id} onClick={()=>pick(g)}><GarmentPhoto item={g} cutout/><span>{g.name}</span></Button>)}</div>{!ids.length&&<p>{source===sources[0]?'현재 코디에 옷이 없어요.':outfits.length?'코디를 선택해 주세요.':'저장한 코디가 없어요.'}</p>}</>}</BottomSheet>}
  </section>;
}
