// Phase 2 web timing: tap -> destination screen shows (header / skeleton) and -> list content; back -> Home.
import { chromium } from 'playwright-core';
const BASE = 'http://localhost:8092';
const state = JSON.stringify({ state: { lang: 'en', onboarded: true, country: 'ae', city: null, theme: 'light', notify: true, launches: 3, role: 'seeker' }, version: 1 });
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 380, height: 820 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
await ctx.addInitScript(([s]) => { if (!localStorage.getItem('khaleej-app')) localStorage.setItem('khaleej-app', s); }, [state]);
const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 150)));
await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(9000);
async function time(label, tap, shown, content) {
  const t0 = Date.now(); await tap();
  await page.getByText(shown, { exact: false }).last().waitFor({ timeout: 15000 }); const t1 = Date.now();
  if (content) await page.locator(content).last().waitFor({ timeout: 15000 });
  const t2 = Date.now();
  console.log(label.padEnd(26), 'screen', String(t1 - t0).padStart(5), 'ms | content', String(t2 - t0).padStart(5), 'ms');
}
const back = async () => { const t0 = Date.now(); await page.goBack(); await page.getByText('Popular job types').first().waitFor({ state: 'visible' }); console.log('  back to Home'.padEnd(26), String(Date.now() - t0).padStart(5), 'ms'); await page.waitForTimeout(800); };
await time('Latest jobs View all', () => page.getByText(/^Latest jobs/).last().click(), 'live jobs', 'text=/^Posted /');
await back();
await time('By city', () => page.getByText('By city', { exact: false }).first().click(), 'Jobs by city', 'text=/Jobs in Dubai/');
{ await page.waitForTimeout(900); const t0 = Date.now(); await page.getByText('Jobs in Dubai').last().click(); await page.waitForURL(/\/jobs/); await page.locator('text=/^Posted /').last().waitFor();
  console.log('  city -> jobs'.padEnd(26), 'content', String(Date.now() - t0).padStart(5), 'ms', page.url().replace(BASE, '')); }
await page.goBack(); await page.waitForTimeout(800); await back();
await time('By country', () => page.getByText('By country', { exact: false }).first().click(), 'Jobs by country', 'text=/Jobs in Qatar/');
await back();
{ const t0 = Date.now(); await page.getByText(/^Engineering/).first().click(); await page.waitForURL(/\/jobs/); await page.locator('text=/^Posted /').last().waitFor();
  console.log('Popular type tile'.padEnd(26), 'content', String(Date.now() - t0).padStart(5), 'ms', page.url().replace(BASE, '')); }
const t0 = Date.now(); await page.getByPlaceholder(/Search jobs/).last().fill('engineer'); await page.waitForTimeout(50);
console.log('typing "engineer" returns', Date.now() - t0, 'ms');
await page.waitForTimeout(1500);
await page.locator('text=/^Posted /').filter({ visible: true }).first().click(); await page.waitForURL(/\/job\//); await page.waitForTimeout(1200);
await page.goBack(); await page.waitForTimeout(1500);
console.log('after job + back: search still', JSON.stringify(await page.getByPlaceholder(/Search jobs/).last().inputValue()), '| type filter still', (await page.locator('body').innerText()).includes('Engineering'));
console.log('errors:', errs.length ? errs : 'none');
await b.close();
