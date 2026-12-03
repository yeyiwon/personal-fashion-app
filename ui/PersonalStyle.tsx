import {useMemo,useState,type CSSProperties} from 'react';
import {ContinuousColorLens} from './ContinuousColorLens';
import {SegmentedControl} from './controls';
import {GarmentPhoto,Icon} from '../presentation';
import LookThumbnail from '../LookThumbnail';
import {useStudio,useScopedState,type PageProps} from '../studio';
import {localDate} from '../lookEngine';
import {evidenceColors,styleSources,type StyleSource} from '../styleEvidence';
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
  const {stylingGarments,outfits,setActiveGarmentId} = useStudio();
  const [entries] = useScopedState<WearEntry[]>('look.wear',[]);
  const [learn] = useScopedState('agent.learnEdits',false);
  const [swaps] = useScopedState<Record<string,number>>('agent.manual',{});
  const [preferences] = useScopedState<{style?:string;color?:string;colors?:string[]}>('look.preferences',{});
  const [,setDay] = useScopedState('look.day',localDate());
  const today = localDate();
  const data = useMemo(() => styleSources(stylingGarments,entries,outfits,learn?swaps:{},today),[stylingGarments,entries,outfits,learn,swaps,today]);
  const [choice,setChoice] = useState<StyleSource|null>(null);
  const [tone,setTone] = useState('');
  const [lookId,setLook] = useState('');
  const [inspect,setInspect] = useState(false);
  const source = choice ?? keys.find(key=>data[key].length) ?? 'worn';
  const rows = data[source], meta = sources[source];
  const colors = useMemo(()=>evidenceColors(rows),[rows]);
  const active = colors.find(c=>c.name===tone);
  const matching = active ? rows.filter(r=>r.colors.some(c=>c.name===active.name)) : rows;
  const index = Math.max(0,matching.findIndex(r=>r.id===lookId));
  const look = matching[index];
  const sparse = source==='worn' && new Set(rows.map(r=>r.date)).size<2;
  const heading = sparse && rows.length ? '착장에 쓰인 색' : meta.heading;
  const options = keys.filter(k=>k!=='swapped'||data.swapped.length).map(k=>({value:k,label:sources[k].label}));
  const legacy = [...new Set([preferences.color,...(preferences.colors??[])].filter((v):v is string=>!!v&&/^#[a-f\d]{6}$/i.test(v)).map(v=>fashionColor(v).name))];
  const tags = [...new Set(look?.items.map(g=>g.style?.trim()).filter(Boolean))];
  function selectColor(name:string) {setTone(name===tone?'':name);setLook('');setInspect(false);}
  function openGarment(id:string) {setActiveGarmentId(id);go('garment');}
  function step(by:number) {setLook(matching[(index+by+matching.length)%matching.length].id);setInspect(false);}
  return <section className="style-atlas" aria-labelledby="atlas-heading">
    <div className="atlas-heading"><h2 id="atlas-heading">나의 스타일</h2>
      <SegmentedControl label="스타일 분석 기준" options={options} value={source} change={v=>{setChoice(v as StyleSource);setTone('');setLook('');setInspect(false);}}/>
    </div>
    {look ? <figure className="atlas-spread" style={{'--look-tone':active?.hex??look.colors[0]?.hex??'#adbfba'} as CSSProperties}>
      <div className="atlas-picture">
        {look.items.length>1 ? <LookThumbnail items={look.items} portrait shared select={openGarment}/> :
          look.items[0] ? <button className="atlas-piece" type="button" aria-label={look.items[0].name+' 선택'} onClick={()=>openGarment(look.items[0].id)}><GarmentPhoto item={look.items[0]} cutout shared/></button> : <span>의류 사진 없음</span>}
      </div>
      <figcaption className="atlas-caption">
        <div><small>{look.date?.replaceAll('-','.')??meta.label}</small>
          <h3>{look.title}</h3>
          <button type="button" className="atlas-inspect" aria-expanded={inspect} onClick={()=>setInspect(!inspect)}>
            {inspect?'구성 접기':look.items.length+'벌 구성 보기'}<Icon name={inspect?'minus':'plus'} size={14}/></button>
        </div>
        {matching.length>1&&<div className="atlas-pager" aria-label="사진 이동">
          <button type="button" aria-label="이전 사진" onClick={()=>step(-1)}><Icon name="back" size={16}/></button>
          <span aria-live="polite">{index+1}<i> / </i>{matching.length}</span>
          <button type="button" aria-label="다음 사진" onClick={()=>step(1)}><Icon name="right" size={16}/></button>
        </div>}
      </figcaption>
      <div className="atlas-pieces" data-open={inspect||undefined} aria-hidden={!inspect} inert={!inspect}><div>
        {look.items.map(item=><button key={item.id} type="button" onClick={()=>openGarment(item.id)}>{item.name}<Icon name="diagonal" size={12}/></button>)}
        {look.date&&<button type="button" onClick={()=>{setDay(look.date!);go('wear');}}>이날의 착장 기록 열기</button>}
      </div></div>
    </figure> : <div className="atlas-empty"><Icon name={source==='worn'?'calendar':source==='saved'?'save':'closet'} size={27}/>
      <h3>{source==='worn'?'아직 기록한 착장이 없어요.':source==='saved'?'아직 저장한 코디가 없어요.':'아직 등록한 옷이 없어요.'}</h3>
      <button type="button" onClick={()=>go(source==='worn'?'wear':source==='saved'?'home':'closet')}>
        {source==='worn'?'착장 기록하기':source==='saved'?'코디 보러 가기':'내 옷장 열기'}<Icon name="arrow" size={15}/></button></div>}
    <section className="atlas-tones" aria-label="색상 분석"><header><h3>{heading}</h3>
      {active?<button type="button" onClick={()=>selectColor(active.name)}>필터 해제</button>:<small>{meta.label} {rows.length}{meta.unit}</small>}</header>
      {colors.length>0&&<ContinuousColorLens compact colors={colors.map(({name,hex})=>({name,hex}))} label={heading+' 탐색'} selected={active?.name??''} choose={selectColor} showNames/>}
      <p aria-live="polite">{active?active.name+' · '+meta.label+' '+active.count+meta.unit+'에 쓰였어요.':
        !colors.length?'색을 분석할 수 있는 기록이 아직 부족해요.':sparse?'다른 날의 착장이 쌓이면 자주 입는 색을 볼 수 있어요.':
        source==='saved'?'저장한 코디에 쓰인 색이에요.':source==='owned'?'옷장에 등록한 의류에서 찾은 색이에요.':source==='worn'?'실제로 입은 착장에 등장한 횟수순이에요.':'직접 교체한 의류에서 찾은 색이에요.'}</p>
    </section>
    {!!tags.length&&<p className="atlas-tags"><small>{source==='owned'||source==='swapped'?'의류 스타일':'이 코디의 스타일'}</small> {tags.join(' · ')}</p>}
    {(preferences.style||legacy.length>0)&&<aside className="atlas-declared">
      {preferences.style&&<p><small>직접 설정한 스타일</small> {preferences.style}</p>}
      {!!legacy.length&&<p><small>이전에 선택한 색</small> {legacy.join(' · ')}</p>}</aside>}
  </section>;
}
