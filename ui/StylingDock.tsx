import {useLayoutEffect,useRef,useState} from 'react';
import {PiCaretLeft,PiCaretRight,PiCoatHanger,PiGridFour,PiStackSimple,PiSlidersHorizontal} from 'react-icons/pi';
import {CATEGORIES,categoryLabel} from '../domain';
import {matchesGarment} from '../fashionColors';
import {GarmentPhoto} from '../presentation';
import type {StudioGarment} from '../studio';
import {GarmentTile} from '../WardrobeGrid';
import {SegmentedControl} from './controls';
import './stylingDock.css';

export function GarmentStack({items,value,change}:{items:StudioGarment[];value:string;change:(id:string)=>void}){
  const rail=useRef<HTMLDivElement>(null);
  const index=Math.max(0,items.findIndex(g=>g.id===value));
  const listKey=items.map(item=>item.id).join('|');
  const selectedIndex=useRef(index);selectedIndex.current=index;
  function paintDepth(el:HTMLDivElement){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const cards=Array.from(el.children) as HTMLElement[];
    const step=cards[1]?cards[1].offsetLeft-cards[0].offsetLeft:el.clientWidth;
    if(!step)return;
    const center=el.scrollLeft/step;
    cards.forEach((card,i)=>{
      const offset=Math.max(-2,Math.min(2,i-center)),distance=Math.abs(offset);
      // Coverflow: the candidate in the middle faces you, the others turn toward it as they step back.
      card.style.transform='translateZ('+(-62*distance)+'px) rotateY('+(-12*Math.max(-1,Math.min(1,offset)))+'deg) scale('+(1-.13*distance)+')';
      card.style.opacity=String(1-.27*distance);
    });
  }
  useLayoutEffect(()=>{
    const el=rail.current,card=el?.children[selectedIndex.current] as HTMLElement|undefined;
    if(el&&card){el.scrollLeft=card.offsetLeft-(el.clientWidth-card.offsetWidth)/2;paintDepth(el);}
  },[listKey]);
  function scrollTo(i:number){
    const el=rail.current,card=el?.children[i] as HTMLElement|undefined;
    if(!el||!card)return;
    el.scrollTo({left:card.offsetLeft-(el.clientWidth-card.offsetWidth)/2,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    if(Math.abs(el.scrollLeft-(card.offsetLeft-(el.clientWidth-card.offsetWidth)/2))<2)change(items[i].id);
  }
  return <div className="styling-stack" aria-label="가로 의류 스택">
    <div ref={rail} className="styling-rail" tabIndex={0} aria-label="후보 넘기기" onKeyDown={e=>{
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();scrollTo(Math.max(0,Math.min(items.length-1,index+(e.key==='ArrowRight'?1:-1))));}
    }} onScroll={e=>{
      const el=e.currentTarget;paintDepth(el);
      const first=el.children[0] as HTMLElement,second=el.children[1] as HTMLElement;
      if(!first||!second)return;
      const i=Math.max(0,Math.min(items.length-1,Math.round(el.scrollLeft/(second.offsetLeft-first.offsetLeft))));
      if(items[i].id!==value)change(items[i].id);
    }}>{items.map((g,i)=><button key={g.id} type="button" className="stack-piece" data-depth={Math.min(2,Math.abs(i-index))} aria-label={g.name+' 미리보기'} aria-pressed={i===index} onClick={()=>scrollTo(i)}><GarmentPhoto item={g} cutout/></button>)}</div>
    <div className="stack-caption"><button type="button" aria-label="이전 후보" disabled={!index} onClick={()=>scrollTo(index-1)}><PiCaretLeft/></button><span aria-live="polite">{items[index]?.name} <small>{items[index]?.ownership==='candidate'?'위시리스트 · ':items[index]?.ownership==='temporary'?'임시 · ':''}{items.length?index+1:0} / {items.length}</small></span><button type="button" aria-label="다음 후보" disabled={index>=items.length-1} onClick={()=>scrollTo(index+1)}><PiCaretRight/></button></div>
  </div>;
}

type Props={hidden:boolean;items:StudioGarment[];ids:string[];toggle:(id:string)=>void;open:boolean;setOpen:(v:boolean)=>void;register:()=>void};
export function StylingDock({hidden,items,ids,toggle,open,setOpen,register}:Props){
  const [source,setSource]=useState('owned'),[category,setCategory]=useState(''),[query,setQuery]=useState('');
  const [gallery,setGallery]=useState(true),[focus,setFocus]=useState(''),[limit,setLimit]=useState(30);
  const [filters,setFilters]=useState(false);
  const sourceItems=items.filter(g=>(g.ownership??'owned')===source);
  const shown=sourceItems.filter(g=>(!category||g.category===category)&&(!query.trim()||matchesGarment(g,query.trim())));
  const selected=shown.find(g=>g.id===focus)??shown[0];
  const sources=[{value:'owned',label:'내 옷'},{value:'candidate',label:'위시리스트'},...(items.some(g=>g.ownership==='temporary')?[{value:'temporary',label:'임시 상품'}]:[])];
  return <div className="styling-dock" hidden={hidden} data-open={open}>
    <button className="styling-dock-handle" aria-expanded={open} aria-controls="styling-dock-content" onClick={()=>setOpen(!open)}><PiCoatHanger/>{open?'옷장 접기':'옷장에서 고르기'}</button>
    <div id="styling-dock-content" hidden={!open}>
      <SegmentedControl label="선택할 옷장" options={sources} value={source} change={v=>{setSource(v);setCategory('');setFocus('');setLimit(30);}}/>
      <div className="styling-search"><input type="search" aria-label="코디 의류 검색" placeholder="이름, 색상, 소재, 브랜드" value={query} onChange={e=>{setQuery(e.target.value);setLimit(30);}}/><button aria-label="카테고리 필터" aria-expanded={filters} onClick={()=>setFilters(!filters)}><PiSlidersHorizontal/></button>
      <button aria-label={gallery?'스택으로 보기':'갤러리로 보기'} onClick={()=>setGallery(!gallery)}>{gallery?<PiStackSimple/>:<PiGridFour/>}</button></div>
      {filters&&<SegmentedControl scrollable label="코디 카테고리" value={category} options={['',...CATEGORIES.filter(c=>sourceItems.some(g=>g.category===c))].map(c=>({value:c,label:categoryLabel(c)||'전체'}))} change={v=>{setCategory(v);setFocus('');setLimit(30);}}/>}
      {!shown.length?<p className="styling-dock-empty">{sourceItems.length?'조건에 맞는 의류가 없어요.':<button onClick={register}>의류 등록</button>}</p>:gallery?<div className="styling-grid">{shown.slice(0,limit).map(g=><GarmentTile key={g.id} item={g} selected={ids.includes(g.id)} choose={()=>toggle(g.id)}/>)}{limit<shown.length&&<button onClick={()=>setLimit(limit+30)}>더 보기</button>}</div>:
      <><GarmentStack items={shown} value={selected.id} change={setFocus}/><button className="styling-stack-use" onClick={()=>toggle(selected.id)}>{ids.includes(selected.id)?'코디에서 빼기':'코디에 추가'}</button></>}
    </div></div>;
}
