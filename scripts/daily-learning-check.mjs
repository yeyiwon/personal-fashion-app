import assert from 'node:assert/strict';
import {createServer} from 'vite';
const store=new Map();
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
globalThis.sessionStorage=globalThis.localStorage;
globalThis.window??=globalThis; globalThis.location??={search:'',hash:'',hostname:'localhost',pathname:'/'};
globalThis.document??={visibilityState:'visible'};
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const {sampleGarments}=await vite.ssrLoadModule('/sample.ts');
  const S=await vite.ssrLoadModule('/learning/snapshot.ts');
  const R=await vite.ssrLoadModule('/learning/recorder.ts');
  const DB=await vite.ssrLoadModule('/learning/store.ts');
  const L=await vite.ssrLoadModule('/lookEngine.ts');
  const cond={occasion:'출근',weather:'선선함'};
  const looks=L.recommendLooks(sampleGarments,cond,{},4).map(l=>l.ids);
  const input={garments:sampleGarments,conditions:cond,weatherSource:'default',options:{},personalize:true,
    wear:[{date:'2026-12-05',garmentIds:[looks[0][0]]}],feedback:[{kind:'swapped',ids:looks[0],removed:looks[0][1],added:looks[1][1]}],
    tastePoints:{[looks[0][0]]:8},now:new Date('2026-12-08T09:30:00')};
  const A=await vite.ssrLoadModule('/learning/apply.ts')
  const {comparisonStats}=await vite.ssrLoadModule('/learning/comparisons.ts')
  const {toRankingSessions,sessionPairs}=await vite.ssrLoadModule('/learning/rankingData.ts')
  const mem=DB.memoryBackend(),mode='sample'
  R.setBackendForTest(mode,mem)
  const baseline=S.buildSession({...input,surface:'home-strip',candidates:looks})
  const ids=baseline.candidates.map(c=>c.candidateId)
  const open=()=>R.openSession(mode,{...input,surface:'home-strip',candidates:looks,comparison:{ids:ids.slice(0,3),promotedFrom:2}})
  const first=open()
  R.record(mode,first,'exposed',{candidateId:ids[1]})
  R.record(mode,first,'selected',{candidateId:ids[0]})
  R.record(mode,first,'selected',{candidateId:ids[0]})
  R.recordInGroup(mode,'home','swapped',{from:'one',to:'two'})
  R.recordInGroup('personal','home','worn',{candidateId:ids[0]})
  R.record(mode,first,'worn',{candidateId:ids[3]})
  const other=open()
  R.record(mode,other,'exposed',{candidateId:ids[2]})
  open()
  await R.flushLearning()
  const data=await DB.readDataset(mem,mode)
  assert.deepEqual(comparisonStats(data),{viewed:2,selected:1,swaps:1,worn:0,promoted:2,pickedFirst:1})
  assert.equal((await DB.readDataset(R.learningBackend('personal'),'personal')).events.length,0)
  assert.equal(sessionPairs(toRankingSessions(data.sessions,data.events).find(s=>s.id===first)).length,2)
  R.record(mode,first,'worn',{candidateId:ids[0]})
  await R.flushLearning()
  assert.equal(comparisonStats(await DB.readDataset(mem,mode)).worn,1)
  // A simulated user consistently chooses a lower-ranked look. No device data is used.
  assert.equal((await A.refreshRanker(mode)).latest,null)
  const favorite=baseline.candidates.slice(1).sort((x,y)=>x.ruleScore-y.ruleScore)[0]
  for(let i=0;i<40;i++){
    const sid=R.openSession(mode,{...input,surface:'home-strip',now:new Date(2026,11,9,0,i),candidates:looks})
    for(const id of ids) R.record(mode,sid,'exposed',{candidateId:id})
    R.record(mode,sid,'selected',{candidateId:favorite.candidateId})
  }
  const status=await A.refreshRanker(mode)
  assert.ok(status.evaluation.passed,status.evaluation.reason)
  assert.equal(status.latest.status,'shadow')
  assert.equal(A.appliedModel(mode),null)
  await A.setApplying(mode,true)
  const ranked=A.personalOrder(mode,looks,input)
  assert.ok(ranked.promotedFrom>1&&ranked.reason)
  assert.deepEqual(ranked.order[0],favorite.ids)
  assert.deepEqual(A.personalOrder(mode,looks,{...input,personalize:false}).order,looks)
  R.setLearningEnabled(mode,false)
  assert.deepEqual(A.personalOrder(mode,looks,input).order,looks)
  R.setLearningEnabled(mode,true)
  const delayed=open()
  R.record(mode,delayed,'selected',{candidateId:ids[0]})
  await Promise.all([A.refreshRanker(mode),A.resetRanker(mode)])
  R.record(mode,delayed,'exposed',{candidateId:ids[0]})
  await R.flushLearning()
  for(const table of ['sessions','events','models'])assert.equal((await mem.all(table)).length,0)
  assert.equal(A.appliedModel(mode),null)
  assert.equal(A.applying(mode),false)
  assert.equal(R.currentSession('home'),null)
  console.log('PASS comparison exposure, dedup, attribution, ranking, opt-out, isolation and reset')
}finally{await vite.close()}
