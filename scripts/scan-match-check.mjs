import assert from 'node:assert/strict'
import {closestScan,scanFrame} from '../scanMatch.ts'
function frame(items){
  const p=new Uint8ClampedArray(192*96*4).fill(255)
  for(const [x,w,r] of items){
    for(let j=12;j<84;j++)for(let i=x;i<x+w;i++)p.set([r,45,75,255],(j*192+i)*4)
  }
  return scanFrame(p,192,96)
}
const refs=frame([[8,42,30],[100,30,185]]).map((signature,i)=>({name:String(i),signature}))
const live=frame([[4,30,192],[68,42,34],[145,25,93]])
assert.deepEqual(live.map(s=>closestScan(s,refs)),['1','0',undefined])
assert.equal(closestScan(live[0],[...refs,refs[1]]),undefined)
assert.equal(closestScan(live[0],[]),undefined)
assert.deepEqual(frame([]),[])
assert.equal(closestScan(null,refs),undefined)
console.log('PASS multi-frame matches, color shift, ambiguity, unknown and blank')

// A lighting change and a small tilt should not lose an otherwise stable silhouette.
for(const angle of [-.18,0,.18]){
  const p=new Uint8ClampedArray(192*96*4).fill(255)
  for(let y=0;y<96;y++)for(let x=0;x<192;x++){
    const dx=x-96,dy=y-48,c=Math.cos(angle),s=Math.sin(angle)
    if(Math.abs(c*dx-s*dy)<15&&Math.abs(s*dx+c*dy)<36)p.set([135,33,55,255],4*(192*y+x))
  }
  assert.equal(closestScan(scanFrame(p,192,96)[0],refs),'1')
}
function joined(right,contact){
  const p=new Uint8ClampedArray(192*96*4).fill(255)
  for(let y=12;y<84;y++)for(let x=30;x<147;x++){
    if(x>=81&&x<96&&Math.abs(y-48)>contact)continue
    p.set([x<90?30:right,45,75,255],4*(192*y+x))
  }
  return scanFrame(p,192,96)
}
assert.equal(joined(185,6).length,2)
assert.equal(joined(32,6).length,1)
assert.equal(joined(185,32).length,1)
console.log('PASS exposure and rotation, narrow contact, single-color and heavy overlap')

const row=new Uint8ClampedArray(192*96*4).fill(255)
for(let y=12;y<84;y++)for(let x=6;x<186;x++){
  if(((x>=56&&x<66)||(x>=116&&x<126))&&Math.abs(y-48)>7)continue
  row.set([x<61||x>=121?30:190,45,75,255],4*(192*y+x))
}
assert.equal(scanFrame(row,192,96).length,3)
console.log('PASS three touching regions')
