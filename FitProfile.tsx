import {useState, type FormEvent} from 'react';
import {initialFigure,type Figure} from './atelierData';
import {BodyGuide} from './ui/BodyGuide';
import {Button,Disclosure,SegmentedControl} from './ui/controls';
import {useScopedState,useStudio} from './studio';
import {message} from './presentation';
import './ui/bodyProfile.css';

export type FitProfileData={height?:number;weight?:number;chest?:number;waist?:number;hips?:number;shoulder?:number;fit?:string;measurementsSaved?:boolean};
const measures=[['height','키','cm'],['weight','몸무게','kg'],['chest','가슴둘레','cm'],['waist','허리둘레','cm'],['hips','엉덩이둘레','cm'],['shoulder','어깨너비','cm']] as const;
type Measure = (typeof measures)[number];
type MeasureKey = Measure[0];

function storedMeasures(saved: FitProfileData, legacy: Partial<Figure>): FitProfileData {
  if (saved.measurementsSaved || measures.some(([key])=>Object.hasOwn(saved,key))) return saved;
  return {
    height: legacy.height !== initialFigure.height ? legacy.height : undefined,
    weight: legacy.weight !== initialFigure.weight ? legacy.weight : undefined,
    ...saved,
  };
}

export default function FitProfile({inline=false,onClose}:{inline?:boolean;onClose?:()=>void}){
  const [saved,store]=useScopedState<FitProfileData>('body.fitProfile',{}),{notify}=useStudio();
  const [legacy]=useScopedState<Partial<Figure>>('model',{});
  const [edits,setEdits]=useState<Partial<Record<MeasureKey,string>>>({});
  const [fitChoice,setFitChoice]=useState<string>();
  const current=storedMeasures(saved,legacy);
  function save(event: FormEvent) {
    event.preventDefault();
    try {
      store(previous=>{
        const profile={...storedMeasures(previous,legacy),measurementsSaved:true};
        for (const [key] of measures) {
          const value=edits[key];
          if (value==='') delete profile[key];
          else if (value!==undefined) profile[key]=Number(value);
        }
        if (!inline && fitChoice!==undefined) profile.fit=fitChoice;
        return profile;
      });
      setEdits({});
      setFitChoice(undefined);
      notify('체형·핏 프로필을 저장했어요.');
      onClose?.();
    } catch (err) { notify(message(err)); }
  }
  function field([key,title,unit]: Measure) {
    return <label key={key} className="body-field">
      {title}{key==='weight'?' (선택)':''}
      <span className="body-value"><input name={key} type="number" inputMode="decimal" min="1" max={key==='weight'?650:300} step=".1"
        value={edits[key]??current[key]??''} onChange={event=>{
          const value=event.target.value;
          setEdits(previous=>({...previous,[key]:value}));
        }}/><small>{unit}</small></span>
    </label>;
  }
  return <form className={inline?'body-profile my-body-form':'detail-view body-profile'} onSubmit={save}>
    {!inline&&<section className="body-intro"><BodyGuide/><div><h2>나에게 맞는 핏</h2><p>선호하는 핏을 코디 추천에 반영해요.</p><small>신체 치수 입력을 위한 안내 도식이에요.</small></div></section>}
    <div className="measure-pair">{(inline?measures:measures.slice(0,2)).map(field)}</div>
    {!inline&&<><section className="fit-options"><h2>선호하는 핏</h2><SegmentedControl label="선호하는 핏" value={fitChoice??saved.fit??''} options={['슬림','레귤러','오버핏'].map(value=>({value,label:value}))} change={setFitChoice}/></section>
    <Disclosure title="상세 신체 치수 (선택)"><div className="measure-pair">{measures.slice(2).map(field)}</div></Disclosure></>}
    <div className="body-save"><Button type="submit" variant="primary">{inline?'치수 저장':'프로필 저장'}</Button></div>
  </form>;
}
