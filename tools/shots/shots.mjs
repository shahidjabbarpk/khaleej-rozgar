// Play Store screenshots from the web version, phone size 1080x1920 (360x640 @3x), one folder per language.
// Uses the installed Chrome. Run while `npx expo start --web --port 8092` is up:
//   node tools/shots/shots.mjs            (all 11)   |   node tools/shots/shots.mjs en ur   (some)
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const BASE = 'http://localhost:8092';
const OUT = new URL('../../store-listing/screenshots-i18n/', import.meta.url);
const LANGS = process.argv.slice(2).length ? process.argv.slice(2)
  : ['en', 'ar', 'ur', 'hi', 'bn', 'ml', 'ta', 'ne', 'si', 'ps', 'tl'];
const COUNTRY = 'ae';
const CATS = ['driver', 'delivery', 'security', 'cleaning', 'hotel', 'construction', 'factory', 'health', 'teaching', 'it', 'engineering', 'sales', 'office', 'other'];

// a good-looking job for the details screen: newest UAE driver job with a real company name
const seed = JSON.parse(readFileSync(new URL('../../src/data/seed.json', import.meta.url), 'utf8'));
const good = seed.jobs.filter((j) => j.country === COUNTRY && j.sector === 'private' && j.organization
  && j.organization !== 'Employer' && (j.description ?? '').length > 300);
const job = good.find((j) => j.category === 'driver') ?? good[0];
// three real jobs for the Saved screen
const savedJobs = [job, ...good.filter((j) => j.id !== job.id && ['hotel', 'construction', 'cleaning', 'security'].includes(j.category)).slice(0, 3)];
const saved = Object.fromEntries(savedJobs.map((j) => [j.id, j]));

const state = (lang, onboarded = true) => JSON.stringify({
  state: { lang, onboarded, country: onboarded ? COUNTRY : null, city: null, theme: 'light', notify: true, alertCategories: CATS, launches: 3, role: 'seeker', saved: onboarded ? saved : {}, savesTotal: savedJobs.length },
  version: 1,
});

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const settle = (page, ms = 2500) => page.waitForTimeout(ms);

for (const lang of LANGS) {
  const dir = new URL(`${lang}/`, OUT);
  mkdirSync(dir, { recursive: true });
  const shot = (page, name) => page.screenshot({ path: fileURLToPath(new URL(name, dir)), fullPage: false });
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'en-US' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(lang, 'pageerror', String(e).slice(0, 160)));

  // 1. home: job list for the UAE
  await page.addInitScript(([s]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('khaleej-app', s); sessionStorage.setItem('seeded', '1'); } }, [state(lang)]);
  await page.goto(`${BASE}/`, { waitUntil: 'load' });
  await settle(page, 7000);
  await shot(page, '1-jobs.png');

  // 2. job details
  await page.goto(`${BASE}/job/${encodeURIComponent(job.id)}`, { waitUntil: 'load' });
  await settle(page, 4000);
  await shot(page, '2-job-details.png');

  // 3. government jobs
  await page.goto(`${BASE}/govt`, { waitUntil: 'load' });
  await settle(page, 4000);
  await shot(page, '3-govt-jobs.png');

  // 4. post a job / looking for work
  await page.goto(`${BASE}/post`, { waitUntil: 'load' });
  await settle(page, 3000);
  await shot(page, '4-post.png');

  // 5. CV maker
  await page.goto(`${BASE}/cv`, { waitUntil: 'load' });
  await settle(page, 3000);
  await shot(page, '5-cv.png');

  // 6. saved jobs
  await page.goto(`${BASE}/saved`, { waitUntil: 'load' });
  await settle(page, 3000);
  await shot(page, '6-saved.png');

  // 7. welcome / pick your country (not onboarded)
  await page.evaluate((s) => localStorage.setItem('khaleej-app', s), state(lang, false));
  await page.goto(`${BASE}/onboarding`, { waitUntil: 'load' });
  await settle(page, 4000);
  await shot(page, '7-welcome.png');

  await ctx.close();
  console.log('done', lang);
}
await browser.close();
