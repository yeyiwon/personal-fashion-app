import assert from 'node:assert/strict';
import {createMeter,frameWidth,frameHeight,quality,visibleCrop} from '../scanMeter.ts';
function frame(tone,background=200){
  const p=new Uint8ClampedArray(frameWidth*frameHeight*4);
  for(let y=0;y<frameHeight;y++)for(let x=0;x<frameWidth;x++){
    const v=x>10&&x<54&&y>12&&y<68?tone:background;
    p.set([v,v,v,255],4*(x+frameWidth*y));
  }
  return p;
}
const a=frame(40),b=frame(125);
for(const v of [0,128,255])assert.ok(quality(frame(v,v)));
const meter=createMeter();
let now=0;
function hold(p,n=10){let count=0;while(n--)if(meter.read(p,now+=120).ready)count++;return count}
for(let i=0;i<24;i++)assert.equal(hold(i%2?a:b,1),0);
assert.equal(hold(a,5),0);now+=800;assert.equal(hold(a,5),0);
assert.equal(hold(a),1);
const first={},second={};
meter.remember(first,a);
assert.equal(hold(frame(44),20),0);
assert.equal(hold(b),1);meter.remember(second,b);
assert.equal(hold(a,20),0);
meter.forget(first);assert.equal(hold(a),1);
meter.reset();assert.equal(hold(b,20),0);
console.log('PASS exposure, contrast, motion, interruption, A-B-A repeats, removal');

const exposure=createMeter()
exposure.remember({},a)
function detected(p){
  return Array.from({length:12},()=>exposure.read(p,now+=120)).some(s=>s.ready)
}
assert.equal(detected(frame(60,220)),false)
assert.equal(detected(frame(20,180)),false)
assert.equal(detected(frame(70,200)),true)
assert.equal(detected(frame(40,200)),false)
console.log('PASS brighter and darker repeats, distinct foreground')

assert.deepEqual(visibleCrop(1080,1920,400,500),{x:0,y:285,w:1080,h:1350})
assert.deepEqual(visibleCrop(1920,1080,400,500),{x:528,y:0,w:864,h:1080})
assert.deepEqual(visibleCrop(1080,1920,0,0),{x:0,y:0,w:1080,h:1920})
console.log('PASS saved photo matches the visible preview')
