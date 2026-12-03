import {useState} from 'react';
import {X} from 'lucide-react';
import MaterialProof from '../MaterialProof';
import {base} from '../tokens';
import {controls,defaults,materials,type Tuning} from './material';
import type {Sky} from '../../homeWeatherData';
export const skies=[['sun','맑음'],['cloud','구름'],['rain','비'],['snow','눈'],['moon','밤']] as const;

export default function Settings({tuning,set,sky,weather,sample,wardrobe,close}:{tuning:Tuning;set:(v:Tuning)=>void;sky:Sky;weather:(v:Sky)=>void;sample:boolean;wardrobe:(v:boolean)=>void;close:()=>void}){
  const [copied,setCopied]=useState('');
  const [tab,setTab]=useState(0);
  return <aside className="sp-inspector" aria-label="공간 조정"><header><h2>공간 조정</h2><button className="icon-btn" aria-label="조정 닫기" onClick={close}><X size={18}/></button></header>
    <div className="panel-tabs">{['빛','재질','모션','장면'].map((t,i)=><button key={t} aria-pressed={i===tab} onClick={()=>setTab(i)}>{t}</button>)}</div><div className="sp-settings">
    {tab===1&&<fieldset><legend>재질</legend><div className="choices">{materials.map(m=><button key={m} aria-pressed={tuning.material===m} onClick={()=>set({...tuning,material:m})}>{m}</button>)}</div></fieldset>}
    <div className="knob-grid">{controls.filter(([k])=>[['ambient','diffusion','shadow'],['boundary','reflection','refraction'],['speed','depth','layers','elastic'],[]][tab].includes(k)).map(([key,label])=><label key={key}><span>{label}<output>{tuning.values[key]}%</output></span>
      <input type="range" min="0" max="100" value={tuning.values[key]} aria-label={label} onChange={e=>set({...tuning,values:{...tuning.values,[key]:Number(e.target.value)}})}/></label>)}</div>
    {tab===3&&<><fieldset><legend>날씨 시안</legend><div className="choices">{skies.map(([s,label])=><button key={s} aria-pressed={s===sky} onClick={()=>weather(s)}>{label}</button>)}</div></fieldset>
    <fieldset><legend>옷장 데이터</legend><div className="choices">{[true,false].map(v=><button key={String(v)} aria-pressed={v===sample} onClick={()=>wardrobe(v)}>{v?'샘플 코디':'이 프리뷰에 등록한 옷'}</button>)}</div></fieldset>
    <fieldset><legend>배경 렌더링</legend><div className="choices">{(['CSS','Canvas'] as const).map(r=><button key={r} aria-pressed={r===tuning.renderer} onClick={()=>set({...tuning,renderer:r})}>{r}</button>)}</div></fieldset></>}
    {tab===1&&<MaterialProof values={{...base,refraction:tuning.values.refraction*.4,reflection:tuning.values.reflection*.65,highlight:tuning.values.boundary}}/>}
    <div className="settings-actions"><button onClick={()=>set(defaults)}>조절값 초기화</button><button onClick={async()=>{try{await navigator.clipboard.writeText(JSON.stringify({direction:new URL(location.href).searchParams.get('direction')??'B',...tuning},null,2));setCopied('설정값 복사됨');}catch{setCopied('클립보드에 접근할 수 없어요.');}}}>설정값 복사</button></div>{copied&&<small role="status">{copied}</small>}
  </div></aside>;
}
