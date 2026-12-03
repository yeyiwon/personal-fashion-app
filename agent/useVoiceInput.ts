import {useEffect,useRef,useState} from 'react';
interface Recognizer {lang:string;processLocally:boolean;onresult:((e:{results:{transcript:string}[][]})=>void)|null;onerror:(()=>void)|null;onend:(()=>void)|null;start():void;abort():void}
type Constructor={new():Recognizer;available?:(opts:{langs:string[];processLocally:boolean})=>Promise<string>};
export function useVoiceInput(receive:(text:string)=>void,notice:(text:string)=>void){
 const api=window as Window & {SpeechRecognition?:Constructor;webkitSpeechRecognition?:Constructor};
 const ctor=api.SpeechRecognition??api.webkitSpeechRecognition;
 const session=useRef<Recognizer|null>(null),[listening,setListening]=useState(false),localVoice=useRef(false);
 useEffect(()=>{let live=true;if(ctor?.available)void ctor.available({langs:['ko-KR'],processLocally:true}).then(s=>{if(live)localVoice.current=s==='available';}).catch(()=>{});
   return ()=>{live=false;session.current?.abort();};},[ctor]);
 function dictate(){if(!ctor)return;if(session.current){session.current.abort();return;}
   const rec=new ctor();rec.lang='ko-KR';if(localVoice.current)rec.processLocally=true;
   rec.onresult=e=>receive(e.results[0][0].transcript);rec.onerror=()=>notice('음성을 듣지 못했어요. 다시 말하거나 직접 입력해 주세요.');
   rec.onend=()=>{setListening(false);session.current=null;};try{session.current=rec;rec.start();setListening(true);}catch{session.current=null;notice('음성 입력을 시작할 수 없어요.');}
 }
 return {supported:!!ctor,listening,localVoice,dictate};
}
