import {Spinner} from './Spinner';
import {useEffect,useId,useRef,useState} from 'react';
import {PiMapPin} from 'react-icons/pi';
import {Icon} from '../presentation';
import {localPlaces,cachedForecastPlaces,findForecastPlaces,type ForecastPlace} from '../tripWeather';

type Props={label?:string;value:string;change:(name:string)=>void;choose:(place:ForecastPlace)=>void};
export function PlaceSearch({value,change,choose,label="여행지"}:Props){
  const id=useId(),input=useRef<HTMLInputElement>(null);
  const [editing,setEditing]=useState(false);
  const composing=useRef(false), latestInput=useRef(value.trim());
  const [rows,setRows]=useState<ForecastPlace[]>([]),[status,setStatus]=useState(''),[active,highlight]=useState(-1),[attempt,retry]=useState(0);
  const query=value.trim();
  useEffect(()=>{
    setRows([]);setStatus('');highlight(-1);
    if(!editing||!query)return;
    const local=localPlaces(query);setRows(local);
    if(query.length<2){if(!local.length)setStatus('두 글자 이상 입력해 주세요.');return;}
    const cached=cachedForecastPlaces(query);
    if(cached){setRows(cached);setStatus(cached.length?'':'일치하는 지역이 없어요.');return;}
    const controller=new AbortController();
    const timer=window.setTimeout(async()=>{
      setStatus('검색 중…');
      try{const matches=await findForecastPlaces(query,controller.signal);
        if(controller.signal.aborted||latestInput.current!==query)return;
        setRows(matches);setStatus(matches.length?'':'일치하는 지역이 없어요.');
      }catch{if(!controller.signal.aborted&&latestInput.current===query)setStatus('지역 검색에 연결할 수 없어요.');}
    },250);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[editing,query,attempt]);
  const expanded=editing&&Boolean(status||rows.length);
  function select(place:ForecastPlace){latestInput.current='';choose(place);setEditing(false);highlight(-1);}
  function enter(text:string){
    if(latestInput.current!==text.trim()){setRows([]);setStatus('');highlight(-1);}
    latestInput.current=text.trim();change(text);setEditing(true);
  }
  return <div className="place-field" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setEditing(false);}}>
    <label className="field-caption" htmlFor={id}>{label}</label>
    <div className="elastic-search place-search" data-expanded={expanded}>
      <div className="place-input"><Icon name="search" size={20}/>
        <input id={id} role="combobox" type="text" ref={input} value={value} maxLength={80} placeholder="도시 또는 지역 검색" autoComplete="off"
          aria-autocomplete="list" aria-expanded={expanded} aria-controls={id+'-results'} aria-activedescendant={expanded&&active>=0?id+'-'+active:undefined}
          onFocus={()=>{latestInput.current=value.trim();setEditing(true);}} onClick={()=>setEditing(true)} onChange={e=>enter(e.target.value)}
          onCompositionStart={()=>{composing.current=true;}} onCompositionEnd={()=>{composing.current=false;}} onKeyDown={e=>{
            if(composing.current||e.nativeEvent.isComposing||e.nativeEvent.keyCode===229)return;
            if(e.key==='Escape'){e.preventDefault();setEditing(false);return;}
            if(e.key==='Enter'&&editing){e.preventDefault();const match=rows[active];if(match)select(match);return;}
            if(rows.length&&(e.key==='ArrowDown'||e.key==='ArrowUp')){e.preventDefault();const i=e.key==='ArrowDown'?(active+1)%rows.length:(active<=0?rows.length-1:active-1);
              highlight(i);document.getElementById(id+'-'+i)?.scrollIntoView({block:'nearest'});}
          }}/>
        {value&&<button type="button" aria-label="검색어 지우기" onClick={()=>{enter('');input.current?.focus();}}><Icon name="close" size={16}/></button>}
      </div>
      <div className="elastic-body" inert={!expanded} data-open={expanded}><div><div className="place-list" id={id+'-results'} role="listbox" aria-label={label+' 검색 결과'}>
        {rows.map((p,i)=><button type="button" role="option" aria-selected={active===i} tabIndex={-1} id={id+'-'+i} key={p.lat+','+p.lon}
          onMouseDown={e=>e.preventDefault()} onClick={()=>select(p)}><PiMapPin aria-hidden="true"/><span>{p.name}<small>{[p.admin1,p.country].filter(Boolean).join(' · ')}</small></span></button>)}
      </div>{expanded&&rows.some(p=>p.source==='geonames')&&<small className="place-credit">지역 정보 · <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a> · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a></small>}{status&&<p className="place-status" role="status">{status==='검색 중…'&&<Spinner/>} {status}{status.includes('연결')&&<button type="button" onClick={()=>retry(n=>n+1)}>다시 검색</button>}</p>}</div></div>
    </div>
  </div>;
}
