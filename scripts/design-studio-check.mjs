// Runs against the opt-in studio build. It uses a fresh browser context and leaves product defaults untouched.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

export async function verifyDesignStudio(page, origin) {
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.goto(origin.replace(/\/$/, '') + '/#/design-studio');
  const frame = page.frameLocator('iframe').first();
  const button = (name) => page.getByRole('button', { name, exact: true });
  await frame.locator('.gdock').waitFor();
  await button('공통 내비게이션').click();
  const height = page.getByRole('slider', { name: '헤더 높이' });
  const before = Number(await height.inputValue());
  const next = before === 68 ? 64 : 68;
  await height.fill(String(next));
  await frame.locator('.mast-inner').evaluate(async (el, expected) => {
    const start = performance.now();
    while (el.offsetHeight !== expected) {
      if (performance.now() - start > 4000)
        throw Error('preview header height');
      await new Promise((r) => requestAnimationFrame(r));
    }
  }, next);
  await button('실행 취소').click();
  assert.equal(Number(await height.inputValue()), before);
  await button('다시 실행').click();
  assert.equal(Number(await height.inputValue()), next);
  await button('홈 코디 공간').click();
  await frame.locator('.gdock').click();
  await frame.getByRole('button', { name: '상의', exact: true }).waitFor();
  await button('시안 비교').click();
  await page.frameLocator('iframe').nth(2).locator('.gdock').waitFor();
  assert.equal(await page.locator('iframe').count(), 3);
  return 'PASS live production header, undo/redo, real wardrobe drawer and three editable variants.';
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage();
    console.log(
      await verifyDesignStudio(
        page,
        process.env.APP_TEST_URL ?? 'http://localhost:5173',
      ),
    );
  } finally {
    await browser.close();
  }
}
