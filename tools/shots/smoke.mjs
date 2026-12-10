// Visit every screen on web, report page errors / console errors / blank screens.
import { chromium } from 'playwright-core';
const BASE = 'http://localhost:8092';
const state = JSON.stringify({ state: { lang: 'en', onboarded: true, country: 'ae', city: 'Sharjah', theme: 'light', notify: true, launches: 3, role: 'seeker' }, version: 1 });
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 360, height: 760 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
let errs = [];
page.on('pageerror', (e) => errs.push('pageerror ' + String(e).slice(0, 200)));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text().slice(0, 200)); });
await page.addInitScript(([s]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('khaleej-app', s); sessionStorage.setItem('seeded', '1'); } }, [state]);
await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(12000);
const id = await page.evaluate(async () => { const r = await fetch('/assets/seed.json').catch(() => null); return null; });
const routes = ['/', '/jobs', '/jobs?city=Sharjah', '/jobs?age=1', '/jobs?q=driver', '/govt', '/saved', '/alerts', '/me', '/post', '/post-job', '/post-seeker',
  '/workers', '/browse', '/cv', '/info', '/my-posts', '/verify', '/onboarding'];
for (const r of routes) {
  errs = [];
  const t0 = Date.now();
  await page.goto(BASE + r, { waitUntil: 'load' }); await page.waitForTimeout(3500);
  const txt = (await page.evaluate(() => document.body.innerText)).trim();
  console.log(`${r.padEnd(22)} ${String(Date.now() - t0).padStart(5)}ms text=${txt.length} ${txt.slice(0, 60).replace(/\n/g, ' | ')}`);
  for (const e of [...new Set(errs)].slice(0, 4)) console.log('   ', e);
}
// open first job from list
await page.goto(BASE + '/jobs', { waitUntil: 'load' }); await page.waitForTimeout(4000);
const href = await page.evaluate(() => [...document.querySelectorAll('a[href*="/job/"]')].map((a) => a.getAttribute('href'))[0] ?? null);
console.log('first job link', href);
if (href) { errs = []; await page.goto(BASE + href); await page.waitForTimeout(3000);
  console.log('job page', (await page.evaluate(() => document.body.innerText)).slice(0, 120).replace(/\n/g, ' | ')); errs.forEach((e) => console.log('   ', e)); }
await b.close();
