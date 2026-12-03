import {useRef,type FormEvent} from 'react';
import {Icon} from '../presentation';

type Props={open:boolean;setOpen:(open:boolean)=>void;value:string;change:(text:string)=>void;label:string;placeholder:string;
  submitQuery?:()=>void;submitDisabled?:boolean;pending?:boolean;maxLength?:number;autoFocus?:boolean};

export default function SearchField({open,setOpen,value,change,label,placeholder,submitQuery,submitDisabled,pending,maxLength,autoFocus}:Props){
  const field=useRef<HTMLInputElement>(null);
  function submit(event:FormEvent){
    event.preventDefault();
    if(submitDisabled||pending)return;
    submitQuery?.();
    field.current?.blur();
  }
  return <div className="garment-search" data-open={open}><form role="search" onSubmit={submit}>
    <Icon name="search" size={22}/><input ref={field} autoFocus={autoFocus} type="search" aria-label={label} placeholder={placeholder} value={value} maxLength={maxLength}
      enterKeyHint="search" autoComplete="off" onFocus={()=>setOpen(true)} onBlur={()=>setOpen(false)}
      onChange={e=>change(e.target.value)} onKeyDown={e=>{
        if(e.nativeEvent.isComposing||e.nativeEvent.keyCode===229)return;
        if(e.key==='Escape'&&value){e.preventDefault();e.stopPropagation();change('');}
      }}/>
    {value&&<button type="button" aria-label="검색어 지우기" onClick={()=>{change('');field.current?.focus();}}><Icon name="close" size={17}/></button>}
    {submitQuery&&<button type="submit" disabled={submitDisabled||pending}>{pending?'검색 중':'검색'}</button>}
  </form></div>;
}
