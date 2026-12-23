import {canWear} from "../availability.ts";
import {UserMessage} from './UserMessage';
import {ReferenceStyling} from '../ReferenceStylingView';
import type {ReferenceSession} from '../referenceStyling';
import {ShoppingReview} from './ShoppingReview';
import type {ShoppingSubject} from '../shoppingAttachment';
import type {Conditions} from '../lookEngine';
import {useOutfitHistory} from '../outfitHistory';
import {BelloSymbol} from '../ui/BelloSymbol';
import {LivingSignature} from '../ui/LivingSignature';
import {GarmentTools} from '../ui/GarmentTools';
import {productLinkDetails} from '../purchaseReview';
import {useEffect,useId,useRef,useState} from 'react';
import {endActivity,setActivity} from '../ui/intelligence';
import {motion,useReducedMotion} from 'motion/react';
import {PiPushPin,PiSunHorizon,PiPalette,PiArrowsClockwise,PiInfo} from 'react-icons/pi';
import type {Garment} from '../domain';
import {useScopedState,useStudio} from '../studio';
import {Button,IconButton} from '../ui/controls';
import {Select} from '../ui/choices';
import {SignatureResponse} from '../ui/SignatureResponse';
import LookThumbnail from '../LookThumbnail';
import {PaintField} from '../ui/PaintField';
import {GarmentPhoto,Icon,message} from '../presentation';
import {fashionColor} from '../fashionColors';
import {harmony,matchLook,methods,type Method} from '../paletteHarmony';
import {wardrobeTools} from './outfitAgent';
import type {UIBlock} from './uiBlocks';
import {BlockView} from './BlockView';
import {useCurrentWorkContext} from './workContext';
import {RULE_SOURCE} from './conversationAgent';

export type Exchange = {pair?:import("./wardrobeFollowup").PairState;pairRequest?:string;reference?:ReferenceSession;shopping?:ShoppingSubject;shoppingWeather?:Conditions['weather'];id:string;question:string;answer:string;retry?:boolean;streamed?:boolean;source?:string;ids?:string[];reason?:string;weather?:string;method?:Method;colors?:string[];kind?:'outfit'|'wardrobe';followup?:'memory'|'register'|'candidates';products?:{title:string;url:string}[];
  /** where the person was when asking (STEP 02 context contract) */
  context?:{kind:string;label:string};scope?:'task'|'general';
  /** the agent task this answer closed (agent/agentTasks.ts) */
  taskId?:string;
  /** verified generative UI blocks (agent/uiBlocks.ts) */
  blocks?:UIBlock[]};
const followups={memory:'기억 관리',register:'옷 등록하기',candidates:'위시리스트에서 보기'} as const;
type Actions={openShoppingCanvas?:()=>void;navigate:(page:string)=>void;update:(id:string,patch:Partial<Exchange>)=>void;apply:(ids:string[])=>boolean;close:()=>void;ask:(q:string)=>void;busy:boolean};
function OutfitResult({row,items,update,apply,close,busy,navigate}:Actions & {row:Exchange;items:Garment[]}) {
  const {stylingGarments:all,garments:owned,setActiveGarmentId,saveLook,outfits,notify}=useStudio();
  const garments=all.filter(g=>owned.includes(g)||items.some(item=>item.id===g.id));
  const journal=useOutfitHistory();
  const [pins,setPins]=useScopedState<string[]>('look.pinned',[]);
  const [selection,select]=useState(''),[palette,showPalette]=useState(false),[saving,setSaving]=useState(false);
  const [tool,setTool]=useState<HTMLElement|null>(null),[swapping,setSwapping]=useState(false);
  const selected=items.find(g=>g.id===selection);
  const ids=items.map(g=>g.id),locked=ids.filter(id=>pins.includes(id));
  const complete=wardrobeTools.verify_outfit(ids,garments,locked);
  const saved=outfits.some(o=>o.garmentIds.length===ids.length && ids.every(id=>o.garmentIds.includes(id)));
  const actual=Array.from(new Set(items.map(g=>g.color))).slice(0,5);
  const pigments=row.colors??actual;
  const candidates=selected?garments.filter(g=>g.category===selected.category && !ids.includes(g.id) && canWear(g)):[];
  function revise(next:string[],extra:Partial<Exchange>={}) {
    if(!wardrobeTools.verify_outfit(next,garments.filter(g=>canWear(g)),locked)){notify('현재 옷장에서 이 조합을 적용할 수 없어요.');return;}
    update(row.id,{ids:next,reason:undefined,colors:undefined,...extra});
  }
  async function save() {
    if(!complete||saving||saved)return;
    setSaving(true);
    try {await saveLook(items.slice(0,2).map(g=>g.name).join(' · '),ids);notify('저장한 코디에 담았어요.');}
    catch(e){notify(message(e));}finally{setSaving(false);}
  }
  function usePalette(method:Method) {
    const tones=harmony(selected?.color??row.colors?.[0]??items[0].color,method);
    const next=matchLook(garments,ids,tones,locked,.5).map(g=>g.id);
    revise(next,{method,colors:tones});select('');
    if(next.length===ids.length&&ids.every(id=>next.includes(id)))notify('이 옷장에서는 현재 조합이 가장 가까워요.');
  }
  return <div className="dialogue-result">
    <div className="dialogue-composition"><div className="dialogue-stage"><LookThumbnail items={items} portrait select={(id,el)=>{select(id);setTool(el);setSwapping(false);}} selected={selection}/></div>
      <div className="dialogue-detail">
        <Button onClick={()=>showPalette(!palette)} aria-expanded={palette}><PiPalette/>팔레트 변경</Button>
      </div></div>
    {(row.colors || palette || /색|배색|팔레트|톤온톤|톤인톤/.test(row.question)) && <div className="dialogue-pigments"><span><PaintField colors={pigments} preset="chat"/></span><small>{row.colors?'추천 배색 · ':'코디 색상 · '}{pigments.map(hex=>fashionColor(hex).name).join(' · ')}</small></div>}
    {palette && <div className="dialogue-inline"><Select aria-label="추천 배색" value={row.method??''} onValueChange={m=>{if(methods.includes(m as Method))usePalette(m as Method);}}><option value="" disabled>배색 선택</option>{methods.map(m=><option key={m}>{m}</option>)}</Select></div>}
    {selected&&tool?.isConnected&&<GarmentTools anchor={tool} label={selected.name+' 추천 도구'} close={()=>setTool(null)}>
      <button title="고정" aria-label="이 옷 고정" aria-pressed={locked.includes(selected.id)} onClick={()=>{if(!journal.capture().ids.includes(selected.id)){notify('현재 코디에 적용한 후 고정해 주세요.');return;}journal.checkpoint('고정 변경');setPins(prev=>prev.includes(selected.id)?prev.filter(id=>id!==selected.id):[...prev,selected.id]);}}><PiPushPin/></button>
      <button title="교체" aria-label="이 옷만 교체" disabled={locked.includes(selected.id)} onClick={()=>{setSwapping(true);setTool(null);}}><PiArrowsClockwise/></button>
      <button title="상품 정보" aria-label="상품 정보" onClick={()=>{setActiveGarmentId(selected.id);close();navigate('garment');}}><PiInfo/></button>
    </GarmentTools>}
    {selected&&swapping&&!locked.includes(selected.id)&&<div className="dialogue-inline"><b>{selected.name} 교체</b><div className="dialogue-candidates">{candidates.length?candidates.map(g=><Button key={g.id} aria-label={g.name+'로 교체'} onClick={()=>{revise(ids.map(id=>id===selected.id?g.id:id));select(g.id);setSwapping(false);}}><GarmentPhoto item={g} cutout/><span>{g.name}</span></Button>):<small>교체할 같은 종류의 옷이 없어요.</small>}</div>
    </div>}

    <div className="dialogue-actions"><Button disabled={!complete||busy} onClick={()=>{if(apply(ids))close();}}>코디 적용<Icon name="check"/></Button>
      <IconButton aria-label={saved?'저장됨':'코디 저장'} aria-pressed={saved} disabled={saved||saving||!complete} onClick={()=>void save()}><Icon name={saved?'saved-mark':'save'}/></IconButton></div>
  </div>;
}
export function Conversation({rows,pending,partial,status,close,update,apply,ask,busy,navigate,openShoppingCanvas}:Actions & {rows:Exchange[];pending:string;partial:string;status?:string}) {
  const activity='chat:'+useId();
  const working=!!pending&&(busy||!!partial);
  const phase=!working?null:partial?'responding':'thinking';
  useEffect(()=>{if(phase)setActivity(activity,phase);},[phase,activity]);
  useEffect(()=>{if(!working)endActivity(activity,'done');},[working,activity]);
  useEffect(()=>()=>endActivity(activity,'cancelled'),[activity]);
  const {stylingGarments:garments}=useStudio();const reduced=useReducedMotion();
  const last=rows.at(-1)?.id;
  const historyOnEntry=useRef(new Set(rows.map(row=>row.id)));
  const work=useCurrentWorkContext();
  const {notify}=useStudio();
  return <>
    {rows.at(-1)?.source==='옷장 추천 엔진'&&<small className="focus-status">AI에 연결되지 않아 내 옷장 정보로 추천했어요.</small>}
    {rows.map((row,index)=>{const items=(row.ids??[]).flatMap(id=>garments.find(g=>g.id===id)??[]);
      // Mark only real moves: the previous turn that carried a screen context was elsewhere.
      const moved=row.context&&rows.slice(0,index).reverse().find(r=>r.context)?.context?.label!==row.context.label;
      return <motion.article key={row.id} data-turn data-arrive={!historyOnEntry.current.has(row.id)||undefined} initial={reduced?false:{opacity:0,y:4}} animate={{opacity:1,y:0}}>
      {moved&&row.scope==='task'&&<p className="context-shift">{row.context!.label}</p>}
      <UserMessage text={row.question} shopping={row.shopping} photoKey={row.reference?.photoKey}/><div className="dialogue-answer">{row.kind==='outfit'&&row.id===last&&!historyOnEntry.current.has(row.id)&&wardrobeTools.verify_outfit(row.ids??[],items,[])?<LivingSignature moment="outfit" small/>:<BelloSymbol/>}<div><SignatureResponse identity={row.id} text={row.answer} historical={historyOnEntry.current.has(row.id)} streamed={row.streamed} phase={row.id===last?'complete':'idle'}/></div></div>
      {row.reference&&<ReferenceStyling session={row.reference} question={row.question} change={reference=>update(row.id,{reference})} openCanvas={openShoppingCanvas??(()=>navigate('direct'))}/>}
      {row.shopping&&<ShoppingReview subject={row.shopping} question={row.question} weather={row.shoppingWeather} change={shopping=>update(row.id,{shopping})} openCanvas={openShoppingCanvas??(()=>navigate('direct'))}/>}
      {row.products?.filter(p=>productLinkDetails(p.url)).map(p=><a className="dialogue-product" key={p.url} href={p.url} target="_blank" rel="noreferrer">{p.title}</a>)}
      {row.followup&&Object.hasOwn(followups,row.followup)&&<Button onClick={()=>{close();navigate(row.followup!);}}>{followups[row.followup]}</Button>}
      {row.retry && <Button disabled={busy} onClick={()=>ask(row.question)}>다시 요청</Button>}
      {row.weather && <p className="dialogue-weather"><PiSunHorizon/>{row.weather}</p>}
      {row.kind==='outfit'&&items.length>0 && <OutfitResult row={row} items={items} {...{close,update,apply,ask,busy,navigate}}/>}
      {row.source===RULE_SOURCE&&<small className="answer-source">{RULE_SOURCE}</small>}
      {row.blocks?.map((block,i)=><BlockView key={i} block={block} work={work} applied={result=>{notify(result.message);if(result.ok)close();}}/>)}
      {row.kind==='wardrobe'&&items.length>0 && <div className="dialogue-found">{items.map(g=><figure key={g.id}><GarmentPhoto item={g}/><figcaption>{g.name}</figcaption></figure>)}</div>}
    </motion.article>;})}
    {pending && <article data-turn><UserMessage text={pending}/><div className="dialogue-answer" aria-busy={busy}><LivingSignature moment="thinking" small/><SignatureResponse identity={'pending:'+rows.length+pending} phase={partial?'streaming':busy?'thinking':'idle'} text={partial||status||'옷장을 확인하고 있어요…'}/></div></article>}</>;
}
