import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Dropdown } from '@/components/Dropdown';
import { CountryButton } from '@/components/Header';
import { JobCard } from '@/components/JobCard';
import { JobTypePicker, JobTypeSheet, useMyTypesLabel } from '@/components/JobTypePicker';
import { Icon, type IconName, OrgAvatar, Tap, useStatusBar } from '@/components/ui';
import { BottomBanner } from '@/lib/ads';
import { ago, isNew, mineMatcher, newestListed } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { CITIES, jobInArea } from '@/lib/places';
import { ALL_CATEGORIES, useApp } from '@/lib/store';
import { CATEGORY_META, font, useTheme } from '@/lib/theme';
import type { Category, Job } from '@/lib/types';

/**
 * Simple home, top to bottom: brand + "where" (country), jobs for you (side-scroll), one search box with
 * city and a big red Search button, popular job types with counts, a few new jobs, more ways to browse,
 * and "Hiring? Post a job". Every "View all" opens the full Jobs list, where all the filters live.
 */
export default function Home() {
  useStatusBar('plain');
  const c = useTheme();
  const { t, tf } = useI18n();
  const insets = useSafeAreaInsets();
  const jobs = useApp((s) => s.jobs);
  const country = useApp((s) => s.country);
  const city = useApp((s) => s.city);
  const set = useApp((s) => s.set);
  const myCats = useApp((s) => s.alertCategories);
  const myWords = useApp((s) => s.myKeywords);
  const [q, setQ] = useState('');
  const [picker, setPicker] = useState(false);
  const [typeSheet, setTypeSheet] = useState(false);
  const myTypes = useMyTypesLabel();

  const mine = useMemo(() => mineMatcher(myCats, ALL_CATEGORIES.length, myWords), [myCats, myWords]);
  const data = useMemo(() => {
    const here = newestListed(jobs).filter((j) => jobInArea(j, country, city, true));
    const counts = new Map<Category, number>();
    for (const j of here) counts.set(j.category, (counts.get(j.category) ?? 0) + 1);
    const types = [...counts.entries()].filter(([k]) => k !== 'other').sort((a, b) => b[1] - a[1]).slice(0, 6);
    const fresh = here.filter((j) => isNew(j));
    return {
      forYou: mine.active ? here.filter((j) => mine.match(j)).slice(0, 12) : [],
      types,
      counts,
      fresh: fresh.length,
      // "New today" when there are new jobs, else simply the newest ones
      latest: (fresh.length ? fresh : here).slice(0, 3),
      all: here.length,
    };
  }, [jobs, country, city, mine]);

  const search = () => router.push({ pathname: '/jobs', params: { ...(q.trim() ? { q: q.trim() } : {}), ...(city ? { city } : {}) } });

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <LinearGradient colors={[c.softA, c.softB, c.softC]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={[styles.top, { paddingTop: insets.top + 10 }]}>
          {/* brand left, "jobs in <country>" right: one tap to change */}
          <View style={styles.brandRow}>
            <Text style={[styles.brand, tf('bold'), { color: c.primary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{t('appName')}</Text>
            <View style={{ maxWidth: '50%' }}><CountryButton light={false} /></View>
          </View>

          {/* search: words + city + big red button */}
          <View style={[styles.input, { backgroundColor: c.card }]}>
            <Icon name="magnify" size={22} color={c.faint} />
            <TextInput value={q} onChangeText={setQ} onSubmitEditing={search} placeholder={t('searchPlaceholder')}
              placeholderTextColor={c.faint} returnKeyType="search" autoCorrect={false}
              style={[styles.inputText, { color: c.text }]} />
            {!!q && <Tap onPress={() => setQ('')} accessibilityLabel={t('clearFilters')}><Icon name="close-circle" size={18} color={c.faint} /></Tap>}
          </View>
          {country && (
            <View style={{ marginTop: 8 }}>
              <Dropdown full searchable label={t('city')} icon="map-marker" value={city} allLabel={t('allCities')}
                options={CITIES[country].map((x) => ({ value: x, label: x }))} onChange={(v) => set({ city: v })} />
            </View>
          )}
          <Tap onPress={search} style={[styles.searchBtn, { backgroundColor: c.accent }]} accessibilityLabel={t('searchBtn')}>
            <Text style={[styles.searchText, tf('bold')]}>{t('searchBtn')}</Text>
          </Tap>
        </LinearGradient>

        {/* jobs for you: from "My job types" */}
        <Section title={t('jobsForYou')} action={mine.active ? t('viewAll') : undefined} onAction={() => router.push('/jobs')} />
        {mine.active && (
          <Tap onPress={() => setPicker(true)} style={[styles.myTypes, { backgroundColor: c.primarySoft }]} accessibilityLabel={t('pickYourField')}>
            <Icon name="briefcase-account" size={18} color={c.primary} />
            <Text style={[tf('bold'), { color: c.primary, fontSize: 13.5, flex: 1 }]} numberOfLines={1}>{myTypes}</Text>
            <Icon name="pencil" size={16} color={c.primary} />
          </Tap>
        )}
        {mine.active ? (
          data.forYou.length ? (
            <FlatList horizontal data={data.forYou} keyExtractor={(j) => j.id} showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }} renderItem={({ item }) => <MiniCard job={item} />} />
          ) : (
            <Text style={[styles.empty, tf(), { color: c.sub }]}>{t('noMyJobs')}</Text>
          )
        ) : (
          <Tap onPress={() => setPicker(true)} style={[styles.pick, { backgroundColor: c.card, borderColor: c.border }]}>
            <Icon name="briefcase-account" size={26} color={c.primary} />
            <View style={{ flex: 1 }}>
              <Text style={[tf('bold'), { color: c.text, fontSize: 15 }]}>{t('pickYourField')}</Text>
              <Text style={[tf(), { color: c.sub, fontSize: 12.5, lineHeight: 17 }]} numberOfLines={2}>{t('pickYourFieldHint')}</Text>
            </View>
            <Icon name="chevron-right" size={24} color={c.blue} />
          </Tap>
        )}

        {/* popular job types with counts */}
        {data.types.length > 0 && <>
          <Section title={t('popularTypes')} action={t('viewAll')} onAction={() => setTypeSheet(true)} />
          <View style={styles.grid}>
            {data.types.map(([k, n]) => (
              <Tap key={k} onPress={() => router.push({ pathname: '/jobs', params: { cat: k, ...(city ? { city } : {}) } })}
                style={[styles.type, { backgroundColor: c.card, borderColor: c.border }]}>
                <View style={[styles.typeIcon, { backgroundColor: CATEGORY_META[k].colors[0] + '18' }]}>
                  <Icon name={CATEGORY_META[k].icon as IconName} size={20} color={CATEGORY_META[k].colors[0]} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[tf('bold'), { color: c.text, fontSize: 13.5, lineHeight: 18 }]} numberOfLines={2}>{t(`cat.${k}`)}</Text>
                  <Text style={[tf(), { color: c.sub, fontSize: 12 }]}>{n.toLocaleString()} {t('jobsWord')}</Text>
                </View>
              </Tap>
            ))}
          </View>
        </>}

        {/* new today (or the newest when nothing is new yet) */}
        <Section title={`${t(data.fresh ? 'newToday' : 'latestJobs')}${data.fresh ? ` (${data.fresh})` : ''}`} action={t('viewAll')}
          onAction={() => router.push(data.fresh ? { pathname: '/jobs', params: { age: '1' } } : '/jobs')} />
        {data.latest.map((j) => <JobCard key={j.id} job={j} />)}

        {/* more ways to browse */}
        <Section title={t('moreWays')} />
        <View style={styles.ways}>
          <Way icon="earth" label={t('byCountry')} onPress={() => router.push({ pathname: '/browse', params: { by: 'country' } })} />
          <Way icon="map-marker" label={t('byCity')} onPress={() => router.push({ pathname: '/browse', params: { by: 'city' } })} />
          <Way icon="briefcase-search" label={`${t('latestJobs')} (${data.all.toLocaleString()})`} onPress={() => router.push('/jobs')} />
        </View>

        {/* employers: the Post tab moved here (and Me) */}
        <Tap onPress={() => router.push('/post')} scaleTo={0.98} style={[styles.hire, { backgroundColor: c.primarySoft, borderColor: c.border }]}>
          <View style={[styles.hireIcon, { backgroundColor: c.accent }]}><Icon name="plus" size={24} color="#fff" /></View>
          <View style={{ flex: 1 }}>
            <Text style={[tf('bold'), { color: c.text, fontSize: 16 }]}>{t('hiringTitle')}</Text>
            <Text style={[tf(), { color: c.sub, fontSize: 13 }]}>{t('hiringHint')}</Text>
          </View>
          <Icon name="chevron-right" size={24} color={c.blue} />
        </Tap>
      </ScrollView>
      <JobTypePicker visible={picker} onClose={() => setPicker(false)} onSaved={() => setPicker(false)} />
      <JobTypeSheet visible={typeSheet} onClose={() => setTypeSheet(false)} counts={data.counts}
        onPick={({ cat, word }) => {
          setTypeSheet(false);
          router.push({ pathname: '/jobs', params: { ...(cat ? { cat } : { q: word ?? '' }), ...(city ? { city } : {}) } });
        }} />
      <BottomBanner />
    </View>
  );
}

function Section({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const c = useTheme();
  const { tf } = useI18n();
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, tf('bold'), { color: c.text }]} numberOfLines={1}>{title}</Text>
      {!!action && (
        <Tap onPress={onAction} accessibilityLabel={`${action} ${title}`}>
          <Text style={[tf('bold'), { color: c.accent, fontSize: 13.5 }]}>{action}</Text>
        </Tap>
      )}
    </View>
  );
}

/** A small side-scroll card: logo, title, company, city and age. */
function MiniCard({ job }: { job: Job }) {
  const c = useTheme();
  const { tf } = useI18n();
  return (
    <Tap onPress={() => router.push(`/job/${job.id}`)} scaleTo={0.97} style={[styles.mini, { backgroundColor: c.card, borderColor: c.border }]}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <OrgAvatar job={job} size={32} />
        <Text style={[tf(), { color: c.faint, fontSize: 12, flex: 1, textAlign: 'right' }]}>{ago(job)}</Text>
      </View>
      <Text style={[tf('bold'), { color: c.text, fontSize: 14, marginTop: 8, lineHeight: 19 }]} numberOfLines={2}>{job.title}</Text>
      <Text style={[tf(), { color: c.sub, fontSize: 12.5, marginTop: 2 }]} numberOfLines={1}>{job.organization}</Text>
      {!!job.cities[0] && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 4 }}>
          <Icon name="map-marker" size={13} color={c.faint} />
          <Text style={[tf(), { color: c.sub, fontSize: 12 }]} numberOfLines={1}>{job.cities[0]}</Text>
        </View>
      )}
    </Tap>
  );
}

function Way({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const c = useTheme();
  const { tf } = useI18n();
  return (
    <Tap onPress={onPress} style={[styles.way, { backgroundColor: c.card, borderColor: c.border }]}>
      <Icon name={icon} size={20} color={c.blue} />
      <Text style={[tf('bold'), { color: c.text, fontSize: 14.5, flex: 1 }]} numberOfLines={1}>{label}</Text>
      <Icon name="chevron-right" size={22} color={c.faint} />
    </Tap>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 16, paddingBottom: 18 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  brand: { fontSize: 21, flex: 1 },
  input: { flexDirection: 'row', alignItems: 'center', height: 52, borderRadius: 8, paddingHorizontal: 12, gap: 8 },
  inputText: { flex: 1, fontFamily: font.regular, fontSize: 16 },
  searchBtn: { height: 52, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  searchText: { color: '#fff', fontSize: 17.5, letterSpacing: 0.5 },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, marginTop: 20, marginBottom: 10, gap: 10 },
  sectionTitle: { fontSize: 17, flex: 1 },
  empty: { paddingHorizontal: 16, fontSize: 13.5 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, padding: 14, borderRadius: 14, borderWidth: 1 },
  myTypes: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 10, paddingHorizontal: 12, height: 38, borderRadius: 19 },
  mini: { width: 180, padding: 12, borderRadius: 14, borderWidth: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16 },
  type: { width: '48%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, borderWidth: 1 },
  typeIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  ways: { paddingHorizontal: 16, gap: 8 },
  way: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, height: 50, borderRadius: 12, borderWidth: 1 },
  hire: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginTop: 20, padding: 14, borderRadius: 14, borderWidth: 1 },
  hireIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
