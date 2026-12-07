import assert from 'node:assert/strict';
import {createServer} from 'vite';

const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
try{
  const {recommendLooks,arrange,suggestions}=await vite.ssrLoadModule('/lookEngine.ts');
  const at='2026-12-01';
  const g=(id,category,name,color,extra={})=>({id,category,name,color,condition:'착용 중',price:null,createdAt:at,updatedAt:at,...extra});
  const cool={occasion:'일상',weather:'선선함'};
  const ids=look=>look.map(x=>x.id);
  const byCategory=look=>look.map(x=>x.category);

  // 1. Harmony of the whole outfit. The red knit and green slacks each score best alone
  //    (occasion + weather words), but together they clash; the beam keeps one and neutralizes the other.
  const clash=[
    g('red','상의','레드 니트','#c0262d'),g('ivory','상의','아이보리 티','#f1ead7'),
    g('green','하의','그린 데님','#1f8a3a'),g('black','하의','블랙 와이드 팬츠','#202020'),
    g('sneaker','신발','화이트 스니커','#f4f4f2'),
  ];
  const [best]=recommendLooks(clash,cool,{useWeather:true});
  assert.ok(!(best.ids.includes('red')&&best.ids.includes('green')),'clashing pair avoided: '+best.ids);
  assert.ok(best.reasons.some(r=>r.kind==='color'),'color reason present');

  // 2. Category structure: one top + one bottom (or a dress), outerwear only when it is not warm, no duplicates.
  const closet=[
    ...clash,g('dress','원피스','블랙 원피스','#1d1d1f'),g('coat','아우터','카멜 울 코트','#b68e61',{season:'겨울'}),
    g('linen','상의','리넨 반팔 셔츠','#e9e4d8',{season:'여름'}),g('loafer','신발','블랙 로퍼','#222222'),g('tote','가방','토트백','#574135'),
  ];
  for(const look of recommendLooks(closet,{occasion:'출근',weather:'추움'},{})){
    const cats=byCategory(look.items);
    assert.equal(new Set(cats).size,cats.length,'one piece per category');
    assert.ok(cats.includes('원피스')!==(cats.includes('상의')||cats.includes('하의')),'dress or separates');
    assert.ok(cats.includes('아우터'),'outerwear when cold');
  }
  for(const look of recommendLooks(closet,{occasion:'일상',weather:'따뜻함'},{}))assert.ok(!byCategory(look.items).includes('아우터'),'no outerwear when warm');

  // 3. Season: a summer-only linen shirt is not chosen for cold weather when another top exists.
  for(const look of recommendLooks(closet,{occasion:'일상',weather:'추움'},{}))assert.ok(!look.ids.includes('linen'));

  // 4. Pins stay in every look, and their reason comes first.
  const pinned=recommendLooks(closet,cool,{locked:['green']});
  assert.ok(pinned.every(l=>l.ids.includes('green')));
  assert.equal(pinned[0].reasons[0].kind,'pin');

  // 5. Owned pieces before wishlist; a pinned candidate is used without the candidate penalty.
  const wish=[...closet,g('wish','상의','아이보리 캐시미어 니트','#efe7d6',{ownership:'candidate'})];
  assert.ok(!recommendLooks(wish,cool,{})[0].ids.includes('wish'));
  assert.ok(recommendLooks(wish,cool,{candidates:'exclude'}).every(l=>!l.ids.includes('wish')));
  const trying=recommendLooks(wish,cool,{locked:['wish'],candidates:'exclude'})[0];
  assert.ok(trying.ids.includes('wish')&&!trying.reasons.some(r=>r.kind==='candidate'));

  // 6. Rotation and diversity: yesterday's top is ranked down; three looks are distinct.
  const today='2026-12-07';
  const worn={memory:{today,wear:[{date:'2026-12-06',garmentIds:['ivory','black']}]}};
  const rotated=recommendLooks(closet,cool,worn);
  assert.ok(!rotated[0].ids.includes('ivory'),'recently worn top moved down');
  assert.ok(rotated[0].reasons.length);
  const looks=recommendLooks(closet,cool,{},3);
  assert.equal(new Set(looks.map(l=>[...l.ids].sort().join())).size,looks.length);
  assert.ok(looks.length>=2);

  // 7. Stated taste outranks learned affinity, and the two are reported separately.
  const taste={signals:{red:24},memory:{explicit:[{terms:['레드'],avoid:true}]}};
  const told=recommendLooks(closet,cool,taste)[0];
  assert.ok(!told.ids.includes('red'),'avoided color stays out despite affinity');
  const liked=recommendLooks(closet,cool,{signals:{green:24}})[0];
  assert.ok(liked.ids.includes('green')&&liked.reasons.some(r=>r.kind==='inferred'&&r.ids.includes('green')));
  assert.ok(!liked.reasons.some(r=>r.kind==='explicit'));

  // 8. Feedback: a dismissed look is not offered again; a swapped-out pairing is ranked down.
  const first=recommendLooks(closet,cool,{})[0];
  const again=recommendLooks(closet,cool,{memory:{feedback:[{kind:'rejected',ids:first.ids}]}});
  assert.ok(again.every(l=>[...l.ids].sort().join()!==[...first.ids].sort().join()));
  const top=first.items.find(x=>x.category==='상의'),bottom=first.items.find(x=>x.category==='하의');
  if(top&&bottom){
    const other=closet.find(x=>x.category==='하의'&&x.id!==bottom.id);
    const swaps=[1,2,3].map(()=>({kind:'swapped',ids:[top.id,other.id],removed:bottom.id,added:other.id}));
    const fb=recommendLooks(closet,cool,{memory:{feedback:[...swaps,{kind:'swapped',ids:first.ids.map(id=>id===bottom.id?other.id:id),removed:bottom.id,added:other.id}]}})[0];
    assert.ok(!(fb.ids.includes(top.id)&&fb.ids.includes(bottom.id)),'swapped-out pairing avoided');
    const kept=recommendLooks(closet,cool,{locked:[top.id],memory:{feedback:swaps}})[0];
    assert.ok(kept.ids.includes(other.id)&&!kept.ids.includes(bottom.id),'pinned top now pairs with the chosen bottom');
    assert.ok(kept.reasons.some(r=>r.kind==='feedback'&&r.ids.includes(other.id)));
  }

  // 9. Every reason names real garments of that look; nothing invented.
  for(const look of [...looks,...rotated,told,liked])for(const r of look.reasons){
    assert.ok(r.ids.length&&r.ids.every(id=>look.ids.includes(id)),r.text);
    assert.ok(look.ids.every(id=>closet.some(x=>x.id===id)||id==='wish'));
  }

  // 10. Existing API: arrange/suggestions keep their shape; trip variations differ; deterministic.
  const trip=[0,1,2].map(v=>ids(arrange(closet,{occasion:'여행',weather:'선선함'},{variation:v,useWeather:false})));
  assert.ok(new Set(trip.map(t=>t.join())).size>1);
  assert.deepEqual(ids(arrange(closet,cool,{})),ids(arrange(closet,cool,{})));
  assert.deepEqual(suggestions(closet,cool,{}).map(ids),recommendLooks(closet,cool,{},3).map(l=>l.ids));
  assert.deepEqual(arrange([],cool,{}),[]);
  assert.deepEqual(arrange([g('only','신발','스니커','#ffffff')],cool,{}).map(x=>x.id),['only']);

  // 10b. Stored memory: a stated color ("버건디는 싫어요") matches by color name; swaps are bounded.
  const {buildStyleMemory,recordSwap,FEEDBACK_LIMIT}=await vite.ssrLoadModule('/styleMemory.ts');
  const wine=[...closet,g('burgundy','상의','울 니트','#773e4c')];
  const said=buildStyleMemory({notes:['버건디는 싫어요','오버핏은 좋아해요'],omitted:['오버핏은 좋아해요']});
  assert.deepEqual(said.explicit,[{terms:['버건디'],avoid:true}]);
  assert.ok(recommendLooks(wine,{occasion:'일상',weather:'추움'},{memory:said}).every(l=>!l.ids.includes('burgundy')));
  assert.ok(recommendLooks(wine,{occasion:'일상',weather:'추움'},{}).some(l=>l.ids.includes('burgundy')),'burgundy is otherwise a candidate');
  let log=[];for(let i=0;i<FEEDBACK_LIMIT+5;i++)log=recordSwap(log,['a','b'],'b','c'+i);
  assert.equal(log.length,FEEDBACK_LIMIT);assert.deepEqual(log.at(-1).ids,['a','c'+(FEEDBACK_LIMIT+4)]);
  assert.equal(recordSwap(log,['a'],'a','a'),log);

  // 11. Size: 120 pieces, beam search stays interactive.
  const palette=['#202020','#f1ead7','#293347','#c7b49b','#bb3238','#477453','#879ab0','#b68e61'];
  const cats=['상의','하의','아우터','신발','가방','원피스'];
  const large=Array.from({length:120},(_,i)=>g('x'+i,cats[i%6],['니트','셔츠','데님','코트','스니커','토트'][i%6]+i,palette[i%8]));
  const started=performance.now();
  for(let i=0;i<10;i++)recommendLooks(large,cool,{signals:{x3:10}});
  const ms=(performance.now()-started)/10;
  assert.ok(ms<60,'beam search '+ms.toFixed(1)+'ms');
  console.log(`PASS whole-outfit harmony, category and season constraints, pins, owned vs wishlist, rotation, distinct looks, stated vs learned taste, feedback, reason IDs, stored memory, legacy API, ${ms.toFixed(1)}ms for 120 pieces`);
}finally{await vite.close();}
