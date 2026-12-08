import {useMemo,useState,useRef,useLayoutEffect} from 'react';
import {AnimatePresence,LayoutGroup,motion,useReducedMotion} from 'motion/react';
import {useScopedState,type StudioGarment} from '../studio';
import {CATEGORIES,type Category} from '../domain';
import {fashionColor,matchesGarment} from '../fashionColors';
import {GarmentPhoto,Icon} from '../presentation';
import {ProductTile} from '../WardrobeGrid';
import {SegmentedControl} from './controls';
import {PiGridFour,PiLayout} from 'react-icons/pi';
import {lensSpring} from './livingMaterial';
import type {ReactNode} from 'react';
import SearchField from './SearchField';


const noFilter={category:'',color:'',material:'',season:''};
type Filter=typeof noFilter;
type Density='전체 조망'|'갤러리'|'확대';
// Older purchase candidates can have a photo before a category or a colour is known.
export type DraftPiece=Pick<StudioGarment,'id'|'name'|'color'|'image'|'brand'|'material'|'season'> & {legacy:true;category:Category|''};
type Piece=StudioGarment|DraftPiece;
const categoryName=(category:string)=>category==='기타'?'소품':category || '미분류';
export default function LivingWardrobe<T extends Piece>({items:garments,scope='closet',onPick,marked,arrival,selecting,extra,open,expand}:{
  items:T[];scope?:'closet'|'wish';onPick:(g:T,el:HTMLButtonElement)=>void;marked?:string[];arrival?:string;selecting:boolean;extra?:(g:T)=>ReactNode;
  /** Id of the piece whose detail is open in place: a row unfolds under that piece's row, the rest of the grid moves down. */
  open?:string;expand?:(g:T)=>ReactNode;
}){
  const [storedView,setView]=useScopedState<Density>('closet.density','전체 조망');
  const view=storedView==='확대'?'갤러리':storedView;
  const [filters,setFilters]=useScopedState<Filter>(scope+'.filters',noFilter);
  const [drill,setDrill]=useScopedState(scope+'.mapCategory','');
  const [query,setQuery]=useScopedState(scope+'.query','');
  const [draft,setDraft]=useState(filters),[opened,setOpened]=useState(false),[focus,setFocus]=useState(false),[limit,setLimit]=useState(24);
  const reduced=useReducedMotion(),previous=useRef(view),scrolls=useRef<Partial<Record<Density,number>>>({});
  const filtered=useMemo(()=>garments.filter(g=>(!filters.color||(g.color && fashionColor(g.color,g).name===filters.color))&&(!filters.material||g.material===filters.material)&&(!filters.season||g.season===filters.season)&&(!filters.category||g.category===filters.category)&&(!query.trim()||matchesGarment(g,query))),[garments,filters,query]);
  const groups=useMemo(()=>[...CATEGORIES,''].map(category=>{
    const items=filtered.filter(g=>g.category===category);
    // Prefer distinct photographs and tones, keeping the same representatives on return.
    const photographed=items.filter(g=>'legacy' in g ? !!g.image : !g.photoUnavailable);
    const front=photographed[0]??items[0];
    const back=photographed.find(g=>g!==front && g.color!==front.color)??photographed[1];
    return {category,items,front,back};
  }).filter(group=>group.items.length),[filtered]);
  const options={category:CATEGORIES.filter(c=>garments.some(g=>g.category===c)),material:[...new Set(garments.flatMap(g=>g.material?[g.material]:[]))],season:[...new Set(garments.flatMap(g=>g.season?[g.season]:[]))]};
  const display=selecting?'갤러리':view;
  const currentGroup=display==='갤러리'&&!selecting&&drill?groups.find(g=>(g.category||'미분류')===drill):undefined;
  const shown=display==='갤러리'&&!selecting&&drill?currentGroup?.items??[]:filtered;
  const filterButton=useRef<HTMLButtonElement>(null);
  // Columns of the gallery grid, measured, so an opened piece's detail row lands right after its own row.
  const grid=useRef<HTMLDivElement>(null),[cols,setCols]=useState(3);
  useLayoutEffect(()=>{
    const el=grid.current;if(!el)return;
    const read=()=>setCols(Math.max(1,getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length));
    read();const ro=new ResizeObserver(read);ro.observe(el);return()=>ro.disconnect();
  },[display]);
  const backButton=useRef<HTMLButtonElement>(null);
  const covers=useRef(new Map<string,HTMLButtonElement>());
  const returnTo=useRef('');
  function overview(){
    returnTo.current=drill;
    setDrill('');zoom('전체 조망');
  }
  function zoom(next:Density){
    const scroller=document.querySelector<HTMLElement>('main:is(.page-closet,.page-candidates)');
    scrolls.current[view]=scroller?.scrollTop||window.scrollY;
    setView(next);setLimit(24);
  }
  useLayoutEffect(()=>{
    if(previous.current===view)return;
    previous.current=view;
    const top=scrolls.current[view]??0;
    const scroller=document.querySelector<HTMLElement>('main:is(.page-closet,.page-candidates)');
    if(scroller&&scroller.scrollHeight>scroller.clientHeight+1)scroller.scrollTo(0,top);else window.scrollTo(0,top);
    if(view==='갤러리')backButton.current?.focus({preventScroll:true});
    if(view==='전체 조망'&&returnTo.current){
      covers.current.get(returnTo.current)?.focus({preventScroll:true});
      returnTo.current='';
    }
  },[view]);
  // While choosing pieces the density zoom is off; dropping the shared ids keeps each pick from re-measuring every photo.
  const shared=(id:string)=>reduced||selecting?undefined:'wardrobe-density-'+id;
  function categoryFrame(key:string){
    return <motion.span aria-hidden="true" className="category-frame" layoutId={shared('category:'+key)}
      transition={reduced?{duration:0}:lensSpring} style={{borderRadius:'var(--collection-frame-radius)'}}/>;
  }
  const colors=new Map(garments.filter(g=>g.color).map(g=>[fashionColor(g.color,g).name,g.color]));
  function photo(item:T,sharedImage=false){
    return <motion.span key={item.id} className="collection-photo" data-piece-id={item.id} layoutId={shared(item.id)} transition={reduced?{duration:0}:lensSpring}>
      {'legacy' in item ? (item.image?<img src={item.image} alt={item.name}/>:<Icon name="closet"/>) : <GarmentPhoto item={item} cutout shared={sharedImage}/>}
    </motion.span>;
  }
  const active=Object.values(filters).filter(Boolean).length;
  const visible=shown.slice(0,limit);
  // Keep the unfolded row readable above the Dock: once it has grown, scroll just enough (never away from the piece).
  useLayoutEffect(()=>{
    if(!open)return;
    const t=setTimeout(()=>document.querySelector('.route-layer:not([hidden]) .inline-detail')?.scrollIntoView({block:'nearest',behavior:reduced?'auto':'smooth'}),reduced?0:260);
    return()=>clearTimeout(t);
  },[open,reduced]);
  const openAt=open&&expand&&display==='갤러리'?visible.findIndex(g=>g.id===open):-1;
  const detailAfter=openAt<0?-1:Math.min(visible.length-1,Math.ceil((openAt+1)/cols)*cols-1);
  const openItem=openAt>=0?visible[openAt]:undefined;
  const detailRow=<AnimatePresence key="inline-detail" initial={false}>{openItem&&<motion.section key={'detail-'+openItem.id} className="inline-detail" aria-label={openItem.name+' 자세히'}
    style={{['--notch' as string]:`${((openAt%cols)+.5)/cols*100}%`}}
    initial={reduced?{opacity:0}:{opacity:0,height:0}} animate={{opacity:1,height:'auto'}} exit={reduced?{opacity:0}:{opacity:0,height:0}}
    transition={reduced?{duration:.12}:{height:lensSpring,opacity:{duration:.18}}}>
    <div className="inline-detail-body">{expand!(openItem)}</div></motion.section>}</AnimatePresence>;
  return <LayoutGroup id={scope}><div className="living-wardrobe" data-selecting={selecting||undefined}>
    <div className="elastic-search" data-expanded={opened} onKeyDown={e=>{if(opened&&e.key==='Escape'){setOpened(false);filterButton.current?.focus();}}}>
      <div className="elastic-bar"><SearchField open={focus} setOpen={setFocus} value={query} change={v=>{setQuery(v);setLimit(24);}} label="의류 검색" placeholder={scope==='wish'?'위시리스트에서 찾기':'내 옷에서 찾기'}/>
        <button ref={filterButton} aria-expanded={opened} aria-label="검색 필터" onClick={()=>{setDraft(filters);setOpened(!opened);}}><Icon name="settings"/>{active>0&&<small>{active}</small>}</button></div>
      <div className="elastic-options" inert={!opened} aria-hidden={!opened}><div><div className="elastic-fields">
        <div><span className="field-caption">의류 유형</span><SegmentedControl scrollable label="의류 유형" value={draft.category} change={category=>setDraft({...draft,category})} options={['',...options.category].map(value=>({value,label:value==='기타'?'소품':value||'전체'}))}/></div>
        {!!colors.size&&<div><span className="field-caption">색상</span><div className="filter-swatches">{Array.from(colors,([name,hex])=><button type="button" key={name} aria-pressed={draft.color===name} onClick={()=>setDraft({...draft,color:draft.color===name?'':name})}><i style={{backgroundColor:hex}}/>{name}</button>)}</div></div>}
        {(options.material.length>0||options.season.length>0)&&<details><summary>소재 · 시즌</summary>{(['material','season'] as const).filter(key=>options[key].length).map(key=><SegmentedControl key={key} scrollable label={key==='material'?'소재':'시즌'} value={draft[key]} change={v=>setDraft({...draft,[key]:v})} options={['',...options[key]].map(value=>({value,label:value||(key==='material'?'모든 소재':'모든 시즌')}))}/>)}</details>}
        </div><div className="elastic-actions"><button onClick={()=>{setDraft(noFilter);setFilters(noFilter);setDrill('');setLimit(24);}}>초기화</button><button onClick={()=>{setFilters(draft);setDrill('');setLimit(24);setOpened(false);filterButton.current?.focus();}}>필터 적용</button></div></div></div>
    </div>
    <div className="density-row">
      {drill&&display==='갤러리'&&!selecting?<button ref={backButton} className="category-back" onClick={overview} aria-label="전체 컬렉션으로 돌아가기"><Icon name="back" size={15}/>{categoryName(drill)}</button>:<span>{selecting?'코디할 옷 선택':query||active?'검색 결과':''}</span>}
      {(selecting||query||active>0||(drill&&display==='갤러리'))&&<small aria-live="polite">{shown.length}벌</small>}
      {!selecting&&<SegmentedControl label="옷장 보기" value={view} options={(['전체 조망','갤러리'] as const).map(value=>({value,label:<span title={value}><span className="sr-only">{value}</span>{value==='갤러리'?<PiGridFour aria-hidden="true"/>:<PiLayout aria-hidden="true"/>}</span>}))} change={v=>{if(v===view)return;if(v==='전체 조망')overview();else{setDrill('');zoom('갤러리');}}}/>}
    </div>
    {Object.values(filters).some(Boolean)&&<button className="applied-filter" onClick={()=>{setDraft(filters);setOpened(true);}}>{Object.values(filters).filter(Boolean).map(v=>v==='기타'?'소품':v).join(' · ')} <Icon name="settings" size={15}/></button>}
    {shown.length===0?<p className="adaptive-empty">조건에 맞는 옷이 없어요.</p>:display==='전체 조망'?<div className="wardrobe-map" aria-label="카테고리별 옷장 지도">
      {groups.map(({category,items,front,back})=>{
        const key=category||'미분류';
        // Bento: the size of a cell says how much of the closet it holds. The largest category leads
        // across the full width, the next stands tall, the rest share the grid evenly.
        return <button key={key} ref={el=>{if(el)covers.current.set(key,el);else covers.current.delete(key);}} aria-label={categoryName(category)+' '+items.length+'벌 보기'}
          onClick={()=>{setDrill(key);zoom('갤러리');}}>
          {categoryFrame(key)}
          <div className="collection-stack" data-pair={!!back}>
            {back&&<div key={back.id} className="stack-back">{photo(back)}</div>}
            <div key={front.id} className="stack-front">{photo(front)}</div>
          </div>
          <span className="collection-caption">{categoryName(category)}<small><b>{items.length}</b>벌</small></span>
        </button>;
      })}
    </div>:<div ref={grid} className="wc-grid density-grid" data-category-zoom={currentGroup?true:undefined} data-open={openAt>=0||undefined}>
      {currentGroup&&categoryFrame(drill)}
      {visible.flatMap((g,i)=>{
        const tile=<motion.div key={g.id} layout={reduced||!expand?false:'position'} transition={lensSpring} data-open-piece={g.id===open||undefined}>
          <ProductTile name={g.name} category={g.category} photo={photo(g,!selecting)} tone={g.color || undefined}
            detail={[categoryName(g.category),g.color&&fashionColor(g.color,g).name].filter(Boolean).join(' · ')}
            selected={marked?marked.includes(g.id):open?g.id===open:undefined} entering={arrival===g.id} choose={el=>onPick(g,el)}/>
          {extra?.(g)}
        </motion.div>;
        return i===detailAfter?[tile,detailRow]:[tile];
      })}
      {detailAfter<0&&detailRow}</div>}
    {display!=='전체 조망'&&shown.length>limit&&<button className="identity-action" onClick={()=>setLimit(limit+24)}>옷 더 보기</button>}
  </div></LayoutGroup>;
}
