import { useEffect, useState } from 'react';
import { Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { track } from '@/lib/analytics';
import { useI18n } from '@/lib/i18n';
import { notificationsAllowed, setupNotifications } from '@/lib/notify';
import { syncTopics } from '@/lib/push';
import { useApp } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { PrimaryButton } from './community';
import { Icon, Tap } from './ui';

const AFTER_MS = 2 * 60 * 1000;          // 2 minutes after the app opened
const AGAIN_MS = 3 * 24 * 60 * 60 * 1000; // "Not now" -> ask again after 3 days

/**
 * "Never miss a new job" popup. Not on the first screen (people first want to see jobs): it comes after
 * 2 minutes of use, only when notifications are still off. Big bold "Allow", small quiet "Not now".
 */
export function NotifPrompt() {
  const c = useTheme();
  const { t, tf } = useI18n();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const asked = useApp.getState().notifAskedAt;
    if (asked && Date.now() - asked < AGAIN_MS) return;
    const timer = setTimeout(async () => {
      if (await notificationsAllowed()) return;
      setShow(true);
      track('alert_prompt_shown');
    }, AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  const close = () => {
    useApp.getState().set({ notifAskedAt: Date.now() });
    setShow(false);
  };
  const allow = async () => {
    setBusy(true);
    const granted = await setupNotifications(true).catch(() => false);
    track('alert_setup', { where: 'popup', granted });
    if (granted) {
      useApp.getState().set({ notify: true });
      syncTopics().catch(() => {});
    }
    setBusy(false);
    close();
  };

  return (
    <Modal visible={show} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={[styles.box, { backgroundColor: c.card }]}>
          <View style={[styles.bell, { backgroundColor: c.blueSoft }]}>
            <Icon name="bell-ring" size={44} color={c.blue} />
          </View>
          <Text style={[styles.title, tf('bold'), { color: c.text }]}>{t('neverMissTitle')}</Text>
          <Text style={[styles.hint, tf(), { color: c.sub }]}>{t('neverMissHint')}</Text>
          <PrimaryButton label={t('allow')} icon="bell" color={c.accent} onPress={allow} busy={busy} />
          <Tap onPress={close} style={styles.later}>
            <Text style={[tf(), { color: c.faint, fontSize: 14.5 }]}>{t('notNow')}</Text>
          </Tap>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  box: { width: '100%', maxWidth: 380, borderRadius: 22, padding: 20 },
  bell: { alignSelf: 'center', width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  title: { fontSize: 20, textAlign: 'center' },
  hint: { fontSize: 14.5, lineHeight: 21, textAlign: 'center', marginTop: 6, marginBottom: 18 },
  later: { alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 24, marginTop: 4 },
});
