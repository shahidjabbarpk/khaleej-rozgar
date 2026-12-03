// Unified search check: Home search covers all sources (govt included), From filter, govt + workers filters.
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
const snap = (n) => page.screenshot({ path: `${out}/u-${n}.png` });
await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(6000);
await page.locator('input').first().fill('driver'); await page.getByText('Search', { exact: true }).click(); await page.waitForTimeout(3000); await snap('1-search-all');
console.log('govt in results:', await page.getByText('Govt job').count());
await page.getByText('From', { exact: true }).click(); await page.waitForTimeout(800); await snap('2-from');
await page.getByText('Government', { exact: true }).last().click(); await page.waitForTimeout(1500); await snap('3-from-govt');
await page.goto(BASE + '/govt', { waitUntil: 'load' }); await page.waitForTimeout(3000); await snap('4-govt');
await page.goto(BASE + '/workers', { waitUntil: 'load' }); await page.waitForTimeout(3000); await snap('5-workers');
await b.close(); console.log('ok');
