import {useState} from 'react';
import {Switch,Button,TextField,EmptyState} from '../ui/controls';
import {DropdownMenu,BottomSheet} from '../ui/choices';
import {useScopedState,useStudio,type PageProps} from '../studio';
import {PaintField} from '../ui/PaintField';
import {swatches} from '../fashionColors';
import LookThumbnail from '../LookThumbnail';
import {WardrobeGrid} from '../WardrobeGrid';
import {PiDotsThree} from 'react-icons/pi';
import './agentHome.css';

export default function FlowLinks({page}:PageProps){
  const {garments}=useStudio();
  const [personalize,setPersonalize]=useScopedState('agent.personalize',true);
  const [learn,setLearn]=useScopedState('agent.learnEdits',false);
  const [manual,setManual]=useScopedState<Record<string,number>>('agent.manual',{});
  const [favorites,setFavorites]=useScopedState<string[][]>('agent.favorites',[]);
  const [notes,setNotes]=useScopedState<string[]>('agent.notes',[]);
  const [muted,setMuted]=useScopedState<string[]>('agent.omittedMemories',[]);
  const [editing,setEditing]=useState(''),[draft,setDraft]=useState('');
  const [lookEdit,setLookEdit]=useState<number|null>(null),[picked,setPicked]=useState<string[]>([]);
  function toggle(key:string){setMuted(xs=>xs.includes(key)?xs.filter(x=>x!==key):[...xs,key]);}
  function changeKey(old:string,next?:string){setMuted(xs=>xs.flatMap(x=>x!==old?[x]:next?[next]:[]));}
  const colorsOf=(note:string)=>swatches.filter(s=>note.includes(s.name));
  const groups=['컬러','핏','스타일','기타 취향'];
  const group=(note:string)=>colorsOf(note).length?groups[0]:/핏|실루엣|와이드|슬림|오버사이즈/.test(note)?groups[1]:/스타일|클래식|미니멀|캐주얼/.test(note)?groups[2]:groups[3];
  const signals=garments.filter(g=>manual[g.id]>0);
  if(page!=='memory')return null;
  return <section className="memory-space"><h1>BELLO AI 기억</h1>
    <div className="memory-setting"><span><strong>코디 개인화</strong><small>기억한 취향과 착장 기록을 다음 코디에 반영해요.</small></span><Switch checked={personalize} change={setPersonalize} label="코디 개인화"/></div>
    <div className="memory-setting" hidden={!personalize}><span><strong>옷 선택을 취향에 반영</strong><small>직접 교체한 옷을 다음 추천에 참고해요.</small></span><Switch checked={learn} change={setLearn} label="옷 선택을 취향에 반영"/></div>
    {!notes.length&&!favorites.length&&!signals.length&&<EmptyState title="아직 기억한 취향이 없어요.">대화에서 기억해 달라고 한 내용이 여기에 모여요.</EmptyState>}
    {groups.map(label=>{const rows=notes.filter(n=>group(n)===label);return !!rows.length&&<section key={label}><h2>{label}</h2>{rows.map(n=><article key={n}>
      <div className="memory-row"><small>직접 알려준 내용{muted.includes(n)?' · 추천 제외':''}</small>
        <DropdownMenu label={n+' 관리'} trigger={<PiDotsThree/>} items={[{label:'수정',action:()=>{setEditing(n);setDraft(n);}},{label:muted.includes(n)?'추천에 반영':'추천에서 제외',action:()=>toggle(n)},{label:'기억 삭제',action:()=>{setNotes(xs=>xs.filter(x=>x!==n));changeKey(n);}}]}/></div>
      {label==='컬러'&&<div className="memory-pigment"><PaintField preset="profile" colors={colorsOf(n).map(s=>s.hex)}/></div>}
      {editing===n?<form onSubmit={e=>{e.preventDefault();const value=draft.trim();if(value){setNotes(xs=>[...new Set(xs.map(x=>x===n?value:x))]);changeKey(n,value);setEditing('');}}}><TextField aria-label="기억 수정" maxLength={200} value={draft} onChange={e=>setDraft(e.target.value)}/><Button type="submit">저장</Button><Button type="button" onClick={()=>setEditing('')}>취소</Button></form>:<p>{n}</p>}
    </article>)}</section>;})}
    {!!favorites.length&&<section><h2>기억한 코디</h2>{favorites.map((ids,i)=>{const key='look:'+ids.join('/'),items=ids.flatMap(id=>garments.find(g=>g.id===id)??[]);return <article className="memory-look" key={key}>
      <LookThumbnail items={items}/><small>직접 기억한 코디{muted.includes(key)?' · 추천 제외':''}</small><DropdownMenu label="기억한 코디 관리" trigger={<PiDotsThree/>} items={[
        {label:'의류 변경',action:()=>{setPicked(ids);setLookEdit(i);}},
        {label:muted.includes(key)?'추천에 반영':'추천에서 제외',action:()=>toggle(key)},
        {label:'기억 삭제',action:()=>{setFavorites(xs=>xs.filter((_,j)=>j!==i));changeKey(key);}}]}/></article>;})}</section>}
    {!!signals.length&&<section><h2>선택에서 추정한 취향</h2><small>직접 고른 횟수를 바탕으로 한 단서예요.</small>{signals.map(g=><article className="memory-row" key={g.id}>{g.name}<Button onClick={()=>setManual(xs=>Object.fromEntries(Object.entries(xs).filter(([id])=>id!==g.id)))}>기억 해제</Button></article>)}</section>}
    {lookEdit!==null&&<BottomSheet title="기억한 코디 수정" onClose={()=>setLookEdit(null)}><div className="wc wear-picker"><WardrobeGrid compact marked={picked} onPick={g=>setPicked(xs=>xs.includes(g.id)?xs.filter(x=>x!==g.id):[...xs,g.id])}/></div><Button disabled={!picked.length} onClick={()=>{const old=favorites[lookEdit];if(old){setFavorites(xs=>xs.map((ids,i)=>i===lookEdit?picked:ids));changeKey('look:'+old.join('/'),'look:'+picked.join('/'));}setLookEdit(null);}}>변경사항 저장</Button></BottomSheet>}
  </section>;
}
