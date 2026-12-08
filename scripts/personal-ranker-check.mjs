// Personal ranker: core/ml Bayesian pairwise (Newton+Laplace) vs NumPy, ranking metrics, gate, cold start,
// incremental update; and (if research/ml02/results/sim_exports exists) evaluation on simulated people.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createServer} from 'vite';
const v=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const B=await v.ssrLoadModule('/core/ml/bayesPairwise.ts'),L=await v.ssrLoadModule('/core/ml/linalg.ts'),M=await v.ssrLoadModule('/core/ml/rankMetrics.ts');
  const R=await v.ssrLoadModule('/learning/rankingData.ts'),P=await v.ssrLoadModule('/learning/personalRanker.ts');
  // linear algebra
  const A=[[4,2,0],[2,5,1],[0,1,3]],x=L.solveSPD(A,[1,2,3]);assert.ok(Math.max(...L.matVec(A,x).map((y,i)=>Math.abs(y-[1,2,3][i])))<1e-12);
  // metrics
  assert.equal(M.ndcgAt([3,2,1],[3,2,1],3),1);assert.equal(M.reciprocalRank([.1,.9,.5],new Set([2])),.5);
  assert.equal(M.pairwiseAccuracy([[0,1],[1,2]],[3,2,2]),.75);assert.deepEqual(M.timeSplit(['c','a','b','d'],s=>s,.5),{train:['a','b'],test:['c','d']});
  // Bayesian pairwise: recovers a direction from synthetic comparisons; with no data it equals the prior
  const p0=B.prior(3,{anchor:0,trust:1,sigma0:1});assert.deepEqual(B.fit([],p0).mean,[1,0,0]);
  let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647-.5;const truth=[0,2,-1];const pairs=[];
  for(let i=0;i<400;i++){const a=[rnd(),rnd(),rnd()],b=[rnd(),rnd(),rnd()];const d=a.map((x,k)=>x-b[k]);const win=d.reduce((t,x,k)=>t+x*truth[k],0)>0;pairs.push({d:win?d:d.map(x=>-x),weight:1});}
  const post=B.fit(pairs,p0);assert.ok(post.mean[1]>post.mean[0]&&post.mean[2]<0,'learns the hidden direction');
  // incremental: two halves folded in sequence ≈ one batch fit (Laplace approximation, so not exact)
  const inc=B.update(B.fit(pairs.slice(0,200),p0),pairs.slice(200));const cos=L.dot(inc.mean,post.mean)/Math.hypot(...inc.mean)/Math.hypot(...post.mean);assert.ok(cos>.99,'incremental ≈ batch, cos '+cos.toFixed(4));
  // cold start: too few records → no model, rules stay
  const none=P.trainPersonalRanker({sessions:[],events:[]});assert.equal(none.entry,null);assert.match(none.evaluation.reason,/기록이 더 필요/);
  let report='';
  const dir='research/ml02-learning-pipeline/results/sim_exports';
  if(fs.existsSync(dir+'/python_weights.json')){
    const rows=JSON.parse(fs.readFileSync(dir+'/python_weights.json','utf8'));const agg={};let maxDiff=0;
    for(const r of rows){
      const exp=JSON.parse(fs.readFileSync(dir+'/'+r.file,'utf8'));
      // parity with NumPy on the same split
      const all=R.toRankingSessions(exp.sessions,exp.events);const {train}=M.timeSplit(all,x=>x.at,.3);
      const z=L.standardizer(train.flatMap(x=>x.features));const prs=[];for(const ss of train){const Z=ss.features.map(z.apply);for(const [w,l,wt] of R.sessionPairs(ss))prs.push({d:Z[w].map((q,k)=>q-Z[l][k]),weight:wt});}
      const tsW=B.fit(prs,B.prior(Z0(train),{anchor:P.RULE,trust:1,sigma0:1})).mean;maxDiff=Math.max(maxDiff,...tsW.map((q,k)=>Math.abs(q-r.w[k])));
      const t0=performance.now();const res=P.trainPersonalRanker(exp,{data:'synthetic',now:'2026-06-01T00:00:00Z'});const ms=performance.now()-t0;
      const e=res.evaluation;const a=(agg[r.latent]??={n:0,pass:0,rP:0,mP:0,rH:0,mH:0,rN:0,mN:0,ms:0});
      a.n++;a.pass+=e.passed;a.rP+=e.rule.pairwiseAcc;a.mP+=e.model.pairwiseAcc;a.rH+=e.rule.hit1;a.mH+=e.model.hit1;a.rN+=e.rule.ndcg3;a.mN+=e.model.ndcg3;a.ms+=ms;
      if(res.entry){assert.equal(res.entry.data,'synthetic');assert.equal(res.entry.model.featureNames.length,37);}
    }
    // Null people (choices reassigned at random among exposed candidates): the gate must rarely pass.
    let nul=0,nulPass=0,rs=11;const rnd=()=>(rs=(rs*16807)%2147483647)/2147483647;
    for(const r of rows)for(let rep=0;rep<4;rep++){const exp=JSON.parse(fs.readFileSync(dir+'/'+r.file,'utf8'));const ex={};for(const e of exp.events)if(e.type==='exposed')(ex[e.sessionId]??=[]).push(e.candidateId);
      for(const e of exp.events)if(['selected','saved','worn'].includes(e.type)&&ex[e.sessionId])e.candidateId=ex[e.sessionId][Math.floor(rnd()*ex[e.sessionId].length)];
      exp.events=exp.events.filter(e=>e.type!=='rejected');nul++;nulPass+=P.trainPersonalRanker(exp,{data:'synthetic'}).evaluation.passed;}
    assert.ok(nulPass/nul<=.1,'gate false-pass rate on null people '+nulPass+'/'+nul);
    // Learning curve: how many days of records before the gate opens (latent .5)
    const curve=[20,30,45,60,90,150].map(days=>{let pass=0,n=0;for(const r of rows.filter(r=>r.latent===.5)){const exp=JSON.parse(fs.readFileSync(dir+'/'+r.file,'utf8'));const keep=new Set(exp.sessions.slice(0,days).map(s=>s.sessionId));
      exp.sessions=exp.sessions.filter(s=>keep.has(s.sessionId));exp.events=exp.events.filter(e=>keep.has(e.sessionId));n++;pass+=P.trainPersonalRanker(exp,{data:'synthetic'}).evaluation.passed;}return days+'일 '+pass+'/'+n;}).join(', ');
    agg.extra=`null people false pass ${nulPass}/${nul}; gate opens (latent .5): ${curve}`;
    function Z0(t){return t[0].features[0].length;}
    assert.ok(maxDiff<1e-6,'TS weights = NumPy weights (max diff '+maxDiff+')');
    const extra=agg.extra;delete agg.extra;report=Object.entries(agg).map(([l,a])=>`latent ${l}: pairwise rule ${(a.rP/a.n).toFixed(3)} → model ${(a.mP/a.n).toFixed(3)}, hit@1 ${(a.rH/a.n).toFixed(3)} → ${(a.mH/a.n).toFixed(3)}, NDCG@3 ${(a.rN/a.n).toFixed(3)} → ${(a.mN/a.n).toFixed(3)}, gate ${a.pass}/${a.n}, train ${(a.ms/a.n).toFixed(0)}ms`).join('\n  ')+'\n  '+extra;
    fs.writeFileSync('research/ml02-learning-pipeline/results/personal_ranker_ts.txt',`TS personal ranker on simulated people (150 sessions, time split 70/30, 5 seeds)\nNumPy weight parity max diff ${maxDiff.toExponential(2)}\n  ${report}\n`);
    report='\n  NumPy parity max |Δw| '+maxDiff.toExponential(2)+'\n  '+report;
  }
  console.log('PASS personal ranker: Cholesky solve, NDCG/MRR/pairwise/time split, Bayesian pairwise prior & recovery, incremental ≈ batch, cold start keeps rules'+report);
}finally{await v.close();}
