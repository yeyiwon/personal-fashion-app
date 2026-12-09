// Sync protocol: offline edits, push/pull, concurrent edits keep both versions, delete vs edit, retried pushes are
// idempotent, offline/backoff status, user isolation and auth over real HTTP, size limits, and convergence of three
// devices under random edits and random sync order.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {start} from './sync-dev-server.mjs';
const v=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
const srv=await start(0);
try{
  const S=await v.ssrLoadModule('/core/sync/server.ts'),C=await v.ssrLoadModule('/core/sync/client.ts'),H=await v.ssrLoadModule('/infra/lambda/sync/handler.ts'),K=await v.ssrLoadModule('/core/sync/clock.ts');
  // clock: total order, monotonic even if the wall clock goes backwards
  let wall=1000;const ck=K.createClock('d1',()=>wall);const s1=ck.tick();wall=900;const s2=ck.tick();assert.ok(K.compare(s2,s1)>0,'monotonic under clock skew');
  // in-process transport straight into the Lambda handler
  const store=S.memoryStore(),handler=H.makeHandler(store,()=>{});
  const via=(sub,net={up:true})=>({
    async push(records){if(!net.up)throw new C.TransportError('offline','offline');const r=await handler({rawPath:'/sync/push',requestContext:{http:{method:'POST'},authorizer:{jwt:{claims:{sub}}}},body:JSON.stringify({records})});if(r.statusCode!==200)throw new C.TransportError(r.body,'server');return JSON.parse(r.body);},
    async pull(after){if(!net.up)throw new C.TransportError('offline','offline');const r=await handler({rawPath:'/sync/pull',requestContext:{http:{method:'GET'},authorizer:{jwt:{claims:{sub}}}},queryStringParameters:{after:String(after)}});return JSON.parse(r.body);}});
  let t=1;const clockA=()=>t,clockB=()=>t;
  const A=C.createSyncClient('A',{now:clockA}),B=C.createSyncClient('B',{now:clockB});
  // 1) offline create, then sync; other device receives it
  A.edit('garment','g1',{name:'트렌치',color:'beige'});assert.equal(A.pending(),1);
  t++;await A.sync(via('u1'));assert.equal(A.pending(),0);await B.sync(via('u1'));assert.deepEqual(B.get('garment','g1'),{name:'트렌치',color:'beige'});
  // 2) concurrent edits: both kept (one wins, the other is recorded as a conflict on the server)
  t++;A.edit('garment','g1',{name:'트렌치',color:'navy'});t++;B.edit('garment','g1',{name:'트렌치 코트',color:'beige'});
  await A.sync(via('u1'));await B.sync(via('u1'));await A.sync(via('u1'));
  assert.deepEqual(A.get('garment','g1'),B.get('garment','g1'),'devices converge');
  assert.deepEqual(B.get('garment','g1'),{name:'트렌치 코트',color:'beige'},'later edit wins');
  assert.equal(store.conflicts('u1').length,1,'the other version is kept, not lost');
  // 3) delete vs edit
  t++;A.edit('garment','g1',null,true);t++;B.edit('garment','g1',{name:'트렌치 코트',color:'black'});
  await A.sync(via('u1'));await B.sync(via('u1'));await A.sync(via('u1'));
  assert.deepEqual(A.get('garment','g1'),B.get('garment','g1'));assert.equal(store.conflicts('u1').length,2);
  // 4) retried push (response lost) is idempotent: no duplicate log entries
  t++;const rec=A.edit('outfit','o1',{ids:['g1']});const before=(await S.pull(store,'u1',0)).cursor;
  await S.push(store,'u1',[rec]);await S.push(store,'u1',[rec]);const after=(await S.pull(store,'u1',0)).cursor;assert.equal(after-before,1,'one log entry for a retried push');
  // 5) offline: status says offline with a real retry time, edits stay pending
  const net={up:false};t++;B.edit('wear','w1',{date:'2026-12-09'});const st=await B.sync(via('u1',net));
  assert.equal(st.state,'offline');assert.equal(st.pending,1);assert.ok(st.retryAt>t);net.up=true;assert.equal((await B.sync(via('u1',net))).state,'idle');
  // 6) user isolation in-process
  assert.equal((await via('u2').pull(0)).records.length,0,'another user sees nothing');
  // 7) size limit
  const big=await S.push(store,'u1',[{kind:'note',id:'n',rev:K.encode({t:9e12,c:0,d:'A'}),base:null,body:'x'.repeat(70000)}]);assert.equal(big.results[0].result,'too_large');
  // 8) real HTTP through the dev server: auth required, tokens of user-a never see user-b data
  const base=`http://127.0.0.1:${srv.port}`;const ta=srv.token('user-a'),tb=srv.token('user-b');
  assert.equal((await fetch(base+'/sync/pull?after=0')).status,401,'no token → 401');
  assert.equal((await fetch(base+'/sync/pull?after=0',{headers:{authorization:'Bearer '+ta.slice(0,-3)+'abc'}})).status,401,'tampered token → 401');
  const http=tok=>({async push(records){const r=await fetch(base+'/sync/push',{method:'POST',headers:{authorization:'Bearer '+tok,'content-type':'application/json'},body:JSON.stringify({records})});if(r.status===401)throw new C.TransportError('auth','auth');return r.json();},
    async pull(after){const r=await fetch(base+'/sync/pull?after='+after,{headers:{authorization:'Bearer '+tok}});if(r.status===401)throw new C.TransportError('auth','auth');return r.json();}});
  const HA=C.createSyncClient('HA');HA.edit('garment','x',{name:'셔츠'});await HA.sync(http(ta));
  const HB=C.createSyncClient('HB');await HB.sync(http(tb));assert.equal(HB.all().length,0,'user-b cannot see user-a');
  const HA2=C.createSyncClient('HA2');await HA2.sync(http(ta));assert.equal(HA2.all().length,1);
  assert.ok(srv.logs.every(l=>!JSON.stringify(l).includes('셔츠')),'logs carry no personal content');
  // 9) convergence fuzz: 3 devices, random edits/deletes/syncs
  const fz=S.memoryStore(),fh=H.makeHandler(fz,()=>{});let ft=1,seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const tr=sub=>({async push(records){return JSON.parse((await fh({rawPath:'/sync/push',requestContext:{http:{method:'POST'},authorizer:{jwt:{claims:{sub}}}},body:JSON.stringify({records})})).body);},
    async pull(after){return JSON.parse((await fh({rawPath:'/sync/pull',requestContext:{http:{method:'GET'},authorizer:{jwt:{claims:{sub}}}},queryStringParameters:{after:String(after)}})).body);}});
  const devs=['P','Q','R'].map(d=>C.createSyncClient(d,{now:()=>ft}));
  for(let i=0;i<400;i++){ft+=Math.floor(rnd()*3);const d=devs[Math.floor(rnd()*3)],id='k'+Math.floor(rnd()*12);
    if(rnd()<.6)d.edit('garment',id,{v:i},rnd()<.15);else await d.sync(tr('fz'));}
  for(let round=0;round<3;round++)for(const d of devs)await d.sync(tr('fz'));
  const snap=d=>JSON.stringify(d.all().map(r=>[r.kind,r.id,r.rev,r.body]).sort());
  assert.equal(snap(devs[0]),snap(devs[1]));assert.equal(snap(devs[1]),snap(devs[2]),'three devices converge');
  const server=JSON.stringify([...fz.dump('fz').values()].filter(r=>!r.deleted).map(r=>[r.kind,r.id,r.rev,r.body]).sort());assert.equal(snap(devs[0]),server,'devices equal the server');
  // 10) DynamoDB adapter against a fake client with the same condition semantics (not AWS: shapes only)
  const D=await v.ssrLoadModule('/infra/lambda/sync/dynamoStore.ts');const items=new Map();const k2=(i)=>i.pk+'|'+i.sk;
  const fail=n=>Object.assign(Error(n),{name:n});
  const send=async({name,input})=>{
    if(name==='Get')return {Item:items.get(input.Key.pk+'|'+input.Key.sk)};
    if(name==='Update'){const id=input.Key.pk+'|'+input.Key.sk;const cur=items.get(id)??{...input.Key,seq:0};cur.seq+=1;items.set(id,cur);return {Attributes:{seq:cur.seq}};}
    if(name==='Put'){items.set(k2(input.Item),input.Item);return {};}
    if(name==='Query'){const p=input.ExpressionAttributeValues;return {Items:[...items.values()].filter(i=>i.pk===p[':p']&&i.sk>=p[':a']&&i.sk<=p[':z']).sort((a,b)=>a.sk<b.sk?-1:1).slice(0,input.Limit)};}
    if(name==='TransactWrite'){const [rec,log]=input.TransactItems.map(x=>x.Put);const cur=items.get(k2(rec.Item));
      const ok=rec.ConditionExpression.startsWith('attribute_not_exists')?!cur:cur?.rev===rec.ExpressionAttributeValues[':e'];if(!ok)throw fail('TransactionCanceledException');
      items.set(k2(rec.Item),rec.Item);items.set(k2(log.Item),log.Item);return {};}
    throw Error('unknown '+name);};
  const ds=D.dynamoStore('bello-sync',send),dh=H.makeHandler(ds,()=>{});
  const dt=sub=>({async push(records){return JSON.parse((await dh({rawPath:'/sync/push',requestContext:{http:{method:'POST'},authorizer:{jwt:{claims:{sub}}}},body:JSON.stringify({records})})).body);},
    async pull(after){return JSON.parse((await dh({rawPath:'/sync/pull',requestContext:{http:{method:'GET'},authorizer:{jwt:{claims:{sub}}}},queryStringParameters:{after:String(after)}})).body);}});
  let dtm=1;const DA=C.createSyncClient('DA',{now:()=>dtm}),DB=C.createSyncClient('DB',{now:()=>dtm});
  DA.edit('garment','g',{c:1});await DA.sync(dt('z'));await DB.sync(dt('z'));dtm++;DA.edit('garment','g',{c:2});dtm++;DB.edit('garment','g',{c:3});
  await DA.sync(dt('z'));await DB.sync(dt('z'));await DA.sync(dt('z'));assert.deepEqual(DA.get('garment','g'),{c:3});assert.deepEqual(DB.get('garment','g'),{c:3});
  assert.equal([...items.keys()].filter(x=>x.includes('CONFLICT#')).length,1,'dynamo adapter keeps the conflict');
  assert.ok([...items.keys()].every(x=>x.startsWith('USER#z|')),'every item under the user partition');
  console.log(`PASS sync: offline edit → push/pull, concurrent edits converge and keep the losing version (${store.conflicts('u1').length} conflicts kept), delete vs edit, idempotent retry, offline backoff status, 401 without/with tampered token, user isolation over HTTP, no personal data in logs, 3-device convergence over 400 random operations (${fz.conflicts('fz').length} conflicts kept), DynamoDB adapter on a fake client (single-table keys, conditional transaction)`);
}finally{await srv.close();await v.close();}
