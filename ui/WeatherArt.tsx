import {useEffect,useId,useRef,useState} from 'react';
import type {Reading} from '../homeWeatherData';

export function WeatherArt({reading}:{reading:Reading}) {
  const prefix=useId().replace(/:/g,'');
  const paint=(name:string)=>'url(#'+prefix+name+')';
  const ref=useRef<SVGSVGElement>(null);
  const [moving,setMoving]=useState(false);
  useEffect(()=>{
    const svg=ref.current;
    if(!svg)return;
    let visible=false;
    const sync=()=>setMoving(visible&&!document.hidden);
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync();});
    observer.observe(svg);document.addEventListener('visibilitychange',sync);
    return ()=>{observer.disconnect();document.removeEventListener('visibilitychange',sync);};
  },[]);
  const {sky,code,isDay}=reading;
  const partly=sky==='cloud'&&(code===1||code===2||reading.condition==='구름 조금');
  const night=isDay===false||sky==='moon';
  const sun=<g><circle className="weather-halo" cx="32" cy="31" r="23" fill={paint('glow')}/><g className="sun-rays" stroke="#efbd53" strokeLinecap="round" strokeWidth="2.7">
    {[0,45,90,135,180,225,270,315].map(a=><path key={a} d="M32 4v4" transform={'rotate('+a+' 32 31)'}/>)}</g>
    <circle cx="32" cy="31" r="17.3" fill={paint('sun')}/><path d="M20 28c1-5 4-9 8-10" stroke="#fffbd7" strokeWidth="2" opacity=".85" fill="none" strokeLinecap="round"/></g>;
  const moon=<g><path d="M39 6C27 19 27 32 37 41c6 5 14 7 22 4-7 12-20 17-32 13C11 54 6 44 7 32 9 18 22 7 39 6Z" fill={paint('moon')}/>
    <path className="moon-glint" d="M13 25c-4 12 0 23 11 29" stroke="#fffcdf" strokeWidth="1.7" fill="none" strokeLinecap="round"/>
    <path className="sky-star" d="m54 9 1.8 4.7 4.8 1.8-4.8 1.8-1.8 4.7-1.8-4.7-4.8-1.8 4.8-1.8Z" fill="#dabe7c"/></g>;
  const cloudPath='M13 45C0 45-2 28 11 25c2-1 4-1 5-1 4-15 24-17 32-4 9-2 17 4 17 13 0 7-5 12-13 12Z';
  const cloud=<g className="sky-cloud"><path d={cloudPath} fill={paint(sky==='rain'||sky==='storm'?'slate':'pearl')}/>
    <path d="M7 33c1-3 4-5 8-5m6-5c4-8 14-10 21-4" stroke="#fff" opacity=".7" strokeWidth="1.5" fill="none" strokeLinecap="round"/></g>;
  const precipitation=sky==='rain'||sky==='snow'||sky==='storm';
  return <svg ref={ref} className="weather-art" data-sky={sky} data-moving={moving||undefined} viewBox="0 0 68 66" aria-hidden="true">
    <defs>
      <radialGradient id={prefix+'glow'}><stop offset=".56" stopColor="#ffda6e" stopOpacity=".65"/><stop offset="1" stopColor="#ffe8a4" stopOpacity="0"/></radialGradient>
      <radialGradient id={prefix+'sun'} cx="31%" cy="24%" r="82%"><stop stopColor="#fffbd1"/><stop offset=".5" stopColor="#ffe27d"/><stop offset="1" stopColor="#eda936"/></radialGradient>
      <linearGradient id={prefix+'moon'} x2=".8" y2="1"><stop stopColor="#fff8d5"/><stop offset=".53" stopColor="#f4dfa0"/><stop offset="1" stopColor="#bca065"/></linearGradient>
      <linearGradient id={prefix+'pearl'} x2=".26" y2="1"><stop stopColor="#fff"/><stop offset=".42" stopColor="#ebedf2"/><stop offset="1" stopColor="#afb5c5"/></linearGradient>
      <linearGradient id={prefix+'slate'} x2=".25" y2="1"><stop stopColor="#d7dce7"/><stop offset="1" stopColor="#7e8ba4"/></linearGradient>
      <linearGradient id={prefix+'water'} x2=".65" y2="1"><stop stopColor="#b3dcf3"/><stop offset="1" stopColor="#528ac4"/></linearGradient>
    </defs>
    {sky==='sun'&&sun}{sky==='moon'&&moon}
    {(partly||sky==='fog'||(night&&sky==='snow'))&&<g transform="translate(2 -1) scale(.76)">{night?moon:sun}</g>}
    {sky==='cloud'&&!partly&&<g transform="translate(13 -3) scale(.78)"><path d={cloudPath} fill={paint('slate')}/></g>}
    {(sky==='cloud'||precipitation)&&<g transform={precipitation?'translate(0 -3)':'translate(0 6)'}>{cloud}</g>}
    {sky==='rain'&&<g className="sky-rain" fill={paint('water')}>{[19,34,49].map((x,i)=><path key={x} transform={'translate('+x+' '+(i===1?51:47)+')'} d="M0 0c-1 2-4 5-4 8 0 4 5 5 6 1C3 6 1 2 0 0Z"/>)}</g>}
    {sky==='snow'&&<g className="sky-snow" fill="none" stroke="#94b2cb" strokeWidth="1.5" strokeLinecap="round">{[17,33,51].map((x,i)=><path key={x} transform={'translate('+x+' '+(i===1?57:52)+')'} d="M0-4.5v9m-4-6.8 8 4.6m0-4.6-8 4.6"/>)}</g>}
    {sky==='fog'&&<g className="sky-mist" fill="none" stroke={paint('slate')} strokeWidth="4" strokeLinecap="round"><path opacity=".55" d="M10 32h42m-38 8h46"/><path opacity=".8" d="M8 48h44m-31 8h35"/></g>}
    {sky==='storm'&&<path d="m32 42-7 12h7l-2 9 14-18h-9l3-3Z" fill="#dba43f"/>}
  </svg>;
}
