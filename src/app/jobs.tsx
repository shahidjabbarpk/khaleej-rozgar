import { useNetworkState } from 'expo-network';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Dropdown } from '@/components/Dropdown';
import { CountryButton, Hero } from '@/components/Header';
import { JobList } from '@/components/JobList';
import { JobTypePicker, JobTypeSheet } from '@/components/JobTypePicker';
import { EmptyState, Icon, Tap, useStatusBar } from '@/components/ui';
import { useLocalSearchParams } from 'expo-router';
import { BottomBanner } from '@/lib/ads';
import { refreshJobs } from '@/lib/feed';
import { isNew, isStale, jobAgeDays, MAX_JOB_AGE_DAYS, mineMatcher, newestAll, newestListed, sortJobs } from '@/lib/format';
import { setupNotifications } from '@/lib/notify';
import { track } from '@/lib/analytics';
import { goBack, useAfterTransition, useBackToHome } from '@/lib/nav';
import { useI18n } from '@/lib/i18n';
import { CITIES, jobInArea } from '@/lib/places';
import { ALL_CATEGORIES, useApp } from '@/lib/store';
import { CATEGORY_META, font, useTheme } from '@/lib/theme';
import type { Category, Country, Eligibility } from '@/lib/types';
import type { IconName } from '@/components/ui';

const ELIG: Eligibility[] = ['expats', 'visa', 'anyone', 'locals']; // 'anyone' = "Everyone", includes 'unknown'
type From = 'private' | 'govt' | 'user';
const FROM: From[] = ['private', 'govt', 'user'];
const fromOf = (j: { sector: string; source: string }): From => (j.source === 'user' ? 'user' : j.sector === 'govt' ? 'govt' : 'private');
const AGES = ['1', '3', '7', '30'] as const; // posted within N days

/**
 * The full job list with filters, opened from Home (search, a country / job type / city, "View all").
 * Params: q, cat, cc (country), city, age (days), ids (an "N new jobs" alert: just those jobs).
 * A country/city picked here only filters this list. The list renders after the page has slid in
 * (skeleton first), so opening the page never freezes the phone.
 * Workers (people looking for work) have their own screen: /workers.
 */
export default function Jobs() {
  useStatusBar('hero');
  const c = useTheme();
  const { t, tf } = useI18n();
  const p = useLocalSearchParams<{ q?: string; cat?: string; cc?: string; city?: string; age?: string; ids?: string }>();
  useBackToHome();
  const ready = useAfterTransition();
  const jobs = useApp((s) => s.jobs);
  const syncing = useApp((s) => s.syncing);
  const [pulling, setPulling] = useState(false); // only the user's own pull shows the spinner
  const onRefresh = () => { setPulling(true); refreshJobs().catch(() => {}).finally(() => setPulling(false)); };
  const ids = useMemo(() => (p.ids ? new Set(p.ids.split(',')) : null), [p.ids]);
  const myCountry = useApp((s) => s.country);
  const myCity = useApp((s) => s.city);
  const [country, setCountry] = useState<Country | null>((p.cc as Country) || myCountry);
  const [city, setCity] = useState<string | null>(p.city || (p.cc && p.cc !== myCountry ? null : myCity));
  const [q, setQ] = useState(p.q ?? '');
  const [cat, setCat] = useState<Category | null>((p.cat as Category) || null);
  const [elig, setElig] = useState<Eligibility | null>(null);
  const [from, setFrom] = useState<From | null>(null); // where the job comes from; none = all
  const [age, setAge] = useState<string | null>(p.age ?? '30'); // default: last 30 days
  const myCats = useApp((s) => s.alertCategories);
  // "My jobs" = the job types picked in onboarding; "All jobs" = everything
  const myWords = useApp((s) => s.myKeywords);
  const mine = useMemo(() => mineMatcher(myCats, ALL_CATEGORIES.length, myWords), [myCats, myWords]);
  const hasMine = mine.active;
  const [scope, setScope] = useState<'mine' | 'all'>(hasMine && !p.q && !p.cat && !p.cc && !p.city && !p.age ? 'mine' : 'all');
  const [picker, setPicker] = useState(false);
  const [typeSheet, setTypeSheet] = useState(false);
  // a new search / pick from Home always shows that search (never a leftover filter or screen)
  useEffect(() => {
    setQ(p.q ?? '');
    setCat((p.cat as Category) || null);
    if (p.cc) setCountry(p.cc as Country);
    if (p.city) setCity(p.city);
    if (p.age) setAge(p.age);
    if (p.q || p.cat || p.cc || p.city || p.age) setScope('all');
  }, [p.q, p.cat, p.cc, p.city, p.age]);
  // "My job types": ask for the user's field first when it was never chosen
  // My job types = only the user's field, so a typed search / picked type is cleared
  const useMine = () => { setQ(''); setCat(null); setScope('mine'); };
  const showMine = () => (hasMine ? useMine() : setPicker(true));
  const net = useNetworkState();
  const offline = net.isConnected === false;

  // typing stays smooth: the list filters with the search text a moment behind the keyboard
  const qd = useDeferredValue(q);
  const list = useMemo(() => {
    if (!ready) return [];
    if (ids) return sortJobs(jobs.filter((j) => ids.has(j.id)), 'newest');
    const s = qd.trim().toLowerCase();
    // a search or a "From" pick looks at ALL sources (company sites, govt, posted in app); otherwise the
    // normal list = company + posted jobs (govt has its own tab)
    const base = s || from ? newestAll(jobs).filter((j) => !isStale(j) && (!from || fromOf(j) === from)) : newestListed(jobs);
    return base.filter((j) =>
      jobInArea(j, country, city, true)
      && (!cat || j.category === cat)
      && (cat || s || scope === 'all' || !hasMine || mine.match(j)) // a typed search looks at every job type
      && jobAgeDays(j) <= (age ? Number(age) : MAX_JOB_AGE_DAYS)
      && (!elig || j.eligibility === elig || (elig === 'anyone' && j.eligibility === 'unknown'))
      && (!s || `${j.title} ${j.organization} ${j.cities.join(' ')} ${t(`cat.${j.category}`)}`.toLowerCase().includes(s)));
  }, [ready, ids, jobs, qd, cat, elig, from, country, city, age, scope, hasMine, mine, t]);
  const newCount = useMemo(() => list.filter((j) => isNew(j)).length, [list]);

  const filtered = !!(q || cat || elig || from || city || age !== '30');
  // "Alert me for this search": a typed word or a job type (+ the country / city of this list)
  const searchAlerts = useApp((s) => s.searchAlerts);
  const setApp = useApp((s) => s.set);
  const typed = q.trim();
  const alertOf = searchAlerts.find((a) => a.q.toLowerCase() === typed.toLowerCase() && a.cat === cat && a.country === country && a.city === city);
  const toggleAlert = (on: boolean) => {
    if (!on) return setApp({ searchAlerts: searchAlerts.filter((a) => a !== alertOf) });
    const a = { id: `${Date.now()}`, q: typed, cat, country, city };
    setApp({ searchAlerts: [a, ...searchAlerts].slice(0, 5) });
    track('alert_created', { kind: 'search', cat: cat ?? '', has_word: !!typed });
    setupNotifications(true).catch(() => {});
  };
  const header = (
    <View>
      <Hero title={t(ids ? 'newJobsTitle' : 'segJobs')} subtitle={ready ? `${list.length} ${t('liveJobs')} • ${newCount} ${t('newToday')}` : ' '}
        left={(
          <Tap onPress={goBack} style={styles.savedBtn} accessibilityLabel={t('back')}>
            <Icon name="arrow-left" size={22} color="#fff" />
          </Tap>
        )}
        right={ids ? undefined : <CountryButton value={country} onChange={(v) => { setCountry(v); setCity(null); }} />}>
        {!ids && <View style={[styles.search, { backgroundColor: c.card }]}>
          <Icon name="magnify" size={20} color={c.faint} />
          <TextInput value={q} onChangeText={setQ} placeholder={t('searchPlaceholder')} placeholderTextColor={c.faint}
            style={[styles.input, { color: c.text }]} returnKeyType="search" autoCorrect={false} />
          {!!q && <Tap onPress={() => setQ('')}><Icon name="close-circle" size={18} color={c.faint} /></Tap>}
        </View>}
      </Hero>

      {!ids && <>
      <View style={styles.scopeRow}>
        {(['mine', 'all'] as const).map((k) => (
          <Tap key={k} onPress={() => (k === 'mine' ? showMine() : setScope('all'))}
            style={[styles.scopeBtn, { borderColor: scope === k ? c.primary : c.border, backgroundColor: scope === k ? c.primarySoft : c.card }]}>
            <Text style={[tf(scope === k ? 'bold' : 'regular'), { color: scope === k ? c.primary : c.sub, fontSize: 13.5 }]}>
              {t(k === 'mine' ? 'myJobTypes' : 'allJobs')}
            </Text>
          </Tap>
        ))}
        {hasMine && (
          <Tap onPress={() => setPicker(true)} style={[styles.edit, { borderColor: c.border, backgroundColor: c.card }]} accessibilityLabel={t('pickYourField')}>
            <Icon name="pencil" size={18} color={c.blue} />
          </Tap>
        )}
      </View>
      {(
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {country && (
            <Dropdown label={t('city')} icon="map-marker" value={city} allLabel={t('allCities')} searchable
              options={CITIES[country].map((x) => ({ value: x, label: x }))} onChange={setCity} />
          )}
          {/* job type: the searchable list; a typed word (e.g. "warehouse") becomes the search */}
          <Tap onPress={() => setTypeSheet(true)}
            style={[styles.typeBtn, { backgroundColor: cat ? c.primary : c.card, borderColor: cat ? c.primary : c.border }]}>
            <Icon name={cat ? CATEGORY_META[cat].icon as IconName : 'shape'} size={15} color={cat ? '#fff' : c.sub} />
            <Text style={[tf(cat ? 'bold' : 'regular'), { color: cat ? '#fff' : c.text, fontSize: 13, flexShrink: 1 }]} numberOfLines={1}>
              {cat ? t(`cat.${cat}`) : t('category')}
            </Text>
            {cat
              ? <Tap onPress={() => setCat(null)} accessibilityLabel={t('clearFilters')}><Icon name="close" size={15} color="#fff" /></Tap>
              : <Icon name="chevron-down" size={16} color={c.faint} />}
          </Tap>
          <Dropdown label={t('postedWithin')} icon="calendar-clock" value={age} allLabel={t('ageAny')}
            options={AGES.map((d) => ({ value: d, label: t(`age.${d}` as 'age.1') }))} onChange={setAge} />
          <Dropdown label={t('jobFrom')} icon="source-branch" value={from}
            options={FROM.map((k) => ({ value: k, label: t(`from.${k}`) }))} onChange={(v) => setFrom(v as From | null)} />
          <Dropdown label={t('whoCanApply')} icon="account-check" value={elig}
            options={ELIG.map((k) => ({ value: k, label: t(`elig.${k}`) }))} onChange={(v) => setElig(v as Eligibility | null)} />
          {filtered && (
            <Tap onPress={() => { setQ(''); setCat(null); setElig(null); setFrom(null); setAge('30'); setCity(null); }} style={styles.clear}>
              <Text style={[tf(), { color: c.primary, fontSize: 13 }]}>{t('clearFilters')}</Text>
            </Tap>
          )}
        </ScrollView>
      )}
      </>}
      {!ids && (typed || cat) && (
        <View style={[styles.alertRow, { backgroundColor: c.card, borderColor: c.border }]}>
          <Icon name="bell-ring-outline" size={20} color={c.primary} />
          <View style={{ flex: 1 }}>
            <Text style={[tf('bold'), { color: c.text, fontSize: 14 }]}>{t('alertThisSearch')}</Text>
            <Text style={[tf(), { color: c.sub, fontSize: 12 }]} numberOfLines={2}>{t('alertThisSearchHint')}</Text>
          </View>
          <Switch value={!!alertOf} onValueChange={toggleAlert} trackColor={{ true: c.accent, false: c.border }} thumbColor="#fff"
            accessibilityLabel={t('alertThisSearch')} />
        </View>
      )}
      {offline && (
        <View style={[styles.note, { backgroundColor: c.cardAlt }]}>
          <Icon name="wifi-off" size={18} color={c.sub} />
          <Text style={[styles.noteText, tf(), { color: c.text }]}>{t('offline')}</Text>
        </View>
      )}
      {country === 'bh' && (
        <View style={[styles.note, { backgroundColor: c.primarySoft }]}>
          <Icon name="information" size={18} color={c.primary} />
          <Text style={[styles.noteText, tf(), { color: c.text }]}>{t('bahrainNote')}</Text>
        </View>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <JobList
          jobs={list}
          header={header}
          loading={!ready || (syncing && !jobs.length)}
          refreshing={pulling}
          onRefresh={onRefresh}
          empty={scope === 'mine' && hasMine && !cat ? (
            // nothing in the picked job types right now: say so and offer all jobs (never a dead end)
            <EmptyState icon="briefcase-search-outline" title={t('noMyJobs')} hint={t('noMyJobsHint')}
              action={(
                <Tap onPress={() => setScope('all')} style={[styles.allBtn, { backgroundColor: c.primary }]}>
                  <Text style={[tf('bold'), { color: '#fff', fontSize: 15 }]}>{t('seeAllJobs')}</Text>
                </Tap>
              )} />
          ) : <EmptyState icon="briefcase-search-outline" title={t('noJobs')} hint={t('noJobsHint')} />}
        />
      <JobTypeSheet visible={typeSheet} onClose={() => setTypeSheet(false)} current={cat}
        onPick={({ cat: k, word }) => { setTypeSheet(false); if (k) { setCat(k); } else { setCat(null); setQ(word ?? ''); } setScope('all'); }} />
      <JobTypePicker visible={picker} onClose={() => setPicker(false)} onSaved={() => { setPicker(false); useMine(); }} />
      <BottomBanner />
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, borderRadius: 14, paddingHorizontal: 12, marginTop: 14 },
  input: { flex: 1, fontFamily: font.regular, fontSize: 15 },
  filters: { gap: 8, paddingHorizontal: 16, paddingVertical: 10, alignItems: 'center' },
  allBtn: { marginTop: 16, paddingHorizontal: 22, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  savedBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' },
  scopeRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 14 },
  edit: { width: 44, height: 40, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  scopeBtn: { flex: 1, height: 40, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  typeBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 38, paddingHorizontal: 12, borderRadius: 19, borderWidth: 1, maxWidth: 190 },
  clear: { paddingHorizontal: 8, height: 38, justifyContent: 'center' },
  alertRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginBottom: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1 },
  note: { flexDirection: 'row', gap: 8, alignItems: 'center', marginHorizontal: 16, marginBottom: 10, padding: 12, borderRadius: 12 },
  noteText: { flex: 1, fontSize: 13, lineHeight: 19 },
});
