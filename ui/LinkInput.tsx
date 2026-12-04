import {useId,useRef,useState} from 'react';
import {PiLink,PiClipboardText,PiX} from 'react-icons/pi';

export function sharedURL(text:string){
  const match=text.trim().match(/https?:\/\/[^\s<>"'“”]+/i)?.[0]?.replace(/[)\]}>.,!?。，]+$/u,'');
  if(!match)return '';
  try{const url=new URL(match);return /^https?:$/.test(url.protocol)&&url.hostname.includes('.')&&!url.username&&!url.password?url.href:'';}catch{return '';}
}
export function LinkInput({value,change,hideLabel=false}:{hideLabel?:boolean;value:string;change:(text:string)=>void}){
  const ref=useRef<HTMLInputElement>(null),id=useId();
  const [notice,setNotice]=useState(''),[touched,setTouched]=useState(false);
  function pasteText(text:string){change(sharedURL(text)||text.trim());setNotice('');setTouched(true);}
  async function paste(){
    try{const text=await navigator.clipboard.readText();if(!text)throw Error();pasteText(text);}
    catch{setNotice('입력창을 길게 누르거나 붙여넣기 단축키를 사용해 주세요.');ref.current?.focus();}
  }
  const feedback=notice||(touched&&value&&!sharedURL(value)?'상품 페이지 주소를 확인해 주세요.':'');
  return <div className="link-field"><label hidden={hideLabel} htmlFor={id}>상품 링크</label><div className="capture-link-field">
    <PiLink aria-hidden="true"/><input id={id} ref={ref} type="text" aria-label="상품 링크" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={2048} placeholder="https://" value={value} aria-describedby={feedback?id+'-hint':undefined}
    onPaste={e=>{e.preventDefault();pasteText(e.clipboardData.getData('text'));}} onBlur={()=>setTouched(true)} onChange={e=>{setNotice('');change(e.target.value);}}/>
    {value?<button type="button" aria-label="링크 지우기" onClick={()=>{change('');setNotice('');ref.current?.focus();}}><PiX/></button>
      :<button type="button" aria-label="클립보드에서 붙여넣기" onClick={()=>void paste()}><PiClipboardText/></button>}</div>
    {feedback&&<small id={id+'-hint'} role="status">{feedback}</small>}</div>;
}
