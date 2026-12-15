import assert from 'node:assert/strict';
import {createServer} from 'vite';

const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',
  plugins:[{name:'isolated-journal-store',enforce:'pre',resolveId(id,importer){
    if(id==='./studio'&&importer?.endsWith('/journeys.ts'))return '\0journal-store';
  },load(id){if(id==='\0journal-store')return 'export function useScopedState(){throw Error("unexpected store access")}';}}]});
try{
  const {outfitAt,pinsAt,packingIds,changeDayLook,toggleDayLock}=await vite.ssrLoadModule('/journeys.ts');
  const {parseTripForecast,findForecastPlaces,cachedForecastPlaces}=await vite.ssrLoadModule('/tripWeather.ts');
  const day='2026-12-04',next='2026-12-05';
  const trip={start:day,end:next,defaults:[{day:['top','shoe']}],looks:{},extra:[],excluded:[],forecastLooks:{[day]:{night:['coat','shoe']}}};
  assert.deepEqual(outfitAt(trip,next,'night'),['top','shoe']);
  assert.deepEqual(new Set(packingIds(trip)),new Set(['coat','top','shoe']));
  assert.deepEqual(new Set(packingIds(trip,["day"])),new Set(["top","shoe"]));
  const locked=toggleDayLock(trip,day);
  assert.deepEqual(outfitAt({...locked,forecastLooks:{}},day,'night'),['coat','shoe']);
  assert.equal(changeDayLook(locked,day,['other']),locked);
  const unlocked=toggleDayLock(locked,day);
  const pinned={...unlocked,pins:{[day]:['shoe']},nightPins:{[day]:['coat']}};
  assert.deepEqual(pinsAt(pinned,day,'night'),['coat']);
  assert.equal(changeDayLook(pinned,day,['top']),pinned);
  assert.equal(changeDayLook(pinned,day,['shoe'],'night'),pinned);
  assert.deepEqual(outfitAt(changeDayLook(pinned,day,['other','shoe']),day,'day'),['other','shoe']);
  assert.deepEqual(outfitAt(pinned,day,'day'),['top','shoe']);
  assert.equal(changeDayLook(pinned,'2027-01-01',['shoe']),pinned);
  assert.deepEqual(parseTripForecast({time:[]},{time:[day],temperature_2m_min:[null],temperature_2m_max:[10]},'서울'),{});
  // A completed lookup preserves the selected provider coordinates, including through its cache.
  const originalFetch=globalThis.fetch;
  const calls=[];
  try{
    globalThis.fetch=async url=>{
      const term=new URL(url).searchParams.get('name');calls.push(term);
      const results=term==='Jeju'?[{name:'제주시',latitude:33.50972,longitude:126.52194,timezone:'Asia/Seoul',admin1:'제주특별자치도',country_code:'KR'}]:[];
      return Response.json({results});
    };
    const signal=new AbortController().signal;
    const [place]=await findForecastPlaces('제주도',signal);
    assert.deepEqual([place.name,place.lat,place.lon,place.zone],['제주시',33.50972,126.52194,'Asia/Seoul']);
    assert.equal(cachedForecastPlaces(' 제주도 ')[0],place);
    await findForecastPlaces('제주도',signal);assert.equal(calls.length,2);
    await assert.rejects(findForecastPlaces('제주도',AbortSignal.abort()),{name:'AbortError'});
  }finally{globalThis.fetch=originalFetch;}
  const {tripSuggestions}=await vite.ssrLoadModule('/agent/contextualSuggestions.ts');
  const context={destination:'제주시',dateLabel:'12월 17일',period:'day',sky:'rain',hasGarments:true,hasOutfit:true,hasBag:false,locked:false};
  assert.match(tripSuggestions(context)[0],/17일.*비 오는 날 코디/);
  assert.match(tripSuggestions({...context,hasGarments:false})[0],/17일 제주.*예보/);
  console.log('PASS destination coordinate retention, cached requests, cancellation, trip questions bound to date, forecast and wardrobe');
  console.log('PASS legacy day/night, distinct packing, pin preservation, forecast refresh, immutable edit, absent weather');
}finally{await vite.close();}
