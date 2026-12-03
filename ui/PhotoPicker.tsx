import {useRef} from 'react';
import {PiImageSquare} from 'react-icons/pi';
import {IMAGE_ACCEPT} from '../images';
import {Button} from './controls';
export function PhotoPicker({label,multiple=false,choose}:{label:string;multiple?:boolean;choose:(files:File[])=>void}){
  const input=useRef<HTMLInputElement>(null);
  return <><Button type="button" onClick={()=>input.current?.click()}><PiImageSquare aria-hidden="true"/> {label}</Button>
    <input hidden ref={input} type="file" aria-label={label} accept={IMAGE_ACCEPT} multiple={multiple} onChange={e=>{
      const files=Array.from(e.target.files??[]);e.target.value='';if(files.length)choose(files);
    }}/></>;
}
