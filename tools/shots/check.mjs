// Quick visual check of a few screens (full-page) into $TEMP/kr-check-<lang>-<n>.png
import { chromium } from 'playwright-core';
const BASE = 'http://localhost:8092';
const lang = process.argv[2] || 'en';
const out = process.env.TEMP || '.';
const state = JSON.stringify({ state: { lang, onboarded: true, country: 'ae', city: null, theme: 'light', notify: true,
  alertCategories: ['driver', 'cleaning'], launches: 3, role: 'seeker' }, version: 1 });
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 360, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 200)));
await page.addInitScript(([s]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('khaleej-app', s); sessionStorage.setItem('seeded', '1'); } }, [state]);
const shots = [['/', 'home', true], ['/browse?by=city', 'browse-city', false], ['/browse?by=category', 'browse-cat', false], ['/jobs?cc=om', 'jobs-om', false]];
for (const [path, name, full] of shots) {
  await page.goto(BASE + path, { waitUntil: 'load' });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${out}/kr-check-${lang}-${name}.png` });
  if (full) for (const i of [1, 2, 3]) {
    await page.mouse.move(180, 400); await page.mouse.wheel(0, 650); await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}/kr-check-${lang}-${name}${i}.png` });
  }
}
await b.close();
console.log('ok');
