import assert from 'node:assert/strict';
import {flatLay} from '../ui/flatLay.ts';
let checks=0;
for(const [width,height] of [[296,315],[368,480],[660,420],[960,370]]){
  for(const aspect of [.55,.9,1.4]){
    const items=['상의','하의','아우터','가방','신발'].map(category=>({
      id:category,category,shape:{aspect,left:.1,width:.83,top:.08,height:.85}
    }));
    const poses=flatLay(items,width,height);
    const bounds=items.map(({id,shape:s})=>{
      const p=poses[id],x=p.x+p.width*(s.left+s.width/2-.5),top=p.y+p.height*(s.top-.5);
      assert.equal(p.angle,0);assert(Math.abs(p.width/p.height-aspect)<1e-6);
      assert(x-p.width*s.width/2>=0&&x+p.width*s.width/2<=width);
      assert(top>=0&&top+p.height*s.height<=height);
      return {x,top,bottom:top+p.height*s.height};
    });
    assert(bounds[0].x<bounds[1].x&&Math.abs(bounds[1].x-bounds[4].x)<1e-5);
    assert(bounds[2].top<bounds[0].top && bounds[1].bottom<bounds[4].top);
    assert.equal(flatLay([...items,items[0]],width,height),undefined);
    checks++;
  }
}
console.log('PASS',checks,'visible bounds, flat lay columns, shoe clearance and duplicate category fallback');
