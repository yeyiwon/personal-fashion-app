import { Button } from "./ui/controls";
import { SegmentedControl } from './ui/controls';
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import SearchField from './ui/SearchField';
import { GarmentPhoto, Icon } from './presentation';
import { matchesGarment, fashionColor } from './fashionColors';
import { CATEGORIES, categoryLabel } from './domain';
import { useStudio, type StudioGarment } from './studio';

export function WardrobeGrid({
  onPick,
  marked,
  compact = false,
  items, toolbar, arrival, colorFilter=false, shared=false,
}: {
  onPick: (item: StudioGarment) => void;
  marked?: string[];
  compact?: boolean;
  items?:StudioGarment[]; toolbar?:ReactNode;
  arrival?:string; colorFilter?:boolean; shared?:boolean;
}) {
  const { garments: owned } = useStudio();
  const garments=items??owned;
  const [category, setCategory] = useState('전체');
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [tone,setTone]=useState('');
  const [limit,setLimit]=useState(24);
  const colors=useMemo(()=>colorFilter?[...new Set(garments.map(g=>fashionColor(g.color,g).name))]:[],[garments,colorFilter]);
  const shown = useMemo(()=>garments.filter(
    (g) =>
      (category === '전체' || g.category === category) &&
      (!tone||fashionColor(g.color,g).name===tone)&&(!search.trim()||matchesGarment(g, search)),
  ),[garments,category,tone,search]);
  if (!garments.length) return null;
  return (
    <>
      <div className="wardrobe-find">
        <SearchField open={expanded} setOpen={setExpanded} value={search} change={v=>{setSearch(v);setLimit(24);}} label="의류 검색" placeholder="이름, 색상, 소재, 브랜드"/>{toolbar}
      </div>
      <div className="wardrobe-filters"><SegmentedControl scrollable label="분류 필터" value={category} change={v=>{setCategory(v);setLimit(24);}}
        options={['전체',...CATEGORIES.filter(c=>garments.some(g=>g.category===c))].map(c=>({value:c,label:categoryLabel(c)}))}/></div>
      {colorFilter&&colors.length>0&&<div className="wardrobe-filters"><SegmentedControl scrollable label="의류 대표색" value={tone} change={v=>{setTone(v);setLimit(24);}} options={['',...colors].map(v=>({value:v,label:v||'모든 색'}))}/></div>}
      <div className={'wc-grid'  + (compact ? ' compact' : '')}>
        {shown.slice(0,limit).map((g) => (
          <GarmentTile key={g.id} item={g} shared={shared} entering={g.id===arrival} selected={marked ? marked.includes(g.id) : undefined} choose={()=>onPick(g)}/>
        ))}
      </div>
      {shown.length>limit&&<Button type="button" className="load-garments" onClick={()=>setLimit(n=>n+24)}>옷 더 보기 ({limit}/{shown.length})</Button>}
      {!shown.length && (
        <div className="wc-empty">
          <h2>조건에 맞는 옷이 없어요</h2>
          <Button
            className="wc-text"
            onClick={() => {
              setCategory('전체');setTone('');setLimit(24);
              setSearch('');
            }}
          >
            필터 초기화
          </Button>
        </div>
      )}
    </>
  );
}

type ProductTileProps={
  name:string; photo:ReactNode; detail:ReactNode; tone?:string;
  category?:string; selected?:boolean; entering?:boolean; choose:(element:HTMLButtonElement)=>void;
};
export function ProductTile({name,photo,detail,tone,category,selected,entering,choose}:ProductTileProps){
  return <Button variant="custom" type="button" className={'wc-piece'+(selected?' marked':'')}
    style={{'--cloth':tone} as CSSProperties} data-tool-target="" data-category={category} data-entering={entering||undefined}
    aria-label={name} aria-pressed={selected} onClick={event=>choose(event.currentTarget)}>
    <span className="wc-piece-photo">{photo}{selected&&<i><Icon name="check" size={13}/></i>}</span>
    {detail&&<span className="wc-piece-type">{tone&&<i style={{backgroundColor:tone}}/>}{detail}</span>}
    <strong>{name}</strong>
  </Button>;
}

export function GarmentTile({item:g,selected,entering,choose,shared=false}:{item:StudioGarment;shared?:boolean;selected?:boolean;entering?:boolean;choose:(element:HTMLButtonElement)=>void}){
  return <ProductTile category={g.category} name={g.name} photo={<GarmentPhoto item={g} cutout shared={shared}/>}
    detail={(g.ownership==='candidate'?'위시리스트 · ':g.ownership==='temporary'?'임시 · ':'')+categoryLabel(g.category)+' · '+fashionColor(g.color,g).name}
    tone={g.color} selected={selected} entering={entering} choose={choose}/>;
}
