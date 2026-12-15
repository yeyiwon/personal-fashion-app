import {canWear} from "./availability.ts";
import { useSheetExpansion } from './ui/choices';
import {WardrobeGrid} from './WardrobeGrid';
import { PaintField } from './ui/PaintField';

import { useHomeDesign } from './design/runtime';
import { SegmentedControl, ColorSwatch, Button } from './ui/controls';
import { useState, useMemo, useRef, useLayoutEffect } from 'react';

import {
  PiImage,
  PiPalette,
} from 'react-icons/pi';
import { fashionColor, wardrobeColors, swatches } from './fashionColors';
import {
  methods,
  harmony,
  matchLook,
  perceptual,
  distance,
  type Method,
} from './paletteHarmony';
import { arrange, firstConditions } from './lookEngine';
import { useScopedState, useStudio } from './studio';
import { prepareImage, IMAGE_ACCEPT } from './images';
import { message } from './presentation';

export default function ColorWorkbench({
  worn,
  apply,
}: {
  worn: string[];
  apply: (ids: string[]) => void;
}) {
  const { garments: owned, stylingGarments } = useStudio();
  const garments=useMemo(()=>[...owned,...stylingGarments.filter(g=>g.ownership && g.ownership!=='owned' && worn.includes(g.id))],[owned,stylingGarments,worn]);
  const
    [pins] = useScopedState<string[]>('look.pinned', []),
    [source,setSource]=useScopedState('look.color.source',''),
    [anchor] = useScopedState('agent.anchor', '');
  const [color, setColor] = useScopedState(
    'look.color',
    garments.find((g) => worn.includes(g.id))?.color ?? '#c7b49b',
  );
  const [method, setMethod] = useScopedState<Method>(
    'look.color.method',
    '톤온톤',
  );
  const {pigmentStrength:strength, pigmentShare:share}=useHomeDesign();
  const [index, pick] = useState(0),
    [note, setNote] = useState(''),
    [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const [seasonColor]=useState(()=>getComputedStyle(document.documentElement).getPropertyValue('--brand-opal').trim());
  const seasonSwatch={name:'소프트 오팔 · 시즌 컬러',hex:seasonColor};
  const availableSwatches=seasonColor?[seasonSwatch,...swatches]:swatches;
  const [panel,setPanel]=useState<'closed'|'base'|'all'|'wardrobe'>('closed');
  const trigger=useRef<HTMLButtonElement>(null);
  const expand=useSheetExpansion();
  const bodyRef=useRef<HTMLDivElement>(null),footRef=useRef<HTMLElement>(null);
  useLayoutEffect(()=>{
    const body=bodyRef.current,foot=footRef.current;
    if(panel==='closed'||!body||!foot){expand(null);return;}
    const measure=()=>expand(Math.ceil(body.getBoundingClientRect().height+foot.getBoundingClientRect().height));
    const observer=new ResizeObserver(measure);observer.observe(body);observer.observe(foot);measure();
    return ()=>observer.disconnect();
  },[panel,expand]);
  function openPanel(next:typeof panel){setPanel(next);if(next==='closed')trigger.current?.focus({preventScroll:true});}
  const groups=useMemo(()=>wardrobeColors(garments),[garments]);
  function selectBase(hex:string, garmentId='') {
    setColor(hex);
    setSource(garmentId);
    pick(0);
    setNote('');
    openPanel('closed');
  }
  const tones = useMemo(
    () => harmony(color, method, strength),
    [color, method, strength],
  );
  const fallback = useMemo(
    () => arrange(garments, firstConditions).map((g) => g.id),
    [garments],
  );
  const current = worn.length ? worn : fallback;
  const chosen=garments.find(g=>g.id===source&&g.color.toLowerCase()===color.toLowerCase()&&canWear(g));
  const colorBase=chosen&&!current.includes(chosen.id)?[...current.filter(id=>{
    const cat=garments.find(g=>g.id===id)?.category;
    return cat!==chosen.category&&!(chosen.category==='원피스'&&(cat==='상의'||cat==='하의'))&&!(cat==='원피스'&&(chosen.category==='상의'||chosen.category==='하의'));
  }),chosen.id]:current;
  const base = garments.filter((g) => current.includes(g.id));
  const result = matchLook(garments, colorBase, tones, [...pins, anchor,...(chosen?[chosen.id]:[])], share);
  const prioritized=[...base.map(g=>({name:fashionColor(g.color,g).name,hex:g.color})),...groups];
  const suggested=prioritized.filter((g,i)=>prioritized.findIndex(other=>other.name===g.name)===i).slice(0,6);
  const role = ['메인', '서브', '포인트'];
  const sourceItem=garments.find(g=>g.id===source && g.color.toLowerCase()===color.toLowerCase());
  const nameOf=(tone:string)=>!sourceItem && tone.toLowerCase()===seasonColor.toLowerCase()?'소프트 오팔':fashionColor(tone,tone===color?sourceItem:undefined).name;
  const actual = garments.filter(
    (g) => distance(perceptual(g.color), perceptual(tones[index])) < 0.073 && fashionColor(g.color,g).group===fashionColor(tones[index],index===0?sourceItem:undefined).group,
  );
  const same =
    result.length > 0 &&
    result.length === current.length &&
    result.every((g) => current.includes(g.id));
  const signature = result.map((g) => g.id).join('|');
  const repeats = useRef({ signature, method, repeated: false });
  if (
    repeats.current.signature !== signature ||
    repeats.current.method !== method
  ) {
    const repeated =
      repeats.current.signature === signature &&
      repeats.current.method !== method;
    repeats.current = { signature, method, repeated };
  }

  async function fromPhoto(photo?: File) {
    if (!photo) return;
    setBusy(true);
    try {
      selectBase((await prepareImage(photo)).color);
    } catch (err) {
      setNote(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="color-workbench" aria-label="컬러 스타일링">
      <div className="palette-scroll"><div ref={bodyRef}>
      {panel==='closed'&&<div className="pigment-hero"><div className="pigment-canvas" aria-hidden="true"><PaintField preset="studio" colors={tones}/></div></div>}
      <div className="palette-tools">
      <Button className="base-toggle" ref={trigger} aria-expanded={panel!=='closed'} onClick={()=>openPanel(panel==='closed'?'base':'closed')}><PiPalette/>기준색 선택 · {nameOf(color)}</Button>
      {panel!=='closed'&&<div className="base-browser">
        {panel==='wardrobe'?<><Button onClick={()=>openPanel('base')}>기준색으로 돌아가기</Button><WardrobeGrid compact colorFilter marked={source?[source]:[]} onPick={g=>selectBase(g.color,g.id)}/></>:
          <><div className="color-sources">{(panel==='all'?availableSwatches:suggested).map(s=><ColorSwatch key={s.name} color={s.hex} label={s.name} selected={s.hex.toLowerCase()===color.toLowerCase()} onClick={()=>selectBase(s.hex)}/>)}</div>
            <div className="source-actions"><Button onClick={()=>openPanel(panel==='all'?'base':'all')}>{panel==='all'?'주요 색상':'전체 색상'}</Button>
            {!!garments.length&&<Button onClick={()=>openPanel('wardrobe')}>기준 의류 찾기</Button>}
            <Button disabled={busy} onClick={()=>file.current?.click()}><PiImage/>{busy?'분석 중':'사진에서 추출'}</Button></div></>}
        <input hidden type="file" ref={file} accept={IMAGE_ACCEPT} onChange={e=>{void fromPhoto(e.target.files?.[0]);e.target.value='';}}/>
      </div>}
      <SegmentedControl label="배색 방식" scrollable options={methods.map(m=>({value:m,label:m}))} value={method} change={m=>setMethod(m as Method)}/>
      </div>
      <div className="palette-result"><div className="palette-controls">
      <div className="color-legend" role="group" aria-label="추천 조합">
        {tones.map((tone,i)=><Button variant="custom" key={role[i]} aria-pressed={i===index} onClick={()=>pick(i)}>
          <i style={{background:tone}}/><span>{role[i]}<strong>{nameOf(tone)}</strong></span></Button>)}
      </div>
      {panel==='closed'&&<small className="color-note">{nameOf(tones[index])}에 가까운 내 옷 {actual.length}벌</small>}
      </div></div></div></div><footer ref={footRef} className="palette-commit">
      <Button variant="primary"
        className="apply-colors"
        disabled={!result.length}
        onClick={() => apply(result.map((g) => g.id))}
      >
        내 옷에 적용
      </Button>
      {(same || repeats.current.repeated) && (
        <p className="color-note">현재 옷장에서는 이 조합이 선택한 색에 가장 가까워요.</p>
      )}
      {note && <p role="status">{note}</p>}
      </footer>
    </section>
  );
}
