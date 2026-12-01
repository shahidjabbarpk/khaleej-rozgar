// Copies the latest scraped feed into the app bundle so a fresh install shows
// real jobs instantly, even offline, before the first network refresh.
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..', 'data', 'jobs.json');
const dst = path.join(__dirname, '..', 'src', 'data', 'seed.json');
if (!fs.existsSync(src)) { console.log('no data/jobs.json - run `npm run scrape` first'); process.exit(0); }
const feed = JSON.parse(fs.readFileSync(src, 'utf8'));
// Keep the APK small: all govt jobs + the newest SEED_PER_COUNTRY private jobs of each country (the full feed downloads on first start).
const SEED_PER_COUNTRY = 250;
const newest = (j) => Date.parse(j.postedDate || j.firstSeen) || 0;
const byCountry = {};
const sorted = [...feed.jobs].sort((a, b) => newest(b) - newest(a));
for (const j of sorted) if (j.sector !== 'govt') (byCountry[j.country] ??= []).push(j);
// all government jobs (the Govt tab) + the newest private jobs per country
const jobs = [...sorted.filter((j) => j.sector === 'govt'), ...Object.values(byCountry).flatMap((l) => l.slice(0, SEED_PER_COUNTRY))];
fs.writeFileSync(dst, JSON.stringify({ ...feed, jobs }));
console.log(`seed: ${jobs.length} of ${feed.jobs.length} jobs -> src/data/seed.json`);
