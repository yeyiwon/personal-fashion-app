import {useScanIndex,samplePhoto} from './useScanIndex'
import {closestScan} from './scanMatch'
import {useEffect,useRef,useState,type PointerEvent} from 'react'
import {usePhoto} from './presentation'
import {PiCheckBold,PiSlidersHorizontal,PiPlus} from 'react-icons/pi'
import {Button} from './ui/controls'
import {joinBoxes,splitBox,type Box} from './inference/regions'
import {detect,crops} from './scanRegions'
import './ui/multiScan.css'

type Pick=Box&{selected:boolean}
const select=(b:Box):Pick=>({...b,selected:true})
function position(e:PointerEvent){
  const r=e.currentTarget.getBoundingClientRect()
  const clamp=(v:number)=>Math.min(1,Math.max(0,v))
  return {x:clamp((e.clientX-r.left)/r.width),y:clamp((e.clientY-r.top)/r.height)}
}
const style=(b:Box)=>({left:b.x*100+'%',top:b.y*100+'%',width:b.w*100+'%',height:b.h*100+'%'})

export default function MultiScan({file,onDone,onCancel}:{file:File,onDone:(files:File[])=>void,onCancel:()=>void}){
  const [editing,setEditing]=useState(false)
  const [photo,setPhoto]=useState<Blob|null>(null),url=usePhoto(photo)
  const [items,setItems]=useState<Pick[]>([]),[history,setHistory]=useState<Pick[][]>([])
  const [mode,setMode]=useState<''|'add'|'x'|'y'>('')
  const [draft,setDraft]=useState<Box|null>(null),start=useRef<{x:number,y:number}|null>(null)
  const [busy,setBusy]=useState(false),[error,setError]=useState('')
  const job=useRef<AbortController|null>(null)
  useEffect(()=>{
    const controller=new AbortController()
    job.current=controller
    detect(file,controller.signal).then(({preview,boxes})=>{
      if(controller.signal.aborted)return
      setPhoto(preview);setItems(boxes.map(select).sort((a,b)=>a.x-b.x||a.y-b.y))
    }).catch(()=>{if(!controller.signal.aborted)setError('사진을 읽지 못했어요. 다른 사진을 선택해 주세요.')})
    return ()=>controller.abort()
  },[file])
  const refs=useScanIndex(true)
  const geometry=JSON.stringify(items.map(({x,y,w,h})=>({x,y,w,h})))
  const [matches,setMatches]=useState<{key:string;source:typeof refs;names:(string|undefined)[]}>()
  useEffect(()=>{
    if(!photo||!refs?.length||geometry==='[]')return
    let active=true
    samplePhoto(photo,JSON.parse(geometry)).then(parts=>{
      if(active)setMatches({key:geometry,source:refs,names:parts.map(part=>closestScan(part,refs))})
    }).catch(()=>{ /* Manual review is still available. */ })
    return ()=>{active=false}
  },[photo,geometry,refs])
  const names=matches?.key===geometry&&matches.source===refs?matches.names:[]
  const chosen=items.filter(b=>b.selected),rest=items.filter(b=>!b.selected)
  function change(next:Pick[]){
    setHistory(h=>[...h.slice(-29),items]);setItems(next);setMode('');setError('')
  }
  function drag(e:PointerEvent,finish=false){
    if(!start.current||mode!=='add')return
    const a=start.current,b=position(e)
    const box={x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)}
    if(!finish){setDraft(box);return}
    setDraft(null);start.current=null
    if(box.w>.025&&box.h>.025)change([...items,select(box)])
  }
  function down(e:PointerEvent){
    if(!mode||busy||!e.isPrimary)return
    const p=position(e)
    if(mode==='add'){start.current=p;e.currentTarget.setPointerCapture(e.pointerId);return}
    const b=chosen[0]
    if(!b||p.x<b.x||p.x>b.x+b.w||p.y<b.y||p.y>b.y+b.h)return
    const halves=splitBox(b,mode,p[mode])
    if(halves.length===2&&halves.every(v=>v.w>.02&&v.h>.02))change([...rest,...halves.map(select)])
  }
  async function review(){
    if(!photo||busy||!job.current)return
    const {signal}=job.current
    setBusy(true)
    try{
      const files=await crops(photo,chosen,signal)
      if(!signal.aborted)onDone(files)
    }catch{if(!signal.aborted){setBusy(false);setError('사진을 자르지 못했어요. 다시 시도해 주세요.')}}
  }
  return <div className="multi-scan">
    <p role="status">{error||(!photo?'옷의 윤곽을 찾고 있어요…':mode==='add'?'사진 위에서 옷을 감싸도록 드래그하세요.':mode?'선택한 옷에서 나눌 위치를 눌러 주세요.':items.length?'옷을 눌러 가져올 항목을 골라 주세요.':'옷을 구분하기 어려워요. 직접 영역을 추가해 주세요.')}</p>
    {url&&<>
      <div className="multi-photo" data-no-dismiss="true" data-adjust={editing} data-edit={!!mode} onPointerDown={down}
        onPointerMove={e=>{if(e.isPrimary)drag(e)}} onPointerUp={e=>{if(e.isPrimary)drag(e,true)}}
        onPointerCancel={()=>{start.current=null;setDraft(null)}}>
        <img src={url} draggable={false} className="scan-base" alt="여러 벌을 찾을 사진"/>
        {items.map((b,i)=><button key={i} type="button" style={style(b)} aria-label={i+1+'번 영역'} aria-pressed={b.selected} disabled={busy||!!mode}
          onClick={()=>change(items.map(v=>v===b?{...v,selected:!v.selected}:v))}><div className="scan-cut" style={{maskImage:b.mask?'url('+b.mask+')':undefined}}>
            <img src={url} alt="" draggable={false} style={{width:100/b.w+'%',height:100/b.h+'%',left:-100*b.x/b.w+'%',top:-100*b.y/b.h+'%'}}/>
            <i/>
          </div>
          <span>{!editing&&names[i]?i+1:b.selected?<PiCheckBold/>:<PiPlus/>}</span></button>)}
        {draft&&<i style={style(draft)}/>}
      </div>
      <div className="scan-summary"><strong aria-live="polite">{items.length}벌 중 {chosen.length}벌 선택</strong>
        <Button aria-expanded={editing} onClick={()=>{setEditing(!editing);setMode('')}} disabled={busy}><PiSlidersHorizontal/> {editing?'편집 완료':'영역 수정'}</Button>
      </div>
      {!editing&&names.some(Boolean)&&<div className="scan-similar">
        <strong>내 옷장에 비슷한 옷이 있어요</strong>
        {names.map((name,i)=>name&&<label key={i}>
          <input type="checkbox" disabled={busy} checked={!items[i].selected} onChange={()=>change(items.map((v,j)=>j===i?{...v,selected:!v.selected}:v))}/>
          {i+1}번 · {name} 제외
        </label>)}
      </div>}
      {editing&&<div className="multi-tools">
      {mode?<Button onClick={()=>setMode('')}>편집 취소</Button>:<>
        <Button disabled={busy||items.length>=24} onClick={()=>setMode('add')}>영역 추가</Button>
        {chosen.length===1&&items.length<24?<>
          <Button disabled={busy} onClick={()=>setMode('x')}>좌우 나누기</Button>
          <Button disabled={busy} onClick={()=>setMode('y')}>위아래 나누기</Button>
        </>:<Button disabled={busy||chosen.length<2} onClick={()=>change([...rest,select(joinBoxes(chosen))])}>합치기</Button>}
        <Button disabled={busy||!history.length} onClick={()=>{setItems(history[history.length-1]);setHistory(history.slice(0,-1))}}>실행 취소</Button>
        {!!items.length&&<Button disabled={busy} onClick={()=>change(items.map(v=>({...v,selected:!chosen.length})))}>{chosen.length?'선택 해제':'전체 선택'}</Button>}
      </>}
      </div>}
      <Button variant="primary" disabled={!!mode||busy||!chosen.length} onClick={review}>{busy?'자르는 중…':chosen.length+'벌 검토하기'}</Button>
    </>}
    {error&&!photo&&<Button onClick={onCancel}>다른 사진 선택</Button>}
  </div>
}
