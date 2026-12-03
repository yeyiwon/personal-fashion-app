import {PiSun,PiMoonStars,PiCloud,PiCloudSun,PiCloudMoon,PiCloudRain,PiCloudSnow,PiCloudFog,PiCloudLightning} from 'react-icons/pi';
import type {Reading} from '../homeWeatherData';

const glyphs={sun:PiSun,moon:PiMoonStars,cloud:PiCloud,rain:PiCloudRain,snow:PiCloudSnow,fog:PiCloudFog,storm:PiCloudLightning};
export function WeatherArt({reading}:{reading:Reading}){
  const partly=reading.sky==='cloud'&&(reading.code===1||reading.code===2||reading.condition==='구름 조금');
  const Glyph=partly?(reading.isDay===false?PiCloudMoon:PiCloudSun):glyphs[reading.sky];
  return <Glyph className="weather-art" data-sky={reading.sky} aria-hidden="true" focusable="false"/>;
}
