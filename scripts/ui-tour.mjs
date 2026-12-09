// Mobile UI regression shots: every Living screen at 375/390/430 on the isolated sample wardrobe.
// Fails on page errors. Screenshots are artifacts for review (no pixel baseline yet — design is still moving).
//   npx vite preview --port 5190 & node scripts/ui-tour.mjs <outdir>
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const out = process.argv[2] ?? 'ui-shots', base = process.env.BELLO_URL ?? 'http://127.0.0.1:5190';
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const errs = [];
for (const width of [375, 390, 430]) {
  const ctx = await b.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(`${width}: ${e.message}`));
  for (const s of ['home', 'closet', 'canvas', 'archive', 'me', 'looks', 'travel', 'wish', 'lab/fluid', 'lab/gallery', 'lab/editorial']) {
    await p.goto(`${base}/?agent-preview=sample#/living/${s}`); await p.waitForTimeout(1800);
    await p.screenshot({ path: `${out}/${width}-${s.replace('/', '-')}.png` });
  }
  await ctx.close();
}
await b.close();
console.log(errs.length ? errs.join('\n') : 'no page errors');
process.exit(errs.length ? 1 : 0);
