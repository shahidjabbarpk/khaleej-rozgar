// Tap the first job in /jobs, check the job page opens, Back returns with filter kept.
import { chromium } from 'playwright-core';
const BASE = 'http://localhost:8092';
const state = JSON.stringify({ state: { lang: 'en', onboarded: true, country: 'sa', city: null, theme: 'light', notify: true, launches: 3, role: 'seeker' }, version: 1 });
const b = await chromium.launch({ channel: 'chrome', headless: true });
const page = await (await b.newContext({ viewport: { width: 360, height: 760 }, isMobile: true, hasTouch: true })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.addInitScript(([s]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('khaleej-app', s); sessionStorage.setItem('seeded', '1'); } }, [state]);
await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(8000);
await page.getByText('Latest jobs', { exact: false }).first().click(); await page.waitForTimeout(4000);
console.log('url', page.url(), (await page.evaluate(() => document.body.innerText)).slice(0, 200).replace(/\n/g, ' | '));
const card = page.getByText(/Apply|ago|today/i).first();
const before = page.url();
await page.mouse.click(180, 420); await page.waitForTimeout(3000);
console.log('after tap', page.url(), (await page.evaluate(() => document.body.innerText)).slice(0, 160).replace(/\n/g, ' | '));
await page.goBack(); await page.waitForTimeout(2500);
console.log('back', page.url(), before === page.url());
console.log('errors', errs);
await b.close();
