import assert from 'node:assert/strict'
import {plainMask,regions,joinBoxes,splitBox} from '../inference/regions.ts'
const pixels=new Uint8ClampedArray(40000).fill(255)
const find=()=>regions(plainMask(pixels,100,100),100,100)
function paint(x,y,w,h){
  for(let r=y;r<y+h;r++)for(let c=x;c<x+w;c++)pixels[4*(r*100+c)]=0
}
assert.equal(find().length,0)
paint(0,10,20,20);paint(40,10,30,20);paint(95,95,1,1)
assert.equal(find().length,2)
const box=joinBoxes(find())
assert.deepEqual(box,{x:0,y:.1,w:.7,h:.2+ .1-.1})
paint(20,10,20,20)
assert.equal(find().length,1)
for(const axis of ['x','y']){
  assert.equal(splitBox(box,axis,.18).length,2)
  assert.deepEqual(joinBoxes(splitBox(box,axis,.18)),box)
  assert.deepEqual(splitBox(box,axis,0),[box])
}
pixels.fill(255)
for(let i=0;i<25;i++)paint(5+i%5*18,5+Math.floor(i/5)*18,9,9)
assert.equal(find().length,24)
assert.equal(regions(new Uint8ClampedArray(40000).fill(255),100,100).length,0)
console.log('multi-scan checks passed')
pixels.fill(255)
for(let y=20;y<70;y++)for(let x=10;x<50;x++)pixels[4*(y*100+x)]=y<30?201:240
assert.equal(find().length,1)
assert.equal(find()[0].h,.5)
