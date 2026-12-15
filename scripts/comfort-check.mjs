import {createServer} from 'vite'
import assert from 'node:assert/strict'
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',optimizeDeps:{noDiscovery:true}})
try{
  const {comfortReport}=await vite.ssrLoadModule('/agent/comfortReport.ts')
  const {recommendLooks}=await vite.ssrLoadModule('/lookEngine.ts')
  const {executeOutfit}=await vite.ssrLoadModule('/agent/outfitAgent.ts')
  const today='2026-12-15'
  const pieces=['상의','하의','하의'].map((category,i)=>({id:String(i),category,name:i?'슬랙스':'셔츠',color:'#202020'}))
  const ids=['0','2']
  const row={date:today,id:'one',garmentIds:ids}
  const report=(q,entries=[row],enabled=true,ambiguous=false)=>comfortReport(q,ids,pieces,entries,today,enabled,ambiguous)
  const cold='오늘 이거 입었는데 너무 추웠어',nice='이 조합 진짜 편하다',walk='이 바지는 오래 걸으면 불편해'
  for(const q of ['이 조합 안 편해','이 조합 진짜 편하다?','오늘 이렇게 입었어','오래 걸을 건데 추천해줘'])assert.equal(report(q),undefined)
  for(const args of [[cold,[]],[walk,[row],false],[nice,[row],true,true],['이 신발은 오래 걸으면 불편해']])assert.equal(report(...args).update,undefined)
  const apply=q=>{row.comfort=report(q).update.comfort}
  const rank=(weather='선선함',walking=false,useWeather=true)=>recommendLooks(pieces,{occasion:'일상',weather},{memory:{wear:[row]},walking,useWeather})[0].ids
  assert.deepEqual(rank(),['0','1'])
  apply(nice)
  assert.deepEqual(rank(),ids)
  apply(cold)
  assert.deepEqual(rank('추움'),['0','1'])
  assert.deepEqual(rank('따뜻함'),ids)
  assert.deepEqual(rank('추움',false,false),ids)
  apply(walk);apply(walk)
  assert.deepEqual(row.comfort.walking,['2'])
  assert.deepEqual(rank('선선함',true),['0','1'])
  const ask=q=>executeOutfit(q,pieces,{occasion:'일상',weather:'선선함'},{memory:{wear:[row]},style:'',color:'',signals:{}}).ids
  assert.deepEqual(ask('오늘 코디 추천해줘'),ids)
  assert.deepEqual(ask('많이 걷는 날 코디 추천해줘'),['0','1'])
  apply('오늘 착용감 지워줘')
  assert.equal(row.comfort,undefined)
  assert.deepEqual(rank(),['0','1'])
  console.log('comfort: reporting, ranking, walking, thermal, opt-out and reset OK')
}finally{await vite.close()}
