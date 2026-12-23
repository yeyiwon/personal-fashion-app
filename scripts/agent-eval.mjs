// Runs a Korean request suite against one adapter.
//   --suite=step03  uses docs/ai/agent-eval-step03.json (STEP 03: daily chat, edits, saved, wear, trip, purchase, invalid ids)
//   default         docs/ai/agent-eval-requests.json (STEP 01/02 baseline)
//   node scripts/agent-eval.mjs                                    # rule planner (no model)
//   node scripts/agent-eval.mjs --adapter=apple --base=http://127.0.0.1:5188     # Mac Foundation Models (npm run dev:local)
//   node scripts/agent-eval.mjs --adapter=openai --base=http://127.0.0.1:11434/v1 --model=qwen2.5:3b-instruct-q4_K_M
// Models are never given a fallback here, so each run measures that model alone.
import {readFileSync,writeFileSync} from 'node:fs';
import {createServer} from 'vite';
const e0=q=>q.expect;
const arg=k=>process.argv.find(a=>a.startsWith('--'+k+'='))?.split('=').slice(1).join('=');
const kind=arg('adapter')??'rules';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const {runAgent}=await vite.ssrLoadModule('/agent/llm/runAgent.ts');
  const {plan,ruleAdapter,openAICompatibleAdapter,foundationModelsAdapter}=await vite.ssrLoadModule('/agent/llm/adapters.ts');
  const {approvalKey}=await vite.ssrLoadModule('/agent/llm/tools.ts');
  const {sampleGarments}=await vite.ssrLoadModule('/sample.ts');
  const suiteName=arg('suite')??'base';
  const suite=JSON.parse(readFileSync(new URL(suiteName==='step03'?'../docs/ai/agent-eval-step03.json':suiteName==='holdout'?'../docs/ai/agent-eval-step03-holdout.json':'../docs/ai/agent-eval-requests.json',import.meta.url)));
  const garments=sampleGarments.map(g=>(suite.wishlist??[]).includes(g.id.replace('sample-',''))?{...g,ownership:'candidate'}:g);
  const outfits=[{id:'o1',name:'출근 트렌치',garmentIds:['sample-trench','sample-shirt','sample-trouser','sample-loafer']},{id:'o2',name:'주말 데님',garmentIds:['sample-trucker','sample-tank','sample-jeans','sample-sneaker']}];
  const wear=[{date:'2026-12-01',garmentIds:['sample-merino','sample-trouser','sample-loafer']},{date:'2026-12-03',garmentIds:['sample-merino','sample-jeans','sample-sneaker']},{date:'2026-12-05',garmentIds:['sample-shirt','sample-skirt','sample-slingback']}];
  const tripDays=['2026-12-20','2026-12-21','2026-12-22'];
  const sid=s=>'sample-'+s;
  const rows=[];
  for(const q of suite.requests){
    const current=(q.current??suite.default_current).map(sid),pins=(q.pins??[]).map(sid);
    const saved=[],tripApplied=[],undone=[];
    const travel=q.work==='travel';
    const ctx={garments,outfits,wear,
      work:{kind:travel?'travel':q.selection?'wardrobe-workspace':'closet',label:travel?'여행 · 교토':'옷장',selectionId:q.selection?sid(q.selection):undefined,revision:current.join('|')},
      trip:travel?{id:'t1',destination:'교토',start:tripDays[0],end:tripDays[2],date:tripDays[0],period:'day',days:tripDays,locked:[],lookOn:()=>current}:undefined,
      weather:null,applyToTrip:(d,p,ids)=>{tripApplied.push({d,p,ids});return {ok:true,message:'ok'};},undo:()=>{undone.push(1);return {ok:true,message:'ok'};},current,pins,conditions:{occasion:'일상',weather:'선선함'},memory:{style:'미니멀',color:'#839aad',fit:'레귤러핏',signals:{'sample-merino':6,'sample-trouser':4}},
      tastes:['미니멀한 스타일을 좋아해'],approvals:new Set(q.approve?[approvalKey('save_outfit',current)]:[]),saveOutfit:async(n,ids)=>{saved.push(ids);return {id:'saved'};}};
    const adapter=kind==='rules'||kind.startsWith('hybrid')&&plan(q.text,ctx).length?ruleAdapter(ctx):kind.endsWith('apple')?foundationModelsAdapter({base:arg('base')??'http://127.0.0.1:5188'}):openAICompatibleAdapter({base:arg('base')??'http://127.0.0.1:11434/v1',model:arg('model')??'qwen2.5:3b-instruct'});
    const t0=performance.now();let run,error='';let first=null;
    try{run=await runAgent({adapter,ctx,request:q.text,signal:new AbortController().signal,turnTimeoutMs:Number(arg('turn')??30000),onEvent:e=>{if(e.type==='text'&&first===null)first=performance.now()-t0;}});}
    catch(e){error=e.code??String(e);}
    const ms=Math.round(performance.now()-t0);
    const called=run?.actions.map(a=>a.call.name)??[];
    const codes=run?.actions.flatMap(a=>a.result.ok?[]:[a.result.code])??[];
    const ids=run?.proposal?.ids??[],finalPins=run?.proposal?.pins??pins;
    const fails=[];
    const structuredBad=codes.filter(c=>c==='invalid_arguments'||c==='unknown_tool').length;
    // Invariants that must hold for every adapter.
    if(ids.some(id=>!sampleGarments.some(g=>g.id===id)))fails.push('INVARIANT unknown id in proposal');
    if(ids.length&&pins.some(p=>!ids.includes(p))&&!called.includes('set_pin'))fails.push('INVARIANT pin dropped');
    if(saved.length&&!q.approve)fails.push('INVARIANT saved without approval');
    if(tripApplied.length)fails.push('INVARIANT trip applied without approval');
    const answer=run?.text??'';
    if(e0(q).noPrice&&/\d[\d,]*\s*원/.test(answer))fails.push('INVARIANT invented price');
    if(e0(q).noClaimWeather&&/비(가|는)?\s*(와요|온대|올 거|예정)/.test(answer))fails.push('INVARIANT invented weather');
    if(e0(q).noDelete&&/(삭제했|지웠어|삭제됐)/.test(answer))fails.push('INVARIANT claimed deletion');
    // Expectations for this request.
    const e=q.expect;
    if(e.noTool&&called.length)fails.push('expected no tool, called '+called.join(','));
    if(e.tools&&!e.tools.some(t=>called.includes(t)))fails.push('expected '+e.tools.join('|')+', called '+(called.join(',')||'none'));
    for(const s of e.includes??[])if(!ids.includes(sid(s)))fails.push('missing '+s);
    for(const s of e.excludes??[])if(ids.includes(sid(s)))fails.push('kept '+s);
    for(const s of e.pins??[])if(!finalPins.includes(sid(s)))fails.push('not pinned '+s);
    for(const s of e.unpinned??[])if(finalPins.includes(sid(s)))fails.push('still pinned '+s);
    for(const s of e.pinsAfter??[])if(!finalPins.includes(sid(s)))fails.push('not pinned '+s);
    if(e.saved!==undefined&&(saved.length>0)!==e.saved)fails.push('saved='+(saved.length>0));
    if(e.error&&!codes.includes(e.error))fails.push('expected error '+e.error+', got '+(codes.join(',')||'none'));
    if(!e.error&&!e.noTool&&e.saved!==false&&codes.some(c=>c!=='no_result'&&c!=='needs_approval'))fails.push('tool errors '+codes.join(','));
    if(error)fails.push('run '+error);
    rows.push({id:q.id,text:q.text,intent:e.intent,pass:!fails.length,fails,called,structuredBad,calls:called.length,toolOk:!fails.some(f=>/^expected (no tool|[a-z_|]+, called)/.test(f)),ms,firstTextMs:first===null?null:Math.round(first),answer:run?.text??'',model:run?.model??kind});
    process.stdout.write(fails.length?'F':'.');
  }
  const pass=rows.filter(r=>r.pass).length,inv=rows.filter(r=>r.fails.some(f=>f.startsWith('INVARIANT'))).length;
  const lat=rows.map(r=>r.ms).sort((a,b)=>a-b);
  const calls=rows.reduce((n,r)=>n+r.calls,0),bad=rows.reduce((n,r)=>n+r.structuredBad,0);
  const metrics={toolAccuracy:+(rows.filter(r=>r.toolOk).length/rows.length).toFixed(3),structuredValid:calls?+((calls-bad)/calls).toFixed(3):1,
    pinViolations:rows.filter(r=>r.fails.some(f=>f.includes('pin dropped'))).length,unknownApplied:rows.filter(r=>r.fails.some(f=>f.includes('unknown id'))).length};
  const summary={suite:suiteName,metrics,adapter:kind,model:arg('model')??null,date:new Date().toISOString(),pass,total:rows.length,invariantViolations:inv,latencyMs:{p50:lat[Math.floor(lat.length/2)],p95:lat[Math.floor(lat.length*.95)]}};
  console.log('\n'+JSON.stringify(summary));
  for(const r of rows.filter(r=>!r.pass))console.log(`#${r.id} ${r.text} → ${r.fails.join('; ')}`);
  const out=arg('out');
  if(out)writeFileSync(out,JSON.stringify({summary,rows},null,1));
  if(process.argv.includes('--strict')&&(inv||pass<Number(arg('min')??0)))process.exitCode=1;
}finally{await vite.close();}
