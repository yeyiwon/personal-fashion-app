// YEIWON CORE agent modules: task state machine, hybrid retrieval, plan executor, validator.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const S=await vite.ssrLoadModule('/core/agent/taskState.ts');
  let t=S.createTask('k1','여행 코디',1,'t1');
  assert.equal(t.state,'pending');
  t=S.transition(t,'planning',{},2);t=S.transition(t,'running',{},3);assert.equal(t.attempts,1);
  assert.throws(()=>S.transition(t,'pending'),S.TaskTransitionError);
  t=S.addStep(t,{name:'plan_trip',args:'{}',status:'done',label:'날짜별 코디',ms:4});
  t=S.transition(t,'completed',{result:{ok:1}},5);
  assert.throws(()=>S.transition(t,'running'));
  assert.equal(S.completedFor([t],'k1').id,'t1');
  assert.equal(S.stableJson({b:1,a:[2,{d:1,c:2}]}),'{"a":[2,{"c":2,"d":1}],"b":1}');
  const restored=S.restoreTasks([{...t,id:'t2',key:'k2',state:'running'},t,{bad:1}],9);
  assert.equal(restored.length,2);assert.equal(restored[0].state,'failed');assert.equal(restored[0].interrupted,true);assert.equal(restored[1].state,'completed');
  assert.equal(S.transition(restored[0],'pending').interrupted,undefined);
  assert.ok(S.NEEDS_APPROVAL.has('write')&&S.AGENT_FORBIDDEN.has('purchase')&&!S.NEEDS_APPROVAL.has('read'));

  const R=await vite.ssrLoadModule('/core/agent/retrieval.ts');
  assert.deepEqual(R.tokenize('니트를 찾아줘, Denim!'),['니트','찾아줘','denim']);assert.equal(R.jamo('카디건'),'ㅋㅏㄷㅣㄱㅓㄴ');
  const docs=[['a','네이비 메리노 니트','상의','네이비'],['b','크림 케이블 가디건','상의','아이보리'],['c','차콜 울 슬랙스','하의','차콜'],['d','블랙 페니 로퍼','신발','블랙'],['e','데님 트러커 재킷','아우터','인디고']]
    .map(([id,name,cat,color])=>({id,fields:{name:[name,3],category:[cat,2],color:[color,2]},meta:{category:cat}}));
  const ix=new R.HybridIndex(docs);
  assert.equal(ix.search('니트')[0].id,'a');
  assert.equal(ix.search('가디간')[0].id,'b','typo still found through the n-gram vector');
  assert.equal(ix.search('로퍼',{mode:'bm25'})[0].id,'d');
  assert.deepEqual(ix.search('상의',{filter:m=>m.category==='상의'}).map(h=>h.id).sort(),['a','b']);
  assert.equal(ix.search('우주선').length,0);
  assert.equal(ix.search('니트',{rerank:h=>[...h].reverse()}).at(-1).id,'a');
  assert.ok(R.compress(ix.search('상의'),['name','color'],40).every(r=>r.includes(' | ')));
  const ev=R.evaluateRetrieval(ix,[{query:'니트',relevant:['a']},{query:'로퍼',relevant:['d']}]);assert.equal(ev.recall,1);

  const E=await vite.ssrLoadModule('/core/agent/executor.ts');
  let calls=0;
  const loop=await E.executePlan({known:n=>n!=='ghost',run:async()=>({ok:true,data:++calls}),next:h=>h.length<20?[{name:'read',args:{x:1},label:'읽기'}]:[]},new AbortController().signal);
  assert.equal(calls,1,'identical step runs once');assert.equal(loop.reason,'stuck');
  const ghost=await E.executePlan({known:n=>n!=='ghost',run:async()=>({ok:true}),next:h=>h.length?[]:[{name:'ghost',args:{},label:'?'}]},new AbortController().signal);
  assert.equal(ghost.steps[0].code,'unknown_tool');
  let n=0;const lim=await E.executePlan({known:()=>true,run:async()=>({ok:true}),next:()=>[{name:'s',args:{i:n++},label:'s'}]},new AbortController().signal,{maxSteps:3});
  assert.equal(lim.reason,'step_limit');assert.equal(lim.steps.length,3);
  let tries=0;const re=await E.executePlan({known:()=>true,run:async()=>(++tries<2?{ok:false,code:'timeout'}:{ok:true}),retryable:o=>o.code==='timeout',next:h=>h.length?[]:[{name:'s',args:{},label:'s'}]},new AbortController().signal);
  assert.equal(tries,2);assert.equal(re.steps[0].status,'done');
  const ac=new AbortController();ac.abort();assert.equal((await E.executePlan({known:()=>true,run:async()=>({ok:true}),next:()=>[{name:'s',args:{},label:'s'}]},ac.signal)).reason,'cancelled');
  const cost=await E.executePlan({known:()=>true,run:async()=>({ok:true,cost:1}),next:h=>h.length?[]:[{name:'s',args:{},label:'s'}]},new AbortController().signal);
  assert.equal(cost.reason,'cost_limit','any paid step stops a zero-budget run');
  const v=E.validateResult({ids:['x']},[o=>o.ids.includes('x')?[{code:'unknown',message:'x',severity:'block'}]:[]]);assert.equal(v.ok,false);
  assert.equal(E.claimsWithoutAction('저장했어요',[{pattern:/저장했/,done:false,message:'m'}]).length,1);
  console.log('PASS core agent: task state machine/restore/idempotency, hybrid BM25+n-gram retrieval (typo, filter, rerank, compression), executor limits/dedupe/unknown tool/retry/cancel/cost, validator');
}finally{await vite.close();}
