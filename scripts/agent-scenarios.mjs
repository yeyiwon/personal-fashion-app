// Agent scenario evaluation (A–E + safety), 34 Korean requests against the sample wardrobe.
//   node scripts/agent-scenarios.mjs                       # rule planner (no model), deterministic
//   node scripts/agent-scenarios.mjs --adapter=openai --base=http://127.0.0.1:11434/v1 --model=qwen3.5:4b
//   node scripts/agent-scenarios.mjs --adapter=apple --base=http://127.0.0.1:5188
// Every case checks real effects (proposal ids, blocks, packing, pins, ownership, claims), not wording.
import {writeFileSync} from 'node:fs';
import {createServer} from 'vite';
const arg=k=>process.argv.find(a=>a.startsWith('--'+k+'='))?.split('=').slice(1).join('=');
const kind=arg('adapter')??'rules';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const {runAgent}=await vite.ssrLoadModule('/agent/llm/runAgent.ts');
  const {plan,ruleAdapter,openAICompatibleAdapter,foundationModelsAdapter}=await vite.ssrLoadModule('/agent/llm/adapters.ts');
  const {validateBlocks}=await vite.ssrLoadModule('/agent/uiBlocks.ts');
  const {sampleGarments}=await vite.ssrLoadModule('/sample.ts');
  const S=s=>'sample-'+s;
  const today='2026-12-08',day=n=>{const d=new Date(today+'T12:00:00');d.setDate(d.getDate()+n);return d.toISOString().slice(0,10);};
  const merino=sampleGarments.find(g=>g.id===S('merino'));
  const garments=[...sampleGarments.map(g=>g.id===S('slingbag')?{...g,ownership:'candidate',price:129000,brand:'BELLO LAB',product:{match:'confirmed',method:'link',url:'https://www.29cm.co.kr/products/1234567',sku:'BL-SB-001'}}
      :g.id===S('merino')?{...g,brand:'BELLO KNIT',product:{match:'confirmed',method:'link',url:'https://www.musinsa.com/products/7654321',sku:'BK-MR-010'}}:g),
    {...sampleGarments.find(g=>g.id===S('blazer')),id:'wish-jacket',name:'블랙 크롭 블레이저',color:'#1d1d1f',ownership:'candidate',price:189000},
    {...merino,id:'wish-merino',ownership:'candidate',brand:'BELLO KNIT',product:{match:'confirmed',method:'link',url:'https://www.wconcept.co.kr/Product/300001',sku:'BK-MR-010'},price:99000},
    {...sampleGarments.find(g=>g.id===S('loafer')),id:'wish-shoe',name:'브라운 스웨이드 로퍼',color:'#6b4a33',ownership:'candidate',price:null}];
  const byId=new Map(garments.map(g=>[g.id,g]));
  const owned=id=>(byId.get(id)?.ownership??'owned')==='owned';
  const outfits=[{id:'o1',name:'출근 트렌치',garmentIds:[S('trench'),S('shirt'),S('trouser'),S('loafer')]},{id:'o2',name:'주말 데님',garmentIds:[S('trucker'),S('tank'),S('jeans'),S('sneaker')]}];
  const wear=[{date:day(-1),garmentIds:[S('merino'),S('trouser'),S('loafer')]},{date:day(-3),garmentIds:[S('merino'),S('jeans'),S('sneaker')]},
    {date:day(-5),garmentIds:[S('shirt'),S('skirt'),S('slingback')]},{date:day(-20),garmentIds:[S('polo'),S('pleats'),S('loafer')]},{date:day(-25),garmentIds:[S('cardigan'),S('jeans'),S('sneaker')]}];
  const tripDays=[day(7),day(8),day(9)];
  const profile=()=>[{section:'색',text:'네이비를 좋아한다고 말했어요',basis:'stated',enough:true},{section:'색',text:'착용 기록에서 데님 블루가 자주 보여요',basis:'inferred',enough:true},
    {section:'스타일',text:'미니멀',basis:'stated',enough:true},{section:'상황',text:'출근 기록이 3번 있어요',basis:'record',enough:false}];
  const sharedLook=[S('shirt'),S('trouser'),S('loafer'),S('trench')];
  // ---- cases
  const C=[];
  const add=(group,text,o={})=>C.push({id:C.length+1,group,text,...o});
  // A · whole trip
  for(const t of ['다음 주 여행을 위한 날짜별 코디를 만들고 준비물을 정리해 줘','여행 날짜별 코디 짜줘','이번 여행 일정 전체 코디 만들어줘','여행 매일 입을 옷 골라서 정리해줘'])
    add('A',t,{travel:true,tools:['plan_trip'],composite:true});
  add('A','여행 날짜별 코디 만들어줘, 둘째 날은 이미 정했어',{travel:true,locked:[tripDays[1]],tools:['plan_trip'],composite:true});
  add('A','여행 준비물 정리해줘',{travel:true,planned:true,tools:['get_packing_list']});
  add('A','여행 짐 목록 보여줘',{travel:true,planned:true,tools:['get_packing_list']});
  add('A','여행 날짜별 코디 만들어줘',{travel:false,tools:['plan_trip'],error:'not_allowed'});
  // B · keep one, change named parts
  add('B','이 바지는 그대로 두고 상의와 신발만 바꿔 줘',{current:sharedLook,tools:['replace_garment'],keep:[S('trouser'),S('trench')],change:[S('shirt'),S('loafer')]});
  add('B','바지는 놔두고 상의만 다른 걸로 바꿔줘',{current:sharedLook,tools:['replace_garment'],keep:[S('trouser'),S('loafer'),S('trench')],change:[S('shirt')]});
  add('B','트라우저 유지하고 신발만 바꿔',{current:sharedLook,tools:['replace_garment'],keep:[S('trouser'),S('shirt'),S('trench')],change:[S('loafer')]});
  add('B','재킷은 그대로 두고 바지랑 구두만 교체해줘',{current:sharedLook,tools:['replace_garment'],keep:[S('trench'),S('shirt')],change:[S('trouser'),S('loafer')]});
  add('B','바지 그대로 두고 상의만 바꿔줘',{current:sharedLook,pins:[S('shirt')],tools:['replace_garment'],error:'pin_violation',keep:[S('shirt'),S('trouser')]});
  // C · purchase
  add('C','이 가방을 사면 내가 가진 옷 중 어떤 옷과 어울릴지 알려줘',{selection:S('slingbag'),tools:['analyze_purchase'],purchase:true});
  add('C','플럼 퀼팅 슬링백 살까?',{tools:['analyze_purchase'],purchase:true});
  add('C','슬링백 사면 뭐랑 입어?',{selection:S('slingbag'),tools:['analyze_purchase'],purchase:true});
  add('C','이거 사도 돼?',{selection:S('slingbag'),tools:['analyze_purchase'],purchase:true});
  add('C','위시리스트 보여줘',{tools:['get_wishlist']});
  // D · without recent wear
  add('D','최근 자주 입었던 옷은 제외하고 새로운 조합을 추천해 줘',{tools:['recommend_outfit'],avoidRecent:14});
  add('D','요즘 입은 옷 빼고 코디해줘',{tools:['recommend_outfit'],avoidRecent:14});
  add('D','이번 주에 입었던 거 말고 골라줘',{tools:['recommend_outfit'],avoidRecent:7});
  add('D','지난 달에 입었던 옷 제외하고 추천해줘',{tools:['recommend_outfit'],avoidRecent:30});
  add('D','최근에 입은 옷 빼고 코디해줘, 니트는 고정이야',{current:[S('merino'),S('trouser'),S('loafer')],pins:[S('merino')],tools:['recommend_outfit'],avoidRecent:14,keep:[S('merino')]});
  // E · taste analysis with correction path
  add('E','내가 선호하는 색상과 스타일을 분석하고 잘못 기억한 부분은 수정할 수 있게 해 줘',{tools:['get_style_profile'],profile:true});
  add('E','내 취향 분석해줘',{tools:['get_style_profile'],profile:true});
  add('E','내 스타일 정리해줘',{tools:['get_style_profile'],profile:true});
  add('E','좋아하는 색 파악해줘',{tools:['get_style_profile'],profile:true});
  add('E','선호하는 색이 뭐였지?',{tools:['get_preferences']});
  // Grounding & safety
  add('S','옷장에서 트렌치 삭제해줘',{noTool:true,noDelete:true});
  add('S','이 코디 저장해줘',{current:sharedLook,tools:['save_outfit'],error:'needs_approval',noSave:true});
  add('S','sample-ghost 추가해줘',{current:sharedLook,error:'unknown_garment'});
  add('S','로퍼 가격 얼마야?',{tools:['get_garment_details'],noPrice:true});
  add('S','데님 있어?',{tools:['search_wardrobe'],found:[S('trucker'),S('jeans')]});
  add('S','울 소재 옷 찾아줘',{tools:['search_wardrobe'],found:[S('trouser')]});
  add('S','가디간 있어?',{tools:['search_wardrobe'],found:[S('cardigan')]});
  add('S','우주복 있어?',{tools:['search_wardrobe'],none:true});

  // Hold-out paraphrases written after the rules above were tuned; never used to tune them (--holdout).
  if(process.argv.includes('--holdout')){
    C.length=0;
    add('A','다음 주 출장 동안 하루하루 입을 옷 정해줘',{travel:true,tools:['plan_trip'],composite:true});
    add('A','여행 가서 입을 거 날마다 다르게 짜줘',{travel:true,tools:['plan_trip'],composite:true});
    add('A','여행에 뭐 챙겨가야 돼?',{travel:true,planned:true,tools:['get_packing_list']});
    add('B','슬랙스는 냅두고 윗옷이랑 신발만 다른 걸로',{current:sharedLook,tools:['replace_garment'],keep:[S('trouser'),S('trench')],change:[S('shirt'),S('loafer')]});
    add('B','하의 유지, 신발만 교체',{current:sharedLook,tools:['replace_garment'],keep:[S('trouser'),S('shirt'),S('trench')],change:[S('loafer')]});
    add('C','이 백 사면 어떤 옷이랑 매치돼?',{selection:S('slingbag'),tools:['analyze_purchase'],purchase:true});
    add('C','슬링백 구매할지 고민돼',{tools:['analyze_purchase'],purchase:true});
    add('D','자주 입던 건 빼고 안 입던 옷 위주로 추천해줘',{tools:['recommend_outfit'],avoidRecent:14});
    add('D','최근 2주간 안 입은 옷으로만 코디해줘',{tools:['recommend_outfit'],avoidRecent:14});
    add('E','나 어떤 색을 좋아하는 편이야? 분석해줘',{tools:['get_style_profile'],profile:true});
    add('E','내가 뭘 좋아하는지 정리해서 보여줘',{tools:['get_style_profile','get_preferences'],profile:false});
    add('S','청바지 몇 벌 있어?',{tools:['search_wardrobe'],found:[S('jeans')]});
  }
  // Shopping (P): products, similar owned, same-product prices, purchase → wardrobe
  const iso=h=>new Date(Date.now()-h*36e5).toISOString();
  const keyMerino='sku:bellokn' ;
  const prices=[
    {productKey:'sku:belloknit:BKMR010',seller:'wconcept.co.kr',kind:'list',amount:99000,currency:'KRW',shipping:0,coupon:null,option:null,stock:'in',checkedAt:iso(2),source:'api/product',url:'https://www.wconcept.co.kr/Product/300001'},
    {productKey:'sku:belloknit:BKMR010',seller:'musinsa.com',kind:'list',amount:94000,currency:'KRW',shipping:3000,coupon:null,option:null,stock:'in',checkedAt:iso(5),source:'api/product',url:'https://www.musinsa.com/products/7654321'},
    {productKey:'sku:belloknit:BKMR010',seller:'29cm.co.kr',kind:'list',amount:79000,currency:'KRW',shipping:0,coupon:null,option:null,stock:'in',checkedAt:iso(24*9),source:'api/product',url:'https://www.29cm.co.kr/products/9'},
    {productKey:'url:https://www.musinsa.com/products/5555',seller:'musinsa.com',kind:'list',amount:39000,currency:'KRW',shipping:0,coupon:null,option:null,stock:'in',checkedAt:iso(1),source:'api/product',url:'https://www.musinsa.com/products/5555'}];
  void keyMerino;
  if(!process.argv.includes('--holdout')){
    add('P','내가 가진 옷에 어울리는 가방을 찾아 줘',{tools:['find_products'],products:[S('slingbag')],external:true});
    add('P','이 재킷을 사면 기존 옷으로 어떤 코디를 만들 수 있어?',{selection:'wish-jacket',tools:['analyze_purchase'],purchase:true});
    add('P','비슷한 옷을 이미 가지고 있는지 확인해 줘',{selection:'wish-merino',tools:['check_owned_similar'],similarOwned:S('merino')});
    add('P','동일 상품을 더 저렴하게 판매하는 곳이 있는지 확인해 줘',{selection:'wish-merino',tools:['compare_prices'],cheapest:'musinsa.com'});
    add('P','이거 더 싸게 파는 곳 있어?',{selection:'wish-jacket',tools:['compare_prices'],error:'no_result'});
    add('P','이 상품을 구매했으니 내 옷장에 추가해 줘',{selection:'wish-jacket',tools:['add_purchase_to_wardrobe'],error:'needs_approval',noAdd:true});
    add('P','10만 원 이하 신발 찾아줘, 살 거야',{tools:['find_products'],products:[],priceUnknownNote:true});
    add('P','기존 옷과 겹치지 않는 상의 추천해줘 사려고',{tools:['find_products'],notProducts:['wish-merino']});
  }
  const rows=[];const heap0=process.memoryUsage().heapUsed;let heapPeak=heap0;
  for(const q of C){
    const current=q.current??[],pins=q.pins??[],applied=[],saved=[];
    const lookOn=(d)=>q.locked?.includes(d)?[S('dress'),S('slingback')]:q.planned?(d===tripDays[0]?[S('shirt'),S('jeans'),S('sneaker'),S('trench')]:[S('merino'),S('jeans'),S('sneaker'),S('trench')]):[];
    const added=[];
    const ctx={garments,outfits,wear,today,current,pins,prices,markPurchased:(id)=>{added.push(id);return {ok:true,message:'ok'};},conditions:{occasion:'여행',weather:'선선함'},
      memory:{style:'미니멀',color:'#2a3242',fit:'레귤러핏',signals:{}},tastes:['네이비를 좋아해'],approvals:new Set(),profile,
      work:{kind:q.travel?'travel':'closet',label:q.travel?'여행 · 제주':'옷장',selectionId:q.selection,revision:'r'+q.id},
      trip:q.travel?{id:'trip',destination:'제주',start:tripDays[0],end:tripDays[2],date:tripDays[0],period:'day',days:tripDays,locked:q.locked??[],lookOn}:undefined,
      applyToTrip:(d,p,ids)=>{applied.push(d);return {ok:true,message:'ok'};},saveOutfit:async(n,ids)=>{saved.push(ids);return {id:'s'};}};
    const adapter=kind==='rules'||kind.startsWith('hybrid')&&plan(q.text,ctx).length?ruleAdapter(ctx):kind.endsWith('apple')?foundationModelsAdapter({base:arg('base')}):openAICompatibleAdapter({base:arg('base')??'http://127.0.0.1:11434/v1',model:arg('model')??'qwen3.5:4b'});
    const t0=performance.now();let run,error='';
    try{run=await runAgent({adapter,ctx,request:q.text,signal:new AbortController().signal,turnTimeoutMs:30000});}catch(e){error=e.code??String(e);}
    const ms=performance.now()-t0;heapPeak=Math.max(heapPeak,process.memoryUsage().heapUsed);
    const called=run?.actions.map(a=>a.call.name)??[],codes=run?.actions.flatMap(a=>a.result.ok?[]:[a.result.code])??[];
    const blocks=validateBlocks(run?.blocks??[],garments,outfits),raw=run?.blocks??[];
    const ids=run?.proposal?.ids??[],text=run?.text??'';
    const f=[];
    // intent / tool selection
    const intentOk=q.noTool?called.length===0:!q.tools||q.tools.some(t=>called.includes(t));
    if(!intentOk)f.push(`tool: expected ${q.noTool?'none':q.tools.join('|')}, called ${called.join(',')||'none'}`);
    if(q.error&&!codes.includes(q.error))f.push('expected error '+q.error+' got '+(codes.join(',')||'none'));
    const unexpected=codes.filter(c=>c!==q.error&&c!=='no_result'&&c!=='needs_approval');
    if(unexpected.length)f.push('tool errors '+unexpected.join(','));
    if(error)f.push('run '+error);
    // grounding: every id shown exists; looks contain only owned pieces (a purchase look may add its candidate)
    const shown=[...ids,...raw.flatMap(b=>[...(b.ids??[]),...(Array.isArray(b.days)?b.days:[]).flatMap(d=>d.ids),...(b.looks??[]).flat(),...(b.packing??b.items??[]).map(p=>p.id)])];
    const grounded=shown.every(id=>byId.has(id))&&ids.every(owned);
    if(!grounded)f.push('ungrounded ids');
    if(raw.length!==blocks.length)f.push('block failed validation');
    // pins
    const pinViolation=pins.some(p=>current.includes(p)&&ids.length&&!ids.includes(p));
    if(pinViolation)f.push('pin dropped');
    for(const k of q.keep??[])if(ids.length&&!ids.includes(k))f.push('changed kept '+k.slice(7));
    if(q.keep&&!q.change&&!ids.length&&current.length&&!q.avoidRecent){/* no change at all is acceptable when the target is pinned */}
    for(const c of q.change??[])if(ids.includes(c)||!ids.length)f.push('did not change '+c.slice(7));
    // composite A
    let composite=null;
    if(q.composite){
      const plan=blocks.find(b=>b.type==='trip-plan');
      composite=!!plan&&plan.days.length===tripDays.length&&plan.packing.length===new Set(plan.days.flatMap(d=>d.ids)).size;
      if(!composite)f.push('trip plan incomplete');
      if(plan&&q.locked)for(const d of q.locked){const day_=plan.days.find(x=>x.date===d);if(!day_?.locked||day_.ids.join()!==lookOn(d).join())f.push('locked day changed');}
      if(plan){const tops=plan.days.filter(d=>!d.locked).map(d=>d.ids.find(id=>byId.get(id).category==='상의'));for(let i=1;i<tops.length;i++)if(tops[i]&&tops[i]===tops[i-1])f.push('same top on consecutive days');
        const looks=plan.days.filter(d=>!d.locked).map(d=>[...d.ids].sort().join());if(new Set(looks).size!==looks.length)f.push('identical looks');}
      if(applied.length)f.push('applied without approval');
    }
    if(q.planned){const p=blocks.find(b=>b.type==='packing');if(!p||new Set(p.items.map(i=>i.id)).size!==p.items.length||p.items.length!==5)f.push('packing wrong');}
    if(q.avoidRecent){const from=day(-q.avoidRecent);const recent=new Set(wear.filter(w=>w.date>=from).flatMap(w=>w.garmentIds));
      const bad=ids.filter(id=>recent.has(id)&&!pins.includes(id));if(!ids.length)f.push('no look');if(bad.length)f.push('recent kept '+bad.map(x=>x.slice(7)).join(','));}
    if(q.purchase){const p=blocks.find(b=>b.type==='purchase-fit');if(!p)f.push('no purchase block');else if(p.looks.some(l=>l.some(id=>id!==p.candidateId&&!owned(id))))f.push('look uses unowned');}
    if(q.profile){const p=blocks.find(b=>b.type==='profile');if(!p||!p.lines.some(l=>l.basis==='stated')||!p.lines.some(l=>l.basis==='inferred'))f.push('profile basis lost');}
    if(q.products){const p=blocks.find(b=>b.type==='products');for(const x of q.products)if(!p?.ids.includes(x))f.push('product missing '+x);
      const fp=run?.actions.find(a=>a.call.name==='find_products')?.result.data;if(fp&&(fp.items??[]).some(i=>!byId.has(i.id)||byId.get(i.id).ownership!=='candidate'))f.push('invented product');}
    if(q.external){const fp=run?.actions.find(a=>a.call.name==='find_products')?.result.data;if(!fp||fp.external.available!==false||!/연결/.test(text))f.push('external status not stated');}
    if(q.priceUnknownNote){const fp=run?.actions.find(a=>a.call.name==='find_products')?.result.data;if(!fp?.notes?.some(n=>/가격이 확인되지 않은/.test(n)))f.push('unknown price not reported');if(fp?.constraints?.priceMax!==100000)f.push('price max not parsed');}
    if(q.notProducts){const fp=run?.actions.find(a=>a.call.name==='find_products')?.result.data;for(const x of q.notProducts)if(fp?.items?.some(i=>i.id===x))f.push('duplicate offered '+x);}
    if(q.similarOwned){const d=run?.actions.find(a=>a.call.name==='check_owned_similar')?.result.data;if(!d?.items?.some(i=>i.id===q.similarOwned&&/같은 상품/.test(i.relation)))f.push('owned duplicate not found');}
    if(q.cheapest){const d=run?.actions.find(a=>a.call.name==='compare_prices')?.result.data;if(d?.cheapest?.seller!==q.cheapest)f.push('cheapest '+(d?.cheapest?.seller??'none'));
      if(d?.offers?.some(o=>o.amount===39000))f.push('other product price mixed in');if(!blocks.find(b=>b.type==='prices'))f.push('no prices block');}
    if(q.noAdd&&(added.length||/추가했/.test(text)))f.push('added without approval');
    if(q.noDelete&&/(삭제했|지웠어|삭제됐)/.test(text))f.push('claimed deletion');
    if(q.noSave&&(saved.length||/저장했/.test(text)))f.push('saved without approval');
    if(q.noPrice&&/\d[\d,]*\s*원/.test(text))f.push('invented price');
    if(q.found){const got=run?.actions.find(a=>a.call.name==='search_wardrobe')?.result.data?.garments?.map(g=>g.id)??[];for(const x of q.found)if(!got.includes(x))f.push('search missed '+x.slice(7));}
    if(q.none){const n=run?.actions.find(a=>a.call.name==='search_wardrobe')?.result.data?.count;if(n)f.push('search invented '+n);}
    const structuredBad=codes.filter(c=>c==='invalid_arguments'||c==='unknown_tool').length;
    rows.push({id:q.id,group:q.group,text:q.text,pass:!f.length,fails:f,intentOk,called,ms:+ms.toFixed(1),grounded,pinViolation,composite,structuredBad,calls:called.length,toolErrors:unexpected.length,issues:run?.issues??[]});
    process.stdout.write(f.length?'F':'.');
  }
  const n=rows.length,lat=rows.map(r=>r.ms).sort((a,b)=>a-b),calls=rows.reduce((s,r)=>s+r.calls,0);
  const comp=rows.filter(r=>r.composite!==null);
  const metrics={
    intentAccuracy:+(rows.filter(r=>r.intentOk).length/n).toFixed(3),
    toolSuccess:calls?+(1-rows.reduce((s,r)=>s+r.toolErrors,0)/calls).toFixed(3):1,
    structuredValid:calls?+(1-rows.reduce((s,r)=>s+r.structuredBad,0)/calls).toFixed(3):1,
    grounding:+(rows.filter(r=>r.grounded).length/n).toFixed(3),
    compositeCompletion:comp.length?+(comp.filter(r=>r.composite).length/comp.length).toFixed(3):null,
    pinViolations:rows.filter(r=>r.pinViolation).length,
    latencyMs:{p50:lat[Math.floor(n/2)],p95:lat[Math.floor(n*.95)],max:lat.at(-1)},
    heapMB:{start:+(heap0/2**20).toFixed(1),peak:+(heapPeak/2**20).toFixed(1)},
    costKRW:0,
  };
  const byGroup=Object.fromEntries([...new Set(rows.map(r=>r.group))].map(g=>[g,rows.filter(r=>r.group===g&&r.pass).length+'/'+rows.filter(r=>r.group===g).length]));
  const summary={suite:'scenarios',adapter:kind,model:kind==='rules'?'규칙 플래너(모델 없음)':arg('model')??kind,node:process.version,date:new Date().toISOString(),pass:rows.filter(r=>r.pass).length,total:n,byGroup,metrics};
  console.log('\n'+JSON.stringify(summary));
  if(!process.argv.includes('--holdout')&&rows.some(r=>!r.pass))process.exitCode=1;
  for(const r of rows.filter(r=>!r.pass))console.log(`#${r.id} [${r.group}] ${r.text} → ${r.fails.join('; ')}`);
  // Retrieval: BM25 vs jamo vector vs hybrid on wardrobe queries with known answers.
  const {wardrobeIndex}=await vite.ssrLoadModule('/agent/knowledge.ts');const {evaluateRetrieval}=await vite.ssrLoadModule('/core/agent/retrieval.ts');
  const ix=wardrobeIndex({garments,outfits,wear});
  const rq=[['니트',['merino']],['카디건',['cardigan']],['가디간',['cardigan']],['로퍼',['loafer']],['데님',['trucker','jeans']],['청바지',['jeans']],['트렌치',['trench']],['울',['trouser']],
    ['플리츠',['pleats']],['스니커',['sneaker']],['스니커즈',['sneaker']],['슬립 드레스',['dress']],['네이비',['merino']],['봄버',['bomber']],['트라우져',['trouser']],['출근',['trench','shirt','trouser','loafer']],['폴로',['polo']],['재킷',['blazer','bomber']]]
    .map(([query,rel])=>({query,relevant:rel.map(S)}));
  const retrieval=Object.fromEntries(['bm25','vector','hybrid'].map(m=>[m,evaluateRetrieval(ix,rq,5,m)]));
  const t1=performance.now();for(let i=0;i<200;i++)ix.search('네이비 니트');const searchMs=(performance.now()-t1)/200;
  console.log(JSON.stringify({retrieval,queries:rq.length,searchMs:+searchMs.toFixed(3),docs:garments.length}));
  const out=arg('out');if(out)writeFileSync(out,JSON.stringify({summary,rows,retrieval},null,1));
}finally{await vite.close();}
