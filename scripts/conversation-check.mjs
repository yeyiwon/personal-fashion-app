import assert from 'node:assert/strict';
import {createServer} from 'vite';

const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
try{
  const {classifyTurn,respond,RULE_SOURCE}=await vite.ssrLoadModule('/agent/conversationAgent.ts');
  const {validateBlock,validateBlocks}=await vite.ssrLoadModule('/agent/uiBlocks.ts');
  const ctx=await vite.ssrLoadModule('/agent/workContext.ts');
  const at='2026-12-01';
  const g=(id,category,name,color,extra={})=>({id,category,name,color,condition:'착용 중',price:null,createdAt:at,updatedAt:at,...extra});
  const garments=[
    g('knit','상의','네이비 메리노 니트','#293347',{material:'메리노 울'}),g('shirt','상의','아이보리 셔츠','#f1ead7'),
    g('jeans','하의','인디고 데님','#3b4a63'),g('slacks','하의','그레이 슬랙스','#838489'),
    g('sneaker','신발','화이트 스니커','#f4f4f2'),g('loafer','신발','블랙 로퍼','#202020'),
    g('coat','아우터','카멜 코트','#b68e61'),g('tote','가방','토트백','#574135'),
    g('wish','상의','크림 카디건','#eee0bb',{ownership:'candidate'}),
  ];
  const deps={garments,outfits:[{id:'o1',name:'a',garmentIds:['knit','jeans'],createdAt:at,updatedAt:at}],wear:[{id:'w',date:'2026-12-03',name:'',note:'',garmentIds:['knit']}],conditions:{occasion:'일상',weather:'선선함'}};
  const run=async(text,work,extra={},signal=new AbortController().signal)=>{
    const {scope}=classifyTurn(text,work);
    const snapshot={scope,work:scope==='task'?work:null,preferences:null,conversation:{id:'c',turns:[]}};
    let text_='',blocks=[],done;
    for await(const e of respond(text,snapshot,scope==='task'?work:null,{...deps,...extra},signal)){
      if(e.type==='text')text_+=e.delta;else if(e.type==='block')blocks.push(e.block);else done=e;
    }
    return {scope,text:text_,blocks,done};
  };

  // 1. Small talk stays small talk: no work context, no blocks, labelled as rules.
  const workspace={kind:'wardrobe-workspace',label:'옷장 · 네이비 메리노 니트',selection:{garmentId:'knit'},
    outfit:{ids:['knit','jeans','sneaker'],pinned:['knit'],origin:'draft'},revision:ctx.revisionOf(['knit','jeans','sneaker'],['knit'])};
  for(const t of ['안녕','고마워','오늘 너무 피곤하다','주말에 영화 볼까']){
    const r=await run(t,workspace);
    assert.equal(r.scope,'general',t);assert.equal(r.blocks.length,0,t);assert.equal(r.done.source,RULE_SOURCE);assert.equal(r.done.model,false);
    assert.ok(!/코디|옷장/.test(r.text)||t==='주말에 영화 볼까',t+' → '+r.text);
  }
  // 2. A task reads the work: the pinned knit stays and the answer is a verified outfit block.
  const pair=await run('이 옷이랑 어울리게 코디해 줘',workspace);
  assert.equal(pair.scope,'task');
  assert.equal(pair.blocks[0].type,'outfit');assert.ok(pair.blocks[0].ids.includes('knit'));
  assert.ok(pair.blocks[0].ids.every(id=>garments.find(x=>x.id===id).ownership!=='candidate'),'no wishlist in a look unless chosen');
  assert.equal(pair.blocks[0].revision,workspace.revision);
  // 3. One-piece swap: same category only, pins refuse.
  const swap=await run('신발 바꿔줘',workspace);
  assert.equal(swap.blocks[0].type,'candidates');assert.equal(swap.blocks[0].targetId,'sneaker');
  assert.ok(swap.blocks[0].ids.every(id=>garments.find(x=>x.id===id).category==='신발'));
  const pinned=await run('니트 바꿔줘',workspace);
  assert.equal(pinned.blocks.length,0);assert.match(pinned.text,/고정/);
  // 4. Palette, compare, describe, save, purchase.
  assert.equal((await run('이 니트랑 어울리는 색 알려줘',workspace)).blocks[0].type,'palette');
  assert.equal((await run('셔츠랑 비교해 줘',workspace)).blocks[0].type,'compare');
  assert.match((await run('이 옷 몇 번 입었어?',workspace)).text,/1번 입었/);
  const save=await run('이 코디 저장해 줘',workspace);
  assert.equal(save.blocks.length,0);assert.match(save.text,/저장 버튼/);
  const wishWork={kind:'wishlist',label:'위시리스트 · 크림 카디건',selection:{garmentId:'wish'},revision:ctx.revisionOf([])};
  const buy=await run('이거 살까?',wishWork);
  assert.equal(buy.blocks[0].type,'purchase-fit');assert.ok(buy.blocks[0].looks.every(l=>l.includes('wish')));
  // 5. Travel: the answer targets the trip day and uses its climate.
  const trip={kind:'travel',label:'제주 · 12월 17일',outfit:{ids:['shirt','slacks'],pinned:[],origin:'trip'},
    trip:{id:'t',destination:'제주',date:'2026-12-17',period:'day',climate:'추움',locked:false},revision:ctx.revisionOf(['shirt','slacks'])};
  const day=await run('이날 다른 코디로 바꿔줘',trip);
  assert.equal(day.blocks[0].type,'trip-day');assert.equal(day.blocks[0].date,'2026-12-17');
  assert.notEqual([...day.blocks[0].ids].sort().join(),['shirt','slacks'].join(),'a different look');
  // 6. Cancellation stops the turn.
  const controller=new AbortController();controller.abort();
  await assert.rejects(run('코디 추천해 줘',workspace,{},controller.signal));
  // 7. A connected model only rewords; blocks still come from the engines. A failing model falls back.
  const talker={id:'fake',label:'테스트 모델',locality:'device',available:async()=>true,
    async *run(req){assert.ok(req.system.includes('"scope":"task"'));assert.equal(req.tools.length,0);yield {type:'text',delta:'니트에 맞춰 골랐어요.'};yield {type:'done',finish:'stop'};}};
  const worded=await run('코디 추천해 줘',workspace,{adapter:talker});
  assert.equal(worded.text,'니트에 맞춰 골랐어요.');assert.equal(worded.done.source,'테스트 모델');assert.equal(worded.blocks[0].type,'outfit');
  // eslint-disable-next-line require-yield
  const broken={...talker,async *run(){throw new Error('down');}};
  assert.equal((await run('코디 추천해 줘',workspace,{adapter:broken})).done.source,RULE_SOURCE);
  // 8. Block validation: unknown types, invented IDs, pins outside the look, two tops, bad colors.
  assert.equal(validateBlock({type:'html',html:'<b>x</b>'},garments),null);
  assert.equal(validateBlock({type:'outfit',ids:['knit','ghost'],pinned:[],revision:''},garments),null);
  assert.equal(validateBlock({type:'outfit',ids:['knit','jeans'],pinned:['coat'],revision:''},garments),null);
  assert.equal(validateBlock({type:'outfit',ids:['knit','shirt'],pinned:[],revision:''},garments),null);
  assert.equal(validateBlock({type:'palette',base:'red',method:'톤온톤',colors:['#000000','#ffffff'],matches:[]},garments),null);
  assert.equal(validateBlock({type:'candidates',targetId:'sneaker',ids:['jeans'],revision:''},garments),null);
  assert.equal(validateBlock({type:'purchase-fit',candidateId:'knit',looks:[],pairs:1,categories:[]},garments),null);
  assert.equal(validateBlocks([{type:'outfit',ids:['knit','jeans'],pinned:['knit'],revision:'r'},{type:'x'}],garments).length,1);
  // 9. Context contract: newest publication wins, unpublishing falls back, small talk sends no work.
  ctx.publishWorkContext('page',{kind:'closet',label:'내 옷장',revision:''});
  ctx.publishWorkContext('ws',workspace);
  assert.equal(ctx.currentWorkContext().kind,'wardrobe-workspace');
  ctx.publishWorkContext('ws',null);
  assert.equal(ctx.currentWorkContext().kind,'closet');
  const general=JSON.parse(ctx.snapshotForModel({scope:'general',work:null,preferences:{stated:[{terms:['레드'],avoid:true}]},conversation:{id:'c',turns:[{role:'user',text:'안녕'}]}},()=>''));
  assert.equal(general.workspace,undefined);assert.equal(general.preferences,undefined);assert.equal(general.recent.length,1);
  const task=JSON.parse(ctx.snapshotForModel({scope:'task',work:workspace,preferences:null,conversation:{id:'c',turns:[]}},id=>garments.find(x=>x.id===id)?.name));
  assert.deepEqual(task.outfit.pinned,['knit']);assert.equal(task.selection.name,'네이비 메리노 니트');
  console.log('PASS conversation: small talk without work context, pinned task looks, one-piece swaps, palette/compare/describe/save/purchase, trip day, cancel, model wording with rule fallback, block validation, context contract');
}finally{await vite.close();}
