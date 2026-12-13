// New Home (jobs for you, search, popular types, new today, post) + search alert switch on Jobs + Alerts list.
import { chromium } from 'playwright-core';
const BASE = 'http://localhost:8092';
const out = process.argv[2] || '.';
const state = JSON.stringify({ state: { lang: 'en', onboarded: true, country: 'ae', city: null, theme: 'light', notify: true, launches: 3, role: 'seeker',
  alertCategories: ['driver', 'delivery'], myKeywords: [] }, version: 1 });
const b = await chromium.launch({ channel: 'chrome', headless: true });
const page = await (await b.newContext({ viewport: { width: 360, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.addInitScript(([s]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('khaleej-app', s); sessionStorage.setItem('seeded', '1'); } }, [state]);
await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(9000);
await page.screenshot({ path: `${out}/h-1-top.png` });
await page.screenshot({ path: `${out}/h-2-full.png`, fullPage: true });
console.log('home:', (await page.evaluate(() => document.body.innerText)).replace(/\n/g, ' | ').slice(0, 700));
await page.getByPlaceholder(/Search/i).first().fill('driver'); await page.getByText('Search', { exact: true }).last().click(); await page.waitForTimeout(4000);
console.log('url', page.url());
await page.getByRole('switch').first().click(); await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/h-3-jobs-alert.png` });
console.log('alerts saved:', await page.evaluate(() => JSON.parse(localStorage.getItem('khaleej-app')).state.searchAlerts));
await page.goto(BASE + '/alerts'); await page.waitForTimeout(3000);
await page.screenshot({ path: `${out}/h-4-alerts.png` });
console.log('alerts page has search:', (await page.evaluate(() => document.body.innerText)).includes('My search alerts'));
console.log('errors', errs);
await b.close();
