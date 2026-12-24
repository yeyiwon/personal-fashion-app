// Wardrobe data in a real browser store: duplicates, photo change, bulk delete, backup round trip.
//   npx vite --port 5201 & node scripts/wardrobe-data-check.mjs [number of photos] [megabytes each]
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
const [count = 6, size = 0] = process.argv.slice(2).map(Number), base = process.env.BELLO_URL ?? 'http://127.0.0.1:5201';
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const p = await (await b.newContext()).newPage();
p.setDefaultTimeout(600000);
await p.goto(base + '/#/closet'); await p.waitForLoadState('networkidle');
const r = await p.evaluate(async ({ count, size }) => {
  const s = await import('/storage.ts'), { prepareImage } = await import('/images.ts'), { importWardrobe } = await import('/backup.ts');
  const blob = (c, type) => new Promise(ok => c.toBlob(ok, type, .9));
  // A plain garment shape; `size` megabytes of trailing bytes make it as heavy as a phone photo.
  async function photo(color, seed) {
    const c = document.createElement('canvas'); c.width = c.height = 400; const x = c.getContext('2d');
    x.fillStyle = color; x.fillRect(100, 60, 200, 280); x.fillStyle = '#fff'; x.fillText(String(seed), 200, 200);
    const cut = await blob(c, 'image/png');
    x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#eee'; x.fillRect(0, 0, 400, 400);
    const pad = new Uint8Array(size * 1048576); for (let i = 0, v = seed + 1; i < pad.length; i++) pad[i] = v = (v * 73 + 41) & 255;
    return { ...await prepareImage(new Blob([await blob(c, 'image/jpeg'), pad], { type: 'image/jpeg' })), preview: cut, color, maskStatus: 'ready' };
  }
  const code = f => f.then(() => 'ok', e => e.code ?? e.message);
  await s.clearData();
  const ids = [];
  for (let i = 0; i < count; i++) ids.push((await s.addGarment({ name: i ? '옷 ' + i : '블랙 상의', category: '상의', condition: '착용 중' }, await photo('#101010', i))).id);
  const out = { duplicate: await code(s.addGarment({ name: '또', category: '상의', condition: '착용 중' }, await photo('#101010', 0))) };
  await s.saveOutfit('출근', ids.slice(0, 2));
  const backup = await s.exportData({ 'look.wear': [{ id: 'w', date: '2026-01-01', garmentIds: ids.slice(0, 3) }], 'look.plans': [{ date: '2026-01-02', outfitId: 'x' }] });
  out.megabytes = Math.round(backup.size / 1048576);
  out.taken = await code(s.replaceGarmentPhoto(ids[1], await photo('#101010', 0)));
  await s.replaceGarmentPhoto(ids[0], await photo('#1f3fbf', 99));
  await s.replaceGarmentPhoto(ids[1], await photo('#1f3fbf', 98));
  let rows = await s.listGarments(); const of = i => rows.find(g => g.id === ids[i]);
  out.renamed = of(0).name; out.kept = of(1).name;
  const member = (await s.listOutfits())[0].garmentIds; const inLook = [ids[0], ids[2], ids[3]].find(id => member.includes(id));
  out.bulk = await s.removeGarments([ids[0], ids[2], ids[3]], () => false); out.bulk = [out.bulk.deleted.length, out.bulk.archived.length];
  out.single = await code(s.deleteGarment(inLook));
  // An archived piece keeps its photo and its place in the look, and leaves a backup readable.
  rows = await s.listGarments(); out.archived = [rows.find(g => g.id === inLook).ownership, !!(await s.getImage(inLook)), (await s.listOutfits())[0].garmentIds.includes(inLook)];
  await s.removeGarments([ids[4]], id => id === ids[4]); out.recorded = (await s.listGarments()).find(g => g.id === ids[4]).ownership;
  const late = await s.exportData();
  // Restoring an older backup brings back what was deleted and leaves the changed photo alone.
  const first = await importWardrobe(new File([backup], 'b.json')); rows = await s.listGarments();
  out.older = [first.addedGarments, first.addedOutfits, rows.length, of(0).name];
  await s.clearData();
  const t = performance.now(), fresh = await importWardrobe(new File([backup], 'b.json')); out.seconds = +((performance.now() - t) / 1000).toFixed(1);
  rows = await s.listGarments();
  out.fresh = [fresh.addedGarments, fresh.addedOutfits, rows.length, of(0).color, fresh.personal['look.wear'][0].garmentIds.length, fresh.personal['look.plans'].length];
  out.photos = (await Promise.all(ids.map(id => s.getImage(id)))).filter(Boolean).length;
  out.again = (await importWardrobe(new File([backup], 'b.json'))).addedGarments;
  await s.clearData();
  // The same photo already lives here under another id: records must follow it.
  const twin = await s.addGarment({ name: '쌍둥이', category: '상의', condition: '착용 중' }, await photo('#101010', 0));
  const moved = await importWardrobe(new File([backup], 'b.json')); out.follow = moved.personal['look.wear'][0].garmentIds[0] === twin.id;
  await s.clearData();
  await importWardrobe(new File([late], 'b.json')); out.restored = (await s.listGarments()).filter(g => g.ownership === 'archived').length;
  await s.clearData();
  out.cut = await code(importWardrobe(new File([backup.slice(0, backup.size - 400)], 'b.json'))); out.afterCut = (await s.listGarments()).length;
  return out;
}, { count, size });
console.log(r);
assert.equal(r.duplicate, 'DUPLICATE'); assert.equal(r.taken, 'DUPLICATE');
assert.equal(r.renamed, '코발트 블루 상의'); assert.equal(r.kept, '옷 1');
assert.deepEqual(r.bulk, [2, 1]); assert.equal(r.single, 'IN_USE');
assert.deepEqual(r.archived, ['archived', true, true]); assert.equal(r.recorded, 'archived'); assert.equal(r.restored, 2);
assert.deepEqual(r.older, [2, 0, count, r.renamed]);
assert.deepEqual(r.fresh, [count, 1, count, '#101010', 3, 1]); assert.equal(r.photos, count); assert.equal(r.again, 0);
assert.ok(r.follow); assert.match(r.cut, /손상/); assert.equal(r.afterCut, 0);
await b.close(); console.log('wardrobe data checks passed');
