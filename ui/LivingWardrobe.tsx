import {useMemo,useState,useRef,useLayoutEffect} from 'react';
import {LayoutGroup,motion,useReducedMotion} from 'motion/react';
import {useStudio,useScopedState,type StudioGarment} from '../studio';
import {CATEGORIES} from '../domain';
import {fashionColor,matchesGarment,rankedGarmentColors} from '../fashionColors';
import {GarmentPhoto,Icon} from '../presentation';
import {GarmentTile} from '../WardrobeGrid';
import {SegmentedControl} from './controls';
import {PiGridFour,PiSquaresFour} from 'react-icons/pi';
import SearchField from './SearchField';


const noFilter={category:'',color:'',material:'',season:''};
type Filter=typeof noFilter;
type Density='전체 조망'|'갤러리'|'확대';
export default function LivingWardrobe({onPick,marked,arrival,selecting}:{onPick:(g:StudioGarment,el:HTMLButtonElement)=>void;marked?:string[];arrival:string;selecting:boolean}){
  const {garments}=useStudio();
  const [storedView,setView]=useScopedState<Density>('closet.density','전체 조망');
  const view=storedView==='확대'?'갤러리':storedView;
  const [filters,setFilters]=useScopedState<Filter>('closet.filters',noFilter);
  const [drill,setDrill]=useScopedState('closet.mapCategory','');
  const [query,setQuery]=useScopedState('closet.query','');
  const [draft,setDraft]=useState(filters),[opened,setOpened]=useState(false),[focus,setFocus]=useState(false),[limit,setLimit]=useState(24);
  const reduced=useReducedMotion(),previous=useRef(view),scrolls=useRef<Partial<Record<Density,number>>>({});
  const filtered=useMemo(()=>garments.filter(g=>(!filters.color||fashionColor(g.color,g).name===filters.color)&&(!filters.material||g.material===filters.material)&&(!filters.season||g.season===filters.season)&&(!filters.category||g.category===filters.category)&&(!query.trim()||matchesGarment(g,query))),[garments,filters,query]);
  const groups=useMemo(()=>CATEGORIES.map(category=>{
    const items=filtered.filter(g=>g.category===category);
    const ranked=rankedGarmentColors(items);
    return {category,items,cover:ranked[0]?.item,swatches:ranked.slice(0,4).map(t=>t.item.color)};
  }).filter(group=>group.items.length>0).sort((a,b)=>b.items.length-a.items.length),[filtered]);
  const options:Record<keyof Filter,string[]>={category:[...CATEGORIES],color:[...new Set(garments.map(g=>fashionColor(g.color,g).name))],material:[...new Set(garments.flatMap(g=>g.material?[g.material]:[]))],season:[...new Set(garments.flatMap(g=>g.season?[g.season]:[]))]};
  const display=selecting?'갤러리':view;
  const shown=display==='전체 조망'||selecting||!drill?filtered:filtered.filter(g=>g.category===drill);
  const effective=display!=='전체 조망'&&!selecting&&drill?{...filters,category:drill}:filters;
  function zoom(next:Density){
    const scroller=document.querySelector<HTMLElement>('main.page-closet');
    scrolls.current[view]=scroller?.scrollTop||window.scrollY;
    setView(next);setLimit(24);
  }
  useLayoutEffect(()=>{
    if(previous.current===view)return;
    previous.current=view;
    const top=scrolls.current[view]??0;
    const scroller=document.querySelector<HTMLElement>('main.page-closet');
    if(scroller&&scroller.scrollHeight>scroller.clientHeight+1)scroller.scrollTo(0,top);else window.scrollTo(0,top);
  },[view]);
  const shared=(id:string)=>reduced?undefined:'wardrobe-density-'+id;
  const colors=new Map(garments.map(g=>[fashionColor(g.color,g).name,g.color]));
  const active=Object.values(effective).filter(Boolean).length;
  return <LayoutGroup id="living-wardrobe"><div className="living-wardrobe">
    <div className="elastic-search" data-expanded={opened}>
      <div className="elastic-bar"><SearchField open={focus} setOpen={setFocus} value={query} change={v=>{setQuery(v);setLimit(24);}} label="의류 검색" placeholder="이름, 색상, 소재 검색"/>
        <button aria-expanded={opened} aria-label="검색 필터" onClick={()=>{setDraft(effective);setOpened(!opened);}}><Icon name="settings"/>{active>0&&<small>{active}</small>}</button></div>
      <div className="elastic-options" inert={!opened} aria-hidden={!opened}><div><div className="elastic-fields">
        <div><span className="field-caption">의류 유형</span><SegmentedControl scrollable label="의류 유형" value={draft.category} change={category=>setDraft({...draft,category})} options={['',...options.category].map(value=>({value,label:value==='기타'?'소품':value||'전체'}))}/></div>
        {!!colors.size&&<div><span className="field-caption">색상</span><div className="filter-swatches">{Array.from(colors,([name,hex])=><button type="button" key={name} aria-pressed={draft.color===name} onClick={()=>setDraft({...draft,color:draft.color===name?'':name})}><i style={{backgroundColor:hex}}/>{name}</button>)}</div></div>}
        {(options.material.length>0||options.season.length>0)&&<details><summary>소재 · 시즌</summary>{(['material','season'] as const).filter(key=>options[key].length).map(key=><SegmentedControl key={key} scrollable label={key==='material'?'소재':'시즌'} value={draft[key]} change={v=>setDraft({...draft,[key]:v})} options={['',...options[key]].map(value=>({value,label:value||(key==='material'?'모든 소재':'모든 시즌')}))}/>)}</details>}
        </div><div className="elastic-actions"><button onClick={()=>{setDraft(noFilter);setFilters(noFilter);setDrill('');setQuery('');setLimit(24);}}>초기화</button><button onClick={()=>{setFilters(draft);setDrill('');setLimit(24);setOpened(false);}}>필터 적용</button></div></div></div>
    </div>
    <div className="density-row">{selecting?<b>코디할 옷 선택</b>:<SegmentedControl label="옷장 보기" value={view} options={(['전체 조망','갤러리'] as const).map(value=>({value,label:<span title={value}><span className="sr-only">{value}</span>{value==='갤러리'?<PiGridFour aria-hidden="true"/>:<PiSquaresFour aria-hidden="true"/>}</span>}))} change={v=>{setDrill('');zoom(v as Density);}}/>}
      {!selecting&&display==='갤러리'&&drill&&<button className="category-back" onClick={()=>{setDrill('');zoom('전체 조망');}} aria-label="카테고리로 돌아가기"><Icon name="back" size={15}/> {drill==='기타'?'소품':drill}</button>}<small>{shown.length}벌</small></div>
    {Object.values(filters).some(Boolean)&&<button className="applied-filter" onClick={()=>{setDraft(effective);setOpened(true);}}>{Object.values(effective).filter(Boolean).map(v=>v==='기타'?'소품':v).join(' · ')} <Icon name="settings" size={15}/></button>}
    {shown.length===0?<p className="adaptive-empty">조건에 맞는 옷이 없어요.</p>:display==='전체 조망'?<div className="wardrobe-map" aria-label="카테고리별 옷장 지도">
      {groups.map(({category,items,cover,swatches})=><motion.button layout="position" key={category} type="button" aria-label={(category==='기타'?'소품':category)+' '+items.length+'벌 보기'} onClick={()=>{setDrill(category);zoom('갤러리');}}>
        <span>{category==='기타'?'소품':category} <small>{items.length}</small></span>
        {cover&&<motion.div layoutId={shared(cover.id)} transition={{duration:.36}}><GarmentPhoto item={cover} cutout/></motion.div>}
        <i aria-hidden="true">{swatches.map((c,index)=><em key={index} style={{background:c}}/>)}</i>
      </motion.button>)}
    </div>:<div className="wc-grid density-grid">{shown.slice(0,limit).map(g=><motion.div key={g.id} layoutId={shared(g.id)} transition={{type:'spring',duration:.44,bounce:.06}}><GarmentTile item={g} selected={marked?marked.includes(g.id):undefined} shared={!selecting} entering={arrival===g.id} choose={el=>onPick(g,el)}/></motion.div>)}</div>}
    {display!=='전체 조망'&&shown.length>limit&&<button className="identity-action" onClick={()=>setLimit(limit+24)}>옷 더 보기</button>}
  </div></LayoutGroup>;
}
