import {useState} from 'react';
import type {Garment} from './domain';
import {useScopedState,useStudio} from './studio';
import {cm,closestSizes,compareFit,lowerLayerNotes,measuredRow,measureNames,validChart,type Measure,type MeasuredRow,type Unit,type SizeChart} from './fitEvidence';
import './purchaseFit.css';

type Entries = Record<string,MeasuredRow>;
type ManualChart = {identity:string; rows:MeasuredRow[]};
const measureKeys=Object.keys(measureNames) as Measure[];
const signed=(n:number)=>(n>0?'+':'')+cm(n);
function confirmedChart(g:Garment){
  return g.product?.match==='confirmed' && g.product.url?validChart(g.product.sizeChart,g.product.url):undefined;
}
const bottomAxes:Measure[]=['waistFlat','waistRound','hipFlat','hipRound','riseFront','riseBack','inseam','thighFlat','thighRound','legOpeningFlat','legOpeningRound','hemFlat','hemRound','skirtLength','length'];
function RecordMeasurement({category,previous,manualTable,initialSize,initialSource,save,remove}:{
  category:Garment['category'];
  previous?:MeasuredRow; manualTable?:boolean; initialSize?:string; initialSource?:string;
  save:(r:MeasuredRow)=>void; remove:()=>void;
}){
  const [size,setSize]=useState(previous?.size??initialSize??''),[unit,setUnit]=useState<Unit>(previous?.unit??'cm');
  const [source,setSource]=useState(previous?.sourceUrl??initialSource??'');
  const axes:Measure[]=category==='신발'?['bootShaft','bootTopOuter']:category==='하의'?bottomAxes:measureKeys.filter(k=>!k.startsWith('boot')&&!k.startsWith('legOpening')&&!['riseFront','riseBack','inseam','skirtLength','thighFlat','thighRound'].includes(k));
  const [method,setMethod]=useState<Measure>(axes[0]),[amount,setAmount]=useState('');
  const [error,setError]=useState('');
  const {notify}=useStudio();
  function submit(e:React.FormEvent){
    e.preventDefault();
    const value=Number(amount),url=source.trim();
    if(!size.trim()||!amount||!Number.isFinite(value)||value<=0||value*(unit==='in'?2.54:1)>400){setError('사이즈와 실제 측정값을 확인해 주세요.');return;}
    if(manualTable){try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password)throw Error();}catch{setError('이 상품의 실측표를 확인한 https 주소를 입력해 주세요.');return;}}
    const same=previous?.size===size.trim() && previous.unit===unit && (!manualTable||previous.sourceUrl===url);
    try{
      save({size:size.trim(),unit,...(manualTable?{sourceUrl:url}:{}),values:{...(same?previous?.values:{}),[method]:value}});
      setError('');setAmount('');notify('실측을 저장했어요.');
    }catch{setError('실측을 저장할 수 없어요. 기기 저장 공간을 확인해 주세요.');}
  }
  return <details className="pf-editor">
    <summary>{manualTable?'판매처 실측 직접 입력':'이 옷의 실제 치수 기록'}</summary>
    <form onSubmit={submit}>
      {manualTable&&<label>이 상품의 실측표 주소<input type="url" required maxLength={2048} value={source} onChange={e=>setSource(e.target.value)}/></label>}
      <div className="pf-pair"><label>{manualTable?'표에 적힌 사이즈':'착용한 사이즈'}<input required value={size} maxLength={50} readOnly={!!previous||(!manualTable&&!!initialSize)} onChange={e=>setSize(e.target.value)}/></label>
      <label>측정 단위<select value={unit} disabled={!!previous} onChange={e=>setUnit(e.target.value as Unit)}><option value="cm">cm</option><option value="in">in</option></select></label></div>
      <label>측정 위치<select value={method} onChange={e=>setMethod(e.target.value as Measure)}>{axes.map(k=><option key={k} value={k}>{measureNames[k]}</option>)}</select></label>
      <div className="pf-pair"><label>실측값 ({unit})<input type="number" inputMode="decimal" required step="any" min=".01" max={unit==='in'?157.48:400} value={amount} onChange={e=>setAmount(e.target.value)}/></label>
      <button type="submit">이 치수 저장</button></div>
      {previous&&<><small>{Object.entries(previous.values).map(([k,v])=>measureNames[k as Measure]+' '+cm(v)+' '+unit).join(' · ')}</small>
        <button type="button" onClick={remove}>입력한 치수 지우기</button></>}
      {error&&<small role="alert">{error}</small>}
    </form>
  </details>;
}
function FitTable({chart,reference,selected}:{chart:SizeChart;reference?:MeasuredRow;selected:string}){
  const axes=measureKeys.filter(k=>chart.rows.some(r=>r.values[k]!==undefined));
  return <details className="pf-data"><summary>판매처 사이즈별 실측표</summary><div className="pf-scroll"><table>
    <caption>판매처 기재값 ({chart.unit})</caption><thead><tr><th scope="col">사이즈</th>{axes.map(k=><th key={k} scope="col">{measureNames[k]}</th>)}</tr></thead>
    <tbody>{chart.rows.map(r=><tr key={r.size} data-chosen={r.size===selected}><th scope="row">{r.size}</th>{axes.map(k=><td key={k}>{r.values[k]??'—'}</td>)}</tr>)}</tbody>
  </table></div>{reference&&<small>비교 기준은 만족 의류의 {reference.size} 사이즈예요.</small>}
    <a href={chart.sourceUrl} target="_blank" rel="noreferrer">판매처 원본 실측표 열기 ↗</a></details>;
}
function ItemMeasurement({item,entry,save,remove}:{item:Garment;entry?:MeasuredRow;save:(r:MeasuredRow)=>void;remove:()=>void}){
  const chart=confirmedChart(item),row=measuredRow(chart,item.product?.selectedSize);
  return <>
    {chart&&!item.product?.selectedSize&&<label>실제로 착용한 사이즈<select value={entry?.sourceUrl===chart.sourceUrl?entry.size:''} onChange={e=>{const choice=measuredRow(chart,e.target.value);if(choice)save(choice);else remove();}}>
      <option value="">구매한 옵션 확인</option>{chart.rows.map(r=><option key={r.size}>{r.size}</option>)}</select></label>}
    {(entry?.sourceUrl||row&&!entry)&&<small>착용 옵션 {entry?.size??row?.size}의 <a href={entry?.sourceUrl??row?.sourceUrl} target="_blank" rel="noreferrer">판매처 실측표 ↗</a>를 사용해요.</small>}
    <RecordMeasurement category={item.category} key={item.id+String(!!entry&&!entry.sourceUrl)} previous={entry?.sourceUrl?undefined:entry} initialSize={item.product?.selectedSize??entry?.size} save={save} remove={remove}/>
  </>;
}
function LayerComparison({candidate,owned,chosen,entries,record,clear}:{
  candidate:Garment;owned:readonly Garment[];chosen?:MeasuredRow;entries:Entries;
  record:(id:string,row:MeasuredRow)=>void;clear:(id:string)=>void;
}){
  const outer=candidate.category==='아우터';
  const lower=candidate.category==='하의'||candidate.category==='신발';
  const pairName=lower?(candidate.category==='하의'?'신발':'하의'):(outer?'이너':'아우터');
  const options=owned.filter(g=>lower?g.category===pairName:outer?['상의','원피스'].includes(g.category):g.category==='아우터');
  const [id,setId]=useState('');
  const item=options.find(g=>g.id===id);
  const other=item&&(entries[item.id]??measuredRow(confirmedChart(item),item.product?.selectedSize));
  if(!lower&&!outer&&!['상의','원피스'].includes(candidate.category))return <small>이 품목에 적용할 레이어링 실측이 없어요.</small>;
  if(!options.length)return <small>함께 매치할 보유 {pairName}를 등록하면 두 옷의 치수를 비교할 수 있어요.</small>;
  const lowerNotes=chosen&&other&&lower?(candidate.category==='하의'?lowerLayerNotes(chosen,other):lowerLayerNotes(other,chosen)):[];
  const diffs=chosen&&other?(outer?compareFit(chosen,other):compareFit(other,chosen)).filter(d=>['chestRound','back','length','shoulder','armholeFlat','sleeve','sleeveCenter'].includes(d.key)):[];
  return <><label>함께 매치할 {pairName}<select value={item?.id??''} onChange={e=>setId(e.target.value)}><option value="">보유 의류 선택</option>{options.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
    {item&&<><ItemMeasurement item={item} entry={entries[item.id]} save={r=>record(item.id,r)} remove={()=>clear(item.id)}/>
    {lower?(lowerNotes.length?<p>{lowerNotes.join(' ')}</p>:<small>바짓단 한쪽 둘레와 부츠 목 바깥둘레, 또는 스커트 기장과 부츠 목 높이가 있으면 비교할 수 있어요.</small>):diffs.length?<><p>{diffs.map(d=>{
      if(Math.abs(d.deltaCm)<0.0001)return measureNames[d.key]+' 실측이 같아요.';
      if(d.key==='chestRound'&&d.deltaCm<0)return '아우터 가슴둘레가 이너보다 '+cm(-d.deltaCm)+' cm 작아 여밈과 움직일 때의 당김을 확인해 보세요.';
      if(d.key==='back'||d.key==='length')return d.deltaCm<0?'이너가 '+cm(-d.deltaCm)+' cm 길어 밑단이 밖으로 보일 수 있어요.':'아우터 총장이 '+cm(d.deltaCm)+' cm 더 길어요.';
      return '아우터의 '+measureNames[d.key]+' 차이는 '+signed(d.deltaCm)+' cm예요.';
    }).join(' ')}</p><small>측정한 두 옷의 치수 차이예요. 원단 두께와 신축성, 움직일 때의 여유는 확인이 필요해요.</small></>:<small>두 옷에서 같은 위치의 가슴·어깨·암홀·소매 또는 총장이 확인되면 겹쳐 입었을 때의 차이를 표시해요.</small>}</>}
  </>;
}
interface FitProps {candidate:Garment;owned:readonly Garment[];expanded?:boolean}
export default function PurchaseFit(props:FitProps){
  return <FitPanel key={props.candidate.id+'|'+(props.candidate.product?.selectedSize??'')} {...props}/>;
}
function FitPanel({candidate,owned,expanded}:FitProps){
  const [profile]=useScopedState<import('./FitProfile').FitProfileData>('body.fitProfile',{});
  const [personalize]=useScopedState('agent.personalize',true);
  const [sessionRef,setSessionRef]=useState('');
  const inventory=owned.filter(g=>g.id!==candidate.id && (!g.ownership||g.ownership==='owned'));
  const refs=inventory.filter(g=>g.category===candidate.category);
  const [entries,setEntries]=useScopedState<Entries>('purchase.fit.measured',{});
  const [satisfied,setSatisfied]=useScopedState<Record<string,string>>('purchase.fit.satisfied',{});
  const [manual,setManual]=useScopedState<Record<string,ManualChart>>('purchase.fit.charts',{});
  const chart=confirmedChart(candidate);
  const [size,setSize]=useState(candidate.product?.selectedSize??'');
  const identity=candidate.product?.url??candidate.purchase?.url??candidate.id;
  const manualChart=manual[candidate.id];
  const manualRows=manualChart?.identity===identity?manualChart.rows:[];
  const userRow=manualRows.find(r=>r.size===size);
  const chosen=chart?measuredRow(chart,size):userRow;
  const ref=refs.find(g=>g.id===(personalize?satisfied[candidate.category]:sessionRef));
  const reference=ref&&(entries[ref.id]??measuredRow(confirmedChart(ref),ref.product?.selectedSize));
  const matches=chosen&&reference?compareFit(chosen,reference):[];
  const allRows=chart?chart.rows.map(r=>({...r,sourceUrl:chart.sourceUrl,unit:chart.unit})):manualRows;
  const closest=reference?closestSizes(allRows,reference):undefined;
  function saveManual(row:MeasuredRow){
    setManual(prev=>{
      const before=prev[candidate.id];
      const rows=before?.identity===identity?before.rows:[];
      return {...prev,[candidate.id]:{identity,rows:[...rows.filter(r=>r.size!==row.size),row]}};
    });
    setSize(row.size);
  }
  function removeManual(){
    setManual(prev=>({...prev,[candidate.id]:{identity,rows:(prev[candidate.id]?.rows??[]).filter(r=>r.size!==size)}}));
    setSize('');
  }
  const record=(id:string,r:MeasuredRow)=>setEntries(prev=>({...prev,[id]:r}));
  const clear=(id:string)=>setEntries(prev=>{const next={...prev};delete next[id];return next;});
  const selectedSize=candidate.product?.selectedSize;
  return <details className="purchase-fit" open={expanded||undefined}><summary>내 옷과 핏·레이어링 비교</summary>
    <div className="pf-body">
      {chart?<><label>비교할 후보 사이즈<select value={size} onChange={e=>setSize(e.target.value)}><option value="">사이즈 선택</option>
        {selectedSize&&!chart.rows.some(r=>r.size===selectedSize)&&<option value={selectedSize}>{selectedSize} · 표에 없음</option>}
        {chart.rows.map(r=><option key={r.size} value={r.size}>{r.size}</option>)}</select></label>
        {size&&!chosen&&<small>판매처 표에 {size} 사이즈의 실측이 없어요.</small>}
        <FitTable chart={chart} reference={reference} selected={size}/></>:<><small>{manualRows.length?'직접 확인한 판매처 실측을 사용해요.':'이 후보의 사이즈별 상품 실측표가 아직 없어요.'}</small>
        {!!manualRows.length&&<label>비교할 후보 사이즈<select value={userRow?.size??''} onChange={e=>setSize(e.target.value)}>
          <option value="">새 사이즈 입력</option>{manualRows.map(r=><option key={r.size}>{r.size}</option>)}</select></label>}
        {userRow?.sourceUrl&&<a href={userRow.sourceUrl} target="_blank" rel="noreferrer">{userRow.size} 실측 출처 ↗</a>}
        <RecordMeasurement category={candidate.category} key={candidate.id+size+String(!!userRow)} previous={userRow} manualTable initialSize={size||undefined} initialSource={manualRows[0]?.sourceUrl??(candidate.product?.match==='confirmed'?candidate.product.url:undefined)}
          save={saveManual} remove={removeManual}/></>}
      {refs.length?<label>핏이 만족스러웠던 {candidate.category}<select value={ref?.id??''} onChange={e=>{const id=e.target.value;if(personalize)setSatisfied(p=>({...p,[candidate.category]:id}));else setSessionRef(id);}}><option value="">내가 입어 본 옷 선택</option>{refs.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
        :<small>같은 분류에서 핏이 만족스러웠던 보유 의류가 필요해요.</small>}
      {personalize&&profile.fit&&<small>MY에 기록한 선호 핏 · {profile.fit}</small>}
      {personalize&&chosen&&(['chest','waist','hips'] as const).map((k,i)=>{
        const key=(['chestRound','waistRound','hipRound'] as const)[i],body=profile[k];
        if(typeof body!=='number'||body<=0)return null;
        const diff=compareFit(chosen,{size:'MY',unit:'cm',values:{[key]:body}}).find(d=>d.key===key);
        return diff&&<small key={key}>기록한 신체 {['가슴둘레','허리둘레','엉덩이둘레'][i]} {cm(body)} cm · 후보 의류 {cm(diff.candidateCm)} cm ({signed(diff.deltaCm)} cm). 재는 위치와 원단에 따라 착용감은 달라져요.</small>;
      })}
      {closest&&<p>만족 의류와 {closest.measures.map(k=>measureNames[k].split(' · ')[0]).join('·')} 치수 차이가 가장 작은 사이즈는 <strong>{closest.sizes.join(' / ')}</strong>예요. 비교 가능한 항목의 평균 절대 차이를 기준으로 했어요.</p>}
      {ref&&<><ItemMeasurement item={ref} entry={entries[ref.id]} save={r=>record(ref.id,r)} remove={()=>clear(ref.id)}/>
        {matches.length?<><div className="pf-scroll"><table><caption>{ref.name} ({reference!.size}) 대비 후보 {chosen!.size} · cm</caption>
          <thead><tr><th>측정 위치</th><th>내 옷</th><th>후보</th><th>차이</th></tr></thead><tbody>{matches.map(d=><tr key={d.key}><th scope="row">{measureNames[d.key]}</th><td>{cm(d.referenceCm)}</td><td>{cm(d.candidateCm)}</td><td>{signed(d.deltaCm)}</td></tr>)}</tbody></table></div>
          <small>같은 위치의 단면은 두 배로 환산해 둘레로 비교해요. 사이즈 표기와 착용감은 브랜드마다 달라요.</small></>
          :<small>{!reference?'만족 의류의 실제 치수를 기록해 주세요.':!chosen?'후보 사이즈의 실측이 필요해요.':'두 옷에서 같은 측정 위치가 확인되지 않았어요.'}</small>}</>}
      <details><summary>겹쳐 입을 때</summary><div className="pf-layer"><LayerComparison candidate={candidate} owned={inventory} chosen={chosen} entries={entries} record={record} clear={clear}/></div></details>
    </div></details>;
}
