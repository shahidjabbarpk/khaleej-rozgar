import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Icon, type IconName, Tap, useStatusBar } from '@/components/ui';
import { BottomBanner } from '@/lib/ads';
import { newestListed } from '@/lib/format';
import { useAfterTransition } from '@/lib/nav';
import { useI18n } from '@/lib/i18n';
import { CITIES, COUNTRIES, COUNTRY_META, countryName, jobInArea } from '@/lib/places';
import { ALL_CATEGORIES, useApp } from '@/lib/store';
import { CATEGORY_META, useTheme } from '@/lib/theme';
import type { Country } from '@/lib/types';

type Row = { key: string; label: string; n: number; icon?: IconName; iconColor?: string; flag?: string; go: () => void };

/** "Browse jobs" lists with a job count on every row: by country, by job type, or by city (grouped by country). */
export default function Browse() {
  useStatusBar('plain');
  const c = useTheme();
  const { t, tf, lang } = useI18n();
  const { by } = useLocalSearchParams<{ by?: string }>();
  const jobs = useApp((s) => s.jobs);
  const myCountry = useApp((s) => s.country);
  const ready = useAfterTransition();
  const listed = useMemo(() => (ready ? newestListed(jobs) : []), [jobs, ready]);
  const kind = by === 'category' || by === 'city' ? by : 'country';
  const title = t(kind === 'category' ? 'jobsByCategory' : kind === 'city' ? 'jobsByCity' : 'jobsByCountry');

  // every count in ONE pass over the jobs (was one pass per country / city / type)
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    const add = (k: string) => m.set(k, (m.get(k) ?? 0) + 1);
    for (const j of listed) {
      add(`c:${j.country}`);
      for (const city of j.cities) add(`t:${j.country}:${city}`);
      if (jobInArea(j, myCountry, null)) add(`k:${j.category}`);
    }
    return m;
  }, [listed, myCountry]);

  const groups = useMemo((): { title?: string; rows: Row[] }[] => {
    if (kind === 'country') {
      return [{ rows: COUNTRIES.map((cc) => ({
        key: cc, label: t('jobsIn').replace('{x}', countryName(cc, lang)), flag: COUNTRY_META[cc].flag,
        n: counts.get(`c:${cc}`) ?? 0, go: () => router.push({ pathname: '/jobs', params: { cc } }),
      })) }];
    }
    if (kind === 'category') {
      return [{ title: myCountry ? `${COUNTRY_META[myCountry].flag}  ${countryName(myCountry, lang)}` : undefined,
        rows: ALL_CATEGORIES.map((k) => ({
          key: k, label: t(`cat.${k}`), icon: CATEGORY_META[k].icon as IconName, iconColor: CATEGORY_META[k].colors[0],
          n: counts.get(`k:${k}`) ?? 0, go: () => router.push({ pathname: '/jobs', params: { cat: k } }),
        })).filter((r) => r.n > 0).sort((a, b) => b.n - a.n) }];
    }
    // cities, the user's country first
    const order: Country[] = myCountry ? [myCountry, ...COUNTRIES.filter((x) => x !== myCountry)] : COUNTRIES;
    return order.map((cc) => ({
      title: `${COUNTRY_META[cc].flag}  ${t('jobsIn').replace('{x}', countryName(cc, lang))}`,
      rows: CITIES[cc].map((city) => ({
        key: `${cc}-${city}`, label: t('jobsIn').replace('{x}', city),
        n: counts.get(`t:${cc}:${city}`) ?? 0,
        go: () => router.push({ pathname: '/jobs', params: { cc, city } }),
      })).filter((r) => r.n > 0).sort((a, b) => b.n - a.n),
    })).filter((g) => g.rows.length);
  }, [kind, counts, myCountry, lang, t]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScreenHeader title={title} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 14 }}>
        {!ready && [0, 1, 2, 3, 4].map((i) => <View key={i} style={[styles.skel, { backgroundColor: c.card, borderColor: c.border }]} />)}
        {ready && groups.map((g, i) => (
          <View key={g.title ?? i} style={[styles.group, { backgroundColor: c.card, borderColor: c.border }]}>
            {!!g.title && <Text style={[styles.groupTitle, tf('bold'), { color: c.text }]}>{g.title}</Text>}
            {g.rows.map((r, idx) => (
              <Tap key={r.key} onPress={r.go} scaleTo={0.99}
                style={[styles.row, idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }]}>
                {!!r.flag && <Text style={styles.flag}>{r.flag}</Text>}
                {!!r.icon && <Icon name={r.icon} size={22} color={r.iconColor} />}
                <Text style={[styles.label, tf(), { color: c.text }]} numberOfLines={2}>{r.label}</Text>
                <Text style={[styles.count, tf(), { color: c.sub }]}>{r.n} {t('jobsWord')}</Text>
                <Icon name="chevron-right" size={22} color={c.blue} />
              </Tap>
            ))}
          </View>
        ))}
      </ScrollView>
      <BottomBanner />
    </View>
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: 16, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 4 },
  groupTitle: { fontSize: 16.5, paddingTop: 12, paddingBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingVertical: 8 },
  flag: { fontSize: 24 },
  label: { flex: 1, fontSize: 16 },
  count: { fontSize: 14 },
  skel: { height: 58, borderRadius: 14, borderWidth: 1, opacity: 0.7 },
});
