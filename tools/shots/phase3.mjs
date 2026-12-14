// Phase 3 web check: card labels, Read more + full-advert link on a cut description, the "+" sheet.
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const BASE = 'http://localhost:8092';
const state = JSON.stringify({ state: { lang: 'en', onboarded: true, country: 'ae', city: null, theme: 'light', notify: true, launches: 3, role: 'seeker' }, version: 1 });
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 380, height: 820 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
await ctx.addInitScript(([s]) => { if (!localStorage.getItem('khaleej-app')) localStorage.setItem('khaleej-app', s); }, [state]);
const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 150)));
await page.goto(BASE + '/jobs', { waitUntil: 'load' }); await page.waitForTimeout(9000);
const body = await page.locator('body').innerText();
console.log('card "days ago":', /\d+ days? ago|\d+ hours? ago/.test(body), '| old "Posted 3d":', /Posted \d+[dhm]\b/.test(body), '| "Who can apply:":', body.includes('Who can apply:'));
await page.screenshot({ path: 'tools/shots/p3-cards.png' });
const seed = JSON.parse(readFileSync('src/data/seed.json', 'utf8')).jobs;
const cut = seed.find((j) => j.source === 'jooble' && (j.description ?? '').length > 250);
const html = seed.find((j) => /<b>/.test(j.description ?? ''));
for (const [name, j] of [['cut', cut], ['html', html]]) {
  if (!j) continue;
  await page.goto(BASE + '/job/' + j.id); await page.waitForTimeout(5000);
  const t = await page.locator('body').innerText();
  console.log(name, '| full-advert link:', t.includes('Open the full job advert'), '| raw <b> shown:', t.includes('<b>'), '| source host:', /Source[\s\S]{0,60}– [a-z0-9.-]+\.[a-z]+/.test(t));
  await page.screenshot({ path: `tools/shots/p3-detail-${name}.png`, fullPage: true });
}
const long = seed.find((j) => (j.description ?? '').length > 500);
if (long) { await page.goto(BASE + '/job/' + long.id); await page.waitForTimeout(5000);
  const has = await page.getByText('Read more').count(); console.log('long description Read more:', has > 0, '| title shown:', (await page.locator('body').innerText()).includes(long.title.slice(0, 20)), long.source, long.description.length); await page.screenshot({ path: 'tools/shots/p3-long.png', fullPage: true }); console.log('has Show less/more text:', (await page.content()).includes('Read more'));
  if (has) { await page.getByText('Read more').first().click(); await page.waitForTimeout(600); console.log('after tap Show less:', await page.getByText('Show less').count() > 0); } }
await page.goto(BASE + '/'); await page.waitForTimeout(5000);
await page.getByLabel('What do you want to post?').first().click(); await page.waitForTimeout(1200);
await page.screenshot({ path: 'tools/shots/p3-plus.png' });
const sheet = await page.locator('body').innerText();
console.log('+ sheet:', ['Post a job', 'Find workers'].map((x) => `${x}=${sheet.includes(x)}`).join(' '));
await page.getByText('Find workers', { exact: true }).last().click(); await page.waitForTimeout(2500);
console.log('opened', page.url().replace(BASE, '')); await page.goBack(); await page.waitForTimeout(1500);
console.log('one back ->', page.url().replace(BASE, '') || '/');
console.log('errors:', errs.length ? errs : 'none');
await b.close();
