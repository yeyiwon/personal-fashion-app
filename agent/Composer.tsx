import {Spinner} from '../ui/Spinner';

import {useLayoutEffect,useRef,useState,type RefObject} from 'react';

import {Icon} from '../presentation';
import {Button,IconButton} from '../ui/controls';
import {BottomSheet} from '../ui/choices';
import {IMAGE_ACCEPT} from '../images';

type Props={
  field:RefObject<HTMLTextAreaElement|null>;text:string;change:(v:string)=>void;expanded:boolean;open:()=>void;
  busy:boolean;reading:boolean;submit:()=>void;cancel:()=>void;voice?:(()=>void);listening:boolean;
  photoField?:RefObject<HTMLInputElement|null>;placeholder?:string;
  /** The agent's real current step while it works (never a made-up progress). The stop button grows to show it. */
  working?:string;attach?:(f:File)=>void;pickLink?:()=>void;pickGarment:()=>void;hasGarments:boolean;preview?:string|null;attachment?:string;remove:()=>void;
};
// STEP 09: measuring the field (height:auto → scrollHeight) forced a full-page layout on every keystroke and
// every open/close. Where the browser can size a textarea to its content, let it.
const autoSized=typeof CSS!=='undefined'&&CSS.supports?.('field-sizing','content');
export default function Composer({working,photoField,field,text,change,expanded,open,busy,reading,submit,cancel,voice,listening,placeholder,attach,pickLink,pickGarment,hasGarments,preview,attachment,remove}:Props){
  const [tools,setTools]=useState(false);
  const composing=useRef(false);
  const internalAlbum=useRef<HTMLInputElement>(null),camera=useRef<HTMLInputElement>(null);
  const album=photoField??internalAlbum;
  useLayoutEffect(()=>{
    const el=field.current;if(!el||autoSized)return; // the browser grows the field itself (CSS field-sizing)
    const fit=()=>{if(!el.clientWidth)return;el.style.height='auto';el.style.height=Math.min(el.scrollHeight,96)+'px';};
    let width=-1;
    const observer=new ResizeObserver(([entry])=>{
      if(entry.contentRect.width!==width){width=entry.contentRect.width;fit();}
    });
    fit();width=el.clientWidth;observer.observe(el); // the observer's first callback no longer re-measures
    return ()=>observer.disconnect();
  },[text,field,expanded]);
  const canSend=!!(text.trim()||attachment);
  return <div className="agent-composer" data-open={expanded}>
    {attachment&&<div className="composer-preview">{preview&&<img src={preview} alt="첨부 사진 미리보기"/>}<span>{attachment}</span><IconButton aria-label="첨부 제거" onClick={remove}><Icon name="close"/></IconButton></div>}
    <form className="brief-input" aria-busy={busy||reading} onSubmit={e=>{e.preventDefault();if(!composing.current&&!busy&&!reading&&canSend)submit();}}>
      {(attach||hasGarments)&&<IconButton className="composer-photo" aria-label="첨부 도구" aria-haspopup="dialog" disabled={busy||reading} onClick={()=>setTools(true)}>{reading?<Spinner label="사진 처리 중"/>:<Icon name="plus"/>}</IconButton>}
      <label className="ask-line"><textarea rows={1} ref={field}
        onCompositionStart={()=>{composing.current=true;}}
        onCompositionEnd={()=>{composing.current=false;}}
        onBlur={()=>{composing.current=false;}}
        onKeyDown={e=>{
        if(e.key==='Enter'&&!e.shiftKey&&!composing.current&&!e.nativeEvent.isComposing&&e.nativeEvent.keyCode!==229){e.preventDefault();e.currentTarget.form?.requestSubmit();}
      }} aria-label="bello에게 코디 요청" maxLength={2300} autoComplete="off" enterKeyHint="send" onFocus={open} placeholder={placeholder??"bello에게 물어보세요."} value={text} onChange={e=>change(e.target.value)}/></label>
      <div className="ask-tools">{voice&&<IconButton aria-label={listening?'음성 입력 중지':'음성으로 요청'} aria-pressed={listening} onClick={voice}><Icon name="mic"/></IconButton>}
        <IconButton className="composer-send" data-working={busy&&working?'':undefined} type={busy?'button':'submit'} onClick={busy?cancel:undefined} disabled={!busy&&(reading||!canSend)} aria-label={busy?(working?working+' · 취소':'응답 생성 취소'):'메시지 전송'}>{busy&&working&&<span className="send-step" aria-hidden="true">{working}</span>}<span className="send-disc"><Icon name={busy?'stop':'send'} size={12}/></span></IconButton></div>
    </form>
    {[album,camera].map((ref,i)=><input key={i} hidden ref={ref} type="file" accept={IMAGE_ACCEPT} capture={i?'environment':undefined} onChange={e=>{const file=e.target.files?.[0];if(file)attach?.(file);e.target.value='';}}/>)}
    {tools&&<BottomSheet title="첨부하기" onClose={()=>setTools(false)}><div className="attachment-options">
      {attach&&<><Button onClick={()=>{setTools(false);camera.current?.click();}}><Icon name="camera"/>사진 촬영</Button>
      <Button onClick={()=>{setTools(false);album.current?.click();}}><Icon name="photo"/>앨범에서 선택</Button></>}
      {pickLink&&<Button onClick={()=>{setTools(false);pickLink();}}><Icon name="link"/>상품 링크</Button>}
      {hasGarments&&<Button onClick={()=>{setTools(false);pickGarment();}}><Icon name="closet"/>내 옷 선택</Button>}
    </div></BottomSheet>}
  </div>;
}
