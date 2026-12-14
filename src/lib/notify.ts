import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { deadlineMs } from './format';
import { translate } from './i18n';
import { jobInArea } from './places';
import { useApp } from './store';
import type { Job, SearchAlert } from './types';

export const CHANNEL = 'new-jobs';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function createChannels() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'New jobs', importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 220, 120, 220], lightColor: '#0B6E4F',
  });
  await Notifications.setNotificationChannelAsync('govt-jobs', {
    name: 'Government jobs', importance: Notifications.AndroidImportance.HIGH, lightColor: '#0B6E4F',
  });
  await Notifications.setNotificationChannelAsync('my-posts', { name: 'My posts', importance: Notifications.AndroidImportance.DEFAULT });
  await Notifications.setNotificationChannelAsync('reminders', { name: 'Deadline reminders', importance: Notifications.AndroidImportance.HIGH });
}

export async function notificationsAllowed(): Promise<boolean> {
  try {
    return (await Notifications.getPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/**
 * Alerts are ON by default. On Android 13+ the system still needs POST_NOTIFICATIONS: we ask once,
 * on the first launch (onboarding "Turn on job alerts"). Below Android 13 this returns true at once.
 * If the user says no we never ask again - the Alerts tab shows a small "Turn on" banner instead.
 */
export async function setupNotifications(ask: boolean): Promise<boolean> {
  await createChannels().catch(() => {});
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  if (!ask || !cur.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Only what the user wants: country/city, category, govt switch. */
export function matchesAlerts(job: Job): boolean {
  const { alertCategories, country, city, notifyGovt } = useApp.getState();
  if (!jobInArea(job, country, city)) return false;
  if (job.sector === 'govt') return notifyGovt;
  return alertCategories.includes(job.category);
}

/** Job alerts come as a digest: at least 4 hours apart and at most 3 a day, one notification each. */
export const DIGEST_GAP_MS = 4 * 3_600_000;
export const DIGEST_MAX_PER_DAY = 3;

/** True when a digest may go out now (pure, for tests). */
export function digestDue(sent: number[], now = Date.now()): boolean {
  const today = sent.filter((t) => now - t < 86_400_000);
  const last = Math.max(0, ...sent);
  return today.length < DIGEST_MAX_PER_DAY && now - last >= DIGEST_GAP_MS;
}

/** Add matched jobs to the waiting digest, then send it if it is due. */
async function queueDigest(jobs: Job[]): Promise<void> {
  const { digestPending, set } = useApp.getState();
  const have = new Set(digestPending.map((x) => x.id));
  const add = jobs.filter((j) => !have.has(j.id)).map((j) => ({ id: j.id, title: j.title }));
  if (add.length) set({ digestPending: [...add, ...digestPending].slice(0, 60) });
  await flushDigest();
}

/** One notification + ONE alert-center entry for everything waiting, when the 4 h / 3-a-day rule allows. */
export async function flushDigest(now = Date.now()): Promise<void> {
  const { digestPending, digestSent, notify, lang, addAlert, set } = useApp.getState();
  if (!notify || !digestPending.length || !digestDue(digestSent, now) || !(await notificationsAllowed())) return;
  const one = digestPending.length === 1 ? digestPending[0]! : null;
  const title = one ? `🆕 ${one.title}` : `🔔 ${digestPending.length} ${translate(lang, 'notifTitleMany')}`;
  const body = one ? translate(lang, 'notifTapToSee') : digestPending.slice(0, 4).map((j) => `• ${j.title}`).join('\n');
  const jobIds = digestPending.map((j) => j.id);
  addAlert({ id: `digest-${now}`, title, body, ...(one ? { jobId: one.id } : { jobIds }), at: now });
  set({ digestPending: [], digestSent: [...digestSent.filter((t) => now - t < 86_400_000), now] });
  await Notifications.scheduleNotificationAsync({
    content: { title, body, data: one ? { jobId: one.id } : { jobIds: jobIds.join(',') } },
    trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null,
  }).catch(() => {});
}

/**
 * Local alerts for jobs this phone found itself (background task). Jobs from the feed / the Worker
 * arrive as FCM topic digests instead, so `skip` holds those ids to avoid doubles.
 */
export async function notifyNewJobs(jobs: Job[], skip: Set<string> = new Set()): Promise<void> {
  if (!useApp.getState().notify) return;
  const wanted = jobs.filter((j) => matchesAlerts(j) && !skip.has(j.id));
  if (wanted.length) await queueDigest(wanted);
  else await flushDigest();
}

/** Same rule as the jobs list: area (strict), job type, and the typed words in title / company / city. */
export function searchMatches(job: Job, a: SearchAlert): boolean {
  if (!jobInArea(job, a.country, a.city, true)) return false;
  if (a.cat && job.category !== a.cat) return false;
  const q = a.q.trim().toLowerCase();
  return !q || `${job.title} ${job.organization} ${job.cities.join(' ')}`.toLowerCase().includes(q);
}

/** A short name for a saved search: "driver • Sharjah". */
export function searchLabel(a: SearchAlert, catLabel: (c: string) => string): string {
  return [a.q.trim(), a.cat ? catLabel(a.cat) : '', a.city ?? ''].filter(Boolean).join(' • ');
}

/** "Alert me for this search" + own typed job types: their new jobs join the job-alert digest. */
export async function notifySearchAlerts(fresh: Job[]): Promise<void> {
  const { searchAlerts, myKeywords, country, city, notify } = useApp.getState();
  // own typed job types ("warehouse") alert like saved searches, in the user's own country / city
  const wordAlerts: SearchAlert[] = notify ? myKeywords.map((w) => ({ id: `w-${w}`, q: w, cat: null, country, city })) : [];
  const all = [...searchAlerts, ...wordAlerts];
  const hits = all.length ? fresh.filter((j) => all.some((a) => searchMatches(j, a))) : [];
  if (hits.length) await queueDigest(hits);
  else await flushDigest();
}

/** Local reminders at 9 AM Gulf time, 3 days and 1 day before the last date. False if both are past. */
export async function scheduleDeadlineReminder(job: Job): Promise<boolean> {
  const end = deadlineMs(job);
  if (end == null || !useApp.getState().notifyReminders) return false;
  await cancelReminder(job.id);
  const { lang } = useApp.getState();
  const ids: string[] = [];
  for (const days of [3, 1]) {
    const at = new Date(Date.parse(`${job.lastDate}T09:00:00+03:00`) - days * 86_400_000);
    if (at.getTime() < Date.now() + 60_000) continue;
    ids.push(await Notifications.scheduleNotificationAsync({
      content: {
        title: days === 1 ? `⏰ ${translate(lang, 'reminderTitle')}` : `⏳ ${days} ${translate(lang, 'daysLeft')}`,
        body: `${job.title} — ${job.organization}`,
        data: { jobId: job.id },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: 'reminders' },
    }));
  }
  if (!ids.length) return false;
  const { reminders, set } = useApp.getState();
  set({ reminders: { ...reminders, [job.id]: ids.join(',') } });
  return true;
}

export async function cancelReminder(jobId: string) {
  const { reminders, set } = useApp.getState();
  const stored = reminders[jobId];
  if (!stored) return;
  for (const id of stored.split(',')) await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
  const next = { ...reminders };
  delete next[jobId];
  set({ reminders: next });
}
