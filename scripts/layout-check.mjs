import assert from 'node:assert/strict';
import { composeLayout, fullShape } from '../outfitLayout.ts';
const categories = ['아우터', '상의', '하의', '원피스', '신발', '가방', '기타'];
for (const [w, h] of [
  [375, 440],
  [390, 572],
  [430, 665],
]) {
  for (const count of [1, 2, 4, 6, 7, 9, 16, 32]) {
    const items = Array.from({ length: count }, (_, i) => ({
      id: String(i),
      category: categories[i % 7],
      shape: fullShape([0.43, 0.7, 1.4, 0.35, 2.1][i % 5]),
    }));
    const poses = composeLayout(items, w, h);
    assert.deepEqual(poses, composeLayout([...items].reverse(), w, h));
    for (const p of Object.values(poses)) {
      assert.ok(p.width > 0 && p.height > 0);
      assert.ok(p.x - p.width / 2 >= -0.01 && p.x + p.width / 2 <= w + 0.01);
      assert.ok(p.y - p.height / 2 >= -0.01 && p.y + p.height / 2 <= h + 0.01);
    }
  }
}
const single = { id: 'top', category: '상의', shape: fullShape(0.8) };
const pose = composeLayout([single], 390, 572, 1, {
  top: { x: 195, y: 280 },
}).top;
assert.equal(pose.x, 195);
assert.equal(pose.y, 280);
const padded = composeLayout(
  [
    {
      ...single,
      shape: { aspect: 0.8, left: 0.25, top: 0.2, width: 0.5, height: 0.6 },
    },
  ],
  390,
  572,
).top;
assert.ok(padded.width > pose.width);
console.log(
  'PASS 24 responsive compositions, stable ownership order, fixed anchor and alpha bounds.',
);

const {shuffleLook}=await import('../lookEngine.ts');
const pants=['pinned','selected','alternative'].map(id=>({id,category:'하의'}));
const changed=shuffleLook(pants.slice(0,2),pants,['pinned']);
assert.deepEqual(changed.map(g=>g.id),['pinned','alternative']);
assert.deepEqual(shuffleLook(changed,changed,['pinned']),changed);
console.log('PASS same-category outfits keep their pinned garment and unique IDs.');

// Safari hands back a blank read while a photo is still decoding; that read must not be remembered.
{
  const {silhouette} = await import('../outfitLayout.ts'), {photoOutline} = await import('../thumbnailGeometry.ts');
  let ready = false;
  globalThis.document = {createElement: () => ({width: 0, height: 0, getContext() { const c = this; return {drawImage() {}, getImageData: () => {
    const data = new Uint8ClampedArray(c.width * c.height * 4);
    if (ready) for (let y = 0; y < c.height; y++) for (let x = c.width >> 2; x < c.width >> 1; x++) data[(y * c.width + x) * 4 + 3] = 255;
    return {data};
  }}; }})};
  const img = {naturalWidth: 64, naturalHeight: 64, currentSrc: 'blank-then-ready'};
  assert.equal(silhouette(img).width, 1); assert.equal(photoOutline(img).points.length, 4);
  ready = true;
  assert.equal(silhouette(img).width, .25); assert(photoOutline(img).points.every(([x]) => x >= .25 && x <= .5));
  delete globalThis.document;
}
console.log('PASS a blank read of a photo still decoding is not remembered.');
