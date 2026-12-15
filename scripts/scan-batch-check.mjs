// 10 capsule cutouts, 192px square with 150px longest side, nearest sampled to 64x80 RGBA.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {createMeter,frameWidth,frameHeight} from '../scanMeter.ts'

const names='merino shirt jeans trouser cardigan dress blazer polo trench trucker'.split(' ')
const data=gunzipSync(readFileSync(new URL('./scan-capsule.rgba.gz',import.meta.url)))
const size=frameWidth*frameHeight*4
assert.equal(data.length,names.length*size)
let failures=0
for(const bg of [180,225]){
  const meter=createMeter()
  let now=0
  function hold(p){
    for(let i=0;i<12;i++){
      if(meter.read(p,now+=120).ready){meter.remember({},p);return true}
    }
    return false
  }
  const missed=[],duplicates=[]
  for(const [index,name] of names.entries()){
    const raw=data.subarray(index*size,(index+1)*size)
    const p=Uint8ClampedArray.from(raw,(v,i)=>i%4===3?255:bg+(v-bg)*raw[i-i%4+3]/255)
    if(!hold(p)){missed.push(name);continue}
    if(hold(p.map((v,k)=>k%4===3?v:v+18)))duplicates.push(name)
  }
  console.log({bg,missed,duplicates})
  failures+=missed.length+duplicates.length
}
assert.equal(failures,0)
