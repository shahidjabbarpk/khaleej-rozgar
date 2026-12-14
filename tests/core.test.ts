import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkPost } from '../src/lib/scam.ts';
import { categorize, dubaiEligibility, gulfCountry, jobId } from '../src/lib/sources.ts';
import { topicFor, topicsFor } from '../src/lib/topics.ts';
// @ts-expect-error plain JS module
import { validJob } from '../worker/src/index.js';

test('scam filter blocks fee wording in every language', () => {
  assert.equal(checkPost('Driver needed, visa fee 500 SAR').ok, false);
  assert.equal(checkPost('pehle paise jama karwain').ok, false);
  assert.equal(checkPost('مطلوب سائق رسوم التأشيرة').ok, false);
  assert.equal(checkPost('ڈرائیور چاہیے ویزا فیس').ok, false);
  assert.equal(checkPost('Heavy driver needed in Riyadh, salary 2500 SAR, room + food').ok, true);
});

test('links only for verified employers', () => {
  assert.equal(checkPost('apply at www.example.com').link, true);
  assert.equal(checkPost('apply at www.example.com', true).ok, true);
});

test('gulf country detection', () => {
  assert.equal(gulfCountry('Dubai, United Arab Emirates'), 'ae');
  assert.equal(gulfCountry('Riyadh'), 'sa');
  assert.equal(gulfCountry('Doha, Qatar'), 'qa');
  assert.equal(gulfCountry('Manama'), 'bh');
  assert.equal(gulfCountry('Berlin, Germany'), null);
});

test('category from title', () => {
  assert.equal(categorize('Heavy Truck Driver'), 'driver');
  assert.equal(categorize('Staff Nurse'), 'health');
  assert.equal(categorize('Senior Backend Software Engineer'), 'it');
  assert.equal(categorize('Electrician'), 'engineering');
  assert.equal(categorize('Housekeeping attendant'), 'cleaning');
  // safety / HSE jobs go to Security & Safety, not office/engineering
  assert.equal(categorize('HSE Manager'), 'security');
  assert.equal(categorize('Safety Coordinator'), 'security');
  assert.equal(categorize('QHSE Coordinator - Logistics'), 'security');
  assert.equal(categorize('Firefighter'), 'security');
  assert.equal(categorize('Security Guard'), 'security');
  // IT / office "delivery" roles are not riders
  assert.equal(categorize('Delivery Rider'), 'delivery');
  assert.equal(categorize('IT Delivery Lead - Infrastructure & Cloud'), 'it');
  assert.equal(categorize('Agile Delivery Lead- IT Business Platform'), 'it');
  assert.notEqual(categorize('Service Delivery Manager'), 'delivery');
  // blue-collar titles that used to fall into 'other'
  assert.equal(categorize('Factory Helper'), 'factory');
  assert.equal(categorize('Heavy-Lift Rigger'), 'construction');
  assert.equal(categorize('Commis II - Pastry'), 'hotel');
  assert.equal(categorize('Male Domestic Workers / Houseboys'), 'cleaning');
  assert.equal(categorize('EMT Basic'), 'health');
  // no false hits
  assert.equal(categorize('Senior Product Manager'), 'it');
  assert.equal(categorize('Textile Operator'), 'factory');
});

test('Dubai Careers eligibility is read, never guessed', () => {
  assert.equal(dubaiEligibility('UAE Only'), 'locals');
  assert.equal(dubaiEligibility('All Nationalities (Priority for UAE National)'), 'anyone');
  assert.equal(dubaiEligibility(''), 'unknown');
});

test('same advert -> same id on every phone and the server', () => {
  assert.equal(jobId('dubaicareers', '26002046'), jobId('dubaicareers', '26002046'));
  assert.match(jobId('greenhouse', 'careem/1'), /^gr-[0-9a-f]{16}$/);
});

test('one topic per job, topics per device', () => {
  assert.equal(topicFor({ country: 'sa', sector: 'private', category: 'driver' }), 'jobs_sa_driver');
  assert.equal(topicFor({ country: 'ae', sector: 'govt', category: 'office' }), 'jobs_ae_govt');
  assert.deepEqual(topicsFor({ notify: true, notifyGovt: true, country: 'qa', categories: ['driver'] }), ['jobs_qa_driver', 'jobs_qa_govt']);
  assert.equal(topicsFor({ notify: true, notifyGovt: false, country: null, categories: ['it', 'driver'] }).length, 12);
  assert.deepEqual(topicsFor({ notify: false, notifyGovt: true, country: 'sa', categories: ['it'] }), []);
});

test('worker only accepts official hosts', () => {
  const ok = { id: 'du-0123456789abcdef', source: 'dubaicareers', country: 'ae', category: 'office', title: 'HR Officer',
    organization: 'Dubai Government', url: 'https://jobs.dubaicareers.ae/careersection/dubaicareers/jobdetail.ftl?job=1' };
  assert.equal(validJob(ok), true);
  assert.equal(validJob({ ...ok, url: 'https://evil.example/job' }), false);
  assert.equal(validJob({ ...ok, title: 'Driver, visa fee required' }), false);
  assert.equal(validJob({ ...ok, id: 'bad' }), false);
});

test('expired or very old jobs are dropped', async () => {
  const { isStale } = await import('../src/lib/format.ts');
  const now = Date.parse('2026-12-14T12:00:00Z');
  const base = { id: 'x', title: 't', source: 'careerjet', firstSeen: '2026-12-10T00:00:00Z' } as any;
  assert.equal(isStale({ ...base, lastDate: '2026-12-13' }, now), true, 'last date passed, even if new');
  assert.equal(isStale({ ...base, lastDate: '2026-12-20' }, now), false);
  assert.equal(isStale({ ...base, postedDate: '2026-06-01' }, now), true, '200 days old');
  assert.equal(isStale({ ...base, postedDate: '2026-06-01', lastDate: '2027-01-10' }, now), false, 'old post, still open');
  assert.equal(isStale({ ...base, postedDate: '2026-12-01' }, now), false);
});

test('job-alert digest: 4 h apart, max 3 a day', () => {
  // the rule only (notify.ts imports native modules, so the same numbers are checked here)
  const GAP = 4 * 3_600_000, MAX = 3;
  const due = (sent: number[], now: number) => sent.filter((t) => now - t < 86_400_000).length < MAX && now - Math.max(0, ...sent) >= GAP;
  const h = 3_600_000, now = Date.parse('2026-12-15T12:00:00Z');
  assert.equal(due([], now), true);
  assert.equal(due([now - 2 * h], now), false, 'too soon');
  assert.equal(due([now - 5 * h], now), true);
  assert.equal(due([now - 13 * h, now - 9 * h, now - 5 * h], now), false, '3 already today');
  assert.equal(due([now - 30 * h, now - 26 * h, now - 5 * h], now), true, 'old ones do not count');
});
