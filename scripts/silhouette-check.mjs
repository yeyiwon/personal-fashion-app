import assert from 'node:assert/strict';
const {silhouetteCategory}=await import('../silhouetteCategory.ts');
// Synthetic alpha masks (1 byte per pixel) drawn from simple shapes.
function draw(w,h,inside){const a=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)a[y*w+x]=inside(x/w,y/h)?255:0;return a;}
const guess=(w,h,f)=>silhouetteCategory(draw(w,h,f),w,h,1,0)?.category;
// Trousers: waistband then two legs.
assert.equal(guess(100,220,(x,y)=>y<.45?x>.1&&x<.9:(x>.1&&x<.45)||(x>.55&&x<.9)),'하의');
// Sneaker: low, wide, narrow at the top.
assert.equal(guess(220,150,(x,y)=>y>.35?x>.05&&x<.95:x>.1&&x<.45),'신발');
// Bag: body with a handle loop above.
assert.equal(guess(160,200,(x,y)=>y>.5?x>.1&&x<.9:Math.abs(Math.hypot((x-.5)/.32,(y-.5)/.42)-1)<.12),'가방');
// Top: shoulders and sleeves, no leg gap; outerwear stays a second choice.
const top=silhouetteCategory(draw(200,200,(x,y)=>y<.35?x>.05&&x<.95:x>.25&&x<.75),200,200,1,0);
assert.equal(top?.category,'상의');assert.deepEqual(top?.alternatives,['아우터']);
// Ambiguous blob: no guess.
assert.equal(guess(200,200,(x,y)=>Math.hypot(x-.5,y-.5)<.45&&Math.hypot(x-.5,y-.5)>.2),undefined);
console.log('PASS outline category: bottoms, shoes, bag handle, top with outerwear alternative, abstain');
