import {PiThermometerSimple,PiWind,PiDrop} from 'react-icons/pi';
import type {Reading} from '../homeWeatherData';

export default function CompactWeather({reading,rain=reading?.rain}:{reading?:Reading|null;rain?:number}) {
  const measures = [
    {label:'체감',icon:PiThermometerSimple,value:reading?.feels,unit:'°'},
    {label:'풍속',icon:PiWind,value:reading?.windKph==null?undefined:Number((reading.windKph/3.6).toFixed(1)),unit:' m/s'},
    {label:'강수확률',icon:PiDrop,value:rain,unit:'%'},
  ];
  return <dl className="compact-weather" aria-label="상세 날씨">
    {measures.map(({label,icon:Glyph,value,unit})=><div key={label}><dt><Glyph aria-hidden="true"/><span>{label}</span></dt>
      <dd aria-label={value==null?label+' 미제공':undefined}>{value==null?'—':value+unit}</dd></div>)}
  </dl>;
}
