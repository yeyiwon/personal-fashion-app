// Real-browser release flows against a running build. Each flow gets its own empty profile, so nothing
// touches a person's wardrobe and one failure does not hide the next. Photos are the repository's samples.
//   npm run build:alpha && npm run preview:local   (other terminal)
//   APP_TEST_URL=http://127.0.0.1:5199 npm run test:flow [part of a flow name]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const origin = (process.env.APP_TEST_URL ?? 'http://127.0.0.1:5199').replace(/\/$/, '');
const only = process.argv[2] ?? '';
const photo = name => ({ name: name + '.webp', mimeType: 'image/webp', buffer: readFileSync(new URL('./public/media/capsule/' + name + '.webp', import.meta.url)) });
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const denied = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  args: ['--use-fake-device-for-media-stream'] }); // no permission is granted here, so the prompt is refused

let failed = 0;
async function flow(name, run, b = browser) {
  if (!name.includes(only)) return;
  const context = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ko-KR', reducedMotion: 'reduce', acceptDownloads: true });
  // The development server can reach a model on this Mac; a deployment cannot.
  await context.route(/\/api\/(room-vision|agent-model|styling-intent|local-llm)/, r => r.fulfill({ status: 404, contentType: 'application/json', body: '{}' }));
  await context.route('http://127.0.0.1:11434/**', r => r.abort());
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(30_000);
  page.on('pageerror', e => errors.push(e.message));
  try {
    await run(tools(page, context), page);
    assert.deepEqual(errors, [], 'page errors');
    console.log('PASS', name);
  } catch (e) {
    failed++;
    const shot = 'flow-failure-' + failed + '.png';
    await page.screenshot({ path: shot }).catch(() => {});
    console.log('FAIL', name, '·', String(e.message).split('\n').slice(0, 4).join(' '), '·', shot);
  } finally { await context.close(); }
}
function tools(page, context) {
  const button = (name, exact = true) => page.getByRole('button', { name, exact });
  const t = {
    context, button,
    async open(route, sample = false) {
      await page.goto(origin + '/' + (sample ? '?agent-preview=sample' : '') + '#/' + route);
      await page.reload();
      await page.locator('.bottom-navigation, #root main').first().waitFor();
    },
    async register() {
      const first = button('첫 옷 등록하기');
      await first.or(button('옷장 도구')).first().waitFor();
      if (await first.count()) await first.click();
      else { await button('옷장 도구').click(); await button('새로운 옷 등록').click(); }
    },
    async pick(name) { await page.getByLabel('앨범 사진 파일').setInputFiles(photo(name)); },
    async save(kind) {
      await page.locator('.photo-lift[data-lifted]').waitFor({ timeout: 90_000 });
      await page.locator('.intake-kinds').getByRole('button', { name: new RegExp('^' + kind) }).click();
      const check = page.locator('.mask-confirm input');
      if (await check.count()) await check.check();
      await button('내 옷장에 추가').click();
      await page.locator('.intake-dialog').waitFor({ state: 'detached' });
    },
    async add(name, kind) { await t.open('closet'); await t.register(); await t.pick(name); await t.save(kind); },
    /** What the browser really holds, oldest first. */
    db: () => page.evaluate(() => new Promise(done => {
      const q = indexedDB.open('personal-fashion-wardrobe');
      q.onsuccess = () => {
        const tx = q.result.transaction(['garments', 'images', 'outfits']), all = n => tx.objectStore(n).getAll();
        const [g, i, o] = ['garments', 'images', 'outfits'].map(all);
        tx.oncomplete = () => { q.result.close(); done({ garments: g.result.sort((a, b) => a.createdAt.localeCompare(b.createdAt)), images: i.result.map(x => x.garmentId), outfits: o.result }); };
      };
    })),
    set: (key, value) => page.evaluate(([key, value]) => localStorage.setItem('wardrobe.studio.v2.personal.' + key, JSON.stringify(value)), [key, value]),
    async detail(id) { await t.set('garment', id); await t.open('garment'); await button('의류 더보기').click(); },
    async ask(text) {
      const field = page.getByLabel('bello에게 코디 요청');
      await field.click(); await field.fill(text); await field.press('Enter');
    },
  };
  return t;
}
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const kinds = [['shirt', '상의'], ['trouser', '하의'], ['loafer', '신발']];

await flow('camera: shoot, separate, save', async (t, page) => {
  await t.open('closet'); await t.register();
  await t.button('사진 촬영').click();
  await page.waitForFunction(() => document.querySelector('video')?.readyState >= 2);
  await page.locator('.wc-shutter').click();
  await page.locator('.wc-film img').waitFor();
  await t.button('확인').click();
  await t.save('상의');
  const s = await t.db();
  assert.equal(s.garments.length, 1); assert.deepEqual(s.images, [s.garments[0].id]);
});

await flow('camera refused: says so and the album still works', async (t, page) => {
  await t.open('closet'); await t.register();
  await t.button('사진 촬영').click();
  await page.getByText(/카메라 권한|권한이|허용/).first().waitFor();
  await page.getByLabel(/앨범|사진/).and(page.locator('input[type=file]')).first().setInputFiles(photo('shirt'));
  await page.getByRole('img').first().waitFor();
}, denied);

await flow('wardrobe: duplicate, edit, delete, records, reload, backup', async (t, page) => {
  for (const [name, kind] of [...kinds, ['trench', '아우터']]) await t.add(name, kind);
  let s = await t.db();
  assert.equal(s.garments.length, 4); assert.equal(s.images.length, 4);
  const [shirt, trouser, , trench] = s.garments.map(g => g.id);

  await t.open('closet'); await t.register(); await t.pick('shirt');
  await page.locator('.wc-duplicate').waitFor();
  assert.ok(await t.button('내 옷장에 추가').isDisabled(), 'the same photo cannot be added twice');
  assert.equal((await t.db()).garments.length, 4);

  await t.detail(shirt);
  await page.getByText('의류 정보 수정').click();
  await page.getByLabel('의류 이름').fill('검수 셔츠');
  await t.button('변경 저장').click();
  await page.getByRole('heading', { name: '검수 셔츠' }).first().waitFor();
  assert.equal((await t.db()).garments[0].name, '검수 셔츠');

  await t.set('look.wear', [{ id: 'w1', date: day(-1), name: '어제', note: '', garmentIds: [shirt, trouser] }]);
  await t.detail(shirt);
  await page.getByText('의류 삭제').click(); await t.button('삭제하기').click();
  await page.waitForTimeout(800);
  s = await t.db();
  assert.equal(s.garments.find(g => g.id === shirt)?.ownership, 'archived', 'a worn piece keeps its record');
  assert.ok(s.images.includes(shirt));

  await t.open('closet'); await t.button('옷장 도구').click(); await t.button('여러 벌 삭제').click();
  for (const id of [trouser, trench]) await page.locator(`[data-piece-id="${id}"]:visible`).first().click();
  await t.button('2벌 삭제').click(); await t.button('2벌 삭제하기').click();
  await page.waitForTimeout(800);
  s = await t.db();
  assert.equal(s.garments.find(g => g.id === trouser)?.ownership, 'archived');
  assert.ok(!s.garments.some(g => g.id === trench) && !s.images.includes(trench), 'an unused piece is gone with its photo');

  await t.open('data');
  const [file] = await Promise.all([page.waitForEvent('download'), t.button('사진과 코디 내보내기').click()]);
  const backup = readFileSync(await file.path());
  const empty = await t.context.browser().newContext({ locale: 'ko-KR' });
  try {
    const p2 = await empty.newPage(), t2 = tools(p2, empty);
    const restore = async buffer => { await t2.open('data'); await p2.getByLabel('옷장 백업 파일').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer }); };
    const damaged = JSON.parse(backup); damaged.personal = { ...damaged.personal, 'look.journeys': [null] };
    await restore(Buffer.from(JSON.stringify(damaged)));
    await p2.getByText(/복원을 취소했어요/).waitFor();
    assert.equal((await t2.db()).garments.length, 0, 'a damaged backup changes nothing');
    await restore(backup);
    await p2.getByText(/개를 추가했어요/).waitFor();
    const r = await t2.db();
    assert.deepEqual(r.garments.map(g => [g.id, g.name, g.ownership]), s.garments.map(g => [g.id, g.name, g.ownership]));
    assert.deepEqual(r.images.sort(), s.images.sort());
    await restore(backup);
    await p2.waitForTimeout(1500);
    assert.equal((await t2.db()).garments.length, s.garments.length, 'restoring twice adds nothing');
  } finally { await empty.close(); }
});

for (const [name, route, text, block] of [['palette', 'closet', '네이비 니트 배색 보여줘', '.block-palette'], ['trip', 'travel', '여행 코디 전체 짜 줘', '.block-trip-plan'], ['wear', 'closet', '요즘 자주 입은 옷 보여줘', '.block-wear']])
  await flow('answer with controls: ' + name, async (t, page) => {
    await t.open('home', true);
    await page.evaluate(([from, to, days]) => {
      const set = (k, v) => localStorage.setItem('bello.ia.trial.v1.sample.' + k, JSON.stringify(v)), ids = ['shirt', 'trouser', 'loafer'].map(x => 'sample-' + x);
      set('look.wear', days.map((date, i) => ({ id: 'w' + i, date, name: '착장', note: '', garmentIds: ids })));
      set('look.journeys', [{ id: 'j1', destination: '교토', start: from, end: to, defaults: [{ day: ids }], looks: {}, packed: [], extra: [], excluded: [], messages: [] }]);
      set('look.journeyFocus', 'j1'); set('look.journeyDay', from);
    }, [day(5), day(7), [day(-1), day(-3), day(-8)]]);
    await t.open(route, true);
    await page.locator('.context-entry').click();
    const field = page.locator('textarea:visible').first();
    await field.fill(text); await field.press('Enter');
    await page.locator(block).first().waitFor();
    assert.ok(await page.locator(block).first().getByRole('button').or(page.locator(block).first().getByRole('radio')).count(), 'the block can be operated');
  });

await flow('no network after load: rules still answer', async (t, page) => {
  await t.open('home', true); await page.waitForTimeout(4000);
  await t.context.setOffline(true);
  await t.ask('내일 출근할 때 입을 단정한 코디');
  await t.button('코디 적용').waitFor();
});

await flow('external model fails: falls back to rules', async (t, page) => {
  let calls = 0;
  await t.context.route('**/api/llm/models', r => r.fulfill({ json: { available: true, model: 'test', tier: 'free' } }));
  await t.context.route('**/api/llm/chat/completions', r => { calls++; return r.fulfill({ status: 502, json: { error: 'x' } }); });
  await t.open('home', true);
  await page.evaluate(() => localStorage.setItem('bello.ia.trial.v1.sample.agent.externalConsent', 'true'));
  await t.open('closet', true); await page.locator('.context-entry').click();
  const field = page.locator('textarea:visible').first();
  await field.fill('네이비 니트 정보 알려줘'); await field.press('Enter');
  await page.getByText(/규칙으로 계산한 답.*AI 연결 오류/).first().waitFor({ timeout: 60_000 });
  assert.ok(calls > 0, 'the model was asked first');
});

await browser.close(); await denied.close();
console.log(failed ? failed + ' failed' : 'all flows passed');
process.exit(failed ? 1 : 0);
