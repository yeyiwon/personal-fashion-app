import {Spinner} from './ui/Spinner';
import CompactWeather from './ui/CompactWeather';
import {useEffect,useState} from 'react';
import {PiMapPin} from 'react-icons/pi';
import {useScopedState} from './studio';
import {WeatherArt} from './ui/WeatherArt';
import {loadHomeWeather,weatherSource,type Reading,type Source} from './homeWeatherData';
import './homeWeather.css';
export {loadHomeWeather,type Reading} from './homeWeatherData';
export default function HomeWeather({
  date,
  inline = false, inert=false,
  onReading, openSettings,
}: {
  date: string;
  openDiary?: () => void;
  openSettings?:()=>void;
  inline?: boolean; inert?:boolean;
  onReading?: (reading: Reading | null) => void;
}) {
  const [savedSource] = useScopedState<Source | null>(
    'home.weather.source',
    null,
  );
  const [,storeReading]=useScopedState<Reading|null>('home.weather.observed',null);
  const source = weatherSource(savedSource);
  const [reading, setReading] = useState<Reading | null>(null);
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'denied' | 'error'
  >('loading');

  useEffect(() => {
    let active = true,
      lastAttempt = 0,
      denied = false,
      current: AbortController | undefined;
    setReading(null);
    setStatus('loading');
    async function refresh() {
      if (document.hidden || denied || Date.now() - lastAttempt < 15 * 60000)
        return;
      lastAttempt = Date.now();
      current?.abort();
      const controller = new AbortController();
      current = controller;
      const timer = setTimeout(() => controller.abort(), 16000);
      try {
        const data = await loadHomeWeather(source, controller.signal);
        if (active && controller === current) {
          setReading(data);storeReading(data);
          setStatus('ready');
        }
      } catch (error) {
        if (active && controller === current) {
          denied =
            source === 'device' && (error as { code?: number })?.code === 1;
          setStatus(denied ? 'denied' : 'error');
          setReading(null);
        }
      } finally {
        clearTimeout(timer);
      }
    }
    void refresh();
    const timer = setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      current?.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [source, storeReading]);
  useEffect(() => {
    onReading?.(reading);
  }, [reading, onReading]);
  const failed=status==='error'||status==='denied';
  return <div inert={inert||undefined} className={'home-climate weather-summary'+(inline?' product-weather':'')} data-hud>
    <div className="climate-group" role="group" aria-label="오늘의 날씨">
      <div className="climate-place"><time>{date}</time>{reading && <span><PiMapPin/>{reading.label}</span>}
        {failed && openSettings && <button type="button" onClick={openSettings}>지역 설정</button>}</div>
      {reading ? <div className="climate-reading"><WeatherArt reading={reading}/><b>{reading.degrees}°</b><span>{reading.condition}{reading.high!=null&&reading.low!=null&&<small>최고 {reading.high}° · 최저 {reading.low}°</small>}</span></div>
        : <div className="climate-unavailable" role="status">{!failed&&<Spinner/>} {failed?'날씨를 확인할 수 없어요':'날씨 확인 중'}</div>}
      <CompactWeather reading={reading}/>
    </div></div>;
}
