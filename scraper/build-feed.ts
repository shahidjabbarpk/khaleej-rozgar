/**
 * Hourly feed builder (GitHub Actions -> .github/workflows/feed.yml).
 *   1. fetch every free source (src/lib/sources.ts - the same code the phone runs)
 *   2. add jobs that phones found and reported to the Worker (/finds), when WORKER_URL is set
 *   3. keep firstSeen of known jobs, drop jobs that left their source (expired)
 *   4. write data/jobs.json + data/meta.json
 *   5. push NEW jobs to FCM topics (one push per topic; a summary when several) - skipped on the very first run
 * Run: node --experimental-strip-types scraper/build-feed.ts
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { categorize, dedupe, fetchAllSources } from '../src/lib/sources.ts';
import { isStale } from '../src/lib/format.ts';
import { checkPost } from '../src/lib/scam.ts';
import { fetchAmazon, fetchCareerjet, fetchJooble, ROTATING } from './aggregators.ts';
import { pushText, topicFor } from '../src/lib/topics.ts';
import type { Feed, Job } from '../src/lib/types.ts';
import { sendPush, serviceAccount } from './fcm.ts';

const COUNTRY_EN: Record<string, string> = { sa: 'Saudi Arabia', ae: 'UAE', qa: 'Qatar', kw: 'Kuwait', om: 'Oman', bh: 'Bahrain' };
const OUT = 'data/jobs.json';
const META = 'data/meta.json';
const MAX_PUSHES_PER_RUN = 60;
/**
 * Job alerts are a digest, not one push per hourly run: new jobs wait in meta.pending and go out at
 * 07:00, 12:00 and 17:00 Gulf time (04, 09, 14 UTC) - at most 3 a day. FORCE_DIGEST=1 sends now.
 */
export const DIGEST_HOURS_UTC = [4, 9, 14];

function readJson<T>(p: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(p, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

const worker = () => process.env.WORKER_URL?.replace(/\/$/, '') ?? '';
const feedHeaders = () => ({ 'x-feed-key': process.env.FEED_KEY ?? '', 'content-type': 'application/json' });

/** Ids the Worker already pushed (a phone found them first) - never push those twice. */
async function workerSeen(ids: string[]): Promise<Set<string>> {
  if (!worker() || !ids.length) return new Set();
  const out = new Set<string>();
  for (let i = 0; i < ids.length; i += 150) {
    try {
      const r = await fetch(`${worker()}/seen?ids=${ids.slice(i, i + 150).join(',')}`);
      ((await r.json()) as { seen: string[] }).seen.forEach((x) => out.add(x));
    } catch {}
  }
  return out;
}

async function markWorkerSeen(ids: string[]) {
  if (!worker() || !ids.length) return;
  await fetch(`${worker()}/seen`, { method: 'POST', headers: feedHeaders(), body: JSON.stringify({ ids }) }).catch(() => {});
}

async function phoneFinds(): Promise<Job[]> {
  const url = process.env.WORKER_URL;
  if (!url) return [];
  try {
    const r = await fetch(`${url.replace(/\/$/, '')}/finds`, { headers: { 'x-feed-key': process.env.FEED_KEY ?? '' } });
    if (!r.ok) throw new Error(String(r.status));
    return ((await r.json()) as { jobs: Job[] }).jobs ?? [];
  } catch (e) {
    console.log('worker finds failed:', e);
    return [];
  }
}

async function main() {
  const now = new Date().toISOString();
  const firstRun = !existsSync(OUT);
  const prev = readJson<Feed>(OUT, { updatedAt: now, jobs: [] });
  const meta = readJson<{ pushed: string[]; pending?: string[] }>(META, { pushed: [] });
  const known = new Map(prev.jobs.map((j) => [j.id, j]));

  const extra = async (name: string, p: Promise<Job[]>) => {
    try { return { name, jobs: await p }; } catch (e) { return { name, jobs: [] as Job[], error: String((e as Error)?.message ?? e) }; }
  };
  const results = [...await fetchAllSources(now), ...await Promise.all([
    extra('amazon', fetchAmazon(now)), extra('careerjet', fetchCareerjet(now)), extra('jooble', fetchJooble(now)),
  ])];
  for (const r of results) console.log(`${r.name}: ${r.jobs.length}${r.error ? `  ERROR ${r.error}` : ''}`);
  const failed = new Set(results.filter((r) => r.error).map((r) => r.name.split(':')[0]));

  let jobs = dedupe([...results.flatMap((r) => r.jobs), ...(await phoneFinds())]);
  // a source that failed this hour keeps its old jobs instead of losing them all
  // aggregator queries rotate by the hour: keep their jobs for ROTATE_KEEP_DAYS after we first saw them
  const ROTATE_KEEP_DAYS = 7;
  const ids = new Set(jobs.map((j) => j.id));
  const keepOld = prev.jobs.filter((j) => !ids.has(j.id) && (failed.has(j.source)
    || (ROTATING.includes(j.source) && Date.now() - Date.parse(j.firstSeen) < ROTATE_KEEP_DAYS * 86_400_000)));
  // category is re-derived so kept jobs follow the current category rules too
  jobs = [...jobs, ...keepOld].map((j) => ({ ...j, category: j.source === 'admin' || j.source === 'user' ? j.category : categorize(j.title), firstSeen: known.get(j.id)?.firstSeen ?? now }))
    // old jobs are not live jobs: drop anything posted more than MAX_JOB_AGE_DAYS ago
    .filter((j) => !isStale(j))
    // never pass on a job that asks workers for money (visa fee, registration fee...) - same rule as user posts
    .filter((j) => j.source === 'dubaicareers' || checkPost(`${j.title}\n${j.description ?? ''}`, true).ok);
  jobs = dedupe(jobs);
  jobs.sort((a, b) => (b.postedDate ?? b.firstSeen.slice(0, 10)).localeCompare(a.postedDate ?? a.firstSeen.slice(0, 10)));

  const fresh = jobs.filter((j) => !known.has(j.id));
  mkdirSync('data', { recursive: true });
  // applyUrl that only repeats url is dropped (the app falls back to url): keeps the feed under
  // jsDelivr's 20 MB limit so the CDN backup link keeps working, and makes the download smaller
  const slim = jobs.map((j) => (j.applyUrl && j.applyUrl === j.url && j.source !== 'admin' && j.source !== 'user' ? (({ applyUrl, ...rest }) => rest)(j) : j));
  // hard cap: if it is still too big, the oldest jobs go (the list is sorted newest first)
  let body = JSON.stringify({ updatedAt: now, jobs: slim } satisfies Feed);
  for (let n = slim.length; Buffer.byteLength(body) > 19_000_000 && n > 1000; ) {
    n -= 500;
    body = JSON.stringify({ updatedAt: now, jobs: slim.slice(0, n) } satisfies Feed);
  }
  writeFileSync(OUT, body);
  console.log(`feed: ${jobs.length} jobs, ${fresh.length} new`);

  // ---- push
  const pushed = new Set(meta.pushed);
  const byWorker = await workerSeen(fresh.map((j) => j.id));
  // new jobs join the waiting digest; it goes out only at a digest hour
  const pending = new Set((meta.pending ?? []).filter((id) => !pushed.has(id)));
  if (!firstRun) fresh.filter((j) => !pushed.has(j.id) && !byWorker.has(j.id)).forEach((j) => pending.add(j.id));
  const digestNow = DIGEST_HOURS_UTC.includes(new Date().getUTCHours()) || process.env.FORCE_DIGEST === '1';
  const live = new Set(jobs.map((j) => j.id));
  const toPush = digestNow ? jobs.filter((j) => pending.has(j.id)) : [];
  [...pending].forEach((id) => { if (!live.has(id)) pending.delete(id); }); // left the feed: drop
  const sa = serviceAccount();
  let sent = 0;
  if (firstRun) console.log('first run: no pushes (everything is "new")');
  else if (!digestNow) console.log(`not a digest hour: ${pending.size} jobs wait for the next digest`);
  else if (!sa) console.log('FIREBASE_SERVICE_ACCOUNT not set: no pushes');
  else {
    const byTopic = new Map<string, Job[]>();
    for (const j of toPush) byTopic.set(topicFor(j), [...(byTopic.get(topicFor(j)) ?? []), j]);
    for (const [topic, list] of byTopic) {
      if (sent >= MAX_PUSHES_PER_RUN) break;
      const { title, body } = pushText(list, COUNTRY_EN[list[0]!.country] ?? 'the Gulf');
      try {
        await sendPush(sa, {
          topic, title, body, channel: list[0]!.sector === 'govt' ? 'govt-jobs' : 'new-jobs', tag: `digest-${list[0]!.country}`,
          data: list.length === 1 ? { jobId: list[0]!.id } : { screen: '/', jobIds: list.slice(0, 40).map((j) => j.id).join(',') },
        });
        sent++;
        list.forEach((j) => { pushed.add(j.id); pending.delete(j.id); });
      } catch (e) {
        console.log(String(e));
      }
    }
  }
  if (firstRun) toPush.forEach((j) => pushed.add(j.id));
  await markWorkerSeen(fresh.map((j) => j.id));
  writeFileSync(META, JSON.stringify({
    updatedAt: now, total: jobs.length, new: fresh.length, pushes: sent,
    sources: Object.fromEntries(results.map((r) => [r.name, r.error ? `error: ${r.error}` : r.jobs.length])),
    pushed: [...pushed].slice(-8000),
    pending: [...pending].slice(-3000),
  }, null, 1));
  console.log(`pushes sent: ${sent}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
