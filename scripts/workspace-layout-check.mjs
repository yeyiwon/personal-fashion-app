// STEP 07 Composable Space rules: purpose by count, gather/let go, limit, shelf order, notes from the style engine.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const L=await vite.ssrLoadModule('/ui/workspaceLayout.ts');
  assert.equal(L.purposeOf(1),'piece');assert.equal(L.purposeOf(2),'pair');assert.equal(L.purposeOf(5),'look');
  assert.deepEqual(L.toggleShelf(['a'],'b'),{ids:['a','b'],full:false});
  assert.deepEqual(L.toggleShelf(['a','b'],'a'),{ids:['b'],full:false});
  assert.deepEqual(L.toggleShelf(['a'],'a'),{ids:null,full:false},'letting go of the last piece closes the surface');
  const six=['1','2','3','4','5','6'];
  assert.deepEqual(L.toggleShelf(six,'7'),{ids:six,full:true},'limit holds and nothing is dropped silently');
  const g=(id,category,color,extra={})=>({id,name:id,category,color,...extra});
  assert.deepEqual(L.shelfOrder([g('s','신발','#111'),g('t','상의','#eee'),g('o','아우터','#333'),g('b','하의','#223')]).map(x=>x.id),['o','t','b','s']);
  const knit=g('knit','상의','#1f2433'),skirt=g('skirt','하의','#1c1c1e');
  const note=L.lookNote([knit,skirt]);
  assert.ok(note&&note.points<0,'near-equal darkness is reported as a caution first');
  assert.ok(L.pairReasons(g('a','상의','#f5f3ee'),g('b','하의','#2b3550')).length>=1);
  console.log('workspace layout checks: 8 passed');
}finally{await vite.close();}
