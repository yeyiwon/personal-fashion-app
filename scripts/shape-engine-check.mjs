// Shape engine: SDF exactness, smooth union bridging, marching-squares loops/area, morph retarget continuity,
// control machine transitions; and per-frame cost of the CPU contour path.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const v=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const S=await v.ssrLoadModule('/core/shape/sdf.ts'),C=await v.ssrLoadModule('/core/shape/contour.ts'),M=await v.ssrLoadModule('/core/shape/morph.ts'),K=await v.ssrLoadModule('/core/interaction/controlMachine.ts');
  const box={cx:50,cy:20,hx:40,hy:14,r:14};
  assert.equal(S.sdRoundRect(50,20,box),-14);assert.ok(Math.abs(S.sdRoundRect(100,20,box)-10)<1e-9);assert.ok(Math.abs(S.sdRoundRect(50,44,box)-10)<1e-9);
  assert.ok(S.smin(1,1,4)<1,'smooth min bridges equal distances');assert.equal(S.smin(1,9,4),1);assert.equal(S.smin(3,2,0),2);
  // one pill: area ≈ exact rounded-rect area
  const pill=C.marchingSquares(S.unionField([box],8),0,0,100,40,1);assert.equal(pill.length,1);
  const exact=80*28-(4-Math.PI)*14*14;assert.ok(Math.abs(C.area(pill[0])-exact)/exact<.01,'area within 1%');
  // two pills far apart → two loops; 6px apart with k=12 → one bridged loop; k=0 → two
  const a={cx:30,cy:28,hx:24,hy:20,r:20},far={cx:140,cy:28,hx:24,hy:20,r:20},near={cx:84,cy:28,hx:24,hy:20,r:20};
  assert.equal(C.marchingSquares(S.unionField([a,far],12),0,0,180,56,2).length,2);
  assert.equal(C.marchingSquares(S.unionField([a,near],12),0,0,180,56,2).length,1,'close shapes merge');
  assert.equal(C.marchingSquares(S.unionField([a,near],0),0,0,180,56,2).length,2,'hard union keeps the 6px gap');
  assert.equal(C.marchingSquares(S.unionField([a,{...far,weight:0}],12),0,0,180,56,2).length,1,'weight 0 removes a shape');
  assert.match(C.toPath(pill),/^M[\d.]+ [\d.]+Q/);
  // morph: retarget mid-flight keeps position continuous
  const m=M.createMorph({p:{cx:30,cy:28,hx:24,hy:20,r:20}});M.retarget(m,{p:{cx:140,cy:28,hx:24,hy:20,r:20}});
  for(let i=0;i<6;i++)M.step(m,1/60);const mid=m.cur.p.cx,vel=m.vel.p.cx;assert.ok(mid>30&&mid<140&&vel>0);
  M.retarget(m,{p:{cx:30,cy:28,hx:24,hy:20,r:20}});M.step(m,1/60);assert.ok(Math.abs(m.cur.p.cx-mid)<vel/60+2,'no jump on reversal');
  let n=0;while(M.step(m,1/60)&&n<200)n++;assert.equal(m.cur.p.cx,30,'restores the original form');assert.ok(n<90,'settles in under 1.5s ('+n+' frames)');
  // new shape emerges from a neighbour
  M.retarget(m,{q:{cx:120,cy:28,hx:30,hy:20,r:20}},()=>({...m.cur.p,weight:0}));assert.equal(m.cur.q.cx,30);assert.equal(m.cur.q.weight,0);
  // control machine: same snapshot drives form and actions; unknown events ignored; back restores
  const def={initial:'idle',on:{idle:{open:(c)=>({to:'choosing',ctx:{...c,picked:[]}})},choosing:{pick:(c,e)=>({to:'choosing',ctx:{...c,picked:[...c.picked,e.id]}}),cancel:()=>({to:'idle',ctx:{picked:[]}})}}};
  let s=K.start(def,{picked:[]});s=K.send(def,s,{type:'pick',id:'x'});assert.equal(s.state,'idle','pick ignored while idle');
  s=K.send(def,s,{type:'open'});s=K.send(def,s,{type:'pick',id:'a'});s=K.send(def,s,{type:'pick',id:'b'});assert.deepEqual(s.ctx.picked,['a','b']);
  s=K.back(s);assert.deepEqual(s.ctx.picked,['a']);
  // cost: 3 shapes over a 358×72 bar at 2px, as the selection bar does each frame
  const shapes=[{cx:28,cy:36,hx:28,hy:28,r:28},{cx:170,cy:36,hx:100,hy:28,r:28},{cx:300,cy:36,hx:56,hy:28,r:28,weight:.6}];
  const t0=performance.now();let path='';for(let i=0;i<300;i++)path=C.toPath(C.marchingSquares(S.unionField(shapes,14),0,0,358,72,2));const ms=(performance.now()-t0)/300;
  assert.ok(ms<4,'contour per frame '+ms.toFixed(2)+'ms');
  console.log(`PASS shape engine: exact rounded-rect SDF, smooth union bridges/splits, marching-squares area within 1%, morph reversal without jump and restore, control machine; contour ${ms.toFixed(2)}ms/frame (node), path ${path.length} chars`);
}finally{await v.close();}
