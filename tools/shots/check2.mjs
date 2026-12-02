// Visual check of the new flows: home (city cards), search -> jobs, My job types picker, workers, CV templates.
import { chromium } from 'playwright-core';
const BASE = 'http://localhost:8092';
const out = process.env.TEMP || '.';
const state = JSON.stringify({ state: { lang: 'en', onboarded: true, country: 'ae', city: null, theme: 'light', notify: true,
  alertCategories: ['driver', 'delivery', 'security', 'cleaning', 'hotel', 'construction', 'factory', 'health', 'teaching', 'it', 'engineering', 'sales', 'office', 'other'],
  launches: 3, role: 'seeker' }, version: 1 });
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 360, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 200)));
await page.addInitScript(([s]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('khaleej-app', s); sessionStorage.setItem('seeded', '1'); } }, [state]);
const snap = (n) => page.screenshot({ path: `${out}/kc-${n}.png` });
await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(6000);
await page.mouse.move(180, 400); await page.mouse.wheel(0, 700); await page.waitForTimeout(800); await snap('1-home-cities');
await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(4000);
await page.locator('input').first().fill('warehouse'); await page.getByText('Search', { exact: true }).click(); await page.waitForTimeout(3000); await snap('2-search');
await page.getByText('My job types', { exact: true }).click(); await page.waitForTimeout(1500); await snap('3-picker');
await page.getByText('Driver', { exact: true }).last().click(); await page.getByText('Show my jobs', { exact: true }).click(); await page.waitForTimeout(1500); await snap('4-mine');
await page.goto(BASE + '/workers', { waitUntil: 'load' }); await page.waitForTimeout(4000); await snap('5-workers');
await page.goto(BASE + '/cv', { waitUntil: 'load' }); await page.waitForTimeout(4000); await snap('6-cv-templates');
await page.getByText('Side colour', { exact: true }).click(); await page.waitForTimeout(1500); await snap('7-cv-form');
await page.mouse.wheel(0, 3000); await page.waitForTimeout(800); await snap('8-cv-bottom');
await b.close();
console.log('ok');
