import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Dropdown } from '@/components/Dropdown';
import { CountryButton } from '@/components/Header';
import { Icon, type IconName, Tap, useStatusBar } from '@/components/ui';
import { BottomBanner } from '@/lib/ads';
import { isNew, newestListed } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { CITIES, jobInArea } from '@/lib/places';
import { useApp } from '@/lib/store';
import { font, useTheme } from '@/lib/theme';

/**
 * Simple home for people who are not used to apps: where I am (country + city), one search box with a big
 * red Search button, three "browse" buttons, and two big buttons into the full job list (latest / new today).
 * All lists and filters live on the Jobs page, like the Govt jobs page - nothing crowded here.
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
  const [q, setQ] = useState('');

  const counts = useMemo(() => {
    const mine = newestListed(jobs).filter((j) => jobInArea(j, country, city, true));
    return { all: mine.length, fresh: mine.filter((j) => isNew(j)).length };
  }, [jobs, country, city]);

  const search = () => router.push({ pathname: '/jobs', params: q.trim() ? { q: q.trim() } : {} });

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <LinearGradient colors={[c.softA, c.softB, c.softC]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={[styles.top, { paddingTop: insets.top + 10 }]}>
          <Text style={[styles.brand, tf('bold'), { color: c.primary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{t('appName')}</Text>

          {/* where am I: always visible, one tap to change country or city */}
          <View style={styles.place}>
            <View style={{ flex: 1 }}><CountryButton light={false} full /></View>
            {country && (
              <View style={{ flex: 1 }}>
                <Dropdown full searchable label={t('city')} icon="map-marker" value={city} allLabel={t('allCities')}
                  options={CITIES[country].map((x) => ({ value: x, label: x }))} onChange={(v) => set({ city: v })} />
              </View>
            )}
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

        {/* two big doors into the full list (filters are there) */}
        <BigLink icon="briefcase-search" color={c.primary} title={t('latestJobs')} hint={t('latestJobsHint')}
          count={counts.all} onPress={() => router.push('/jobs')} />
        <BigLink icon="new-box" color={c.accent} title={t('newToday')} hint={t('newTodayHint')}
          count={counts.fresh} onPress={() => router.push({ pathname: '/jobs', params: { age: '1' } })} />
      </ScrollView>
      <BottomBanner />
    </View>
  );
}

function BigLink({ icon, color, title, hint, count, onPress }: {
  icon: IconName; color: string; title: string; hint: string; count: number; onPress: () => void;
}) {
  const c = useTheme();
  const { t, tf } = useI18n();
  return (
    <Tap onPress={onPress} scaleTo={0.98} style={[styles.big, { backgroundColor: c.card, borderColor: c.border }]}>
      <View style={[styles.bigIcon, { backgroundColor: color + '18' }]}>
        <Icon name={icon} size={28} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.bigTitle, tf('bold'), { color: c.text }]}>{title}</Text>
        <Text style={[styles.bigHint, tf(), { color: c.sub }]} numberOfLines={2}>{count} {t('jobsWord')} • {hint}</Text>
      </View>
      <Icon name="chevron-right" size={26} color={c.blue} />
    </Tap>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 16, paddingBottom: 22 },
  brand: { fontSize: 24, marginBottom: 10 },
  place: { flexDirection: 'row', gap: 8 },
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
  big: { flexDirection: 'row', alignItems: 'center', gap: 14, marginHorizontal: 16, marginTop: 14, padding: 16, borderRadius: 16, borderWidth: 1 },
  bigIcon: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  bigTitle: { fontSize: 17.5 },
  bigHint: { fontSize: 13.5, lineHeight: 19, marginTop: 2 },
});
