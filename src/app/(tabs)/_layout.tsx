import { router, Tabs } from 'expo-router';
import { type ComponentProps, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { NotifPrompt } from '@/components/NotifPrompt';
import { BottomBanner } from '@/lib/ads';
import { Icon, type IconName, TAB_BAR_H, Tap, useBottomInset } from '@/components/ui';
import { useI18n } from '@/lib/i18n';
import type { Key } from '@/lib/lang/en';
import { useApp } from '@/lib/store';
import { font, useTheme } from '@/lib/theme';

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const TABS: { name: string; icon: IconName; active: IconName; label: Key }[] = [
  { name: 'index', icon: 'briefcase-search-outline', active: 'briefcase-search', label: 'tabJobs' },
  { name: 'govt', icon: 'bank-outline', active: 'bank', label: 'tabGovt' },
  { name: 'saved', icon: 'heart-outline', active: 'heart', label: 'tabSaved' },
  { name: 'alerts', icon: 'bell-outline', active: 'bell', label: 'tabAlerts' },
  { name: 'me', icon: 'account-circle-outline', active: 'account-circle', label: 'tabMe' },
];

/** The middle "+": Post a job / I need a job / Find workers - one tap opens the page (Back = one step). */
function PlusSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useTheme();
  const { t, tf } = useI18n();
  const bottom = useBottomInset();
  const items: { icon: IconName; title: Key; hint: Key; href: '/post-job' | '/post-seeker' | '/workers'; color: string }[] = [
    { icon: 'briefcase-plus', title: 'postJob', hint: 'postJobHint', href: '/post-job', color: c.primary },
    { icon: 'account-search', title: 'needJob', hint: 'needJobHint', href: '/post-seeker', color: '#B45309' },
    { icon: 'account-group', title: 'findWorkers', hint: 'findWorkersHint', href: '/workers', color: '#0B6E4F' },
  ];
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: c.card, paddingBottom: bottom + 14 }]}>
          <View style={[styles.grip, { backgroundColor: c.border }]} />
          <Text style={[tf('bold'), { color: c.text, fontSize: 18, marginBottom: 10 }]}>{t('postTitle')}</Text>
          {items.map((it) => (
            <Tap key={it.href} onPress={() => { onClose(); router.push(it.href); }} scaleTo={0.98}
              style={[styles.item, { borderColor: c.border, backgroundColor: c.bg }]}>
              <View style={[styles.itemIcon, { backgroundColor: it.color + '18' }]}><Icon name={it.icon} size={24} color={it.color} /></View>
              <View style={{ flex: 1 }}>
                <Text style={[tf('bold'), { color: c.text, fontSize: 15.5 }]}>{t(it.title)}</Text>
                <Text style={[tf(), { color: c.sub, fontSize: 12.5 }]} numberOfLines={2}>{t(it.hint)}</Text>
              </View>
              <Icon name="chevron-right" size={22} color={c.faint} />
            </Tap>
          ))}
        </View>
      </View>
    </Modal>
  );
}

function TabBar({ state, navigation }: BottomTabBarProps) {
  const c = useTheme();
  const { t, tf } = useI18n();
  const bottom = useBottomInset();
  const unread = useApp((s) => s.alertHistory.filter((a) => a.at > s.alertsSeenAt).length);
  const savedCount = useApp((s) => Object.keys(s.saved).length);
  const current = state.routes[state.index]?.name;
  const [plus, setPlus] = useState(false);

  return (
    <View>
    {/* ONE banner for all tabs, above the bottom navigation: it stays loaded while switching tabs
        (no reload per page) and takes no space until an ad is really there */}
    <BottomBanner />
    <View style={[styles.bar, { backgroundColor: c.card, borderTopColor: c.border, paddingBottom: bottom, height: TAB_BAR_H + bottom }]}>
      {TABS.map((tab, i) => {
        const focused = tab.name === current;
        const badge = tab.name === 'alerts' ? unread : tab.name === 'saved' ? savedCount : 0;
        const plusBtn = i === 2 && (
          <Tap key="plus" style={styles.tab} onPress={() => setPlus(true)} accessibilityLabel={t('postTitle')}>
            <View style={[styles.plus, { backgroundColor: c.accent }]}><Icon name="plus" size={28} color="#fff" /></View>
          </Tap>
        );
        return [plusBtn,
          <Tap key={tab.name} style={styles.tab} onPress={() => !focused && navigation.navigate(tab.name)} accessibilityLabel={t(tab.label)}>
            <View>
              <Icon name={focused ? tab.active : tab.icon} size={25} color={focused ? c.primary : c.faint} />
              {badge > 0 && (
                <View style={[styles.count, { backgroundColor: tab.name === 'saved' ? c.primary : c.danger, borderColor: c.card }]}>
                  <Text style={styles.countText}>{badge > 99 ? '99' : badge}</Text>
                </View>
              )}
            </View>
            <Text style={[styles.label, tf(focused ? 'bold' : 'regular'), { color: focused ? c.primary : c.sub }]} numberOfLines={1}
              adjustsFontSizeToFit minimumFontScale={0.75}>
              {t(tab.label)}
            </Text>
          </Tap>];
      })}
      <PlusSheet open={plus} onClose={() => setPlus(false)} />
    </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <>
    <NotifPrompt />
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, animation: 'shift' }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="govt" />
      <Tabs.Screen name="saved" />
      <Tabs.Screen name="alerts" />
      <Tabs.Screen name="me" />
    </Tabs>
    </>
  );
}

const styles = StyleSheet.create({
  plus: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginTop: -14, elevation: 4,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 8 },
  grip: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, marginBottom: 12 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, marginBottom: 10, minHeight: 64 },
  itemIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 48 },
  label: { fontSize: 11 },
  count: { position: 'absolute', top: -5, right: -11, minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 2, paddingHorizontal: 3 },
  countText: { color: '#fff', fontSize: 9.5, fontFamily: font.bold },
});
