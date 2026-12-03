import {useRef,useState} from 'react';
import {BrandWordmark} from './ui/BrandWordmark';
import {BelloSymbol} from './ui/BelloSymbol';
import {Button,TextField,SegmentedControl} from './ui/controls';
import {CATEGORIES} from './domain';
import {useScopedState,useStudio,type PageProps} from './studio';
import {prepareImage,IMAGE_ACCEPT} from './images';
import {smallPhoto} from './photoTools';
import type {FitProfileData} from './FitProfile';
import {Icon,message} from './presentation';

export default function Onboarding({go}:Pick<PageProps,'go'>){
 const [,done]=useScopedState('intro.complete',false),[name,saveName]=useScopedState('display-name',''),[portrait,savePortrait]=useScopedState('profile.portrait','');
 const [preferred,savePreferred]=useScopedState<string[]>('profile.types',[]);
 const [prefs,savePrefs]=useScopedState<{style?:string}>('look.preferences',{}),[fit,saveFit]=useScopedState<FitProfileData>('body.fitProfile',{});
 const [editing,edit]=useState(false),[nickname,setNickname]=useState(name),[photo,setPhoto]=useState(portrait),[types,setTypes]=useState(preferred),[style,setStyle]=useState(prefs.style||'');
 const [height,setHeight]=useState(fit.height?.toString()??''),[weight,setWeight]=useState(fit.weight?.toString()??''),[busy,setBusy]=useState(false);
 const file=useRef<HTMLInputElement>(null),{notify}=useStudio();
 function finish(save:boolean){try{
   if(save){saveName(nickname.trim());savePortrait(photo);savePreferred(types);savePrefs({...prefs,style});saveFit({...fit,height:height?Number(height):undefined,weight:weight?Number(weight):undefined});}
   done(true);go('home');
 }catch(e){notify(message(e));}}
 async function read(file?:File){if(!file)return;setBusy(true);try{setPhoto(await smallPhoto((await prepareImage(file)).original,true));}catch(e){notify(message(e));}finally{setBusy(false);}}
 return <main className={'product-intro'+(editing?' editing':'')}>{editing?<><header><button type="button" aria-label="뒤로 가기" onClick={()=>edit(false)}><Icon name="back"/></button><BrandWordmark/></header>
 <form className="adaptive-form" onSubmit={e=>{e.preventDefault();finish(true);}}><h1>내 정보</h1>
 <button className="intro-portrait" type="button" aria-label="프로필 사진 선택" onClick={()=>file.current?.click()}>{photo?<img src={photo} alt="선택한 프로필 사진"/>:<Icon name="camera"/>}</button><input ref={file} hidden type="file" accept={IMAGE_ACCEPT} onChange={e=>void read(e.target.files?.[0])}/>
 <label>닉네임<TextField maxLength={24} autoComplete="nickname" value={nickname} onChange={e=>setNickname(e.target.value)}/></label>
 <fieldset><legend>주로 입는 옷</legend><div className="intro-types">{CATEGORIES.map(v=><button type="button" key={v} aria-pressed={types.includes(v)} onClick={()=>setTypes(old=>old.includes(v)?old.filter(t=>t!==v):[...old,v])}>{v}</button>)}</div></fieldset>
 <fieldset><legend>선호 스타일</legend><SegmentedControl label="선호 스타일" value={style} options={['미니멀','캐주얼','클래식'].map(value=>({value,label:value}))} change={setStyle}/></fieldset>
 <div className="adaptive-fieldpair"><label>키 (선택, cm)<TextField type="number" min="1" max="300" step=".1" value={height} onChange={e=>setHeight(e.target.value)}/></label><label>몸무게 (선택, kg)<TextField type="number" min="1" max="650" step=".1" value={weight} onChange={e=>setWeight(e.target.value)}/></label></div>
 <Button variant="primary" disabled={busy}>저장하고 시작</Button><button type="button" className="identity-action" onClick={()=>finish(false)}>건너뛰기</button></form></>:<>
 <div className="intro-brand"><BelloSymbol/><BrandWordmark/></div><Button variant="primary" onClick={()=>edit(true)}>시작하기</Button></>}</main>;
}
