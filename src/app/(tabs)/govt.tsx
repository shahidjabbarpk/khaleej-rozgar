import * as WebBrowser from 'expo-web-browser';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { CountryButton, Hero } from '@/components/Header';
import { JobList } from '@/components/JobList';
import { EmptyState, Icon, SectionTitle, Tap, useStatusBar } from '@/components/ui';
import { BottomBanner } from '@/lib/ads';
import { refreshJobs } from '@/lib/feed';
import { isStale, jobAgeDays, MAX_JOB_AGE_DAYS, sortJobs } from '@/lib/format';
import { Dropdown } from '@/components/Dropdown';
import type { Eligibility } from '@/lib/types';
import { useI18n } from '@/lib/i18n';
import { COUNTRY_META, GOVT_PORTALS } from '@/lib/places';
import { useApp } from '@/lib/store';
import { font, useTheme } from '@/lib/theme';

export default function Govt() {
  useStatusBar('hero');
  const c = useTheme();
  const { t, tf } = useI18n();
  const jobs = useApp((s) => s.jobs);
  const country = useApp((s) => s.country);
  const syncing = useApp((s) => s.syncing);
  const [q, setQ] = useState('');
  const [elig, setElig] = useState<Eligibility | null>(null);
  const [age, setAge] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false); // background refreshes never show the spinner

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return sortJobs(jobs.filter((j) => j.sector === 'govt' && !isStale(j) && (!country || j.country === country)
      && (!elig || j.eligibility === elig || (elig === 'anyone' && j.eligibility === 'unknown')) && jobAgeDays(j) <= (age ? Number(age) : MAX_JOB_AGE_DAYS)
      && (!s || `${j.title} ${j.organization} ${j.cities.join(' ')}`.toLowerCase().includes(s))), 'newest');
  }, [jobs, country, q, elig, age]);
  const portals = GOVT_PORTALS.filter((p) => !country || p.country === country);

  const portalCards = (
    <View>
      <SectionTitle title={t('officialPortals')} />
      <Text style={[styles.hint, tf(), { color: c.sub }]}>{t('officialPortalsHint')}</Text>
      {portals.map((p) => (
        <Tap key={p.url} onPress={() => WebBrowser.openBrowserAsync(p.url).catch(() => {})}
          style={[styles.portal, { backgroundColor: c.card, borderColor: c.border }]}>
          <Text style={styles.flag}>{COUNTRY_META[p.country].flag}</Text>
          <View style={{ flex: 1 }}>
            <Text style={[styles.pName, { color: c.text }]} numberOfLines={2}>{p.name}</Text>
            <Text style={[styles.pWho, tf(), { color: c.sub }]}>{t(`who.${p.who}`)}</Text>
          </View>
          <Icon name="open-in-new" size={20} color={c.primary} />
        </Tap>
      ))}
    </View>
  );

  const header = (
    <View>
      <Hero title={t('govtTitle')} subtitle={t('govtHint')} right={<CountryButton />}>
        <View style={[styles.search, { backgroundColor: c.card }]}>
          <Icon name="magnify" size={20} color={c.faint} />
          <TextInput value={q} onChangeText={setQ} placeholder={t('searchPlaceholder')} placeholderTextColor={c.faint}
            style={[styles.input, { color: c.text }]} autoCorrect={false} />
        </View>
      </Hero>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        <Dropdown label={t('whoCanApply')} icon="account-check" value={elig}
          options={(['locals', 'expats', 'visa', 'anyone'] as Eligibility[]).map((k) => ({ value: k, label: t(`elig.${k}`) }))}
          onChange={(v) => setElig(v as Eligibility | null)} />
        <Dropdown label={t('postedWithin')} icon="calendar-clock" value={age} allLabel={t('ageAny')}
          options={['1', '3', '7', '30'].map((d) => ({ value: d, label: t(`age.${d}` as 'age.1') }))} onChange={setAge} />
      </ScrollView>
      <View style={[styles.disc, { backgroundColor: c.primarySoft }]}>
        <Icon name="shield-check" size={18} color={c.primary} />
        <Text style={[styles.discText, tf(), { color: c.text }]}>{t('govtDisclaimer')}</Text>
      </View>
      {!list.length && portalCards}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <JobList
        jobs={list}
        header={header}
        footer={list.length ? portalCards : undefined}
        loading={syncing && !jobs.length}
        refreshing={pulling}
        onRefresh={() => { setPulling(true); refreshJobs().catch(() => {}).finally(() => setPulling(false)); }}
        empty={<EmptyState icon="bank-outline" title={t('noGovtJobs')} hint={t('noGovtJobsHint')} />}
      />
      <BottomBanner />
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, borderRadius: 14, paddingHorizontal: 12, marginTop: 14 },
  input: { flex: 1, fontFamily: font.regular, fontSize: 15 },
  filters: { gap: 8, paddingHorizontal: 16, paddingTop: 12, alignItems: 'center' },
  disc: { flexDirection: 'row', gap: 8, margin: 16, marginBottom: 8, padding: 12, borderRadius: 12 },
  discText: { flex: 1, fontSize: 12.5, lineHeight: 18 },
  hint: { fontSize: 13, marginHorizontal: 16, marginTop: -6, marginBottom: 10 },
  portal: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginBottom: 10, padding: 14, borderRadius: 14, borderWidth: 1 },
  flag: { fontSize: 26 },
  pName: { fontFamily: font.semi, fontSize: 14.5 },
  pWho: { fontSize: 12.5, marginTop: 2 },
});
