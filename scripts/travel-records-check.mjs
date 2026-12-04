import assert from 'node:assert/strict';
import {createServer} from 'vite';

const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',
  plugins:[{name:'isolated-journal-store',enforce:'pre',resolveId(id,importer){
    if(id==='./studio'&&importer?.endsWith('/journeys.ts'))return '\0journal-store';
  },load(id){if(id==='\0journal-store')return 'export function useScopedState(){throw Error("unexpected store access")}';}}]});
try{
  const {outfitAt,pinsAt,packingIds,changeDayLook,toggleDayLock}=await vite.ssrLoadModule('/journeys.ts');
  const {parseTripForecast}=await vite.ssrLoadModule('/tripWeather.ts');
  const day='2026-12-04',next='2026-12-05';
  const trip={start:day,end:next,defaults:[{day:['top','shoe']}],looks:{},extra:[],excluded:[],forecastLooks:{[day]:{night:['coat','shoe']}}};
  assert.deepEqual(outfitAt(trip,next,'night'),['top','shoe']);
  assert.deepEqual(new Set(packingIds(trip)),new Set(['coat','top','shoe']));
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
  console.log('PASS legacy day/night, distinct packing, pin preservation, forecast refresh, immutable edit, absent weather');
}finally{await vite.close();}
