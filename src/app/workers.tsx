import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Dropdown } from '@/components/Dropdown';
import { CITIES } from '@/lib/places';
import { ALL_CATEGORIES } from '@/lib/store';
import { CATEGORY_META, font } from '@/lib/theme';
import type { IconName } from '@/components/ui';
import type { Category } from '@/lib/types';
import { CountryButton, Hero } from '@/components/Header';
import { EmptyState, Icon, Tap, useStatusBar } from '@/components/ui';
import { WorkerCard } from '@/components/WorkerCard';
import { BottomBanner } from '@/lib/ads';
import { communityReady, fetchSeekers } from '@/lib/community';
import { useI18n } from '@/lib/i18n';
import { goBack } from '@/lib/nav';
import { useApp } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import type { Country, Seeker } from '@/lib/types';

/**
 * People in the Gulf looking for work (posted from "I need a job"). Employers call / WhatsApp them.
 * A worker adds himself with the red "Post yourself" button at the top.
 */
export default function Workers() {
  useStatusBar('hero');
  const c = useTheme();
  const { t, tf } = useI18n();
  const myCountry = useApp((s) => s.country);
  const [country, setCountry] = useState<Country | null>(myCountry);
  const [workers, setWorkers] = useState<Seeker[] | null>(null);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Category | null>(null);
  const [city, setCity] = useState<string | null>(null);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (workers ?? []).filter((w) => (!cat || w.category === cat) && (!city || w.city === city)
      && (!s || `${w.name} ${w.text} ${w.city ?? ''} ${w.languages} ${t(`cat.${w.category}`)}`.toLowerCase().includes(s)));
  }, [workers, q, cat, city, t]);

  const load = useCallback(() => {
    if (!communityReady()) return setWorkers([]);
    setWorkers(null);
    fetchSeekers(country).then(setWorkers).catch(() => setWorkers([]));
  }, [country]);
  useEffect(() => { load(); }, [load]);

  const header = (
    <View>
      <Hero title={t('findWorkers')} subtitle={t('findWorkersHint')}
        left={(
          <Tap onPress={goBack} style={styles.round} accessibilityLabel={t('back')}>
            <Icon name="arrow-left" size={22} color="#fff" />
          </Tap>
        )}
        right={<CountryButton value={country} onChange={(v) => { setCountry(v); setCity(null); }} />}>
        <View style={[styles.search, { backgroundColor: c.card }]}>
          <Icon name="magnify" size={20} color={c.faint} />
          <TextInput value={q} onChangeText={setQ} placeholder={t('searchWorkers')} placeholderTextColor={c.faint}
            style={[styles.input, { color: c.text }]} autoCorrect={false} />
          {!!q && <Tap onPress={() => setQ('')}><Icon name="close-circle" size={18} color={c.faint} /></Tap>}
        </View>
      </Hero>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        <Dropdown label={t('category')} icon="shape" value={cat} searchable
          options={ALL_CATEGORIES.map((k) => ({ value: k, label: t(`cat.${k}`), icon: CATEGORY_META[k].icon as IconName }))}
          onChange={(v) => setCat(v as Category | null)} />
        {country && (
          <Dropdown label={t('city')} icon="map-marker" value={city} allLabel={t('allCities')} searchable
            options={CITIES[country].map((x) => ({ value: x, label: x }))} onChange={setCity} />
        )}
      </ScrollView>

      {/* a worker posts himself here */}
      <Tap onPress={() => router.push('/post-seeker')} style={[styles.postBtn, { backgroundColor: c.accent }]}>
        <Icon name="account-plus" size={22} color="#fff" />
        <Text style={[styles.postText, tf('bold')]}>{t('postYourself')}</Text>
      </Tap>
      <Text style={[styles.postHint, tf(), { color: c.sub }]}>{t('postYourselfHint')}</Text>

      <View style={[styles.note, { backgroundColor: c.dangerSoft }]}>
        <Icon name="shield-alert" size={18} color={c.danger} />
        <Text style={[styles.noteText, tf(), { color: c.text }]}>{t('workersHint')}</Text>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <FlatList
        data={shown}
        keyExtractor={(w) => w.id}
        renderItem={({ item }) => <WorkerCard seeker={item} onBlocked={load} />}
        ListHeaderComponent={header}
        ListEmptyComponent={workers ? <EmptyState icon="account-search" title={t('noWorkers')} hint={t('noWorkersHint')} /> : null}
        contentContainerStyle={{ paddingBottom: 24 }}
        initialNumToRender={8}
        windowSize={9}
      />
      <BottomBanner />
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, borderRadius: 14, paddingHorizontal: 12, marginTop: 14 },
  input: { flex: 1, fontFamily: font.regular, fontSize: 15 },
  filters: { gap: 8, paddingHorizontal: 16, paddingTop: 12, alignItems: 'center' },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' },
  postBtn: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', height: 54, borderRadius: 12, marginHorizontal: 16, marginTop: 16 },
  postText: { color: '#fff', fontSize: 16.5 },
  postHint: { textAlign: 'center', fontSize: 13, marginTop: 6, marginHorizontal: 16 },
  note: { flexDirection: 'row', gap: 8, alignItems: 'center', margin: 16, padding: 12, borderRadius: 12 },
  noteText: { flex: 1, fontSize: 13, lineHeight: 19 },
});
