import assert from 'node:assert/strict';
import {createServer} from 'vite';

const vite=await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
try{
  const {analyzeShopping,compareShoppingItems,shoppingTone,purchaseFacts}=await vite.ssrLoadModule('/shoppingIntelligence.ts');
  const item=(id,name,category,extra={})=>({id,name,category,color:'#202020',price:null,ownership:'owned',condition:'착용 중',...extra});
  const product={match:'confirmed',method:'link',url:'https://shop.example/items/tee',sku:'TEE_01',variant:'Black / S',colorName:'Black',currency:'USD',listedPrice:42};
  const candidate=item('wish','오버핏 티셔츠','상의',{ownership:'candidate',product,material:'코튼',season:'여름'});
  const top=item('top','오버핏 티셔츠','상의',{product:{...product,url:product.url+'?utm_source=mail'},material:'코튼',season:'여름'});
  const pants=item('pants','데님 팬츠','하의',{color:'#536a83'});
  const skirt=item('skirt','스커트','하의',{color:'#b2b1b0'});
  const shoe=item('shoe','스니커즈','신발');
  const coat=item('coat','겨울 코트','아우터');
  const repair=item('repair','수선 바지','하의',{condition:'수선 필요'});
  const otherWish=item('other','다른 후보','신발',{ownership:'candidate'});
  const owned=[top,pants,skirt,shoe,coat,repair,otherWish];
  assert.equal(compareShoppingItems(candidate,top).kind,'duplicate');
  const different={...top,product:{...product,variant:'Navy / M',colorName:'Navy'}};
  const comparison=compareShoppingItems(candidate,different);
  assert.equal(comparison.kind,'similar');
  assert.ok(comparison.differences.some(s=>s.includes('Navy')));
  assert.notEqual(compareShoppingItems(candidate,{...top,product:{...product,url:'https://other.example/items/tee'}}).kind,'duplicate');
  assert.notEqual(compareShoppingItems(candidate,{...top,product:{...product,match:'reference'}}).kind,'duplicate');
  assert.notEqual(compareShoppingItems({...candidate,product:{...product,sku:'',variant:''}},{...top,product:{...product,sku:'',variant:''}}).kind,'duplicate');
  assert.notEqual(compareShoppingItems({...candidate,product:{...product,selectedSize:'S'}},{...top,product:{...product,selectedSize:'L'}}).kind,'duplicate');
  assert.equal(compareShoppingItems(candidate,{...top,id:candidate.id}),undefined);
  assert.equal(compareShoppingItems(candidate,pants),undefined);
  assert.equal(compareShoppingItems(candidate,{...top,ownership:'temporary'}),undefined);
  const anonymous=item('a','후보','상의',{color:''});
  const b=item('b','보유품','상의',{color:''});
  assert.equal(compareShoppingItems(anonymous,b,0),undefined);
  assert.equal(shoppingTone({...b,photoUnavailable:true,color:'#a8aab0'}),'');
  assert.equal(compareShoppingItems({...candidate,product:undefined,material:undefined,style:'',name:'셔츠',color:''},
    {...top,product:undefined,material:undefined,style:'',name:'셔츠',color:''}).kind,'overlap');
  assert.ok(compareShoppingItems(candidate,top,0).reasons.some(s=>s.includes('두 사진')));
  assert.ok(!compareShoppingItems(candidate,top,NaN).reasons.some(s=>s.includes('두 사진')));

  const context={conditions:{occasion:'일상',weather:'따뜻함'},useWeather:true,pins:['pants'],expectedWears:12};
  const result=analyzeShopping(candidate,owned,context);
  assert.equal(result.verdict.kind,'skip');
  assert.deepEqual(result.price,{amount:42,currency:'USD',source:'저장한 판매처 표시 가격'});
  assert.deepEqual(result.costPerWear,{amount:3.5,currency:'USD',wears:12});
  for(const look of [...result.simulations,...result.alternatives]){
    assert.ok(look.ids.includes('pants'));
    assert.ok(!look.ids.some(id=>['other','repair','coat'].includes(id)));
    assert.equal(new Set(look.ids).size,look.ids.length);
  }
  assert.ok(result.simulated.ids.includes(candidate.id) && !result.alternative.ids.includes(candidate.id));
  assert.ok(result.alternative.ids.includes(top.id));
  assert.equal(analyzeShopping(candidate,owned,{...context,pins:['top']}).simulated.ids.length,0);
  assert.equal(analyzeShopping(candidate,owned,{...context,pins:['stale']}).alternative.ids.length,0);
  assert.ok(analyzeShopping(candidate,owned,{...context,pins:['coat']}).simulated.ids.includes('coat'));
  const dress=item('dress','원피스','원피스');
  const bag=item('test-bag','시험용 가방','가방',{ownership:'candidate'});
  const asked=analyzeShopping(bag,[...owned,dress],{conditions:{occasion:'일상',weather:'따뜻함'},useWeather:true,request:'추운 날 데이트에 들 가방일까?'});
  assert.ok(asked.simulated.ids.includes('coat')&&asked.simulated.ids.includes('dress'));
  const hot=analyzeShopping(bag,[...owned,dress],{conditions:{occasion:'데이트',weather:'추움'},useWeather:true,request:'데이트 말고 더운 날 출근용으로 쓸까?'});
  assert.ok(hot.simulated.ids.includes('pants')&&!hot.simulated.ids.includes('coat')&&!hot.simulated.ids.includes('dress'));
  assert.ok(analyzeShopping(candidate,[pants]).simulated.ids.includes('pants'));
  assert.equal(analyzeShopping(candidate,[pants]).verdict.kind,'consider');
  assert.equal(analyzeShopping(candidate,[repair,otherWish]).verdict.kind,'hold');
  assert.equal(analyzeShopping({...candidate,category:'원피스'},[]).simulated.ids.length,0);
  for(const wears of [undefined,0,-1,0.5,NaN,Infinity])assert.equal(analyzeShopping(candidate,owned,{expectedWears:wears}).costPerWear,undefined);
  assert.equal(analyzeShopping({...candidate,product:{...product,currency:''}},owned,context).costPerWear,undefined);
  assert.equal(analyzeShopping({...candidate,product:{...product,match:'reference'}},owned,context).price,undefined);
  assert.equal(analyzeShopping({...candidate,price:0},owned,context).costPerWear.amount,0);

  const inStorage={...pants,condition:'보관 중'};
  assert.equal(analyzeShopping(candidate,[inStorage]).simulated.ids.length,0);
  const coatCandidate={...coat,ownership:'candidate'};
  const measured={coat:{size:'L',unit:'cm',values:{chestRound:100}},top:{size:'S',unit:'cm',values:{chestFlat:54}}};
  const layering=analyzeShopping(coatCandidate,[top,pants],{measured,pins:['top']});
  assert.ok(layering.simulated.fitNote?.includes('8 cm'));
  assert.equal(analyzeShopping(coatCandidate,[top,pants]).simulated.fitNote,undefined);

  const today='2026-12-04';
  const wear=['2026-12-01',today,'2027-01-01'].map(date=>({id:date,date,garmentIds:['top','pants']}));
  const personal={today,learn:true,preferences:{style:'미니멀',color:'#202020'},wear,notes:['오버핏을 좋아해요','레드는 싫어해요'],omitted:['레드는 싫어해요']};
  const learned=analyzeShopping(candidate,owned,personal);
  assert.ok(learned.formula.includes('2일'));
  assert.ok(learned.styleReasons.some(s=>s.includes('반복된')));
  assert.ok(learned.declared.includes('오버핏 선호')&&!learned.declared.some(s=>s.includes('레드')));
  assert.equal(analyzeShopping(candidate,owned,{...personal,learn:false}).formula,undefined);
  assert.equal(analyzeShopping(candidate,owned,{...personal,request:'평소와 다른 스타일'}).formula,undefined);
  const privateLook=analyzeShopping(candidate,owned,{...personal,personalize:false});
  assert.deepEqual(privateLook.declared,[]);
  assert.deepEqual(privateLook.styleReasons,[]);
  assert.equal(privateLook.formula,undefined);
  const colors=analyzeShopping(candidate,[{...top,product:undefined},pants],{availableColors:['Black','Navy','Navy']});
  assert.deepEqual(colors.otherColors,['Navy']);
  assert.equal(colors.verdict.title,'다른 색상도 비교해 보세요');
  const facts=Object.fromEntries(purchaseFacts(candidate,analyzeShopping(candidate,owned).price).map(f=>[f.label,f]));
  assert.equal(facts['상품'].known,true);assert.match(facts['가격'].value,/42 USD/);assert.equal(facts['색상'].value,'Black · 판매처 옵션');
  assert.equal(facts['실측'].value,'미확인');
  const bare=Object.fromEntries(purchaseFacts(item('b','후보','상의',{ownership:'candidate'})).map(f=>[f.label,f]));
  assert.ok(['상품','가격','소재','실측'].every(k=>bare[k].value==='미확인'&&!bare[k].known));
  assert.match(bare['색상'].value,/판매처 옵션 미확인/);assert.equal(bare['색상'].known,false);
  const pairs=analyzeShopping(candidate,owned).comparisons;
  assert.ok(pairs.length>0);
  assert.equal(new Set(pairs.map(p=>JSON.stringify([...p.withItem.ids].sort()))).size,pairs.length);
  for(const pair of pairs){
    assert.deepEqual(pair.substitute?.ids,pair.withItem.ids.map(id=>id===candidate.id?top.id:id));
  }
  for(const state of [{washing:true},{packedFor:['trip']},{condition:'수선 필요'}]){
    const report=analyzeShopping(candidate,[{...top,...state},pants,otherWish]);
    assert.equal(report.coverage.replaceable,0);
    assert.ok(report.comparisons.length && report.comparisons.every(pair=>!pair.substitute));
    assert.deepEqual(analyzeShopping(candidate,[{...pants,...state}]).missing,['하의']);
  }
  assert.deepEqual(analyzeShopping(candidate,[]).comparisons,[]);
  assert.deepEqual(analyzeShopping(candidate,[item('dress','원피스','원피스')]).missing,[]);
  const history={learn:true,today:'2026-12-15',wear:['2026-12-15','2026-12-15','2026-11-16','2026-11-15','2026-12-16'].map(date=>({date,garmentIds:['top']}))};
  const coverage=analyzeShopping(candidate,owned,history).coverage;
  assert.equal(coverage.checked,pairs.length);
  assert.equal(coverage.replaceable,pairs.length);
  assert.equal(coverage.substituteId,'top');
  assert.equal(coverage.wornDays,2);
  for(const change of [{personalize:false},{learn:false},{wear:[]}]){
    assert.equal(analyzeShopping(candidate,owned,{...history,...change}).coverage.wornDays,undefined);
  }
  assert.equal(analyzeShopping(candidate,owned,{...history,wear:[{date:history.today,garmentIds:['pants']}]}).coverage.wornDays,0);
  const snapshot=item('photo','첨부한 상품 사진','상의',{ownership:'temporary',product:{method:'photo',match:'unidentified'}});
  const snap=analyzeShopping(snapshot,[top,pants],{visualDistances:{top:0.04}});
  assert.equal(snap.matches[0]?.kind,'similar');
  assert.equal(snap.coverage.replaceable,1);
  assert.equal(snap.verdict.kind,'hold');
  const weak=analyzeShopping(item('A','셔츠','상의',{color:''}),[item('B','셔츠','상의',{color:''}),pants]);
  assert.equal(weak.matches[0]?.kind,'overlap');
  assert.equal(weak.coverage.replaceable,0);
  assert.equal(weak.verdict.kind,'hold');
  const chest=chestRound=>({unit:'cm',size:'M',values:{chestRound}});
  const jacket=item('want','재킷','아우터',{ownership:'candidate'});
  const layers=[item('have','재킷','아우터'),top,item('large','셔츠','상의'),pants];
  const partial=analyzeShopping(jacket,layers,{measured:{want:chest(120),have:chest(100),top:chest(90),large:chest(110)}});
  assert.equal(partial.coverage.checked,2);
  assert.equal(partial.coverage.replaceable,1);
  assert.equal(partial.verdict.kind,'hold');
  console.log('PASS shopping identity, variant conflicts, measured photo support, real owned outfits, pins, weather, preferences, confirmed colors, cost per wear');
}finally{await vite.close();}
