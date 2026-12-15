// Render the same Calendar used by the product against known wear and plan data.
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'vite';

const cacheDir = await mkdtemp(join(tmpdir(), 'bello-calendar-'));
const vite = await createServer({
  cacheDir,
  // The design editor touches window at import time. Calendar needs no editor subscription.
  plugins: [{
    name: 'calendar-without-editor', enforce: 'pre',
    resolveId(id) { if (/\/design\/runtime(?:\.ts)?$/.test(id)) return '\0design-editor'; },
    load(id) { if (id==='\0design-editor') return 'export const useHomeDesign = () => ({})'; },
  }],
  configFile: false,
  esbuild: {jsx: 'automatic'},
  server: {middlewareMode: true, hmr: false, ws: false},
  appType: 'custom',
});
try {
  const {default: Calendar} = await vite.ssrLoadModule('/ui/Calendar.tsx');
  const {wornDays,outfitLensColor}=await vite.ssrLoadModule('/styleJournal.ts');
  const pieces=[{id:'shoe',category:'신발',color:'#252527'},{id:'dress',category:'원피스',color:'#74203f'}];
  const records=[
    {date:'2026-12-01',garmentIds:['shoe']},{date:'2026-12-01',garmentIds:['shoe','dress']},
    {date:'2026-12-03',garmentIds:['gone'],wornColor:'#b0c1c2'},{date:'2026-12-04',garmentIds:['gone']},
  ];
  const days=wornDays(records,pieces);
  assert.equal(outfitLensColor(pieces),'#74203f');
  assert.deepEqual(days.get('2026-12-01'),{count:2,color:'#74203f'});
  assert.equal(days.get('2026-12-04').color,undefined);
  const {localDate} = await vite.ssrLoadModule('/lookEngine.ts');
  const today = localDate();
  const counts = Object.fromEntries([...days].map(([day,value])=>[day,value.count]));
  const plans = new Set(['2026-12-02', '2026-12-03']);
  const tripDays = new Set(['2026-12-03', '2026-12-04', '2026-12-05']);
  const html = renderToStaticMarkup(createElement(Calendar, {
    value: '2026-12-02',
    change() {},
    dayTitle: day => day,
    countForDay: day => counts[day] ?? 0,
    colorForDay:day=>days.get(day)?.color,
    planned: day => plans.has(day),
    tripsForDay: day => tripDays.has(day) ? ['제주'] : [],
  }));
  const buttons = [...html.matchAll(/<button\b[^>]*data-day="([^"]+)"[^>]*>[\s\S]*?<\/button>/g)];
  assert.equal(buttons.length, 31);
  for (const [markup, date] of buttons) {
    const count = counts[date] ?? 0;
    // The selected day is filled with ink, today keeps an outline, worn days keep their colour.
    const tinted = date==='2026-12-02' || date===today || !!days.get(date)?.color;
    assert.equal(markup.includes('class="journal-date-tint"'),tinted,date);
    if(date==='2026-12-02') assert.ok(markup.includes('#242628'),date);
    else if(tinted && date!==today) assert.ok(markup.includes(days.get(date).color));
    assert.ok(markup.includes('착용 기록 ' + count + '개'), date);
    assert.equal(markup.includes('예정 코디 있음'), plans.has(date), date);
    assert.equal(markup.includes('data-travel="true"'), tripDays.has(date), date);
    assert.equal(markup.includes('제주 여행'), tripDays.has(date), date);
    assert.equal(markup.includes('aria-pressed="true"'), date==='2026-12-02', date);
  }
  const overlapping=renderToStaticMarkup(createElement(Calendar, {
    value:'2026-12-02', change(){}, dayTitle:d=>d,
    countForDay:d=>counts[d]??0, colorForDay:d=>days.get(d)?.color,
    trips:[
      {id:'month',destination:'서울',start:'2026-11-28',end:'2027-01-04'},
      {id:'week',destination:'제주',start:'2026-12-03',end:'2026-12-05'},
    ],
  }));
  const ribbons=[...overlapping.matchAll(/<span class="trip-ribbon"[^>]*>([^<]*)<\/span>/g)];
  assert.equal(ribbons.filter(r=>r[1]==='서울').length,5);
  assert.equal(ribbons.filter(r=>r[1]==='제주').length,1);
  assert.ok(ribbons.find(r=>r[1]==='제주')[0].includes('data-end="true"'));
  assert.match(overlapping,/2026-12-03 착용 기록 1개 · 서울, 제주 여행/);
  for (const [date,color,hasTrip] of [[today,'#74203f',true],['2026-12-01','#74203f',false],['2026-12-08',undefined,true],['2026-12-24',undefined,false]]) {
    const view = renderToStaticMarkup(createElement(Calendar, {
      value:date, change(){}, dayTitle:d=>d, countForDay:d=>Number(d===date && !!color),
      colorForDay:d=>d===date?color:undefined,
      trips:hasTrip?[{id:'actual-trip',destination:'제주',start:date,end:date}]:[],
    }));
    const selected=[...view.matchAll(/<button\b[^>]*data-day="([^"]+)"[^>]*>[\s\S]*?<\/button>/g)].find(m=>m[1]===date)[0];
    assert.match(selected,/aria-pressed="true"/);
    // One filled mark: the selected day, in ink, whatever its wear colour.
    assert.equal(view.match(/background-color:#242628/g)?.length,1);
    assert.ok(selected.includes('background-color:#242628'),date);
    assert.equal(selected.includes('착장 대표색'),!!color);
    assert.equal(view.includes('class="trip-ribbon"'),hasTrip);
    if(date===today)assert.match(selected,/aria-current="date"/);
  }
  console.log('PASS calendar selection, today + wear + trip, independent week ribbons, month boundaries and plans.');
} finally {
  await vite.close();
  await rm(cacheDir, {recursive:true, force:true});
}
