import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PrimaryButton } from '@/components/community';
import { Dropdown } from '@/components/Dropdown';
import { Icon, type IconName, Tap, useStatusBar } from '@/components/ui';
import { track } from '@/lib/analytics';
import { applyLanguage, LANGS, type Lang, useI18n } from '@/lib/i18n';
import { setupNotifications } from '@/lib/notify';
import { CITIES, COUNTRIES, COUNTRY_META, countryName } from '@/lib/places';
import { syncTopics } from '@/lib/push';
import { registerBackgroundDetector } from '@/lib/background';
import { ALL_CATEGORIES, useApp } from '@/lib/store';
import { CATEGORY_META, font, useTheme } from '@/lib/theme';
import type { Category, Country } from '@/lib/types';

/**
 * First launch, step by step (Back on every step, also the phone's Back button):
 *   0. language + country (6 flags)
 *   1. city of that country (own screen, so a wrong pick is easy to change) - skipped for "All Gulf"
 *   2. job types + who are you -> done
 * No notification question here: people first want to see jobs. The "turn on job alerts" popup comes
 * after about 2 minutes of use (components/NotifPrompt.tsx).
 */
export default function Onboarding() {
  useStatusBar('hero');
  const c = useTheme();
  const { t, tf, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const s = useApp();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [cityQ, setCityQ] = useState('');

  // back one step at a time (never out of the app from step 1 or 2)
  const back = () => setStep((x) => (x === 2 && !useApp.getState().country ? 0 : Math.max(0, x - 1)));
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step === 0) return false;
      back();
      return true;
    });
    return () => sub.remove();
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const cities = useMemo(() => {
    const q = cityQ.trim().toLowerCase();
    return s.country ? CITIES[s.country].filter((x) => !q || x.toLowerCase().includes(q)) : [];
  }, [s.country, cityQ]);

  const finish = async () => {
    setBusy(true);
    // only creates the channels - the permission itself is asked later by the in-app popup
    const granted = await setupNotifications(false).catch(() => false);
    track('alert_setup', { where: 'onboarding', granted });
    useApp.getState().set({ onboarded: true, notify: true });
    syncTopics().catch(() => {});
    registerBackgroundDetector().catch(() => {});
    setBusy(false);
    router.replace('/');
  };

  // everything is on by default: the first tap picks just that type, later taps add/remove more.
  // These types are the user's Home jobs ("My job types"); "All jobs" still shows the rest.
  const toggleCat = (k: Category) => {
    const cur = s.alertCategories;
    if (cur.length === ALL_CATEGORIES.length) return s.set({ alertCategories: [k] });
    s.set({ alertCategories: cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k] });
  };

  return (
    <LinearGradient colors={[c.heroA, c.heroB, c.heroC]} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={[styles.wrap, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }]}>
        <View style={styles.topRow}>
          {step > 0 ? (
            <Tap onPress={back} style={styles.backBtn} accessibilityLabel={t('back')}>
              <Icon name="arrow-left" size={24} color="#fff" />
            </Tap>
          ) : <View style={styles.backBtn} />}
          <View style={styles.dots}>
            {[0, 1, 2].map((i) => <View key={i} style={[styles.dot, { backgroundColor: i <= step ? '#fff' : 'rgba(255,255,255,0.3)' }]} />)}
          </View>
          <View style={styles.backBtn} />
        </View>

        {step === 0 && (
          <>
            <Text style={[styles.h1, tf('bold')]}>{t('onboardWelcome')}</Text>
            <Text style={[styles.p, tf()]}>{t('onboardHint')}</Text>
            <View style={[styles.card, { backgroundColor: c.card }]}>
              <Text style={[styles.label, tf('bold'), { color: c.sub }]}>{t('chooseLanguage')}</Text>
              <Dropdown full noAll label={t('chooseLanguage')} icon="translate" value={lang}
                options={LANGS.map((l) => ({ value: l.code, label: l.label }))}
                onChange={(v) => v && v !== lang && applyLanguage(v as Lang)} />
              <Text style={[styles.label, tf('bold'), { color: c.sub, marginTop: 16 }]}>{t('chooseCountry')}</Text>
              <View style={styles.flags}>
                {COUNTRIES.map((cc) => {
                  const on = s.country === cc;
                  return (
                    <Tap key={cc} onPress={() => s.set({ country: cc as Country, city: null })}
                      style={[styles.flag, { borderColor: on ? c.primary : c.border, backgroundColor: on ? c.primarySoft : c.bg }]}>
                      <Text style={styles.flagEmoji}>{COUNTRY_META[cc].flag}</Text>
                      <Text style={[styles.flagName, tf(on ? 'bold' : 'regular'), { color: on ? c.primary : c.text }]} numberOfLines={2}>
                        {countryName(cc, lang)}
                      </Text>
                    </Tap>
                  );
                })}
              </View>
              <View style={{ marginTop: 18 }}>
                <PrimaryButton label={t('continue')} icon="arrow-right" onPress={() => setStep(s.country ? 1 : 2)} disabled={!s.country} />
              </View>
              {!s.country && (
                <Tap onPress={() => setStep(2)} style={{ alignSelf: 'stretch', padding: 10 }}>
                  <Text style={[tf(), { color: c.sub, textAlign: 'center', lineHeight: 30 }]}>{t('allGulf')}</Text>
                </Tap>
              )}
            </View>
          </>
        )}

        {step === 1 && s.country && (
          <>
            <Text style={[styles.h1, tf('bold')]}>{t('pickCityTitle')}</Text>
            <Text style={[styles.sub, tf()]}>{COUNTRY_META[s.country].flag}  {countryName(s.country, lang)} • {t('pickCityHint')}</Text>
            <View style={[styles.card, { backgroundColor: c.card }]}>
              <View style={[styles.citySearch, { backgroundColor: c.bg, borderColor: c.border }]}>
                <Icon name="magnify" size={20} color={c.faint} />
                <TextInput value={cityQ} onChangeText={setCityQ} placeholder={t('searchCity')} placeholderTextColor={c.faint}
                  autoCorrect={false} style={[styles.cityInput, { color: c.text }]} />
              </View>
              {[null, ...cities].map((x) => {
                const on = s.city === x;
                return (
                  <Tap key={x ?? 'all'} onPress={() => s.set({ city: x })} scaleTo={0.98}
                    style={[styles.cityRow, { borderColor: on ? c.primary : c.border, backgroundColor: on ? c.primarySoft : c.card }]}>
                    <Icon name={x ? 'map-marker' : 'map-marker-multiple'} size={20} color={on ? c.primary : c.faint} />
                    <Text style={[styles.cityName, tf(on ? 'bold' : 'regular'), { color: on ? c.primary : c.text }]}>{x ?? t('allCities')}</Text>
                    <Icon name={on ? 'radiobox-marked' : 'radiobox-blank'} size={22} color={on ? c.primary : c.border} />
                  </Tap>
                );
              })}
              <View style={{ marginTop: 14 }}>
                <PrimaryButton label={t('continue')} icon="arrow-right" onPress={() => setStep(2)} />
              </View>
            </View>
          </>
        )}

        {step === 2 && (
          <>
            <Text style={[styles.h1, tf('bold')]}>{t('chooseCategories')}</Text>
            <Text style={[styles.sub, tf()]}>{t('chooseCategoriesHint')}</Text>
            <View style={[styles.card, { backgroundColor: c.card }]}>
              <View style={styles.cats}>
                {ALL_CATEGORIES.map((k) => {
                  const on = s.alertCategories.length < ALL_CATEGORIES.length && s.alertCategories.includes(k);
                  const col = CATEGORY_META[k].colors[0];
                  return (
                    <Tap key={k} onPress={() => toggleCat(k)}
                      style={[styles.cat, { borderColor: on ? col : c.border, backgroundColor: on ? col + '14' : c.bg }]}>
                      <Icon name={CATEGORY_META[k].icon as IconName} size={22} color={on ? col : c.faint} />
                      <Text style={[styles.catText, tf(on ? 'bold' : 'regular'), { color: on ? c.text : c.sub }]} numberOfLines={2}>{t(`cat.${k}`)}</Text>
                    </Tap>
                  );
                })}
              </View>
              <Text style={[styles.label, tf('bold'), { color: c.sub, marginTop: 16 }]}>{t('whoAreYou')}</Text>
              <View style={styles.roles}>
                {(['seeker', 'employer'] as const).map((r) => {
                  const on = s.role === r;
                  return (
                    <Tap key={r} onPress={() => s.set({ role: r })}
                      style={[styles.role, { borderColor: on ? c.primary : c.border, backgroundColor: on ? c.primarySoft : c.bg }]}>
                      <Icon name={r === 'seeker' ? 'account-hard-hat' : 'domain'} size={28} color={on ? c.primary : c.faint} />
                      <Text style={[tf(on ? 'bold' : 'regular'), { color: on ? c.primary : c.text, fontSize: 15 }]}>{t(r === 'seeker' ? 'jobSeeker' : 'employer')}</Text>
                    </Tap>
                  );
                })}
              </View>
              <View style={{ marginTop: 18 }}>
                <PrimaryButton label={t('continue')} icon="arrow-right" onPress={finish} busy={busy} disabled={!s.alertCategories.length} />
              </View>
            </View>
          </>
        )}

        <Text style={[styles.footer, tf()]}>{t('onboardFooter')}</Text>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 18, flexGrow: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  backBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 6 },
  citySearch: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, marginBottom: 10 },
  cityInput: { flex: 1, fontFamily: font.regular, fontSize: 15 },
  cityRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, marginBottom: 8 },
  cityName: { flex: 1, fontSize: 15.5 },
  dot: { width: 28, height: 5, borderRadius: 3 },
  h1: { color: '#fff', fontSize: 25, marginBottom: 6 },
  sub: { color: 'rgba(255,255,255,0.85)', fontSize: 14, marginBottom: 14, lineHeight: 20 },
  p: { color: 'rgba(255,255,255,0.85)', fontSize: 15, marginBottom: 18, lineHeight: 22 },
  card: { borderRadius: 22, padding: 16 },
  label: { fontSize: 13, marginBottom: 8 },
  flags: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  flag: { width: '47.5%', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1.5, minHeight: 56 },
  flagEmoji: { fontSize: 28 },
  flagName: { fontSize: 14, flexShrink: 1 },
  cats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cat: { width: '31.5%', alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 14, borderWidth: 1.5, minHeight: 84 },
  catText: { fontSize: 11.5, textAlign: 'center' },
  roles: { flexDirection: 'row', gap: 10 },
  role: { flex: 1, alignItems: 'center', gap: 6, padding: 14, borderRadius: 14, borderWidth: 1.5 },
  footer: { color: 'rgba(255,255,255,0.7)', fontSize: 12, textAlign: 'center', marginTop: 'auto', paddingTop: 20, fontFamily: font.regular },
});
