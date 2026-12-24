// STEP 04 Personal Intelligence checks: hard constraints, preference learning, memory, profile,
// shopping fit, backup merge and the agent tools that read them. No model, no network.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
let passed=0;const ok=async(name,fn)=>{await fn();passed++;console.log('✓ '+name);};
try{
  const {recommendLooks,lookShortfall}=await vite.ssrLoadModule('/lookEngine.ts');
  const T=await vite.ssrLoadModule('/tasteModel.ts');
  const M=await vite.ssrLoadModule('/memoryRecords.ts');
  const {styleProfile}=await vite.ssrLoadModule('/styleProfile.ts');
  const {purchaseFit}=await vite.ssrLoadModule('/shoppingIntelligence.ts');
  const {restorePersonal,collectPersonal}=await vite.ssrLoadModule('/personalBackup.ts');
  const {buildStyleMemory}=await vite.ssrLoadModule('/styleMemory.ts');
  const {buildAgentContext}=await vite.ssrLoadModule('/agent/llm/contextBuilder.ts');
  const {ToolRegistry}=await vite.ssrLoadModule('/agent/llm/tools.ts');
  const {sampleGarments}=await vite.ssrLoadModule('/sample.ts');
  const sid=s=>'sample-'+s;
  const G=sampleGarments;
  const cond={occasion:'일상',weather:'선선함'};
  const today='2026-12-07';
  const ids=l=>l.ids;

  await ok('hard: pins kept, excluded pieces never used, only owned when owned exists',async()=>{
    const wish=G.map(g=>g.id===sid('bomber')?{...g,ownership:'candidate'}:g);
    for(const look of recommendLooks(wish,cond,{locked:[sid('jeans')],exclude:[sid('merino'),sid('sneaker')]},3)){
      assert.ok(look.ids.includes(sid('jeans')));assert.ok(!look.ids.includes(sid('merino'))&&!look.ids.includes(sid('sneaker')));
      assert.ok(!look.ids.includes(sid('bomber')),'wishlist piece used while owned outerwear exists');
    }
    // a pinned piece wins over an exclusion of the same piece
    assert.ok(recommendLooks(G,cond,{locked:[sid('merino')],exclude:[sid('merino')]},1)[0].ids.includes(sid('merino')));
  });
  await ok('hard: an impossible request explains what is missing instead of inventing a piece',async()=>{
    const bottoms=G.filter(g=>g.category==='하의').map(g=>g.id),dress=G.filter(g=>g.category==='원피스').map(g=>g.id);
    const short=lookShortfall(G,{exclude:[...bottoms,...dress]});
    assert.deepEqual(short,['남은 하의를 모두 제외했어요']);
    assert.deepEqual(lookShortfall(G.filter(g=>g.category!=='하의'&&g.category!=='원피스')),['하의가 옷장에 없어요']);
    assert.deepEqual(lookShortfall(G),[]);
  });
  await ok('learning: action kinds weigh differently; wearing is weak, saving strong',async()=>{
    const worn=T.buildTaste([{kind:'worn',ids:[sid('merino')],at:today}],G,{today}).scores.get('g:'+sid('merino')).score;
    const saved=T.buildTaste([{kind:'saved',ids:[sid('merino')],at:today}],G,{today}).scores.get('g:'+sid('merino')).score;
    assert.ok(saved>worn*3,'one save should outweigh one wear several times');
    // worn every day for ten days still stays below three saves (habit is not taste)
    const tenWears=T.buildTaste(Array.from({length:10},(_,i)=>({kind:'worn',ids:[sid('merino')],at:'2026-12-0'+(i%7+1)})),G,{today});
    const threeSaves=T.buildTaste(Array.from({length:3},()=>({kind:'saved',ids:[sid('merino')],at:today})),G,{today});
    assert.ok(T.inferredPoints(tenWears,G)[sid('merino')]<T.inferredPoints(threeSaves,G)[sid('merino')]);
  });
  await ok('learning: one action moves a piece only a few points; evidence fades with time',async()=>{
    const one=T.inferredPoints(T.buildTaste([{kind:'saved',ids:[sid('trench')],at:today}],G,{today}),G);
    assert.ok(one[sid('trench')]>0&&one[sid('trench')]<6,'one save: '+one[sid('trench')]);
    const rejectOnce=T.inferredPoints(T.buildTaste([{kind:'rejected',ids:[sid('trench'),sid('jeans')],at:today}],G,{today}),G);
    assert.ok(rejectOnce[sid('trench')]>-6,'one rejection is small');
    const old=T.buildTaste([{kind:'saved',ids:[sid('trench')],at:'2026-06-01'}],G,{today}).scores.get('g:'+sid('trench')).score;
    const fresh=T.buildTaste([{kind:'saved',ids:[sid('trench')],at:today}],G,{today}).scores.get('g:'+sid('trench')).score;
    assert.ok(old<fresh*0.1,'six-month-old save decays');
    const capped=T.inferredPoints(T.buildTaste(Array.from({length:60},()=>({kind:'liked',ids:[sid('trench')],at:today})),G,{today}),G);
    assert.ok(capped[sid('trench')]<=24);
  });
  await ok('learning: stated taste outranks inferred; a suppressed inference never returns',async()=>{
    const events=Array.from({length:8},()=>({kind:'saved',ids:[sid('trench')],at:today}));
    const pts=T.inferredPoints(T.buildTaste(events,G,{today}),G);
    const memory=buildStyleMemory({notes:['트렌치는 싫어요'],inferred:pts,today});
    const looks=recommendLooks(G,cond,{memory},3);
    assert.ok(looks.every(l=>!l.ids.includes(sid('trench'))),'stated avoid wins over strong inferred like');
    const sup=T.buildTaste(events,G,{today,suppressed:['g:'+sid('trench')]});
    assert.equal(sup.scores.get('g:'+sid('trench')),undefined);
    assert.ok(!(sid('trench') in T.inferredPoints(sup,G))||Math.abs(T.inferredPoints(sup,G)[sid('trench')])<5);
  });
  await ok('learning: rejected looks are not offered again; the next ranking changes only a little',async()=>{
    const before=recommendLooks(G,cond,{memory:{}},3).map(ids);
    const after=recommendLooks(G,cond,{memory:{feedback:[{kind:'rejected',ids:before[0]}]}},3).map(ids);
    assert.ok(!after.some(l=>[...l].sort().join()===[...before[0]].sort().join()));
    const shared=after[0].filter(id=>before[0].includes(id)).length;
    assert.ok(shared>=1,'a single rejection should not discard the whole style');
  });
  await ok('learning: an explicit change applies on the next recommendation',async()=>{
    const navy=recommendLooks(G,cond,{memory:buildStyleMemory({notes:['네이비 좋아해요'],today})},3);
    assert.ok(navy.some(l=>l.ids.includes(sid('merino'))));
    const avoid=recommendLooks(G,cond,{memory:buildStyleMemory({notes:['네이비 싫어해요'],today})},3);
    assert.ok(avoid.every(l=>!l.ids.includes(sid('merino'))));
  });
  await ok('learning: events come from stored data, with omitted remembered looks left out',async()=>{
    const ev=T.eventsFrom({outfits:[{garmentIds:[sid('trench')],createdAt:'2026-12-01T00:00:00Z'}],favorites:[[sid('jeans')],[sid('skirt')]],omittedLooks:['look:'+sid('skirt')],
      wear:[{date:'2026-12-02',garmentIds:[sid('merino')]}],feedback:[{kind:'swapped',ids:[],removed:sid('loafer'),added:sid('sneaker')}],manual:{[sid('shirt')]:2}});
    const kinds=ev.map(e=>e.kind+':'+e.ids.join());
    assert.ok(kinds.includes('saved:'+sid('trench'))&&kinds.includes('saved:'+sid('jeans'))&&!kinds.includes('saved:'+sid('skirt')));
    assert.ok(kinds.includes('swapped_out:'+sid('loafer'))&&kinds.filter(k=>k==='swapped_in:'+sid('shirt')).length===2);
  });
  await ok('memory: relevant records only, muted ones never, inferred labelled',async()=>{
    const taste=T.buildTaste(Array.from({length:6},()=>({kind:'saved',ids:[sid('merino'),sid('trouser')],at:today})),G,{today});
    const rec=M.memoryRecords({notes:['와이드 팬츠 좋아해요','트렌치는 싫어요'],muted:['트렌치는 싫어요'],meta:{'와이드 팬츠 좋아해요':{createdAt:'2026-11-30',source:'user-said'}},
      wear:[{date:'2026-12-01',name:'출근',garmentIds:[sid('shirt')]}],trips:[{id:'t',destination:'교토',start:'2026-12-20',end:'2026-12-22'}],taste,garmentName:id=>G.find(g=>g.id===id)?.name});
    assert.ok(!rec.some(r=>r.text.includes('트렌치는 싫어요')));
    const trip=M.recall(rec,'여행 언제 가지?',{today});assert.equal(trip[0].record.type,'trip');
    const fit=M.recall(rec,'바지 핏 취향 기억나?',{today});assert.ok(fit.some(r=>r.record.text.includes('와이드')));
    assert.ok(M.recall(rec,'내 바지 취향 기억해?',{today}).some(r=>r.record.text.includes('와이드')),'synonym: 바지 → 팬츠');
    const wear=M.recall(rec,'지난주 출근 때 뭐 입었지',{today});assert.equal(wear[0].record.type,'wear');
    assert.ok(rec.filter(r=>r.type==='inferred-taste').every(r=>!r.confirmed&&/추정/.test(r.text)));
    assert.ok(M.memoryLines(M.recall(rec,'네이비 좋아하나',{today})).every(l=>l.startsWith('- ')));
    assert.equal(M.recall(rec,'안녕',{today}).length,0,'small talk recalls nothing');
  });
  await ok('memory: sensitive text is refused before storage',async()=>{
    for(const t of ['나 몸무게 52kg이야','키 163이라고 기억해','임신 중이라 편한 옷','교회 갈 때 입을 옷'])assert.ok(M.sensitiveKind(t),t);
    for(const t of ['와이드 팬츠 좋아해요','네이비 싫어해요','출근은 단정하게 입어'])assert.equal(M.sensitiveKind(t),null,t);
    assert.match(M.sensitiveReply('신체 치수'),/MY > 체형과 핏/);
  });
  await ok('profile: by situation and season, early data never shown as fact',async()=>{
    const early=styleProfile({garments:G,wear:[{date:'2026-12-01',garmentIds:[sid('shirt')]}],notes:[],muted:[],today});
    assert.equal(early.early,true);assert.equal(early.byOccasion['일상'].enough,false);assert.match(early.byOccasion['일상'].text,/일러요/);
    const wear=['2026-11-24','2026-11-25','2026-11-26','2026-11-27'].map(d=>({date:d,name:'출근',garmentIds:[sid('blazer'),sid('shirt'),sid('trouser'),sid('loafer')]}));
    const p=styleProfile({garments:G,wear,notes:['미니멀 좋아해요'],muted:[],today});
    assert.equal(p.byOccasion['출근'].enough,true);assert.match(p.byOccasion['출근'].text,/출근에는/);
    assert.ok(p.stated.some(l=>l.text==='미니멀 좋아해요'));assert.ok(p.bySeason['가을']);
  });
  await ok('shopping: wishlist fit compares owned clothes, separates estimate from record, no invented price',async()=>{
    const cand={...G.find(g=>g.id===sid('bomber')),ownership:'candidate',price:null};
    const inv=G.map(g=>g.id===cand.id?cand:g);
    const f=purchaseFit(cand,inv,{conditions:cond,notes:['세이지 싫어해요']});
    assert.equal(f.price,undefined);assert.ok(f.notes.some(n=>/가격은 확인되지 않았어요/.test(n)));
    assert.ok(f.notes.some(n=>/예상 활용도/.test(n)));assert.ok(f.sameCategory>=3&&!f.fillsGap);
    assert.ok(f.stated.avoids.includes('세이지'));
  });
  await ok('agent: profile, memory recall and purchase tools read personal data with labels',async()=>{
    const garments=G.map(g=>g.id===sid('bomber')?{...g,ownership:'candidate'}:g);
    const ctx=buildAgentContext({work:null,garments,outfits:[],wear:[],conditions:cond,approvals:new Set(),request:'내 바지 핏 취향 기억해?',
      preferences:{tastes:['와이드 팬츠 좋아해요']},personal:{notes:['와이드 팬츠 좋아해요'],muted:[],wear:[],today}});
    assert.ok(ctx.briefMemories.some(l=>l.includes('와이드')));
    const reg=new ToolRegistry(ctx);
    const prof=await reg.execute({id:'1',name:'get_style_profile',arguments:'{}'});assert.ok(prof.ok&&prof.data.lines.some(l=>l.basis==='stated'));
    const mem=await reg.execute({id:'2',name:'recall_memory',arguments:JSON.stringify({query:'핏'})});assert.ok(mem.ok&&mem.data.count>=1);
    const buy=await reg.execute({id:'3',name:'analyze_purchase',arguments:JSON.stringify({candidate_id:sid('bomber')})});
    assert.ok(buy.ok);assert.equal(buy.data.price,null);assert.match(buy.data.expected_note,/착용 기록이 아님/);
    assert.ok(reg.blocks.some(b=>b.type==='purchase-fit'&&b.notes?.length));
    const off=buildAgentContext({work:null,garments,outfits:[],wear:[],conditions:cond,approvals:new Set(),request:'핏',preferences:null,personal:{notes:['와이드 팬츠 좋아해요'],muted:[]}});
    assert.equal(off.recall,undefined,'personalization off: no memory access');
  });
  await ok('travel: each trip day gets its own look, locked and pinned pieces respected',async()=>{
    const locked=[sid('trench')];
    const days=[0,1,2].map(v=>recommendLooks(G,{occasion:'여행',weather:'추움'},{locked,variation:v},3)[v%3]?.ids??[]);
    assert.ok(days.every(d=>d.includes(sid('trench'))));
    assert.ok(new Set(days.map(d=>[...d].sort().join())).size>=2,'trip days should not all repeat');
  });
  await ok('backup: personalization merges without overwriting this device',async()=>{
    const store=new Map([['p.personal.agent.notes',JSON.stringify(['네이비 좋아해요'])],['p.personal.agent.memoryMeta',JSON.stringify({'네이비 좋아해요':{createdAt:'A',source:'user-said'}})]]);
    const st={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
    const changed=restorePersonal({'agent.notes':['네이비 좋아해요','와이드 좋아해요'],'agent.memoryMeta':{'네이비 좋아해요':{createdAt:'B'},'와이드 좋아해요':{createdAt:'C'}},'body.fitProfile':{chest:90}},'p.','personal',st);
    assert.deepEqual(JSON.parse(store.get('p.personal.agent.notes')),['네이비 좋아해요','와이드 좋아해요']);
    assert.equal(JSON.parse(store.get('p.personal.agent.memoryMeta'))['네이비 좋아해요'].createdAt,'A','existing value kept');
    assert.ok(!store.has('p.personal.body.fitProfile'),'body measurements are not restored from this section');
    assert.ok(changed.includes('agent.notes'));
    assert.deepEqual(Object.keys(collectPersonal('p.','personal',st)).sort(),['agent.memoryMeta','agent.notes']);
    // A damaged section used to restore and then blank every screen; now nothing is written.
    const before=JSON.stringify([...store]);
    const trip={id:'a',destination:'b',start:'2026-12-01',end:'2026-12-02',defaults:[],looks:{},packed:[],extra:[],excluded:[],messages:[]};
    for(const bad of [{'look.journeys':[null]},{'look.journeys':[{...trip,packed:null}]},{'agent.notes':[null]},{'look.plans':[{}]},{'look.feedback':[{kind:'rejected'}]},{'taste.events':{}},{'purchase.candidates':[{id:1}]},{'look-layouts':{draft:5}},{'agent.manual':[]},{laundry:{}}])
      assert.throws(()=>restorePersonal(bad,'p.','personal',st),/취소/,JSON.stringify(bad));
    assert.equal(JSON.stringify([...store]),before);
    assert.deepEqual(restorePersonal({'look.journeys':[trip],'look.plans':null},'p.','personal',st),['look.journeys']);
  });
  await ok('no model: everything above ran without a language model; performance within budget',async()=>{
    const big=Array.from({length:6},(_,k)=>G.map(g=>({...g,id:g.id+'-'+k}))).flat();
    const ev=Array.from({length:200},(_,i)=>({kind:['saved','worn','swapped_in','rejected'][i%4],ids:[big[i%big.length].id,big[(i*7)%big.length].id],at:'2026-11-'+String(1+i%28).padStart(2,'0')}));
    // Best of five: a busy machine slows single runs, a real regression slows all of them.
    let build=Infinity,rec=Infinity;
    for(let i=0;i<5;i++){
      let t=performance.now();const pts=T.inferredPoints(T.buildTaste(ev,big,{today}),big);build=Math.min(build,performance.now()-t);
      t=performance.now();recommendLooks(big,cond,{memory:{inferred:pts}},3);rec=Math.min(rec,performance.now()-t);
    }
    console.log(`  taste model ${big.length} pieces · 200 events ${build.toFixed(1)}ms · recommend ${rec.toFixed(1)}ms`);
    assert.ok(build<50&&rec<80);
  });
  console.log(`\n${passed} personal intelligence checks passed`);
}finally{await vite.close();}
