import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CountryButton } from '@/components/Header';
import { JobCard } from '@/components/JobCard';
import { Icon, type IconName, Tap, useStatusBar } from '@/components/ui';
import { BottomBanner } from '@/lib/ads';
import { refreshJobs } from '@/lib/feed';
import { listedJobs, sortJobs } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { CITIES, COUNTRIES, COUNTRY_META, countryName, jobInArea } from '@/lib/places';
import { ALL_CATEGORIES, useApp } from '@/lib/store';
import { CATEGORY_META, font, useTheme } from '@/lib/theme';
import type { Country } from '@/lib/types';

/**
 * Simple home, made for people who are not used to apps: one search box, one big red Search button,
 * three "browse" buttons, and short lists (by country, by job type, latest) - each tap opens the job list.
 */
export default function Home() {
  useStatusBar('plain');
  const c = useTheme();
  const { t, tf, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const jobs = useApp((s) => s.jobs);
  const syncing = useApp((s) => s.syncing);
  const country = useApp((s) => s.country);
  const city = useApp((s) => s.city);
  const savedCount = useApp((s) => Object.keys(s.saved).length);
  const [q, setQ] = useState('');

  const listed = useMemo(() => listedJobs(jobs), [jobs]);
  const byCountry = useMemo(() => {
    const m = {} as Record<Country, number>;
    for (const j of listed) m[j.country] = (m[j.country] ?? 0) + 1;
    return m;
  }, [listed]);
  const mine = useMemo(() => listed.filter((j) => jobInArea(j, country, city)), [listed, country, city]);
  const byCat = useMemo(() => {
    const m: Record<string, number> = {};
    for (const j of mine) m[j.category] = (m[j.category] ?? 0) + 1;
    return ALL_CATEGORIES.filter((k) => m[k]).map((k) => ({ k, n: m[k]! })).sort((a, b) => b.n - a.n);
  }, [mine]);
  // a country is picked at the top, so show its cities (with counts) instead of the six countries
  const byCity = useMemo(() => {
    if (!country) return [];
    const inCountry = listed.filter((j) => j.country === country);
    return CITIES[country].map((city) => ({ city, n: inCountry.filter((j) => j.cities.includes(city)).length }))
      .filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  }, [listed, country]);
  const latest = useMemo(() => sortJobs(mine, 'newest').slice(0, 5), [mine]);

  const search = () => router.push({ pathname: '/jobs', params: q.trim() ? { q: q.trim() } : {} });
  const countries = [...COUNTRIES].sort((a, b) => (b === country ? 1 : 0) - (a === country ? 1 : 0));

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={syncing} onRefresh={() => refreshJobs().catch(() => {})} colors={[c.primary]} />}>
        <LinearGradient colors={[c.softA, c.softB, c.softC]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={[styles.top, { paddingTop: insets.top + 10 }]}>
          <View style={styles.row}>
            <Text style={[styles.brand, tf('bold'), { color: c.primary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{t('appName')}</Text>
            <Tap onPress={() => router.push('/saved')} style={[styles.round, { backgroundColor: c.card }]} accessibilityLabel={t('savedJobs')}>
              <Icon name={savedCount ? 'heart' : 'heart-outline'} size={21} color={savedCount ? c.accent : c.primary} />
              {savedCount > 0 && (
                <View style={[styles.badge, { backgroundColor: c.accent }]}>
                  <Text style={styles.badgeText}>{savedCount > 99 ? '99+' : savedCount}</Text>
                </View>
              )}
            </Tap>
            <CountryButton light={false} />
          </View>

          <Text style={[styles.h2, tf('bold'), { color: c.primary }]}>{t('searchJobs')}</Text>
          <View style={[styles.input, { backgroundColor: c.card }]}>
            <TextInput value={q} onChangeText={setQ} onSubmitEditing={search} placeholder={t('searchPlaceholder')}
              placeholderTextColor={c.faint} returnKeyType="search" autoCorrect={false}
              style={[styles.inputText, { color: c.text }]} />
            <Icon name="magnify" size={24} color={c.blue} />
          </View>
          <Tap onPress={search} style={[styles.searchBtn, { backgroundColor: c.accent }]} accessibilityLabel={t('searchBtn')}>
            <Text style={[styles.searchText, tf('bold')]}>{t('searchBtn')}</Text>
          </Tap>

          <Text style={[styles.h2, tf('bold'), { color: c.primary, marginTop: 22 }]}>{t('browseJobs')}</Text>
          <Tap onPress={() => router.push({ pathname: '/browse', params: { by: 'country' } })}
            style={[styles.outline, { borderColor: c.blue, backgroundColor: c.card }]}>
            <Text style={[styles.outlineText, tf('bold'), { color: c.blue }]}>{t('byCountry')}</Text>
          </Tap>
          <View style={styles.twoCol}>
            <Tap onPress={() => router.push({ pathname: '/browse', params: { by: 'category' } })}
              style={[styles.outline, styles.half, { borderColor: c.blue, backgroundColor: c.card }]}>
              <Text style={[styles.outlineText, tf('bold'), { color: c.blue, textAlign: 'center' }]} numberOfLines={2}>{t('byCategory')}</Text>
            </Tap>
            <Tap onPress={() => router.push({ pathname: '/browse', params: { by: 'city' } })}
              style={[styles.outline, styles.half, { borderColor: c.blue, backgroundColor: c.card }]}>
              <Text style={[styles.outlineText, tf('bold'), { color: c.blue, textAlign: 'center' }]} numberOfLines={2}>{t('byCity')}</Text>
            </Tap>
          </View>
        </LinearGradient>

        {/* job alert card */}
        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, tf('bold'), { color: c.text }]}>{t('jobAlertCardTitle')}</Text>
            <Text style={[styles.cardHint, tf(), { color: c.sub }]}>{t('jobAlertCardHint')}</Text>
            <Tap onPress={() => router.navigate('/alerts')} style={{ alignSelf: 'flex-start', paddingVertical: 6 }}>
              <Text style={[tf('bold'), { color: c.blue, fontSize: 15 }]}>{t('createJobAlert')}</Text>
            </Tap>
          </View>
          <View style={[styles.cardIcon, { backgroundColor: c.blueSoft }]}>
            <Icon name="bell-ring-outline" size={30} color={c.blue} />
          </View>
        </View>

        {/* jobs by city (country picked) or by country (All Gulf) */}
        {country ? (
          <>
            <SectionHead title={t('jobsByCity')} action={t('viewAll')} onAction={() => router.push({ pathname: '/browse', params: { by: 'city' } })} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
              {byCity.map(({ city: name, n }) => (
                <Tap key={name} onPress={() => router.push({ pathname: '/jobs', params: { cc: country, city: name } })}
                  style={[styles.cityCard, { backgroundColor: c.card, borderColor: c.border }]}>
                  <View style={[styles.cityIcon, { backgroundColor: c.primarySoft }]}>
                    <Icon name="city-variant-outline" size={26} color={c.primary} />
                  </View>
                  <Text style={[styles.countryName, tf('bold'), { color: c.text }]} numberOfLines={1}>{name}</Text>
                  <Text style={[styles.count, tf(), { color: c.sub }]}>{n} {t('jobsWord')}</Text>
                </Tap>
              ))}
            </ScrollView>
          </>
        ) : (
          <>
            <SectionHead title={t('jobsByCountry')} action={t('viewAll')} onAction={() => router.push({ pathname: '/browse', params: { by: 'country' } })} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
              {countries.map((cc) => (
                <Tap key={cc} onPress={() => router.push({ pathname: '/jobs', params: { cc } })}
                  style={[styles.countryCard, { backgroundColor: c.card, borderColor: c.border }]}>
                  <View style={[styles.flagTile, { backgroundColor: c.primarySoft }]}>
                    <Text style={styles.flag}>{COUNTRY_META[cc].flag}</Text>
                  </View>
                  <Text style={[styles.countryName, tf('bold'), { color: c.text }]} numberOfLines={1}>{countryName(cc, lang)}</Text>
                  <Text style={[styles.count, tf(), { color: c.sub }]}>{byCountry[cc] ?? 0} {t('jobsWord')}</Text>
                </Tap>
              ))}
            </ScrollView>
          </>
        )}

        {/* jobs by job type (in the user's country) */}
        <SectionHead title={t('jobsByCategory')} action={t('viewAll')} onAction={() => router.push({ pathname: '/browse', params: { by: 'category' } })} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
          {byCat.map(({ k, n }) => (
            <Tap key={k} onPress={() => router.push({ pathname: '/jobs', params: { cat: k } })}
              style={[styles.catCard, { backgroundColor: c.card, borderColor: c.border }]}>
              <Icon name={CATEGORY_META[k].icon as IconName} size={24} color={CATEGORY_META[k].colors[0]} />
              <Text style={[styles.catName, tf('bold'), { color: c.text }]} numberOfLines={2}>{t(`cat.${k}`)}</Text>
              <Text style={[styles.count, tf(), { color: c.sub }]}>{n} {t('jobsWord')}</Text>
            </Tap>
          ))}
        </ScrollView>

        {/* latest jobs */}
        <SectionHead title={t('latestJobs')} action={t('viewAll')} onAction={() => router.push('/jobs')} />
        {latest.map((j) => <JobCard key={j.id} job={j} />)}
        <Tap onPress={() => router.push('/jobs')} style={[styles.bigBtn, { backgroundColor: c.primary }]}>
          <Text style={[tf('bold'), { color: '#fff', fontSize: 16 }]}>{t('seeAllJobs')}</Text>
        </Tap>

        {/* workers */}
        <Tap onPress={() => router.push('/workers')}
          style={[styles.card, { backgroundColor: c.card, borderColor: c.border, marginTop: 18 }]}>
          <View style={[styles.cardIcon, { backgroundColor: c.primarySoft }]}>
            <Icon name="account-hard-hat" size={28} color={c.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, tf('bold'), { color: c.text }]}>{t('findWorkers')}</Text>
            <Text style={[styles.cardHint, tf(), { color: c.sub }]}>{t('findWorkersHint')}</Text>
          </View>
          <Icon name="chevron-right" size={24} color={c.blue} />
        </Tap>
      </ScrollView>
      <BottomBanner />
    </View>
  );
}

function SectionHead({ title, action, onAction }: { title: string; action: string; onAction: () => void }) {
  const c = useTheme();
  const { tf } = useI18n();
  return (
    <View style={styles.sectionHead}>
      <Text style={[styles.sectionTitle, tf('bold'), { color: c.text }]}>{title}</Text>
      <Tap onPress={onAction} style={{ paddingVertical: 6, paddingHorizontal: 4 }}>
        <Text style={[tf('bold'), { color: c.blue, fontSize: 14.5 }]}>{action}</Text>
      </Tap>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 16, paddingBottom: 22 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brand: { flex: 1, fontSize: 24 },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -3, right: -3, minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeText: { fontFamily: font.semi, fontSize: 10, color: '#fff' },
  h2: { fontSize: 20, textAlign: 'center', marginTop: 18, marginBottom: 12 },
  input: { flexDirection: 'row', alignItems: 'center', height: 54, borderRadius: 6, paddingHorizontal: 14, gap: 8 },
  inputText: { flex: 1, fontFamily: font.regular, fontSize: 16 },
  searchBtn: { height: 54, borderRadius: 6, alignItems: 'center', justifyContent: 'center', marginTop: 12,
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  searchText: { color: '#fff', fontSize: 18, letterSpacing: 0.5 },
  outline: { minHeight: 54, paddingVertical: 6, borderRadius: 8, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  outlineText: { fontSize: 16.5 },
  twoCol: { flexDirection: 'row', gap: 12, marginTop: 12 },
  half: { flex: 1 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, marginHorizontal: 16, marginTop: 16, padding: 16, borderRadius: 16, borderWidth: 1 },
  cardTitle: { fontSize: 17 },
  cardHint: { fontSize: 14, lineHeight: 20, marginTop: 4 },
  cardIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, marginTop: 24, marginBottom: 10 },
  sectionTitle: { fontSize: 19 },
  hList: { gap: 12, paddingHorizontal: 16 },
  countryCard: { width: 132, borderRadius: 16, borderWidth: 1.5, padding: 10 },
  flagTile: { height: 78, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  flag: { fontSize: 44 },
  countryName: { fontSize: 15 },
  count: { fontSize: 13, marginTop: 2 },
  cityCard: { width: 128, borderRadius: 16, borderWidth: 1, padding: 12, gap: 4 },
  cityIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  catCard: { width: 150, borderRadius: 16, borderWidth: 1, padding: 14, gap: 6 },
  catName: { fontSize: 14.5, lineHeight: 20, minHeight: 40 },
  bigBtn: { marginHorizontal: 16, marginTop: 4, height: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
