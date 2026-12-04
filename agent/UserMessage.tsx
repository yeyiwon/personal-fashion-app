import {useEffect,useState} from 'react';
import {sharedURL} from '../ui/LinkInput';
import {shoppingImage,type ShoppingSubject} from '../shoppingAttachment';
import {storedPhoto} from '../storage';
import {usePhoto} from '../presentation';

export function UserMessage({text,shopping,photoKey}:{text:string;shopping?:ShoppingSubject;photoKey?:string}){
  const product=shopping&&'attachment' in shopping?shopping.attachment:undefined;
  const key=photoKey??product?.photoKey;
  const [photo,setPhoto]=useState<Blob|null>(null);
  useEffect(()=>{let live=true;setPhoto(null);if(key)void storedPhoto(key).then(blob=>{if(live)setPhoto(blob??null);}).catch(()=>{});return ()=>{live=false;};},[key]);
  const local=usePhoto(photo),image=local||(product&&shoppingImage(product));
  const url=sharedURL(text)||sharedURL(product?.url??'');
  const body=url?text.replace(/https?:\/\/[^\s<>"'“”]+/gi,raw=>sharedURL(raw)===url?'':raw).trim():text;
  const info=<>{image&&<img src={image} alt=""/>}<span>{product?.name||(key?'참고 사진':'상품 링크')}{url&&<small>{new URL(url).hostname}</small>}</span></>;
  return <div className="dialogue-user">{body&&<span>{body}</span>}{url?<a className="chat-attachment" href={url} target="_blank" rel="noreferrer">{info}</a>:key?<div className="chat-attachment">{info}</div>:null}</div>;
}
