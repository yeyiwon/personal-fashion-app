// YEIWON CORE interaction physics: spring settles without jump from any velocity, rubberband, flick projection, snap, arc.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const v=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error'});
try{
  const P=await v.ssrLoadModule('/core/interaction/physics.ts');
  const k=P.springKeyframes(0,100,0,P.SPRINGS.snap);assert.equal(k.at(-1),100);assert.ok(Math.max(...k)<=100.5,'snap spring does not overshoot visibly');assert.ok(k.length<80,'settles within ~1.3s at 60fps');
  const r=P.springKeyframes(0,100,0,P.SPRINGS.release);assert.ok(Math.max(...r)>100,'release spring has a little give');
  // interrupt: retarget mid-flight keeps position continuous
  let s={x:0,v:0};for(let i=0;i<10;i++)s=P.springStep(s.x,s.v,100,1/60);const k2=P.springKeyframes(s.x,0,s.v);assert.equal(k2[0],s.x);assert.ok(Math.abs(k2[1]-k2[0])<8,'no jump on retarget');
  assert.equal(P.rubberband(50,100),50);assert.ok(P.rubberband(300,100)<180&&P.rubberband(300,100)>100);assert.ok(P.rubberband(-300,100)<-100);
  assert.equal(P.snapTo([0,200],60,0),0);assert.equal(P.snapTo([0,200],60,900),200,'a flick carries to the far snap point');
  const a=P.arc({x:0,y:100},{x:200,y:100},50);assert.deepEqual([a[0].x,a[0].y],[0,100]);assert.ok(a[12].y<100,'arc lifts');assert.deepEqual([a.at(-1).x,a.at(-1).y],[200,100]);
  console.log('PASS interaction core: springs (snap/release, retarget without jump), rubberband, flick projection, snapping, flight arc');
}finally{await v.close();}
