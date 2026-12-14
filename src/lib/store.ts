import { InteractionManager } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import seed from '../data/seed.json';
import { isStale } from './format';
import { Storage } from './kv';
import type { Lang } from './i18n';
import type { AlertItem, Category, Country, Feed, Job, Profile, SearchAlert } from './types';
import type { CvData } from './cv';

export const ALL_CATEGORIES: Category[] = ['driver', 'construction', 'cleaning', 'hotel', 'security', 'sales', 'office',
  'it', 'health', 'engineering', 'teaching', 'delivery', 'factory', 'other'];

interface AppState {
  jobs: Job[];
  updatedAt: string | null;   // feed generation time
  lastChecked: string | null; // last successful refresh on this device
  seenIds: string[];          // ids already notified/shown, for new-job detection
  saved: Record<string, Job>;
  reminders: Record<string, string>; // jobId -> scheduled notification ids
  lang: Lang;                 // always English after install; changed in Settings
  theme: 'light' | 'dark';
  // alerts are ON by default (Android 13+ still asks POST_NOTIFICATIONS on first launch)
  notify: boolean;
  notifyGovt: boolean;
  notifyReminders: boolean;
  translateOnMobile: boolean; // allow 30 MB ML Kit packs on mobile data
  alertCategories: Category[];
  myKeywords: string[];       // own job types typed in "My job types" (e.g. "warehouse"): My jobs = titles with these words
  searchAlerts: SearchAlert[]; // "Alert me for this search" on the jobs list (max 5)
  digestPending: { id: string; title: string }[]; // matched new jobs waiting for the next job-alert digest
  digestSent: number[]; // when the last job-alert digests went out (max 3 a day, 4 h apart)
  subscribedTopics: string[]; // FCM topics this device is in now
  alertHistory: AlertItem[];
  country: Country | null;    // picked in onboarding; null = all Gulf
  city: string | null;
  role: 'seeker' | 'employer';
  cv: CvData | null;
  profile: Profile | null;
  admin: boolean;
  onboarded: boolean;
  lastInterstitial: number;
  lastAppOpenAd: number;
  selfRestartAt: number;      // app restarted itself (language / RTL switch) - no App Open ad right after
  launches: number;
  syncing: boolean;           // not persisted - drives skeleton loaders
  alertsSeenAt: number;
  savesTotal: number;
  reviewAskedAt: number | null;
  notifAskedAt: number | null;  // the in-app "turn on job alerts" popup (2 min after start) was shown

  /** Merge a fresh feed in; returns the jobs never seen before on this device. */
  ingest: (feed: Feed) => Job[];
  toggleSave: (job: Job) => boolean;
  addAlert: (a: AlertItem) => void;
  set: (patch: Partial<AppState>) => void;
}

const rawSeed = seed as unknown as Feed;
// old jobs never show anywhere (Jobs, Govt, Alerts): drop them from the seed and every fresh feed
const seedFeed: Feed = { ...rawSeed, jobs: rawSeed.jobs.filter((j) => !isStale(j)) };

const JOBS_KEY = 'khaleej-jobs';

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      jobs: seedFeed.jobs,
      updatedAt: seedFeed.updatedAt,
      lastChecked: null,
      seenIds: seedFeed.jobs.map((j) => j.id),
      saved: {},
      reminders: {},
      lang: 'en',
      theme: 'light',
      notify: true,
      notifyGovt: true,
      notifyReminders: true,
      translateOnMobile: false,
      alertCategories: [...ALL_CATEGORIES],
      myKeywords: [],
      searchAlerts: [],
      digestPending: [],
      digestSent: [],
      subscribedTopics: [],
      alertHistory: [],
      country: null,
      city: null,
      role: 'seeker',
      cv: null,
      profile: null,
      admin: false,
      onboarded: false,
      lastInterstitial: 0,
      lastAppOpenAd: 0,
      selfRestartAt: 0,
      launches: 0,
      syncing: false,
      alertsSeenAt: Date.now(),
      savesTotal: 0,
      reviewAskedAt: null,
      notifAskedAt: null,

      ingest: (rawFeed) => {
        const feed = { ...rawFeed, jobs: rawFeed.jobs.filter((j) => !isStale(j)) };
        const seen = new Set(get().seenIds);
        const fresh = feed.jobs.filter((j) => !seen.has(j.id));
        const saved = { ...get().saved };
        for (const j of feed.jobs) if (saved[j.id]) saved[j.id] = j;
        set({
          jobs: feed.jobs,
          updatedAt: feed.updatedAt,
          lastChecked: new Date().toISOString(),
          // remember ids after they leave the feed so they never re-alert
          seenIds: [...new Set([...feed.jobs.map((j) => j.id), ...get().seenIds])].slice(0, 15000),
          saved,
        });
        return fresh;
      },
      toggleSave: (job) => {
        const saved = { ...get().saved };
        const now = !saved[job.id];
        if (now) saved[job.id] = job;
        else delete saved[job.id];
        set({ saved });
        return now;
      },
      addAlert: (a) => {
        const rest = get().alertHistory.filter((x) => x.id !== a.id);
        set({ alertHistory: [a, ...rest].slice(0, 100) });
      },
      set: (patch) => set(patch),
    }),
    {
      name: 'khaleej-app',
      version: 1,
      storage: createJSONStorage(() => Storage),
      // The feed has 5000+ jobs (5 MB). They are NOT in this blob: saving them on every tap (country, city,
      // alerts seen...) froze the app for seconds. Jobs have their own key, written only after a refresh.
      partialize: ({ ingest, toggleSave, addAlert, set, syncing, jobs, ...rest }) => rest,
    },
  ),
);

// ---- jobs: own storage key, saved once per refresh (debounced, after animations), never on other taps
let jobsLoaded = false;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
useApp.subscribe((s, prev) => {
  if (!jobsLoaded || s.jobs === prev.jobs) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    InteractionManager.runAfterInteractions(() => {
      Promise.resolve(Storage.setItem(JOBS_KEY, JSON.stringify(useApp.getState().jobs))).catch(() => {});
    });
  }, 3000);
});

async function loadJobs() {
  try {
    const raw = await Storage.getItem(JOBS_KEY);
    const list = raw ? (JSON.parse(raw) as Job[]) : null;
    if (Array.isArray(list) && list.length) {
      const fresh = list.filter((j) => j && j.id && !isStale(j));
      // keep whichever is newer: the bundled seed or what this phone saved
      if (fresh.length >= useApp.getState().jobs.length / 2) useApp.setState({ jobs: fresh });
    }
  } catch {}
  jobsLoaded = true;
}

let hydration: Promise<void> | null = null;
export function waitForHydration(): Promise<void> {
  hydration ??= new Promise<void>((resolve) => {
    if (useApp.persist.hasHydrated()) return resolve();
    const unsub = useApp.persist.onFinishHydration(() => {
      unsub();
      resolve();
    });
  }).then(loadJobs);
  return hydration;
}
