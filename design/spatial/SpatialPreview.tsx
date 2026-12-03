import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Camera,Check,Plus,SlidersHorizontal} from 'lucide-react';
import {BrandWordmark} from '../../ui/BrandWordmark';
import {BelloSymbol} from '../../ui/BelloSymbol';
import {sampleGarments,sampleOutfits} from '../../sample';
import {destinations} from '../../productEvidence';
import {listGarments} from '../../storage';
import type {StudioGarment} from '../../studio';
import type {Sky} from '../../homeWeatherData';
import NavigationRail from '../../NavigationRail';
import {Atmosphere} from './Atmosphere';
import {HomeScene} from './HomeScene';
import {Intake} from './Intake';
import Settings,{skies} from './Settings';
import FloatingChat from './FloatingChat';
import {directions,initialTuning,tokens,type Direction} from './material';

type Scene='home'|'welcome';
function readAddress(){
  const p=new URLSearchParams(location.search);
  return {dir:directions.find(d=>d.id===p.get('direction'))?.id??'B',scene:(p.get('scene')==='welcome'?'welcome':'home') as Scene};
}
const initial=readAddress();
const keyOf=(items:StudioGarment[])=>items.map(g=>g.id).join('/');
function favoriteKeys():string[]{try{const s:unknown=JSON.parse(localStorage.getItem('bello.spatial.looks')??'[]');return Array.isArray(s)?s.filter(x=>typeof x==='string'):[];}catch{return [];}}
export default function SpatialPreview(){
  const [dir,setDir]=useState<Direction>(initial.dir),[scene,setScene]=useState<Scene>(initial.scene);
  const [tuning,setTuning]=useState(initialTuning),[settings,setSettings]=useState(false);
  const [chat,setChat]=useState(false),[sheet,setSheet]=useState(false),[sample,setSample]=useState(()=>{try{return localStorage.getItem('bello.spatial.wardrobe')!=='personal';}catch{return true;}});
  const [step,setStep]=useState(0),[name,setName]=useState(''),[look,setLook]=useState(0);
  const [personal,setPersonal]=useState<StudioGarment[]>([]),[sky,setSky]=useState<Sky>('cloud');
  const [saved,setSaved]=useState(favoriteKeys),[notice,setNotice]=useState('');
  const viewport=useRef<HTMLElement>(null),oldFrame=useRef<DOMRect|null>(null);
  const tuningTrigger=useRef<HTMLButtonElement>(null), sheetTrigger=useRef<HTMLElement|null>(null);
  const refresh=useCallback(()=>listGarments().then(list=>setPersonal(list.filter(g=>!g.ownership||g.ownership==='owned'))).catch(()=>setNotice('이 기기의 프리뷰 옷장을 읽지 못했어요.')),[]);
  useEffect(()=>{void refresh();},[refresh]);
  useEffect(()=>{try{localStorage.setItem('bello.spatial.wardrobe',sample?'sample':'personal');}catch{/* May be unavailable in private browsing. */}},[sample]);
  const items=useMemo(()=>sample?sampleOutfits[look].garmentIds.flatMap(id=>sampleGarments.find(g=>g.id===id)??[]):personal.slice(0,8),[look,sample,personal]);
  useEffect(()=>{
    const url=new URL(location.href);url.searchParams.set('direction',dir);url.searchParams.set('scene',scene);
    history.replaceState(history.state,'',url);
  },[dir,scene]);
  useEffect(()=>{try{localStorage.setItem('bello.spatial.tuning.v1',JSON.stringify(tuning));}catch{/* settings still work in memory */}},[tuning]);
  useEffect(()=>{
    const style=document.documentElement.style;
    const props=Object.entries(tokens(tuning));for(const [key,value] of props)style.setProperty(key,String(value));
    return ()=>{for(const [key] of props)style.removeProperty(key);};
  },[tuning]);
  useEffect(()=>{
    if(!notice)return;const id=setTimeout(()=>setNotice(''),3400);return ()=>clearTimeout(id);
  },[notice]);
  const restore=()=>{if(history.state?.spatialChat)setChat(true);else setChat(false);};
  useEffect(()=>{window.addEventListener('popstate',restore);return ()=>window.removeEventListener('popstate',restore);},[]);
  function changeChat(open:boolean){
    if(open&&!chat){setSettings(false);if(!history.state?.spatialChat)history.pushState({...history.state,spatialChat:true},'');}
    if(!open&&chat&&history.state?.spatialChat)history.back();
    setChat(open);
  }
  function openSheet(){sheetTrigger.current=document.activeElement as HTMLElement|null;setSettings(false);setSheet(true);}
  function closeSheet(){setSheet(false);requestAnimationFrame(()=>{if(sheetTrigger.current?.isConnected)sheetTrigger.current.focus({preventScroll:true});});}
  function changeDirection(next:Direction){
    if(dir===next)return;
    oldFrame.current=viewport.current?.querySelector('[data-flip]')?.getBoundingClientRect()??null;
    setDir(next);
  }
  useLayoutEffect(()=>{
    const el=viewport.current?.querySelector<HTMLElement>('[data-flip]'),from=oldFrame.current;oldFrame.current=null;
    if(!el||!from||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const to=el.getBoundingClientRect();if(!to.width||!to.height)return;
    const move=el.animate([{translate:(from.x+from.width/2-to.x-to.width/2)+'px '+(from.y+from.height/2-to.y-to.height/2)+'px',scale:String(Math.min(1.12,Math.max(.89,from.width/to.width)))},{translate:'0 0',scale:'1'}],{duration:360,easing:'cubic-bezier(.2,.75,.25,1)'});
    return ()=>move.cancel();
  },[dir]);
  function chooseScene(next:Scene){setScene(next);setSettings(false);setSheet(false);viewport.current?.scrollTo({top:0});}
  function saveLook(){
    const id=keyOf(items),next=saved.includes(id)?saved.filter(x=>x!==id):[...saved,id];
    try{localStorage.setItem('bello.spatial.looks',JSON.stringify(next));setSaved(next);}
    catch{setNotice('시안의 코디를 이 기기에 저장하지 못했어요.');}
  }
  const cycle=()=>setSky(skies[(skies.findIndex(([s])=>s===sky)+1)%skies.length][0]);
  const closeSettings=()=>{setSettings(false);tuningTrigger.current?.focus();};
  function destination(page:string){
    if(page==='home')return location.href;
    const url=new URL('./',location.href);
    url.searchParams.set('agent-preview',sample?'sample':'personal');
    url.hash='/'+page;
    return url.href;
  }
  const toolsHidden=scene!=='home'||sheet||settings||chat;
  const direction=directions.find(d=>d.id===dir)!;
  return <div className="sp-shell" style={tokens(tuning)} data-dir={dir} data-material={tuning.material} data-settings={settings} data-chat={chat} data-scene={scene} data-motion={tuning.values.speed>0}>
    <Atmosphere direction={dir} tuning={tuning} paused={chat||sheet}/>
    <div className="design-board" inert={chat||sheet}>
      <header className="studio-mast"><div className="mast-brand"><BrandWordmark/><span>공간 프리뷰</span></div>
        <nav className="direction-lens" aria-label="디자인 방향" style={{'--slot':'ABC'.indexOf(dir)} as React.CSSProperties}>
          {directions.map(d=><button key={d.id} aria-label={d.id+'. '+d.name} aria-pressed={dir===d.id} onClick={()=>changeDirection(d.id)}><b>{d.id}</b><span>{d.name}</span></button>)}
        </nav>
        <button className="tuning-trigger" aria-expanded={settings} ref={tuningTrigger} onClick={()=>setSettings(s=>!s)}><SlidersHorizontal size={16}/><span>공간 조정</span></button>
      </header>
      <main className="studio-work" ref={viewport}>
        <div className="scene-bar"><div className="scene-tabs" aria-label="비교 장면">
          <button aria-pressed={scene==='home'} onClick={()=>chooseScene('home')}>홈</button><button aria-pressed={scene==='welcome'} onClick={()=>chooseScene('welcome')}>온보딩</button></div>
          <button className="register-trigger" onClick={openSheet}><Plus size={15}/>옷 등록</button>
        </div>
        {scene==='home'?<HomeScene direction={dir} items={items} sample={sample} look={look} switchLook={setLook} register={openSheet} sky={sky} cycle={cycle} live={!sheet&&!chat} saved={saved.includes(keyOf(items))} save={saveLook} sampleMode={()=>setSample(true)}/>:
        <section className="welcome-space">
          <div className="welcome-label"><span>첫 시작</span><span>{step+1} / 3</span></div>
          <div className="welcome-light" data-flip="pearl"><BelloSymbol/></div>
          <div className="welcome-question" key={step}><h1>{['만나서 반가워요.','어떻게 불러드릴까요?',(name.trim()?name.trim()+'님의':'나의')+' 첫 번째 옷.'][step]}</h1>
            {step===0?<p>오늘 입을 옷을 함께 골라봐요.</p>:step===1?<label className="name-line"><span>이름 또는 별명 · 선택</span><input value={name} maxLength={24} onChange={e=>setName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229)setStep(2);}}/></label>:<p>사진 한 장이나 상품 링크로 옷장을 시작해요.</p>}
          </div><div className="welcome-actions">{step>0&&<button className="icon-btn" aria-label="이전 단계" onClick={()=>setStep(s=>s-1)}><ArrowLeft size={18}/></button>}
            <button className="primary-action" onClick={()=>{if(step<2)setStep(s=>s+1);else openSheet();}}>{step===0?'시작하기':step===1?'다음':'첫 옷 등록'}{step===2?<Camera size={16}/>:<ArrowRight size={16}/>}</button>
            <button className="text-action" onClick={()=>{setSample(false);chooseScene('home');}}>건너뛰기</button></div>
        </section>}
      </main>
      {settings&&<div onKeyDown={e=>{if(e.key==='Escape')closeSettings();}}><Settings tuning={tuning} set={setTuning} sky={sky} weather={setSky} sample={sample} wardrobe={setSample} close={closeSettings}/></div>}
      <footer className="direction-note" aria-label="현재 디자인"><i/>{direction.name}<small>{direction.ko}</small></footer>
    </div>
    <div className="sp-dock" data-resting={toolsHidden} inert={toolsHidden} aria-hidden={toolsHidden}>
      <NavigationRail active="home" homeColors={items.map(g=>g.color)} hrefFor={destination} follow={(e,page)=>{
        if(page==='home'&&!e.metaKey&&!e.ctrlKey){e.preventDefault();window.scrollTo({top:0,behavior:'instant'});}
      }}/>
    </div>
    <FloatingChat show={scene==='home'&&!sheet&&!settings||chat} open={chat} change={changeChat} items={items}/>
    {sheet&&<Intake close={closeSheet} saved={item=>{void refresh();setSample(false);setScene('home');setNotice(item?destinations[item.ownership??'owned']+'로 저장했어요.':'등록 내용을 저장했어요.');}}/>}
    {notice&&<div className="sp-notice" role="status"><Check size={14}/>{notice}</div>}
  </div>;
}
