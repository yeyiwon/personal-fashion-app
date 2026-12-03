import { finishOf, type Finish } from '../../glassMaterial';
import { ranges, type Design } from '../tokens';

export type StudySettings = {
  layout: 'auto' | 'fan' | 'index'; spacing?: number; proportion: number; textSize?: number; iconSize?: number;
  stroke: number; shape: number; light?: number; font?: Design['font']; optics: Partial<Design>;
};
export const defaultStudy: StudySettings = { layout: 'auto', proportion: 1, stroke: 1.55, shape: 4, optics: {} };
type Props = { settings: StudySettings; update: (s: StudySettings) => void; design: Design };
function Slider({ title, value, min, max, step, change }: { title: string; value: number; min: number; max: number; step: number; change: (n: number)=>void }) {
  return <label className="ms-setting"><span>{title}<output>{value}</output></span><input type="range" value={value} min={min} max={max} step={step} onChange={e=>change(e.target.valueAsNumber)}/></label>;
}
export default function MenuInspector({ settings: s, update, design: d }: Props) {
  function set<K extends keyof StudySettings>(key: K, value: StudySettings[K]) { update({...s,[key]:value}); }
  const design = { ...d, ...s.optics };
  const geometry = [
    ['spacing','좌우 여백',d.headerPad,14,30,1], ['proportion','표본 비례',1,.85,1.1,.01],
    ['textSize','제목 크기',d.titleSize+14,27,42,1], ['iconSize','탭 아이콘 크기',d.tabFont+9,17,26,1],
    ['stroke','아이콘 선 굵기',1.55,1,2.6,.05], ['shape','표본 모서리',4,0,28,1], ['light','조명 위치',d.lightX,0,100,1],
  ] as const;
  return <div className="ms-inspector">
    <label>메뉴 구조<select value={s.layout} onChange={e=>set('layout',e.target.value as StudySettings['layout'])}><option value="auto">시안 기본</option><option value="fan">회전 표본첩</option><option value="index">펼친 색인</option></select></label>
    <label>렌즈 재질<select value={finishOf(design,'menu')} onChange={e=>set('optics',{...s.optics,finishes:{...design.finishes,menu:e.target.value as Finish}})}>
      <option value="clear">투명 유리</option><option value="frosted">프로스트 유리</option><option value="hybrid">하이브리드 유리</option><option value="active">선택 렌즈</option>
    </select></label>
    <label>글꼴<select value={s.font??d.font} onChange={e=>set('font',e.target.value as Design['font'])}><option value="sans">고딕</option><option value="serif">명조</option><option value="system">시스템</option></select></label>
    {(['ior','refraction','frost','duration','join','fanSpread'] as const).map(k=><Slider key={k} title={ranges[k][1]} value={design[k]} min={ranges[k][3]} max={ranges[k][4]} step={ranges[k][5]} change={n=>set('optics',{...s.optics,[k]:n})}/>)}
    {geometry.map(([key,title,fallback,min,max,step])=><Slider key={key} title={title} value={s[key]??fallback} min={min} max={max} step={step} change={n=>set(key,n)}/>)}
    <button onClick={()=>update(defaultStudy)}>시안 기본값 복원</button>
  </div>;
}
