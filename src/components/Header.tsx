import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '@/lib/i18n';
import { COUNTRIES, COUNTRY_META, countryName } from '@/lib/places';
import { useApp } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { syncTopics } from '@/lib/push';
import { Dropdown } from './Dropdown';
import type { Country } from '@/lib/types';

/** Gradient header used by the tab screens. */
export function Hero({ title, subtitle, left, right, children }: { title: string; subtitle?: string; left?: ReactNode; right?: ReactNode; children?: ReactNode }) {
  const c = useTheme();
  const { tf } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <LinearGradient colors={[c.heroA, c.heroB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={[styles.hero, { paddingTop: insets.top + 10 }]}>
      <View style={styles.row}>
        {left}
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, tf('bold')]} numberOfLines={2}>{title}</Text>
          {!!subtitle && <Text style={[styles.sub, tf()]} numberOfLines={2}>{subtitle}</Text>}
        </View>
        {right}
      </View>
      {children}
    </LinearGradient>
  );
}

/**
 * Country picker shown as a flag button in a header. Without value/onChange it changes the user's own
 * country (and so the alert topics); with them it only drives that screen (e.g. the job list filter).
 */
export function CountryButton({ value, onChange, light = true, full }: {
  value?: Country | null; onChange?: (v: Country | null) => void; light?: boolean; full?: boolean;
} = {}) {
  const { t, lang } = useI18n();
  const mine = useApp((s) => s.country);
  const set = useApp((s) => s.set);
  const country = onChange ? (value ?? null) : mine;
  return (
    <Dropdown
      label={t('country')}
      icon="earth"
      value={country}
      allLabel={`🌍 ${t('allGulf')}`}
      options={COUNTRIES.map((cc) => ({ value: cc, label: `${COUNTRY_META[cc].flag}  ${countryName(cc, lang)}` }))}
      onChange={(v) => {
        if (onChange) return onChange((v as Country) ?? null);
        // no re-download here: the phone already has every country's jobs, so the change is instant
        set({ country: (v as Country) ?? null, city: null });
        syncTopics().catch(() => {});
      }}
      light={light}
      full={full}
    />
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 16, paddingBottom: 14, borderBottomLeftRadius: 22, borderBottomRightRadius: 22 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { color: '#fff', fontSize: 21 },
  sub: { color: 'rgba(255,255,255,0.8)', fontSize: 13, marginTop: 2 },
});
