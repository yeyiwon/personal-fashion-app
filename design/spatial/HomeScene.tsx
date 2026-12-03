import {useEffect,useState} from 'react';
import {Bookmark,Check,ArrowLeft,ArrowRight,Plus,MapPin,RefreshCw} from 'lucide-react';
import {AnimatePresence,motion,useReducedMotion} from 'motion/react';
import type {Direction} from './material';
import {sampleOutfits} from '../../sample';
import type {StudioGarment} from '../../studio';
import type {Sky,Reading} from '../../homeWeatherData';
import {WeatherArt} from '../../ui/WeatherArt';
import CompactWeather from '../../ui/CompactWeather';
import LookThumbnail from '../../LookThumbnail';
import {GarmentPhoto} from '../../presentation';
import {BelloSymbol} from '../../ui/BelloSymbol';

const lookNames=['Wine & Stone','Sand Tailoring','Graphite Layers','Navy & Graphite','Washed Denim'];
const conditions:Partial<Record<Sky,[string,number,number,number,number,number,number]>>={
  sun:['맑음',12,10,15,6,7.2,0],cloud:['구름 조금',11,9,13,7,9,20],rain:['비',9,7,11,7,14,85],
  snow:['눈',0,-3,2,-3,11,75],moon:['맑은 밤',6,4,12,4,5.4,0],
};
export function Weather({sky,cycle,live}:{sky:Sky;cycle:()=>void;live:boolean}){
  const [condition,degrees,feels,high,low,windKph,rain]=conditions[sky]!;
  const reading:Reading={label:'서울',sky,condition,degrees,feels,high,low,windKph,rain,at:0,code:sky==='cloud'?2:undefined};
  const reduced=useReducedMotion();
  return <section className="weather-surface" aria-label="서울 날씨 시안">
    <div className="weather-place"><MapPin size={12}/>서울 <span>날씨 시안</span></div>
    <button className="weather-current" onClick={cycle} title="다음 날씨 시안" aria-label={'다음 날씨 시안 · 현재 '+condition}>
      <span className="weather-object"><AnimatePresence initial={false}><motion.span key={sky} initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:reduced||!live?0:.28}}><WeatherArt reading={reading}/></motion.span></AnimatePresence></span>
      <strong>{degrees}°</strong><span>{condition}<small>최고 {high}° · 최저 {low}°</small></span>
    </button><CompactWeather reading={reading}/>
  </section>;
}
type Props={direction:Direction;items:StudioGarment[];sample:boolean;look:number;switchLook:(i:number)=>void;register:()=>void;sky:Sky;cycle:()=>void;live:boolean;saved:boolean;save:()=>void;sampleMode:()=>void};
export function HomeScene({direction,items,sample,look,switchLook,register,sky,cycle,live,saved,save,sampleMode}:Props){
  const [selected,setSelected]=useState<string>();
  const detail=items.find(g=>g.id===selected);
  const closeup=detail??items[0];
  const title=sample?lookNames[look]:'My Wardrobe';
  useEffect(()=>{setSelected(undefined);},[look,sample]);
  return <div className="home-layout">
    <section className="look-copy">
      <p className="context-label"><span className="status-dot"/>{sample?'샘플 옷장':'프리뷰 옷장'}<span className="context-line"/>{items.length? '오늘의 코디':'첫 번째 옷'}</p>
      <h1 className="look-title" lang="en">{title.split(' ').map((s,i)=><span key={i}>{s} </span>)}</h1>
      {items.length>0?<><h2>{sample?sampleOutfits[look].name:'등록한 의류'}</h2>
        <div className="item-palette" aria-label="코디 대표색">{items.map(g=><i key={g.id} style={{background:g.color}} title={g.name}/>)}</div>
        <div className="look-actions">{sample&&<button onClick={()=>switchLook((look+1)%lookNames.length)}><RefreshCw size={15}/>다른 코디</button>}
          <button onClick={save} aria-pressed={saved}>{saved?<Check size={15}/>:<Bookmark size={15}/>} {saved?'저장됨':'저장'}</button></div>
      </>:<><h2>첫 번째 옷을 만나볼까요?</h2><p>자주 입는 옷 한 벌부터 담아보세요.</p><button className="primary-action" onClick={register}><Plus size={16}/>옷 등록</button><button className="text-action" onClick={sampleMode}>샘플 코디 보기</button></>}
    </section>
    <div className="stage-art" data-flip="outfit" aria-label="의류 작업 공간">
      {items.length?<LookThumbnail items={items} selected={selected} select={id=>setSelected(s=>s===id?undefined:id)}/>:<div className="empty-pearl"><BelloSymbol/></div>}
      {direction==='C'&&closeup&&<figure className="fabric-study">
        <div><GarmentPhoto item={closeup} cutout/></div>
        <figcaption>{closeup.name} · 디테일</figcaption>
      </figure>}
    </div>
    <aside className="look-sidebar">
      <Weather sky={sky} cycle={cycle} live={live}/>
      {items.length>0&&<section className="piece-index"><header><h2>코디 구성</h2><small>{items.length}벌</small></header>
        <div className="piece-list">{items.map(g=><button key={g.id} aria-pressed={selected===g.id} onClick={()=>setSelected(s=>s===g.id?undefined:g.id)}><GarmentPhoto item={g} cutout/><span>{g.name}<small>{g.category}</small></span></button>)}</div></section>}
    </aside>
    <div className="stage-caption" aria-live="polite">{detail?<><span>{detail.category}</span><strong>{detail.name}</strong>{detail.material&&<small>{detail.material}</small>}</>:<><span>{sample?'LOOK':'WARDROBE'}</span><strong>{sample?String(look+1).padStart(2,'0'):String(items.length)}</strong><small>{sample?' / '+String(lookNames.length).padStart(2,'0'):'벌'}</small></>}
      {sample&&<div><button className="icon-btn" aria-label="이전 코디" onClick={()=>switchLook((look+lookNames.length-1)%lookNames.length)}><ArrowLeft size={16}/></button><button className="icon-btn" aria-label="다음 코디" onClick={()=>switchLook((look+1)%lookNames.length)}><ArrowRight size={16}/></button></div>}
    </div>
  </div>;
}
