// Phase 1 web check: fresh onboarding choices applied on Home, settings city change, saved job opens.
import { chromium } from 'playwright-core';
const BASE = 'http://localhost:8092';
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 380, height: 820 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror ' + String(e).slice(0, 200)));
const shot = (n) => page.screenshot({ path: `tools/shots/p1-${n}.png` });
const click = async (txt) => { await page.getByText(txt, { exact: true }).first().click(); await page.waitForTimeout(900); };
await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(9000);
await click('Kuwait'); await click('Continue');           // step 1 country (one tap)
await click('Kuwait City'); await click('Continue');      // step 2 city (one tap)
await page.getByText('Type your work, e.g. warehouse').first().click(); await page.waitForTimeout(800);
await click('Driver'); await click('Save (1)');
await shot('1-type'); await click('Continue'); await page.waitForTimeout(5000);
await shot('2-home');
const home = await page.locator('body').innerText();
console.log('home country Kuwait:', home.includes('Kuwait'), '| for-you Driver:', /Jobs for you[\s\S]{0,80}Driver/.test(home));
// settings: change city on Me, then Home
await page.goto(BASE + '/me'); await page.waitForTimeout(4000); await shot('3-me');
console.log('me has Saved jobs row:', (await page.locator('body').innerText()).includes('Saved jobs'));
// change city in settings -> Home follows (client-side tab nav keeps the same store)
await page.getByText('Kuwait City', { exact: true }).last().click(); await page.waitForTimeout(900);
await page.getByText('Hawalli', { exact: true }).last().click(); await page.waitForTimeout(900);
await page.getByText('Jobs', { exact: true }).last().click(); await page.waitForTimeout(2500); await shot('4-home-city');
const h2 = await page.locator('body').innerText();
console.log('home city now Hawalli:', h2.includes('Hawalli'), '| still Kuwait City:', h2.includes('Kuwait City'));
// saved jobs: one still in the feed + one that left the feed long ago (the case that used to crash)
const seed = JSON.parse((await import('node:fs')).readFileSync('src/data/seed.json', 'utf8'));
const live = seed.jobs[0];
const gone = { ...seed.jobs[1], id: 'gone-123', title: 'Old saved job', lastDate: '2026-01-01' };
await page.evaluate(([l, g]) => {
  const k = 'khaleej-app'; const st = JSON.parse(localStorage.getItem(k));
  st.state.saved = { [l.id]: l, [g.id]: g }; localStorage.setItem(k, JSON.stringify(st));
}, [live, gone]);
await page.goto(BASE + '/me'); await page.waitForTimeout(5000);
await page.getByText('Saved jobs', { exact: true }).first().click(); await page.waitForTimeout(2500); await shot('5-saved');
for (const t of [live.title, 'Old saved job']) {
  await page.getByText(t, { exact: true }).first().click(); await page.waitForTimeout(2500);
  const body = await page.locator('body').innerText();
  console.log('opened saved', JSON.stringify(t.slice(0, 30)), '->', page.url().replace(BASE, ''), '| shows title:', body.includes(t));
  await shot('6-' + (t === live.title ? 'live' : 'gone'));
  await page.goBack(); await page.waitForTimeout(2000);
}
console.log('errors:', errs.length ? errs : 'none');
await b.close();
