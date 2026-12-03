import {Spinner} from './Spinner';
import {useLayoutEffect,useRef,type CSSProperties} from 'react';
import {BelloSymbol} from './BelloSymbol';
import {livingMaterial} from './livingMaterial';
import './signature.css';

const seen=new Map<string,string>();
const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('ko',{granularity:'grapheme'}):null;
function units(value:string){
  return segmenter?Array.from(segmenter.segment(value),part=>part.segment):Array.from(value.normalize('NFC'));
}
type Props={text:string;phase?:'idle'|'thinking'|'streaming'|'complete';identity:string;historical?:boolean;streamed?:boolean;className?:string};
export function SignatureResponse({text,phase='idle',identity,historical=false,streamed=false,className=''}:Props){
  const host=useRef<HTMLSpanElement>(null);
  const prior=useRef({id:'',text:''});
  useLayoutEffect(()=>{
    const target=host.current;if(!target)return;
    if(streamed && phase==='complete')target.getAnimations({subtree:true}).forEach(animation=>animation.finish());
    const append=prior.current.id===identity&&text.startsWith(prior.current.text);
    const start=append?prior.current.text.length:0;
    if(!append)target.replaceChildren();
    if(text.length===start){prior.current={id:identity,text};return;}
    const animate=phase!=='thinking'&&!historical&&!streamed&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&seen.get(identity)!==text;
    const delta=text.slice(start);
    if(!animate)target.append(document.createTextNode(delta));
    else{
      // Streaming chunks enter immediately. Only short, already composed summaries stagger.
      const parts=phase==='streaming'||delta.length>100?[delta]:units(delta);
      const fragment=document.createDocumentFragment();
      parts.forEach((part,i)=>{const span=document.createElement('span');span.className='soft-reveal-ink';
        span.textContent=part;span.style.animationDelay=i*livingMaterial.characterInterval+'ms';fragment.append(span);});
      target.append(fragment);
    }
    prior.current={id:identity,text};seen.delete(identity);seen.set(identity,text);
    if(seen.size>240)seen.delete(seen.keys().next().value!);
  },[identity,text,phase,historical,streamed]);
  const style={'--reveal-time':livingMaterial.revealDuration+'ms','--reveal-blur':livingMaterial.initialBlur+'px'} as CSSProperties;
  return <span className={'signature-response '+className} style={style}>{phase==='thinking'?<Spinner label="답변 대기 중"/>:<BelloSymbol phase={historical?'idle':phase} progress={text.length}/>}
    <span className="signature-copy"><span className="signature-readable">{text}</span><span aria-hidden="true" ref={host}/></span></span>;
}
