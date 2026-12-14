import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, InteractionManager } from 'react-native';

/**
 * One tap = one screen. When a page opened slowly, people tapped again and the same page was pushed
 * twice - then Back had to be pressed two times. The same page pushed again within 800 ms is ignored.
 * Installed once from the root layout; every router.push in the app goes through it.
 */
export function guardDoublePush() {
  const r = router as unknown as { push: (...a: unknown[]) => unknown; __guarded?: boolean };
  if (r.__guarded) return;
  const push = r.push.bind(router);
  let last = 0;
  let lastTo = '';
  r.push = (...a: unknown[]) => {
    const now = Date.now();
    // only the SAME page again is a double tap; a different page (city list -> a city) opens at once,
    // otherwise a quick next tap was swallowed and needed a second tap
    const to = JSON.stringify(a[0] ?? '');
    if (to === lastTo && now - last < 800) return;
    last = now;
    lastTo = to;
    return push(...a);
  };
  r.__guarded = true;
}

/** Back, or Home when there is nothing to go back to (opened from a notification / deep link). */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/**
 * False for the first moment of a screen, true once the slide-in animation is done. Heavy lists render
 * after that (skeleton meanwhile), so the new page appears at once instead of the app freezing.
 */
export function useAfterTransition(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const h = InteractionManager.runAfterInteractions(() => setReady(true));
    return () => h.cancel();
  }, []);
  return ready;
}

/** Phone Back on a page opened from a notification (nothing behind it): go Home instead of closing the app. */
export function useBackToHome() {
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (router.canGoBack()) return false;
      router.replace('/');
      return true;
    });
    return () => sub.remove();
  }, []);
}

/** Where an alert / notification leads: one job -> that job; several -> those jobs; else the newest jobs. */
export function openAlertTarget(a: { jobId?: string; jobIds?: string[] }) {
  if (a.jobId) router.push(`/job/${a.jobId}`);
  else if (a.jobIds?.length) router.push({ pathname: '/jobs', params: { ids: a.jobIds.slice(0, 50).join(',') } });
  else router.push({ pathname: '/jobs', params: { age: '1' } });
}

/** "a,b,c" from push data -> ids. */
export const idsFromData = (v: unknown): string[] | undefined =>
  typeof v === 'string' && v ? v.split(',').filter(Boolean).slice(0, 50) : undefined;
