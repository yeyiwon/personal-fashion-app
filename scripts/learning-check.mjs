// ML 02 learning pipeline: session snapshot, feature contract, dedup, integrity, import/export, shadow model, rollback.
import assert from 'node:assert/strict';
import fs from 'node:fs';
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
  const F=await vite.ssrLoadModule('/learning/features.ts');
  const R=await vite.ssrLoadModule('/learning/recorder.ts');
  const DB=await vite.ssrLoadModule('/learning/store.ts');
  const REG=await vite.ssrLoadModule('/learning/registry.ts');
  const L=await vite.ssrLoadModule('/lookEngine.ts');
  const cond={occasion:'출근',weather:'선선함'};
  const looks=L.recommendLooks(sampleGarments,cond,{},4).map(l=>l.ids);
  const input={garments:sampleGarments,conditions:cond,weatherSource:'default',options:{},personalize:true,
    wear:[{date:'2026-12-05',garmentIds:[looks[0][0]]}],feedback:[{kind:'swapped',ids:looks[0],removed:looks[0][1],added:looks[1][1]}],
    tastePoints:{[looks[0][0]]:8},now:new Date('2026-12-08T09:30:00')};
  const session=S.buildSession({...input,surface:'home-auto',candidates:looks});
  assert.equal(session.candidates.length,looks.length);
  for(const c of session.candidates){assert.equal(c.features.length,F.FEATURE_NAMES.length);assert.ok(c.features.every(Number.isFinite));}
  // No names, photos or free text in the snapshot.
  const blob=JSON.stringify(session);
  for(const g of sampleGarments){assert.ok(!blob.includes(g.name),'garment name leaked: '+g.name);assert.ok(!blob.includes(g.image),'image path leaked');}
  const g0=session.garments[looks[0][0]];
  assert.equal(g0.wear60,1);assert.equal(g0.daysSinceWorn,3);assert.equal(g0.prior,8);
  assert.equal(session.garments[looks[0][1]].swappedOut,1);
  assert.equal(session.context.hourBucket,2);
  // Ranks and the production score: the first candidate is the policy's best.
  assert.deepEqual(session.candidates.map(c=>c.rank),session.candidates.map((_,i)=>i));
  // Python fixture for the feature parity test (research/ml02-learning-pipeline/test_parity.py).
  fs.mkdirSync('research/ml02-learning-pipeline/fixtures',{recursive:true});
  fs.writeFileSync('research/ml02-learning-pipeline/fixtures/session_fixture.json',JSON.stringify({featureNames:F.FEATURE_NAMES,sessions:[session]},null,1));

  // Recorder with an in-memory backend.
  const mem=DB.memoryBackend();R.setBackendForTest('sample',mem);
  const sid=R.openSession('sample',{...input,surface:'home-auto',candidates:looks});
  await new Promise(r=>setTimeout(r,20));await R.flushLearning();
  const key=session.candidates[0].candidateId;
  R.record('sample',sid,'exposed',{candidateId:key});R.record('sample',sid,'exposed',{candidateId:key});
  R.record('sample',sid,'rejected',{candidateId:'not-a-candidate',ids:['x']});
  R.recordInGroup('sample','home','swapped',{from:looks[0][1],to:looks[1][1],ids:[looks[0][0],looks[1][1]]});
  await new Promise(r=>setTimeout(r,20));await R.flushLearning();
  let data=await DB.readDataset(mem,'sample');
  assert.equal(data.sessions.length,1);
  assert.equal(data.events.filter(e=>e.type==='exposed').length,1,'the same exposure is stored once');
  const rej=data.events.find(e=>e.type==='rejected');assert.equal(rej.candidateId,undefined,'a candidate the session never offered is not attached');
  assert.ok(data.events.some(e=>e.type==='swapped'),'edits attach to the open home session');
  let rep=DB.checkIntegrity(data.sessions,data.events,F.FEATURE_NAMES.length);assert.ok(rep.ok,JSON.stringify(rep));
  // Collection off: nothing recorded.
  R.setLearningEnabled('sample',false);assert.equal(R.openSession('sample',{...input,surface:'home-auto',candidates:looks}),null);R.setLearningEnabled('sample',true);
  // Export → import into a fresh store, twice: no duplicates; a broken event is reported by the check.
  const other=DB.memoryBackend();
  assert.deepEqual(await DB.importDataset(other,data),{sessions:1,events:data.events.length});
  assert.deepEqual(await DB.importDataset(other,data),{sessions:0,events:0});
  rep=DB.checkIntegrity(data.sessions,[...data.events,{schemaVersion:1,eventId:'o',sessionId:'missing',at:'2026-12-08T00:00:00Z',type:'saved'}],F.FEATURE_NAMES.length);
  assert.equal(rep.ok,false);assert.equal(rep.orphanEvents,1);
  await assert.rejects(DB.importDataset(other,{schemaVersion:99,sessions:[],events:[]}));

  // Registry: a model scores in shadow and never changes the candidates' order; rollback restores the previous one.
  const n=F.FEATURE_NAMES.length;
  const mk=(v,w)=>({name:'pref',version:v,featureVersion:'f1',data:'synthetic',datasetVersion:'test',trainingConfig:{},seed:0,trainedAt:'2026-12-08T00:00:0'+v+'Z',trainingMs:1,metrics:{},runtime:'ts-linear',
    model:{version:v,featureNames:F.FEATURE_NAMES,mean:Array(n).fill(0),std:Array(n).fill(1),layers:[{W:Array.from({length:n},(_,i)=>[i===n-3?w:0]),b:[0]}]}});
  await REG.registerModel(mem,mk('1',1));await REG.registerModel(mem,mk('2',-1));
  assert.equal((await REG.activeModel(mem)).key,'pref@2');
  const sid2=R.openSession('sample',{...input,surface:'home-shuffle',candidates:looks});
  await new Promise(r=>setTimeout(r,20));await R.flushLearning();
  data=await DB.readDataset(mem,'sample');
  const shadow=data.sessions.find(s=>s.sessionId===sid2);
  assert.equal(shadow.modelVersion,'pref@2');assert.ok(shadow.candidates.every(c=>Number.isFinite(c.shadowScore)));
  assert.deepEqual(shadow.candidates.map(c=>c.ids),looks,'shadow scores never reorder what the person sees');
  assert.equal(await REG.rollback(mem),'pref@1');assert.equal((await REG.activeModel(mem)).key,'pref@1');
  await assert.rejects(REG.registerModel(mem,{...mk('3',1),featureVersion:'f0'}));
  await assert.rejects(REG.setStatus(mem,'pref@1','approved'),/합성/);  // synthetic-only models are never approved
  console.log('learning: snapshot, features '+n+', privacy, dedup, integrity, export/import, collect off, shadow, rollback, synthetic-approval guard ok');
}finally{await vite.close();}
