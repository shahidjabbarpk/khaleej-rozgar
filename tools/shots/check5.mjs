// My job types: type "warehouse" in the picker, pick it, My jobs shows only warehouse jobs.
import { chromium } from 'playwright-core';
const BASE = 'http://localhost:8092';
const out = process.argv[2] || '.';
const state = JSON.stringify({ state: { lang: 'en', onboarded: true, country: 'ae', city: null, theme: 'light', notify: true, launches: 3, role: 'seeker',
  alertCategories: ['driver', 'delivery', 'security', 'cleaning', 'hotel', 'construction', 'factory', 'health', 'teaching', 'it', 'engineering', 'sales', 'office', 'other'] }, version: 1 });
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 360, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 300)));
await page.addInitScript(([s]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('khaleej-app', s); sessionStorage.setItem('seeded', '1'); } }, [state]);
const snap = (n) => page.screenshot({ path: `${out}/w-${n}.png` });
await page.goto(BASE + '/jobs', { waitUntil: 'load' }); await page.waitForTimeout(6000);
await page.getByText('My job types', { exact: true }).click(); await page.waitForTimeout(1200);
await page.getByPlaceholder('Type your work, e.g. warehouse').fill('warehouse'); await page.waitForTimeout(600); await snap('1-typed');
await page.getByText("Show only 'warehouse' jobs", { exact: true }).click(); await page.waitForTimeout(500); await snap('2-picked');
await page.getByText('Show my jobs', { exact: true }).click(); await page.waitForTimeout(2000); await snap('3-mine');
const titles = await page.evaluate(() => [...document.querySelectorAll('div')].map((d) => d.innerText).filter((x) => x && x.length < 200));
const sub = await page.getByText(/Live jobs/).first().innerText();
console.log('header:', sub.replace(/\n/g, ' '));
await b.close(); console.log('ok');
