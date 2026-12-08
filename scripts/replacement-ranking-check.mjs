import assert from 'node:assert/strict';
import {createServer} from 'vite';

// Workspace "AI 수정" ranking: order comes only from named reasons tied to garment ids (no invented score).
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
try{
  const {rankByRelations,rankReplacements}=await vite.ssrLoadModule('/replacementRanking.ts');
  // CORE: summed relation points, stable on ties.
  const core=rankByRelations([{id:'a'},{id:'b'},{id:'c'}],[{id:'k'}],[c=>c.id==='b'?{kind:'color',text:'b',ids:[c.id],points:4}:null]);
  assert.deepEqual(core.map(r=>r.item.id),['b','a','c']);
  assert.equal(core[0].score,4);
  // PRODUCT: a beige shirt beside a beige trench outranks a vivid red knit, and says why.
  const kept=[{id:'trench',name:'크롭 트렌치',category:'아우터',color:'#b7aa94'}];
  const tops=[{id:'red',name:'레드 니트',category:'상의',color:'#c8102e'},{id:'beige',name:'베이지 셔츠',category:'상의',color:'#c9b89a'}];
  const ranked=rankReplacements(tops,kept);
  assert.equal(ranked[0].item.id,'beige');
  assert.ok(ranked[0].reasons.every(r=>r.ids.length>0&&r.text.length>0));
  // History is a capped tie-breaker that names the garment.
  const byHistory=rankReplacements(tops,[],{red:30});
  assert.equal(byHistory[0].item.id,'red');
  assert.equal(byHistory[0].score,6);
  assert.match(byHistory[0].reasons[0].text,/레드 니트/);
  console.log('✓ replacement ranking: relation order, explained reasons, capped history');
}finally{await vite.close();}
