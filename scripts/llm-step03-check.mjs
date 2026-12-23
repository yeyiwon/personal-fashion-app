// STEP 03 checks with scripted adapters (no real model): router selection and consent, streaming,
// cancellation, timeouts, recovery, invalid ids, pins, approvals, usage logging and the server proxy.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
let passed=0;const ok=async(name,fn)=>{await fn();passed++;console.log('✓ '+name);};
try{
  const {ModelRouter,trimHistory,logUsage,readUsage}=await vite.ssrLoadModule('/agent/llm/router.ts');
  const {modelTurn}=await vite.ssrLoadModule('/agent/llm/agentTurn.ts');
  const {runAgent}=await vite.ssrLoadModule('/agent/llm/runAgent.ts');
  const {buildAgentContext,historyFrom}=await vite.ssrLoadModule('/agent/llm/contextBuilder.ts');
  const {openAICompatibleAdapter}=await vite.ssrLoadModule('/agent/llm/adapters.ts');
  const {sampleGarments}=await vite.ssrLoadModule('/sample.ts');
  const sid=s=>'sample-'+s;
  // A scripted model: each turn yields the given events; tool results come back as messages.
  const scripted=(turns,{available=true,id='fake',delay=0}={})=>{let i=0;return {id,label:'가짜 모델 '+id,locality:'device',
    available:async()=>available,
    async *run(req,signal){const t=turns[Math.min(i++,turns.length-1)];for(const e of t){if(delay)await new Promise((r,j)=>{const h=setTimeout(r,delay);signal.addEventListener('abort',()=>{clearTimeout(h);j(signal.reason);},{once:true});});signal.throwIfAborted();yield e;}}};};
  const text=s=>({type:'text',delta:s}),done={type:'done',finish:'stop'};
  const tool=(name,args)=>({type:'tool_call',call:{id:'c'+Math.random(),name,arguments:JSON.stringify(args)}});
  const ctx=(o={})=>({garments:sampleGarments,current:[sid('merino'),sid('trouser'),sid('loafer')],pins:[],conditions:{occasion:'일상',weather:'선선함'},
    memory:{style:'',color:'',signals:{}},tastes:[],approvals:new Set(),...o});
  const profile=(adapter,o={})=>({kind:'mac-local',adapter,capabilities:{tools:true,streaming:true,contextTokens:4096},cost:'free',external:false,priority:10,...o});
  const sig=()=>new AbortController().signal;
  const quiet=()=>{};

  await ok('router: priority, availability, consent and no metered fallback',async()=>{
    const down=scripted([],{available:false,id:'down'}),up=scripted([],{id:'up'}),ext=scripted([],{id:'ext'}),paid=scripted([],{id:'paid'});
    const profiles=[profile(down,{priority:1}),profile(up,{priority:5}),profile(ext,{kind:'external',external:true,priority:0}),profile(paid,{cost:'metered',priority:-1})];
    assert.equal((await new ModelRouter(profiles,{externalConsent:false}).select(sig())).profile.adapter.id,'up');
    assert.equal((await new ModelRouter(profiles,{externalConsent:true}).select(sig())).profile.adapter.id,'ext');
    assert.equal(await new ModelRouter([profile(down)],{externalConsent:true}).select(sig()),null);
    const r=new ModelRouter([profile(up)],{externalConsent:false});r.markFailed('up');assert.equal(await r.select(sig()),null);
  });
  await ok('context: history trimmed to budget, never starts with a tool turn',async()=>{
    const long=Array.from({length:40},(_,i)=>({role:i%2?'assistant':'user',content:'코디 이야기 '.repeat(30)}));
    const t=trimHistory(long,400);assert.ok(t.length<long.length&&t[0].role==='user');
    assert.ok(historyFrom(Array.from({length:30},()=>({question:'질문 '.repeat(50),answer:'답 '.repeat(50)})),300).length<10);
  });
  await ok('context builder: weather is never invented, trip and selection carried',async()=>{
    const c=buildAgentContext({work:{kind:'travel',label:'여행 · 교토',revision:'r',trip:{id:'t',destination:'교토',date:'2026-12-20',period:'day',climate:'추움',locked:false},
      actions:{trip:{start:'2026-12-20',end:'2026-12-22',days:['2026-12-20','2026-12-21','2026-12-22'],locked:[],lookOn:()=>[]}}},
      garments:sampleGarments,outfits:[],wear:[],conditions:{occasion:'일상',weather:'선선함'},preferences:null,approvals:new Set()});
    assert.equal(c.trip.days.length,3);assert.match(c.weather.label,/여행지 예보/);assert.deepEqual(c.memory.signals,{});
  });
  await ok('least worn: the record answers, by kind, and never names the most worn',async()=>{
    const {ruleAdapter}=await vite.ssrLoadModule('/agent/llm/adapters.ts');const shoes=sampleGarments.filter(g=>g.category==='신발'&&(g.ownership??'owned')==='owned');
    const wear=['2026-12-01','2026-12-02'].map(date=>({date,garmentIds:shoes.slice(1).map(g=>g.id)})),c=ctx({wear});
    const r=await modelTurn({router:new ModelRouter([profile(ruleAdapter(c))],{externalConsent:false}),ctx:c,request:'내가 가진 신발 중에 제일 손이 안 가는 거 뭐야?',history:[],signal:sig(),onStatus:quiet,onText:quiet,log:quiet});
    assert.match(r.run.text,new RegExp('가장 적은 옷은 '+shoes[0].name+'\\(0번\\)'));
  });
  await ok('streaming: text arrives in order and real status labels follow events',async()=>{
    const a=scripted([[tool('search_wardrobe',{query:'니트'}),{type:'done',finish:'tool_calls'}],[text('네이비 '),text('니트가 있어요.'),done]]);
    const statuses=[],deltas=[];const log=[];
    const r=await modelTurn({router:new ModelRouter([profile(a)],{externalConsent:false}),ctx:ctx(),request:'니트 있어?',history:[],signal:sig(),onStatus:s=>statuses.push(s),onText:d=>deltas.push(d),log:e=>log.push(e)});
    assert.equal(r.run.text,'네이비 니트가 있어요.');assert.deepEqual(deltas,['네이비 ','니트가 있어요.']);
    assert.deepEqual(statuses,['모델 확인 중','요청 이해 중','옷장 확인 중','요청 이해 중','응답 생성 중']);
    assert.equal(log[0].ok,true);assert.equal(log[0].costUSD,0);assert.deepEqual(log[0].tools,['search_wardrobe']);
  });
  await ok('cancel: aborting mid-stream throws cancelled and never falls back',async()=>{
    const a=scripted([[text('하나 '),text('둘 '),text('셋'),done]],{delay:40});const c=new AbortController();
    const p=modelTurn({router:new ModelRouter([profile(a)],{externalConsent:false}),ctx:ctx(),request:'안녕',history:[],signal:c.signal,onStatus:quiet,onText:()=>c.abort(),log:quiet});
    await assert.rejects(p,e=>e.code==='cancelled');
  });
  await ok('timeout: a stalled model becomes a failure the UI answers in rule mode',async()=>{
    const a=scripted([[text('...'),done]],{delay:200});
    const r=await runAgent({adapter:a,ctx:ctx(),request:'안녕',signal:sig(),turnTimeoutMs:50}).catch(e=>e);
    assert.equal(r.code,'timeout');
    const broken={...scripted([]),id:'broken',async *run(){yield* [];throw new Error("socket closed");}};
    const r2=new ModelRouter([profile(broken)],{externalConsent:false});
    const f=await modelTurn({router:r2,ctx:ctx(),request:'안녕',history:[],signal:sig(),onStatus:quiet,onText:quiet,log:quiet});
    assert.equal(f.failed,'가짜 모델 fake');assert.equal(await r2.select(sig()),null,'failed runtime is skipped until its cache expires');
  });
  await ok('recovery: one invalid id is returned to the model, which corrects itself',async()=>{
    const a=scripted([[tool('add_garment',{garment_id:'sample-ghost'}),{type:'done',finish:'tool_calls'}],[tool('add_garment',{garment_id:sid('scarf')}),{type:'done',finish:'tool_calls'}],[text('스카프를 더했어요.'),done]]);
    const r=await runAgent({adapter:a,ctx:ctx(),request:'스카프 더해줘',signal:sig()});
    assert.ok(r.proposal.ids.includes(sid('scarf')));assert.ok(!r.proposal.ids.includes('sample-ghost'));
  });
  await ok('invalid ids twice in a row stop the run; nothing nonexistent is ever proposed',async()=>{
    const a=scripted([[tool('replace_garment',{target_id:'nope'}),{type:'done',finish:'tool_calls'}]]);
    await assert.rejects(runAgent({adapter:a,ctx:ctx(),request:'바꿔',signal:sig()}),e=>e.code==='tool_rejected');
  });
  await ok('pins: removing or replacing a pinned piece is refused',async()=>{
    const a=scripted([[tool('remove_garment_from_outfit',{garment_id:sid('merino')}),{type:'done',finish:'tool_calls'}],[text('고정한 옷이라 뺄 수 없어요.'),done]]);
    const r=await runAgent({adapter:a,ctx:ctx({pins:[sid('merino')]}),request:'니트 빼줘',signal:sig()});
    assert.equal(r.proposal,null);assert.equal(r.actions[0].result.code,'pin_violation');
  });
  await ok('remove from outfit keeps the piece in the wardrobe',async()=>{
    const a=scripted([[tool('remove_garment_from_outfit',{garment_id:sid('loafer')}),{type:'done',finish:'tool_calls'}],[text('뺐어요.'),done]]);
    const c=ctx();const r=await runAgent({adapter:a,ctx:c,request:'로퍼 빼줘',signal:sig()});
    assert.equal(r.actions[0].result.data.still_in_wardrobe,true);assert.ok(c.garments.some(g=>g.id===sid('loafer')));
  });
  await ok('approvals: trip apply and save need the person; claims of doing it are corrected',async()=>{
    const applied=[];
    const trip={id:'t',destination:'교토',start:'2026-12-20',end:'2026-12-22',date:'2026-12-20',period:'day',days:['2026-12-20','2026-12-21','2026-12-22'],locked:[],lookOn:()=>[]};
    const a=scripted([[tool('apply_outfit_to_trip',{day_number:'2'}),{type:'done',finish:'tool_calls'}],[text('둘째 날에 적용했어요!'),done]]);
    const r=await runAgent({adapter:a,ctx:ctx({trip,applyToTrip:(...x)=>{applied.push(x);return {ok:true,message:''};}}),request:'둘째 날에 넣어줘',signal:sig()});
    assert.equal(applied.length,0);assert.match(r.text,/아직 적용하지 않았어요/);assert.equal(r.blocks.find(b=>b.type==='trip-day').date,'2026-12-21');
    const s=scripted([[tool('save_outfit',{name:'룩',garment_ids:[sid('merino'),sid('trouser'),sid('loafer')]}),{type:'done',finish:'tool_calls'}],[text('저장했어요.'),done]]);
    const r2=await runAgent({adapter:s,ctx:ctx({saveOutfit:async()=>{throw new Error('must not save');}}),request:'저장',signal:sig()});
    assert.match(r2.text,/저장은 아직/);
  });
  await ok('a model may not claim an edit or a count it never looked up',async()=>{
    const say=async t=>(await runAgent({adapter:scripted([[text(t),done]]),ctx:ctx(),request:'니트 없애줘',signal:sig()})).text;
    assert.match(await say('알겠어! 니트는 없애고 셔츠로 마무리했어.'),/아직 코디를 바꾸지 않았어요/);
    assert.match(await say('옷장에 있는 스커트는 3벌이야.'),/확인하지 못했어요/);
    assert.equal(await say('오늘은 푹 쉬어. 내일은 편하게 입자.'),'오늘은 푹 쉬어. 내일은 편하게 입자.');
  });
  await ok('weather unknown is reported as unknown',async()=>{
    const a=scripted([[tool('get_weather',{}),{type:'done',finish:'tool_calls'}],[text('확인한 날씨가 없어요.'),done]]);
    const r=await runAgent({adapter:a,ctx:ctx({weather:null}),request:'비 와?',signal:sig()});
    assert.equal(r.actions[0].result.data.known,false);
  });
  await ok('usage log is capped and readable',async()=>{
    const store=new Map();const st={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
    for(let i=0;i<230;i++)logUsage({at:i,model:'m',kind:'mac-local',ms:1,firstTextMs:null,inputTokens:1,outputTokens:1,tools:[],ok:true,costUSD:0},st);
    const rows=readUsage(st);assert.equal(rows.length,200);assert.equal(rows[0].at,30);
  });
  await ok('client adapter refuses provider URLs; external only through /api/llm',async()=>{
    assert.throws(()=>openAICompatibleAdapter({base:'https://generativelanguage.googleapis.com/v1beta/openai',model:'x'}));
    assert.throws(()=>openAICompatibleAdapter({base:'https://api.example.com/v1',model:'x',consentedProxy:true}));
    const seen=[];const f=async(url,init)=>{seen.push([url,init?.headers?.['X-Bello-Consent']]);return new Response(JSON.stringify({available:false}));};
    const a=openAICompatibleAdapter({base:'/api/llm',model:'server',consentedProxy:true,fetch:f});
    assert.equal(await a.available(sig()),false);assert.deepEqual(seen[0],['/api/llm/models','external']);
  });
  await ok('server proxy: off without config, consent required, key stays server-side',async()=>{
    const {default:handler}=await import('../server/llmProxy.js');
    const call=async(method,url,headers={},body='')=>{let status=0,out='';const h={};
      const req={method,url,headers,async *[Symbol.asyncIterator](){if(body)yield Buffer.from(body);}};
      const dec=new TextDecoder();const str=c=>typeof c==="string"?c:dec.decode(c,{stream:true});const res={set statusCode(v){status=v;},get statusCode(){return status;},setHeader:(k,v)=>{h[k]=v;},write:c=>{out+=str(c);},end:c=>{if(c)out+=str(c);}};
      await handler(req,res);return {status,out,h};};
    for(const k of ['LLM_BASE_URL','LLM_API_KEY','LLM_MODEL'])delete process.env[k];
    for(const route of ['models','chat/completions'])assert.equal((await import('../api/llm/'+route+'.js')).default,handler,'Vercel route');
    assert.deepEqual(JSON.parse((await call('GET','/api/llm/models')).out),{available:false});
    assert.equal((await call('POST','/api/llm/chat/completions',{'x-bello-consent':'external'},'{}')).status,503);
    Object.assign(process.env,{LLM_BASE_URL:'https://upstream.test/v1',LLM_API_KEY:'secret-key',LLM_MODEL:'free-model'});
    const models=await call('GET','/api/llm/models');assert.ok(!models.out.includes('secret-key'));
    assert.equal((await call('POST','/api/llm/chat/completions',{},'{"messages":[]}')).status,403);
    const real=globalThis.fetch;let sent;
    globalThis.fetch=async(url,init)=>{sent={url,init};return new Response('data: {"choices":[{"delta":{"content":"안녕"}}]}\n\ndata: [DONE]\n\n');};
    try{
      const r=await call('POST','/api/llm/chat/completions',{'x-bello-consent':'external'},JSON.stringify({model:'client-chosen-expensive',messages:[{role:'user',content:'hi'}]}));
      assert.equal(r.status,200);assert.match(r.out,/안녕/);assert.equal(JSON.parse(sent.init.body).model,'free-model','server decides the model');
      assert.equal(sent.init.headers.Authorization,'Bearer secret-key');
      globalThis.fetch=async()=>new Response('nope',{status:429});
      assert.equal((await call('POST','/api/llm/chat/completions',{'x-bello-consent':'external'},'{"messages":[{"role":"user","content":"hi"}]}')).status,429,'no retry, no paid fallback');
      const ask=(h={})=>call('POST','/api/llm/chat/completions',{'x-bello-consent':'external',...h},'{"messages":[{"role":"user","content":"hi"}]}');
      assert.equal((await ask({'sec-fetch-site':'cross-site'})).status,403,'other sites cannot spend the quota');
      assert.equal((await call('POST','/api/llm/chat/completions',{'x-bello-consent':'external'},'{"messages":[]}')).status,400);
      // The deployment identity token opens the gateway and is never sent anywhere else.
      globalThis.fetch=async(url,init)=>{sent={url,init};return new Response('data: [DONE]\n\n');};
      delete process.env.LLM_API_KEY;assert.equal((await ask({'x-vercel-oidc-token':'oidc'})).status,503);
      delete process.env.LLM_BASE_URL;assert.equal((await ask({'x-vercel-oidc-token':'oidc'})).status,200);
      assert.match(sent.url,/^https:\/\/ai-gateway\.vercel\.sh\/v1\//);assert.equal(sent.init.headers.Authorization,'Bearer oidc');
      const body=JSON.parse(sent.init.body);assert.equal(body.providerOptions.gateway.disallowPromptTraining,true);assert.ok(body.max_tokens<=1200);
      let last;for(let i=0;i<40;i++)last=(await ask({'x-vercel-oidc-token':'oidc'})).status;assert.equal(last,429,'per-minute cap');
    }finally{globalThis.fetch=real;for(const k of ['LLM_BASE_URL','LLM_API_KEY','LLM_MODEL'])delete process.env[k];}
  });
  console.log(`\n${passed} STEP 03 checks passed`);
}finally{await vite.close();}
