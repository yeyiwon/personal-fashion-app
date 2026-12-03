import {useMemo,useState} from 'react';
import {ContinuousColorLens} from './ContinuousColorLens';
import {GarmentPhoto,Icon} from '../presentation';
import LookThumbnail from '../LookThumbnail';
import {useStudio,useScopedState,type PageProps} from '../studio';
import {localDate} from '../lookEngine';
import {evidenceColors,styleSources,type StyleEvidence,type StyleSource} from '../styleEvidence';
import {fashionColor} from '../fashionColors';
import type {WearEntry} from '../styleJournal';

const sources = {
  worn:{label:'착장 기록',heading:'자주 입는 색',unit:'건'},
  saved:{label:'저장 코디',heading:'저장한 코디의 색',unit:'개'},
  owned:{label:'보유 의류',heading:'내 옷장의 색',unit:'벌'},
  swapped:{label:'직접 교체',heading:'직접 교체한 옷의 색',unit:'벌'},
} as const;
const keys = Object.keys(sources) as StyleSource[];

export default function PersonalStyle({go}:Pick<PageProps,'go'>) {
  const {garments,outfits,setActiveGarmentId} = useStudio();
  const [entries] = useScopedState<WearEntry[]>('look.wear',[]);
  const [learn] = useScopedState('agent.learnEdits',false);
  const [swaps] = useScopedState<Record<string,number>>('agent.manual',{});
  const [preferences] = useScopedState<{style?:string;color?:string;colors?:string[]}>('look.preferences',{});
  const [notes] = useScopedState<string[]>('agent.notes',[]);
  const [muted] = useScopedState<string[]>('agent.omittedMemories',[]);
  const [,setDay] = useScopedState('look.day',localDate());
  const today = localDate();
  const data = useMemo(() => styleSources(garments,entries,outfits,learn?swaps:{},today),[garments,entries,outfits,learn,swaps,today]);
  const available = keys.filter(key => data[key].length);
  const [selectedSource,setSource] = useState<StyleSource|null>(null);
  const [tone,setTone] = useState('');
  const [selectedLook,setLook] = useState('');
  const [galleryLimit,setGalleryLimit] = useState(12);
  const source = selectedSource && available.includes(selectedSource) ? selectedSource : available[0] ?? 'worn';
  const rows = data[source], meta = sources[source];
  const colors = useMemo(() => evidenceColors(rows),[rows]);
  const active = colors.find(c => c.name===tone);
  const matching = active ? rows.filter(r => r.colors.some(c => c.name===active.name)) : rows;
  const current = matching.find(r => r.id===selectedLook);
  const total = rows.length;
  const sparseWear = source==='worn' && new Set(rows.map(row=>row.date)).size<2;
  const colorHeading = sparseWear?'착장에 쓰인 색':meta.heading;
  const recent = notes.filter(n => !muted.includes(n)).at(-1);
  const legacy = [...new Set([preferences.color,...(preferences.colors??[])].filter((v):v is string=>!!v&&/^#[a-f\d]{6}$/i.test(v)).map(v=>fashionColor(v).name))];
  const tags = [...new Set(matching.flatMap(row=>row.items.flatMap(g=>g.style?.trim()?[g.style.trim()]:[])))].slice(0,3);

  function showGarment(id:string) {setActiveGarmentId(id);go('garment');}
  function inspect(row:StyleEvidence) {
    if (source==='owned'||source==='swapped') showGarment(row.id);
    else setLook(old => old===row.id?'':row.id);
  }
  return <section className="style-identity" aria-labelledby="style-identity-title">
    <header><h2 id="style-identity-title">나의 스타일과 자주 입는 색</h2></header>
    {total>0 ? <>
      <div className="style-sources" role="group" aria-label="스타일 분석 기준">
        {available.map(key=><button type="button" key={key} aria-pressed={source===key} onClick={()=>{
          setSource(key);setTone('');setLook('');setGalleryLimit(12);
        }}>{sources[key].label}</button>)}
      </div>
      <div className="style-gallery" key={source+'-'+(active?.name??'')} aria-label={meta.label+' 사진'}>
        {matching.slice(0,galleryLimit).map(row=><button type="button" className="style-frame" key={row.id} aria-label={row.title+(row.date?' '+row.date:'')}
          aria-expanded={source==='worn'||source==='saved'?row.id===current?.id:undefined} onClick={()=>inspect(row)}>
          <span className="style-image">{row.items.length>1?<LookThumbnail items={row.items} portrait/>:
            row.items[0]?<GarmentPhoto item={row.items[0]} cutout/>:<span className="style-no-image">사진 없음</span>}</span>
          <span className="style-caption">{row.date?row.date.slice(5).replace('-','.')+' · ':''}{row.title}</span>
        </button>)}
        {matching.length>galleryLimit&&<button className="style-more" type="button" onClick={()=>setGalleryLimit(n=>n+12)}>사진 더 보기</button>}
      </div>
      {current&&<div className="style-look-items">
        {current.items.map(item=><button type="button" key={item.id} onClick={()=>showGarment(item.id)}>{item.name}</button>)}
        {current.date&&<button type="button" onClick={()=>{setDay(current.date!);go('wear');}}>이날의 착장 기록 열기</button>}
      </div>}
      {!!tags.length&&<div className="style-tags" aria-label={meta.label+'의 의류 스타일'}>{tags.map(tag=><span key={tag}>{tag}</span>)}</div>}
      <div className="style-color-heading"><h3>{colorHeading}</h3>
        {active&&<button type="button" onClick={()=>{setTone('');setLook('');}}>전체 보기</button>}</div>
      {colors.length>0&&<ContinuousColorLens label={colorHeading+' 탐색'} colors={colors.map(({name,hex})=>({name,hex}))}
        selected={active?.name??''} choose={name=>{setTone(name);setLook('');setGalleryLimit(12);}}/>}
      <p className="style-observation" aria-live="polite"><Icon name="palette" size={16}/>
        <span>{active?active.name+' · '+meta.label+' '+active.count+meta.unit:
          colors.length?meta.label+' '+total+meta.unit+'에서 확인한 색이에요.':'아직 확인할 수 있는 색상 기록이 없어요.'}
          {sparseWear&&<small>자주 입는 색을 보려면 다른 날의 착장 기록도 필요해요.</small>}
          {source!=='worn'&&!data.worn.length&&<small>착장을 기록하면 자주 입는 색도 볼 수 있어요.</small>}</span></p>
    </>:<div className="style-empty"><p>아직 스타일을 살펴볼 기록이 없어요.</p><button type="button" onClick={()=>go('closet')}>내 옷장 열기</button></div>}
    {(preferences.style||legacy.length>0||recent)&&<aside className="style-declared">
      {preferences.style&&<p><small>직접 설정한 스타일</small>{preferences.style}</p>}
      {legacy.length>0&&<p><small>이전에 선택한 색</small>{legacy.join(' · ')}</p>}
      {recent&&<p><small>대화에서 알려준 내용</small>{recent}</p>}
    </aside>}
  </section>;
}
