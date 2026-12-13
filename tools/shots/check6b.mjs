import { chromium } from 'playwright-core';
const out = process.argv[2] || '.';
const state = JSON.stringify({ state: { lang: process.argv[3] || 'en', onboarded: true, country: 'ae', city: null, theme: 'light', notify: true, launches: 3, role: 'seeker', alertCategories: ['driver'], myKeywords: [] }, version: 1 });
const b = await chromium.launch({ channel: 'chrome', headless: true });
const page = await (await b.newContext({ viewport: { width: 360, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
await page.addInitScript(([s]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('khaleej-app', s); sessionStorage.setItem('seeded', '1'); } }, [state]);
await page.goto('http://localhost:8092/', { waitUntil: 'load' }); await page.waitForTimeout(9000);
await page.screenshot({ path: `${out}/b-0.png` });
for (let i = 1; i <= 2; i++) { await page.mouse.move(180, 500); await page.mouse.wheel(0, 650); await page.waitForTimeout(800); await page.screenshot({ path: `${out}/b-${i}.png` }); }
await b.close();
