// Composition engine: scoring terms behave, continuity is preferred for like-for-like swaps, a clearly worse
// continuity is rejected, pinned (fixed) pieces never move, and the cost of scoring is small.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const v=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const C=await v.ssrLoadModule('/core/layout/composition.ts'),L=await v.ssrLoadModule('/outfitLayout.ts');
  const F={w:340,h:420};
  const centred=[{id:'a',x:170,y:210,w:120,h:160}],offset=[{id:'a',x:80,y:100,w:120,h:160}];
  assert.ok(C.scoreComposition(centred,F).terms.balance<C.scoreComposition(offset,F).terms.balance);
  const stacked=[{id:'a',x:170,y:210,w:120,h:160},{id:'b',x:170,y:210,w:120,h:160}];assert.ok(C.scoreComposition(stacked,F).terms.overlap>.9);
  const out=[{id:'a',x:330,y:210,w:120,h:160}];assert.ok(C.scoreComposition(out,F).terms.margin>0);
  assert.ok(C.scoreComposition(centred,{...F,reserved:[{x:0,y:250,w:340,h:170}]}).terms.reserved>0);
  const sh=(a,l=.1,t=.05,w=.8,h=.9)=>({aspect:a,left:l,top:t,width:w,height:h});
  const look=[{id:'trench',category:'아우터',shape:sh(.95)},{id:'shirt',category:'상의',shape:sh(.9)},{id:'skirt',category:'하의',shape:sh(.7)},{id:'shoe',category:'신발',shape:sh(1.4)},{id:'bag',category:'가방',shape:sh(.8)}];
  const first=L.composeBest(look,340,420,1);
  // like-for-like swap (skirt → jeans of similar silhouette): everything else stays put
  const swapped=look.map(p=>p.id==='skirt'?{id:'jeans',category:'하의',shape:sh(.62)}:p);
  const r=L.composeBest(swapped,340,420,1,{},'studio',first.layout);
  assert.equal(r.chosen,'continuity','swap keeps the composition ('+r.chosen+')');
  for(const id of ['trench','shirt','shoe','bag'])assert.deepEqual(r.layout[id],first.layout[id],id+' did not move');
  // previous layout that is clearly broken (everything piled in a corner) is NOT kept
  const broken=Object.fromEntries(Object.entries(first.layout).map(([id,p])=>[id,{...p,x:40,y:40}]));
  const r2=L.composeBest(look,340,420,1,{},'studio',broken);assert.notEqual(r2.chosen,'continuity','a bad previous layout is replaced');
  // fixed (pinned / hand-placed) pieces never move in any candidate
  const pinned={shirt:{x:200,y:120}};const r3=L.composeBest(swapped,340,420,1,pinned,'studio',first.layout);
  const sb=L.visibleBoxes(swapped,r3.layout).find(b=>b.id==='shirt');assert.ok(Math.abs(sb.x-200)<40&&Math.abs(sb.y-120)<40,'pinned shirt stays near its anchor');
  const t0=performance.now();for(let i=0;i<200;i++)L.composeBest(swapped,340,420,1,{},'studio',first.layout);const ms=(performance.now()-t0)/200;
  assert.ok(ms<5,'composeBest '+ms.toFixed(2)+'ms');
  console.log(`PASS composition engine: balance/overlap/margin/reserved terms, swap keeps the rest in place (continuity), broken previous replaced, pinned stays; composeBest ${ms.toFixed(2)}ms`);
}finally{await v.close();}
