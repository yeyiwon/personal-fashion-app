import {WeatherArt} from './WeatherArt';
import type {ReactNode} from 'react';
import {PiThermometerSimple,PiWind,PiDrop} from 'react-icons/pi';
import type {Reading} from '../homeWeatherData';

export default function CompactWeather({reading,rain=reading?.rain,unavailable}:{reading?:Reading|null;rain?:number;unavailable?:ReactNode}) {
  const measures = [
    {label:'체감',icon:PiThermometerSimple,value:reading?.feels,unit:'°'},
    {label:'풍속',icon:PiWind,value:reading?.windKph==null?undefined:Number((reading.windKph/3.6).toFixed(1)),unit:' m/s'},
    {label:'강수확률',icon:PiDrop,value:rain,unit:'%'},
  ];
  return <div className="weather-observation">
    {reading?<div className="climate-reading"><WeatherArt reading={reading}/>
      <div><b>{reading.degrees}°</b><span>{reading.condition}</span>
      {reading.high!=null&&reading.low!=null&&<small>최고 {reading.high}° · 최저 {reading.low}°</small>}</div></div>:
      <div className="climate-unavailable" role="status">{unavailable??'예보 미제공'}</div>}
    {/* Without any reading, three rows of dashes only look broken: show the one status line instead. */}
    {measures.some(m=>m.value!=null)&&<dl className="compact-weather" aria-label="상세 날씨">
    {measures.map(({label,icon:Glyph,value,unit})=><div key={label}><dt><Glyph aria-hidden="true"/><span>{label}</span></dt>
      <dd aria-label={value==null?label+' 미제공':undefined}>{value==null?'—':value+unit}</dd></div>)}
  </dl>}</div>;
}
