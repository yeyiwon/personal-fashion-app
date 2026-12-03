import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ArrowLeft} from 'lucide-react';
import Composer from '../../agent/Composer';
import {streamDescription} from '../../agent/modelRouter';
import {useVoiceInput} from '../../agent/useVoiceInput';
import {SignatureResponse} from '../../ui/SignatureResponse';
import {BrandWordmark} from '../../ui/BrandWordmark';
import {BottomSheet} from '../../ui/choices';
import type {StudioGarment} from '../../studio';
type Turn={id:string;question:string;answer:string;state:'thinking'|'streaming'|'complete'|'error'};

export default function FloatingChat({show,open,change,items}:{show:boolean;open:boolean;change:(v:boolean)=>void;items:StudioGarment[]}){
  const field=useRef<HTMLTextAreaElement>(null), cancel=useRef<AbortController|null>(null);
  const log=useRef<HTMLDivElement>(null),follow=useRef(true);
  const [text,setText]=useState(''),[turns,setTurns]=useState<Turn[]>([]),[busy,setBusy]=useState(false);
  const [pick,setPick]=useState(false),[consent,setConsent]=useState(false),[notice,setNotice]=useState('');
  const voice=useVoiceInput(value=>{setText(value);change(true);},setNotice);
  const container=useRef<HTMLElement>(null), closeButton=useRef<HTMLButtonElement>(null);
  const [viewport,setViewport]=useState({gap:0,top:0});
  useLayoutEffect(()=>{
    const v=window.visualViewport;if(!v)return;
    const sync=()=>setViewport({gap:Math.max(0,innerHeight-v.height-v.offsetTop),top:v.offsetTop});
    sync();v.addEventListener('resize',sync);v.addEventListener('scroll',sync);
    return ()=>{v.removeEventListener('resize',sync);v.removeEventListener('scroll',sync);};
  },[]);
  const close=()=>{field.current?.blur();change(false);};
  useEffect(()=>()=>cancel.current?.abort(),[]);
  useLayoutEffect(()=>{if(open && follow.current && log.current)log.current.scrollTop=log.current.scrollHeight;},[open,turns]);
  async function send(){
    const question=text.trim();if(!question||cancel.current)return;
    const id=crypto.randomUUID(),controller=new AbortController();cancel.current=controller;
    setBusy(true);setText('');setNotice('');follow.current=true;
    setTurns(prev=>[...prev,{id,question,answer:'',state:'thinking'}]);
    const update=(answer:string,state:Turn['state'])=>setTurns(prev=>prev.map(t=>t.id===id?{...t,answer,state}:t));
    const lines=items.length?['현재 코디는 '+items.map(g=>g.name).join(', ')+' 조합이에요.',...items.map(g=>g.name+'의 분류는 '+g.category+'예요.')]:['아직 등록한 옷이 없어요. 첫 번째 옷을 등록하면 코디를 볼 수 있어요.'];
    try{const result=await streamDescription(question,lines,controller.signal,value=>update(value,'streaming'),'현재 시안에 보이는 코디에 관한 질문');
      if(result)update(result,'complete');else update('언어 모델의 답변을 받지 못했어요.','error');
    }catch{update(controller.signal.aborted?'응답을 중지했어요.':'응답을 불러오지 못했어요.','error');}
    finally{if(cancel.current===controller){cancel.current=null;setBusy(false);}}
  }
  return <section className="floating-chat" data-open={open} hidden={!show} ref={container} style={{bottom:open?viewport.gap:undefined,top:open?viewport.top:undefined}} role={open?'dialog':undefined} aria-modal={open||undefined} aria-label={open?'BELLO 대화':undefined}
    onKeyDown={e=>{
      if(!open||pick||consent||e.nativeEvent.isComposing||e.nativeEvent.keyCode===229)return;
      if(e.key==='Escape'){e.preventDefault();close();}
      if(e.key==='Tab'&&container.current){const nodes=Array.from(container.current.querySelectorAll<HTMLElement>('button:not(:disabled),textarea')).filter(n=>n.getClientRects().length);
        if(e.shiftKey&&document.activeElement===nodes[0]){e.preventDefault();nodes.at(-1)?.focus();}
        if(!e.shiftKey&&document.activeElement===nodes.at(-1)){e.preventDefault();nodes[0]?.focus();}
      }
    }}>
    {open&&<><div className="chat-frost"/><header className="chat-head"><button ref={closeButton} className="icon-btn" aria-label="대화 닫기" onClick={close}><ArrowLeft size={20}/></button><BrandWordmark/></header>
    <div className="chat-log" ref={log} onScroll={e=>{const el=e.currentTarget;follow.current=el.scrollHeight-el.clientHeight-el.scrollTop<50;}}><div role="log" aria-live="polite">
      {!turns.length&&<p>이 코디에서 어떤 옷이 궁금하세요?</p>}
      {turns.map(t=><article key={t.id}><p>{t.question}</p>{t.state==='error'?<small role="status">{t.answer}</small>:<SignatureResponse identity={t.id} text={t.answer} phase={t.state} streamed/>}</article>)}
    </div></div></>}
    <div className="composer-lift">
    <Composer field={field} text={text} change={setText} expanded={open} open={()=>{follow.current=true;change(true);}} busy={busy} reading={false} submit={()=>void send()} cancel={()=>cancel.current?.abort()} listening={voice.listening} voice={voice.supported?()=>{if(voice.localVoice.current||voice.listening)voice.dictate();else setConsent(true);}:undefined} hasGarments={!!items.length} pickGarment={()=>setPick(true)} remove={()=>{}}/>
    {notice&&<small role="status">{notice}</small>}</div>
    {pick&&<BottomSheet title="코디에서 선택" editing onClose={()=>setPick(false)}>{items.map(g=><button key={g.id} onClick={()=>{setText(g.name+'에 대해 알려줘');setPick(false);change(true);}}>{g.name}</button>)}</BottomSheet>}
    {consent&&<BottomSheet title="음성 입력" editing onClose={()=>setConsent(false)}><p>브라우저의 음성 인식 서비스로 음성이 전송될 수 있어요.</p><button onClick={()=>{setConsent(false);change(true);voice.dictate();}}>음성 입력 시작</button></BottomSheet>}
  </section>;
}
