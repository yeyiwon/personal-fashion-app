import {useRef} from 'react';
import {Button} from './controls';
import {IMAGE_ACCEPT} from '../images';
import {Icon} from '../presentation';

export default function PhotoActions({choose,disabled=false,front=false}:{choose:(file:File)=>void;disabled?:boolean;front?:boolean}){
  const camera=useRef<HTMLInputElement>(null), album=useRef<HTMLInputElement>(null);
  return <div className="photo-actions">
    {[camera,album].map((ref,i)=><input key={i} ref={ref} type="file" hidden accept={IMAGE_ACCEPT} capture={i===0?(front?'user':'environment'):undefined}
      onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)choose(f);}}/>)}
    <Button disabled={disabled} onClick={()=>camera.current?.click()}><Icon name="camera"/>사진 촬영</Button>
    <Button disabled={disabled} onClick={()=>album.current?.click()}><Icon name="photo"/>앨범 선택</Button>
  </div>;
}
