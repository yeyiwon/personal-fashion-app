import { destinations, type ForecastCity } from './forecast';
import type {ForecastPlace} from './tripWeather';
export type Source = 'device' | ForecastCity | ForecastPlace;
export type Sky = 'sun' | 'moon' | 'cloud' | 'rain' | 'snow' | 'fog' | 'storm';
export type Reading = {
  source?: Source;
  degrees: number;
  isDay?: boolean;
  code?: number;
  feels?: number;
  high?:number;
  low?:number;
  windKph?:number;
  rain?:number;
  label: string;
  sky: Sky;
  condition: string;
  at: number;
};
export function homeClimate(w:Reading){
  if(['rain','snow','storm'].includes(w.sky)||(w.rain??0)>=60)return '비·눈' as const;
  if((w.feels??w.degrees)<12 || (w.low??w.degrees)<6)return '추움' as const;
  if(w.high!=null&&w.low!=null&&w.high-w.low>=10&&w.low<17)return '선선함' as const;
  return w.degrees>=23?'따뜻함' as const:'선선함' as const;
}
export const describe = (n: number, day: boolean): [Sky, string] => {
  if (n === 0) return day ? ['sun', '맑음'] : ['moon', '맑은 밤'];
  if ([1, 2, 3].includes(n)) return ['cloud', n === 3 ? '흐림' : day ? '구름 조금' : '구름 낀 밤'];
  if ([45, 48].includes(n)) return ['fog', '안개'];
  if ([71, 73, 75, 77, 85, 86].includes(n)) return ['snow', '눈'];
  if ([95, 96, 99].includes(n)) return ['storm', '뇌우'];
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(n))
    return ['rain', '비'];
  throw Error('날씨 코드를 확인할 수 없어요.');
};
export function weatherSource(saved: Source | null): Source {
  if(saved && typeof saved==='object')return Number.isFinite(saved.lat)&&Number.isFinite(saved.lon)&&saved.name&&saved.zone ? saved : 'device';
  return saved && (saved === 'device' || Object.hasOwn(destinations,saved)) ? saved : 'device';
}
export function freshReading(reading: Reading | null, source: Source) {
  return !!reading && (typeof source==='object'&&typeof reading.source==='object' ? source.lat===reading.source.lat && source.lon===reading.source.lon && source.zone===reading.source.zone : reading.source===source) && Math.abs(Date.now()-reading.at)<90*60000;
}
async function locationFor(source: Source) {
  if(typeof source==='object')return {...source,label:source.name};
  if (source !== 'device')
    return { ...destinations[source], label: destinations[source].name };
  if (!navigator.geolocation)
    throw Error('이 브라우저에서는 위치를 확인할 수 없어요.');
  const { coords } = await new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      timeout: 8000,
      maximumAge: 600000,
    }),
  );
  const lat = Number(coords.latitude.toFixed(1)),
    lon = Number(coords.longitude.toFixed(1));
  const city = Object.values(destinations).find(
    (p) => Math.abs(p.lat - lat) < 0.2 && Math.abs(p.lon - lon) < 0.2,
  );
  return { lat, lon, label: city ? city.name + ' 인근' : '현재 위치' };
}
export async function loadHomeWeather(
  source: Source,
  signal: AbortSignal,
): Promise<Reading> {
  const place = await locationFor(source);
  signal.throwIfAborted();
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: String(place.lat),
    longitude: String(place.lon),
    current: 'temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m',
    daily:'temperature_2m_max,temperature_2m_min,precipitation_probability_max',forecast_days:'1',timezone:typeof source==='object'?source.zone:'auto',wind_speed_unit:'kmh',
    timeformat: 'unixtime',
    temperature_unit: 'celsius',
  }).toString();
  const response = await fetch(url, {
    signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw Error('날씨 연결 실패');
  const { current, current_units, daily, daily_units } = await response.json();
  if (
    !Number.isFinite(current?.temperature_2m) ||
    !Number.isFinite(current?.time) || ![0,1].includes(current?.is_day) ||
    current_units?.temperature_2m !== '°C' ||
    Math.abs(Date.now() - current.time * 1000) > 90 * 60000
  )
    throw Error('현재 기온을 확인할 수 없어요.');
  const [sky, condition] = describe(current.weather_code, current.is_day === 1);
  const high=daily?.temperature_2m_max?.[0],low=daily?.temperature_2m_min?.[0];
  const dayStart=daily?.time?.[0];
  const dailyValid=Number.isFinite(high)&&Number.isFinite(low)&&high>=low &&
    daily_units?.temperature_2m_max==='°C' && daily_units?.temperature_2m_min==='°C' &&
    current.time>=dayStart && current.time-dayStart<25*3600;
  return {
    high:dailyValid?Math.round(high):undefined,low:dailyValid?Math.round(low):undefined,
    rain:dailyValid&&daily_units?.precipitation_probability_max==='%'&&Number.isFinite(daily?.precipitation_probability_max?.[0])?daily.precipitation_probability_max[0]:undefined,
    windKph:current_units?.wind_speed_10m==='km/h'&&Number.isFinite(current.wind_speed_10m)?current.wind_speed_10m:undefined,
    source,
    degrees: Math.round(current.temperature_2m),
    feels: Number.isFinite(current.apparent_temperature)
      ? Math.round(current.apparent_temperature)
      : undefined,
    label: place.label,
    at: current.time * 1000,
    sky,
    code: current.weather_code,
    isDay: current.is_day === 1,
    condition,
  };
}
