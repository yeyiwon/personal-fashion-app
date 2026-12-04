import {useState} from 'react';
import {initialFigure,type Figure} from './atelierData';
import {BodyGuide} from './ui/BodyGuide';
import {Button,Disclosure,SegmentedControl} from './ui/controls';
import {useScopedState,useStudio} from './studio';
import {message} from './presentation';
export type FitProfileData={height?:number;weight?:number;chest?:number;waist?:number;hips?:number;shoulder?:number;fit?:string;measurementsSaved?:boolean};
const measures=[['height','키','cm'],['weight','몸무게','kg'],['chest','가슴둘레','cm'],['waist','허리둘레','cm'],['hips','엉덩이둘레','cm'],['shoulder','어깨너비','cm']] as const;
export default function FitProfile({inline=false,onClose}:{inline?:boolean;onClose?:()=>void}){
  const [saved,store]=useScopedState<FitProfileData>('body.fitProfile',{}),{notify}=useStudio();
  const [legacy]=useScopedState<Partial<Figure>>('model',{});
  const [draft,setDraft]=useState<FitProfileData>(()=>{
    if(saved.measurementsSaved||measures.some(([key])=>Object.hasOwn(saved,key)))return {...saved};
    return {height:legacy.height!==initialFigure.height?legacy.height:undefined,
      weight:legacy.weight!==initialFigure.weight?legacy.weight:undefined,...saved};
  });
  const field=([key,title,unit]:(typeof measures)[number])=><label key={key} className="body-field">{title}{key==='weight'?' (선택)':''}
    <span><input name={key} type="number" inputMode="decimal" min="1" max={key==='weight'?650:300} step=".1" value={draft[key]??''}
      onChange={e=>setDraft({...draft,[key]:e.target.value===''?undefined:e.target.valueAsNumber})}/><small>{unit}</small></span></label>;
  return <form className="detail-view body-profile" onSubmit={e=>{e.preventDefault();try{store(prev=>({...draft,fit:inline?prev.fit:draft.fit,measurementsSaved:true}));notify('체형·핏 프로필을 저장했어요.');onClose?.();}catch(err){notify(message(err));}}}>
    {!inline&&<section className="body-intro"><BodyGuide/><div><h2>나에게 맞는 핏</h2><p>선호하는 핏을 코디 추천에 반영해요.</p><small>신체 치수 입력을 위한 안내 도식이에요.</small></div></section>}
    <div className="measure-pair">{(inline?measures:measures.slice(0,2)).map(field)}</div>
    {!inline&&<><section className="fit-options"><h2>선호하는 핏</h2><SegmentedControl label="선호하는 핏" value={draft.fit??''} options={['슬림','레귤러','오버핏'].map(value=>({value,label:value}))} change={fit=>setDraft({...draft,fit})}/></section>
    <Disclosure title="상세 신체 치수 (선택)"><div className="measure-pair">{measures.slice(2).map(field)}</div></Disclosure></>}
    <footer className="detail-actions">{onClose&&<Button type="button" onClick={onClose}>취소</Button>}<Button type="submit" variant="primary">{inline?'치수 저장':'프로필 저장'}</Button></footer>
  </form>;
}
