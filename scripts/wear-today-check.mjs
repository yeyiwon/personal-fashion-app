import {createServer} from 'vite'
import assert from 'node:assert/strict'
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',optimizeDeps:{noDiscovery:true}})
try{
  const {wearToday}=await vite.ssrLoadModule('/agent/wearToday.ts')
  const {eventsFrom,buildTaste,inferredPoints}=await vite.ssrLoadModule('/tasteModel.ts')
  const today='2026-12-14'
  const pieces=['상의','하의','원피스'].map((category,i)=>({id:String(i),name:category,category,color:'#124455'}))
  const report=(ids=['0','1'],rows=[],last,other=false)=>wearToday('오늘 이렇게 입었어',ids,pieces,rows,today,last,other)
  for(const q of ['오늘 이렇게 입었어?', '오늘 이렇게 입을래','어제 이렇게 입었어','오늘 이렇게 입었어도 기록하지 마','오늘 이렇게 안 입었어'])
    assert.equal(wearToday(q,['0','1'],pieces,[],today),undefined)
  const {row}=report()
  assert.equal(row.date,today)
  assert.equal(row.wornColor,'#124455')
  assert.match(report(['1','0'],[row]).answer,/이미/)
  assert.ok(report(['2'],[row]).row)
  assert.ok(report(undefined,[{...row,date:'2026-12-13'}]).row)
  for(const ids of [[],['0'],['0','gone'],['0','1','1']])assert.equal(report(ids).row,undefined)
  assert.equal(report(undefined,[],{kind:'wardrobe'}).row,undefined)
  assert.equal(report(undefined,[],{kind:'outfit',ids:['2']}).row,undefined)
  assert.equal(report(undefined,[],undefined,true).row,undefined)
  assert.ok(report(undefined,[],{kind:'outfit',ids:['1','0']},true).row)
  for(const extra of [{ownership:'candidate'},{washing:true}]){
    assert.equal(wearToday('오늘 이렇게 입었어',['0','1'],[{...pieces[0],...extra},pieces[1]],[],today).row,undefined)
  }
  const events=eventsFrom({wear:[row]})
  assert.deepEqual(events,[{kind:'worn',ids:['0','1'],at:today}])
  const points=inferredPoints(buildTaste(events,pieces,{today}),pieces)
  assert.ok(points['0']>0&&points['1']>0)
  console.log('wear report, deduplication, calendar, taste OK',points)
}finally{await vite.close()}
