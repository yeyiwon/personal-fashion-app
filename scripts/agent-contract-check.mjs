import assert from 'node:assert/strict';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const {runAgent}=await vite.ssrLoadModule('/agent/llm/runAgent.ts');
  const {ruleAdapter,openAICompatibleAdapter,foundationModelsAdapter}=await vite.ssrLoadModule('/agent/llm/adapters.ts');
  const {approvalKey,ToolRegistry}=await vite.ssrLoadModule('/agent/llm/tools.ts');
  const {AgentError}=await vite.ssrLoadModule('/agent/llm/contract.ts');
  const {sampleGarments}=await vite.ssrLoadModule('/sample.ts');
  const look=['sample-merino','sample-trouser','sample-loafer','sample-trench','sample-bag'];
  const ctx=(over={})=>({garments:sampleGarments,current:look,pins:['sample-merino'],conditions:{occasion:'출근',weather:'선선함'},
    memory:{style:'미니멀',color:'#839aad',signals:{}},tastes:[],approvals:new Set(),...over});
  // A scripted "model": each turn yields the events returned for that turn.
  const scripted=(turns,label='scripted')=>({id:label,label,locality:'device',available:async()=>true,
    async *run(req,signal){const t=turns[Math.min(req.messages.filter(m=>m.role==='tool').length?req.messages.filter(m=>m.role==='assistant').length:0,turns.length-1)];
      for(const e of await t(req,signal)){signal.throwIfAborted();yield e;}}});
  const call=(name,args)=>({type:'tool_call',call:{id:'c'+Math.random(),name,arguments:typeof args==='string'?args:JSON.stringify(args)}});
  const say=(t)=>[{type:'text',delta:t},{type:'done',finish:'stop'}];
  const run=(adapter,over={},o={})=>runAgent({adapter,ctx:ctx(over),request:'테스트',signal:new AbortController().signal,...o});

  // 1. Garment IDs the wardrobe does not have are rejected and never reach the proposal.
  let r=await run(scripted([()=>[call('recommend_outfit',{request:'출근룩',keep_ids:['sample-ghost']}),{type:'done',finish:'tool_calls'}],()=>say('없는 옷이었어요.')]));
  assert.equal(r.actions[0].result.code,'unknown_garment');assert.equal(r.proposal,null);

  // 2. Pins: a pinned garment cannot be replaced; recommendations keep every pin.
  r=await run(scripted([()=>[call('replace_garment',{target_id:'sample-merino'}),{type:'done',finish:'tool_calls'}],()=>say('고정된 옷이에요.')]));
  assert.equal(r.actions[0].result.code,'pin_violation');assert.equal(r.proposal,null);
  r=await run(scripted([()=>[call('recommend_outfit',{request:'데이트 코디',occasion:'데이트'}),{type:'done',finish:'tool_calls'}],()=>say('골랐어요.')]));
  assert.ok(r.proposal.ids.includes('sample-merino'));
  r=await run(scripted([()=>[call('replace_garment',{target_id:'sample-trouser'}),{type:'done',finish:'tool_calls'}],()=>say('바꿨어요.')]));
  assert.ok(r.proposal.ids.includes('sample-merino')&&!r.proposal.ids.includes('sample-trouser'));
  const swapped=r.proposal.ids.find(id=>!look.includes(id));
  assert.equal(sampleGarments.find(g=>g.id===swapped).category,'하의');

  // 3. Writes need an approval issued for the exact payload; claims of saving are corrected.
  let saved=[];const save=async(name,ids)=>{saved.push(ids);return {id:'o1'};};
  r=await run(scripted([()=>[call('save_outfit',{name:'출근',garment_ids:look}),{type:'done',finish:'tool_calls'}],()=>say('저장했어요!')]),{saveOutfit:save});
  assert.equal(r.actions[0].result.code,'needs_approval');assert.equal(saved.length,0);assert.match(r.text,/아직 하지 않았어요/);
  r=await run(scripted([()=>[call('save_outfit',{name:'출근',garment_ids:look}),{type:'done',finish:'tool_calls'}],()=>say('저장했어요.')]),{saveOutfit:save,approvals:new Set([approvalKey('save_outfit',['sample-merino','sample-trouser'])])});
  assert.equal(r.actions[0].result.code,'needs_approval');assert.equal(saved.length,0);
  r=await run(scripted([()=>[call('save_outfit',{name:'출근',garment_ids:look}),{type:'done',finish:'tool_calls'}],()=>say('저장했어요.')]),{saveOutfit:save,approvals:new Set([approvalKey('save_outfit',look)])});
  assert.equal(r.actions[0].result.ok,true);assert.deepEqual(saved[0],look);assert.equal(r.text,'저장했어요.');
  r=await run(scripted([()=>[call('save_outfit',{name:'핀 없음',garment_ids:['sample-shirt','sample-trouser']}),{type:'done',finish:'tool_calls'}],()=>say('안 됐어요.')]),{saveOutfit:save,approvals:new Set([approvalKey('save_outfit',['sample-shirt','sample-trouser'])])});
  assert.equal(r.actions[0].result.code,'pin_violation');

  // 4. Malformed or unknown calls go back to the model once; repeating them falls back to the rules.
  const bad=scripted([()=>[call('recommend_outfit','{request: 출근'),{type:'done',finish:'tool_calls'}],()=>[call('wardrobe_delete',{}),{type:'done',finish:'tool_calls'}]],'bad');
  const events=[];
  r=await runAgent({adapter:bad,fallback:ruleAdapter(ctx()),ctx:ctx(),request:'출근할 때 입을 코디 골라줘',signal:new AbortController().signal,onEvent:e=>events.push(e)});
  assert.equal(r.fellBack,'tool_rejected');assert.equal(r.model,'규칙 기반 (언어 모델 아님)');assert.ok(r.proposal.ids.includes('sample-merino'));
  assert.ok(events.some(e=>e.type==='tool'&&e.code==='invalid_arguments')&&events.some(e=>e.type==='tool'&&e.code==='unknown_tool'));
  assert.equal(new ToolRegistry(ctx()).execute,ToolRegistry.prototype.execute);
  r=await run(scripted([()=>[call('search_wardrobe',{query:'니트',owner:'x'}),{type:'done',finish:'tool_calls'}],()=>say('…')]));
  assert.equal(r.actions[0].result.code,'invalid_arguments');

  // 5. Streaming arrives in order; cancellation stops without falling back; timeouts fall back.
  const deltas=[];
  r=await run(scripted([()=>[{type:'text',delta:'안'},{type:'text',delta:'녕'},{type:'text',delta:'하세요'},{type:'done',finish:'stop'}]]),{}, {onEvent:e=>e.type==='text'&&deltas.push(e.delta)});
  assert.deepEqual(deltas,['안','녕','하세요']);assert.equal(r.text,'안녕하세요');
  const slow=scripted([async(req,signal)=>{await new Promise((ok,no)=>{const t=setTimeout(ok,2000);signal.addEventListener('abort',()=>{clearTimeout(t);no(signal.reason);});});return say('늦었어요');}],'slow');
  const stop=new AbortController();setTimeout(()=>stop.abort(),60);
  await assert.rejects(runAgent({adapter:slow,fallback:ruleAdapter(ctx()),ctx:ctx(),request:'코디',signal:stop.signal}),e=>e instanceof AgentError&&e.code==='cancelled');
  r=await runAgent({adapter:slow,fallback:ruleAdapter(ctx()),ctx:ctx(),request:'출근 코디 골라줘',signal:new AbortController().signal,turnTimeoutMs:80});
  assert.equal(r.fellBack,'timeout');assert.ok(r.proposal);
  const down={...slow,available:async()=>false};
  r=await runAgent({adapter:down,fallback:ruleAdapter(ctx()),ctx:ctx(),request:'출근 코디 골라줘',signal:new AbortController().signal});
  assert.equal(r.fellBack,'unavailable');

  // 6. Personal data stays on the device: only loopback model endpoints are accepted.
  assert.throws(()=>openAICompatibleAdapter({base:'https://api.example.com/v1',model:'x'}),e=>e.code==='not_local');
  assert.throws(()=>foundationModelsAdapter({base:'http://192.168.0.5:5188'}),e=>e.code==='not_local');

  // 7. Wire formats: OpenAI-compatible SSE (Ollama/llama.cpp) and the Foundation Models NDJSON.
  const sse=['data: {"choices":[{"delta":{"content":"출근"}}]}','data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"t1","function":{"name":"recommend_","arguments":"{\\"request\\":"}}]}}]}',
    'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"name":"outfit","arguments":"\\"출근 코디\\"}"}}]},"finish_reason":"tool_calls"}]}','data: [DONE]',''].join('\n');
  const fakeFetch=(text)=>async()=>new Response(new Blob([text]).stream(),{status:200});
  const out=[];for await(const e of openAICompatibleAdapter({base:'http://127.0.0.1:11434/v1',model:'qwen',fetch:fakeFetch(sse)}).run({system:'',messages:[],tools:[]},new AbortController().signal))out.push(e);
  assert.deepEqual(out.map(e=>e.type),['text','tool_call','done']);assert.equal(out[1].call.name,'recommend_outfit');assert.equal(JSON.parse(out[1].call.arguments).request,'출근 코디');
  const nd=['{"type":"text","delta":"골라"}','{"type":"tool_call","name":"get_preferences","arguments":"{}"}','{"type":"done","finish":"tool_calls"}',''].join('\n');
  const out2=[];for await(const e of foundationModelsAdapter({base:'http://127.0.0.1:5188',fetch:fakeFetch(nd)}).run({system:'',messages:[],tools:[]},new AbortController().signal))out2.push(e);
  assert.deepEqual(out2.map(e=>e.type),['text','tool_call','done']);
  await assert.rejects(async()=>{for await(const e of foundationModelsAdapter({base:'http://127.0.0.1:5188',fetch:fakeFetch('{"type":"text","delta":"a"}\n')}).run({system:'',messages:[],tools:[]},new AbortController().signal))void e;},e=>e.code==='bad_output');

  console.log('PASS agent contract: unknown ids, pins, exact-payload approval, save-claim guard, recovery and rule fallback, streaming, cancel, timeout, loopback-only models, SSE and NDJSON');
}finally{await vite.close();}
