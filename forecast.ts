import places from './destinations.json';
import type { Climate } from './lookEngine';
export const destinations = places;
export type ForecastCity = keyof typeof destinations;
export const forecastCities = Object.fromEntries(Object.entries(places).map(([id, place]) => [id, place.name])) as Record<ForecastCity, string>;
interface ForecastPeriod {
  time: string;
  temperature: number;
  symbol: string;
}

function condition(symbol: string) {
  if (symbol.includes('thunder')) return '뇌우';
  if (symbol.includes('sleet')) return '진눈깨비';
  if (symbol.includes('snow')) return '눈';
  if (symbol.includes('rain')) return '비';
  if (symbol.includes('fog')) return '안개';
  if (symbol.includes('partlycloudy')) return '구름 조금';
  if (symbol.includes('cloudy')) return '흐림';
  if (symbol.includes('clearsky') || symbol.includes('fair')) return '맑음';
  return '기온 예보';
}

async function fetchPeriods(city: ForecastCity, signal?: AbortSignal): Promise<{ issuedAt: string; periods: ForecastPeriod[] }> {
  if (!/^https?:$/.test(location.protocol)) throw Error('파일 미리보기에서는 예보 서버에 연결할 수 없어요.');
  const response = await fetch('/api/weather?city=' + city, { signal });
  if (
    !response.ok ||
    !response.headers.get('content-type')?.includes('application/json')
  )
    throw Error('예보를 불러올 수 없어요. 날씨를 직접 선택해 주세요.');
  const data = await response.json();
  if (
    data.city !== city ||
    !Array.isArray(data.periods) ||
    !Number.isFinite(Date.parse(data.issuedAt))
  )
    throw Error('예보 형식을 확인할 수 없어요.');
  return data;
}

export async function getForecast(city: ForecastCity, signal?: AbortSignal) {
  const data = await fetchPeriods(city, signal);
  const now = Date.now();
  const periods = (data.periods as ForecastPeriod[]).filter(
    ({ time, temperature }) =>
      Math.abs(Date.parse(time) - now) <= 3 * 3600000 &&
      Number.isFinite(temperature),
  );
  const current = periods.sort(
    (a, b) =>
      Math.abs(Date.parse(a.time) - now) - Math.abs(Date.parse(b.time) - now),
  )[0];
  if (!current)
    throw Error(
      '현재 시간에 해당하는 예보가 없어요. 날씨를 직접 선택해 주세요.',
    );
  return {
    city,
    label: forecastCities[city],
    time: current.time,
    issuedAt: data.issuedAt as string,
    temperature: current.temperature,
    condition: condition(current.symbol || ''),
  };
}

export interface TripWeather { low: number; high: number; climate: Climate }
export async function tripForecast(city: ForecastCity, signal: AbortSignal) {
  const data = await fetchPeriods(city, signal);
  const localDay = new Intl.DateTimeFormat('sv-SE', {
    timeZone: destinations[city].zone, year: 'numeric', month: '2-digit', day: '2-digit',
  });
  const days: Record<string, TripWeather> = {};
  for (const period of data.periods) {
    const instant = Date.parse(period.time);
    if (!Number.isFinite(instant) || !Number.isFinite(period.temperature)) continue;
    const key = localDay.format(instant);
    const temp = Math.round(period.temperature);
    const previous = days[key];
    const low = Math.min(temp, previous?.low ?? temp);
    const high = Math.max(temp, previous?.high ?? temp);
    const wet = previous?.climate === '비·눈' || /rain|snow|sleet|thunder/.test(period.symbol);
    days[key] = { low, high, climate: wet ? '비·눈' : low < 8 ? '추움' : high >= 23 ? '따뜻함' : '선선함' };
  }
  return days;
}
