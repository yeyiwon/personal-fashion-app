import assert from 'node:assert/strict';
import {clothSurface} from '../ui/clothSurface.ts';
const pixels=new Uint8Array(45*55*4).fill(255);
pixels[3]=0;
globalThis.document={createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:pixels})})})};
const layers=['데님','실크','울'].map(name=>clothSurface({},'상의',name));
for(const [index,p] of layers.entries()){
  p.step(.016,0,0,false,layers.slice(0,index));
  assert.equal(p.heightAt(-.5,.5),0);
  if(index)assert.ok(p.heightAt(0,0)>layers[index-1].heightAt(0,0));
}
const z=layers[2].heightAt(0,0);
layers[2].step(.016,0,0,false,[]);
assert.ok(layers[2].heightAt(0,0)<z);
for(const p of layers){
  p.grip(.5,.5);
  for(let i=0;i<60;i++)p.step(1/30,0,0,true,[]);
}
assert.notEqual(layers[0].heightAt(0,0),layers[1].heightAt(0,0));
for(const p of layers){
  for(let i=0;i<120;i++)p.step(1/30,0,0,false,[]);
  assert.ok(p.mesh.geometry.attributes.position.array.every(Number.isFinite));
  p.dispose();
}
console.log('PASS contact order, transparency, separation, material response and stability');
