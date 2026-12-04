import assert from 'node:assert/strict';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
try{
  const {proposeRegions,normalizedBox,reconstructReference,referenceIdentity,referenceSummary}=await vite.ssrLoadModule('/referenceStyling.ts');
  const w=100,h=100,pixels=new Uint8ClampedArray(w*h*4).fill(255);
  for(const [x,y,width,height,c] of [[10,12,35,32,25],[52,52,22,39,69]]){
    for(let j=y;j<y+height;j++)for(let i=x;i<x+width;i++)pixels.set([c,35,100,255],4*(j*w+i));
  }
  const regions=proposeRegions(pixels,w,h);
  assert.equal(regions.length,2);
  assert.ok(regions[0].x<.11 && regions[0].x+regions[0].width>=.45);
  assert.deepEqual(proposeRegions(new Uint8ClampedArray(w*h*4).fill(255),w,h),[]);
  assert.equal(normalizedBox(.1,.1,.1,.8),undefined);
  assert.deepEqual(normalizedBox(1,1,-1,0),{x:0,y:0,width:1,height:1});
  const region=(id,category,extra)=>({id,category,box:regions[0],color:'#202020',confirmed:true,origin:'manual',...extra});
  const top=region('r1','상의',{name:'오버핏 셔츠',shape:'오버핏',layer:'안쪽'}),bottom=region('r2','하의',{name:'바지',box:regions[1]});
  const item=(id,category,name,extra={})=>({id,name,category,color:'#202020',condition:'착용 중',...extra});
  const wardrobe=[item('repair','하의','바지',{condition:'수선 필요'}),item('wish','상의','오버핏 셔츠',{ownership:'candidate'}),item('wide','상의','오버핏 셔츠'),
    item('plain','상의','니트',{color:'#decc8b'}),item('pants','하의','바지')];
  const conditions={weather:'선선함',occasion:'일상'};
  const look=reconstructReference([top,bottom],wardrobe,conditions,[]);
  assert.deepEqual(look.ids,['wide','pants']);
  assert.ok(look.rows[0].reasons.some(r=>r.includes('오버핏')));
  assert.deepEqual(reconstructReference([top,bottom],wardrobe,conditions,['plain']).ids,['plain','pants']);
  assert.deepEqual(reconstructReference([top],wardrobe,conditions,['stale']).ids,[]);
  assert.equal(reconstructReference([top],wardrobe.filter(g=>g.category==='하의'),conditions,[]).rows[0].itemId,undefined);
  assert.deepEqual(reconstructReference([{...top,confirmed:false}],wardrobe,conditions,[]).rows,[]);
  assert.deepEqual(referenceSummary([{...top,confirmed:false}]),[]);
  assert.ok(referenceSummary([top,bottom]).some(s=>s.includes('영역 높이')));
  assert.equal(referenceIdentity({sku:'ABC-2',brand:'Brand'},'ABC-2','brand'),'model');
  assert.equal(referenceIdentity({sku:'ABC-2'},'ABC-2','other'),'sku');
  assert.equal(referenceIdentity({sku:'ABC2'},'ABC-2','brand'),undefined);
  console.log('PASS real region bounds, keypoint normalization, verified owned item selections, pins, unconfirmed and missing evidence, source identity');
}finally{await vite.close();}
