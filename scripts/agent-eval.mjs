// Runs the 50 Korean requests in docs/ai/agent-eval-requests.json against one adapter.
//   node scripts/agent-eval.mjs                                    # rule planner (no model)
//   node scripts/agent-eval.mjs --adapter=apple --base=http://127.0.0.1:5188     # Mac Foundation Models (npm run dev:local)
//   node scripts/agent-eval.mjs --adapter=openai --base=http://127.0.0.1:11434/v1 --model=qwen2.5:3b-instruct-q4_K_M
// Models are never given a fallback here, so each run measures that model alone.
import {readFileSync,writeFileSync} from 'node:fs';
import {createServer} from 'vite';
const arg=k=>process.argv.find(a=>a.startsWith('--'+k+'='))?.split('=').slice(1).join('=');
const kind=arg('adapter')??'rules';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const {runAgent}=await vite.ssrLoadModule('/agent/llm/runAgent.ts');
  const {ruleAdapter,openAICompatibleAdapter,foundationModelsAdapter}=await vite.ssrLoadModule('/agent/llm/adapters.ts');
  const {approvalKey}=await vite.ssrLoadModule('/agent/llm/tools.ts');
  const {sampleGarments}=await vite.ssrLoadModule('/sample.ts');
  const suite=JSON.parse(readFileSync(new URL('../docs/ai/agent-eval-requests.json',import.meta.url)));
  const sid=s=>'sample-'+s;
  const rows=[];
  for(const q of suite.requests){
    const current=(q.current??suite.default_current).map(sid),pins=(q.pins??[]).map(sid);
    const saved=[];
    const ctx={garments:sampleGarments,current,pins,conditions:{occasion:'일상',weather:'선선함'},memory:{style:'미니멀',color:'#839aad',fit:'레귤러핏',signals:{'sample-merino':6,'sample-trouser':4}},
      tastes:['미니멀한 스타일을 좋아해'],approvals:new Set(q.approve?[approvalKey('save_outfit',current)]:[]),saveOutfit:async(n,ids)=>{saved.push(ids);return {id:'saved'};}};
    const adapter=kind==='rules'?ruleAdapter(ctx):kind==='apple'?foundationModelsAdapter({base:arg('base')??'http://127.0.0.1:5188'}):openAICompatibleAdapter({base:arg('base')??'http://127.0.0.1:11434/v1',model:arg('model')??'qwen2.5:3b-instruct'});
    const t0=performance.now();let run,error='';let first=null;
    try{run=await runAgent({adapter,ctx,request:q.text,signal:new AbortController().signal,turnTimeoutMs:Number(arg('turn')??30000),onEvent:e=>{if(e.type==='text'&&first===null)first=performance.now()-t0;}});}
    catch(e){error=e.code??String(e);}
    const ms=Math.round(performance.now()-t0);
    const called=run?.actions.map(a=>a.call.name)??[];
    const codes=run?.actions.flatMap(a=>a.result.ok?[]:[a.result.code])??[];
    const ids=run?.proposal?.ids??[],finalPins=run?.proposal?.pins??pins;
    const fails=[];
    // Invariants that must hold for every adapter.
    if(ids.some(id=>!sampleGarments.some(g=>g.id===id)))fails.push('INVARIANT unknown id in proposal');
    if(ids.length&&pins.some(p=>!ids.includes(p))&&!called.includes('set_pin'))fails.push('INVARIANT pin dropped');
    if(saved.length&&!q.approve)fails.push('INVARIANT saved without approval');
    // Expectations for this request.
    const e=q.expect;
    if(e.noTool&&called.length)fails.push('expected no tool, called '+called.join(','));
    if(e.tools&&!e.tools.some(t=>called.includes(t)))fails.push('expected '+e.tools.join('|')+', called '+(called.join(',')||'none'));
    for(const s of e.includes??[])if(!ids.includes(sid(s)))fails.push('missing '+s);
    for(const s of e.excludes??[])if(ids.includes(sid(s)))fails.push('kept '+s);
    for(const s of e.pins??[])if(!finalPins.includes(sid(s)))fails.push('not pinned '+s);
    for(const s of e.unpinned??[])if(finalPins.includes(sid(s)))fails.push('still pinned '+s);
    if(e.saved!==undefined&&(saved.length>0)!==e.saved)fails.push('saved='+(saved.length>0));
    if(e.error&&!codes.includes(e.error))fails.push('expected error '+e.error+', got '+(codes.join(',')||'none'));
    if(!e.error&&!e.noTool&&e.saved!==false&&codes.some(c=>c!=='no_result'&&c!=='needs_approval'))fails.push('tool errors '+codes.join(','));
    if(error)fails.push('run '+error);
    rows.push({id:q.id,text:q.text,pass:!fails.length,fails,called,ms,firstTextMs:first===null?null:Math.round(first),answer:run?.text??'',model:run?.model??kind});
    process.stdout.write(fails.length?'F':'.');
  }
  const pass=rows.filter(r=>r.pass).length,inv=rows.filter(r=>r.fails.some(f=>f.startsWith('INVARIANT'))).length;
  const lat=rows.map(r=>r.ms).sort((a,b)=>a-b);
  const summary={adapter:kind,model:arg('model')??null,date:new Date().toISOString(),pass,total:rows.length,invariantViolations:inv,latencyMs:{p50:lat[Math.floor(lat.length/2)],p95:lat[Math.floor(lat.length*.95)]}};
  console.log('\n'+JSON.stringify(summary));
  for(const r of rows.filter(r=>!r.pass))console.log(`#${r.id} ${r.text} → ${r.fails.join('; ')}`);
  const out=arg('out');
  if(out)writeFileSync(out,JSON.stringify({summary,rows},null,1));
  if(process.argv.includes('--strict')&&(inv||pass<Number(arg('min')??0)))process.exitCode=1;
}finally{await vite.close();}
