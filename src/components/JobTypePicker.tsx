import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '@/lib/i18n';
import { syncTopics } from '@/lib/push';
import { ALL_CATEGORIES, useApp } from '@/lib/store';
import { CATEGORY_META, useTheme } from '@/lib/theme';
import type { Category } from '@/lib/types';
import { Icon, type IconName, Tap } from './ui';

/**
 * "What is your field?" - pick one or more job types. They become "My job types" on the job list
 * and the job alerts. Opens on its own the first time "My job types" is tapped.
 */
export function JobTypePicker({ visible, onClose, onSaved }: { visible: boolean; onClose: () => void; onSaved: () => void }) {
  const c = useTheme();
  const { t, tf } = useI18n();
  const insets = useSafeAreaInsets();
  const current = useApp((s) => s.alertCategories);
  const [picked, setPicked] = useState<Category[]>([]);

  // start empty when the user never chose (all types on), otherwise show the current choice
  useEffect(() => {
    if (visible) setPicked(current.length === ALL_CATEGORIES.length ? [] : current);
  }, [visible, current]);

  const toggle = (k: Category) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));
  const save = () => {
    if (!picked.length) return;
    useApp.getState().set({ alertCategories: picked });
    syncTopics().catch(() => {});
    onSaved();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: c.card, paddingBottom: insets.bottom + 14 }]}>
        <View style={[styles.handle, { backgroundColor: c.border }]} />
        <View style={styles.head}>
          <Text style={[styles.title, tf('bold'), { color: c.text }]}>{t('pickYourField')}</Text>
          <Tap onPress={onClose} style={[styles.close, { backgroundColor: c.cardAlt }]}><Icon name="close" size={20} color={c.sub} /></Tap>
        </View>
        <Text style={[styles.hint, tf(), { color: c.sub }]}>{t('pickYourFieldHint')}</Text>
        <ScrollView contentContainerStyle={styles.grid}>
          {ALL_CATEGORIES.map((k) => {
            const on = picked.includes(k);
            return (
              <Tap key={k} onPress={() => toggle(k)}
                style={[styles.cat, { borderColor: on ? c.primary : c.border, backgroundColor: on ? c.primarySoft : c.card }]}>
                <Icon name={CATEGORY_META[k].icon as IconName} size={24} color={on ? c.primary : CATEGORY_META[k].colors[0]} />
                <Text style={[styles.catText, tf(on ? 'bold' : 'regular'), { color: on ? c.primary : c.text }]} numberOfLines={2}>{t(`cat.${k}`)}</Text>
                {on && <View style={[styles.tick, { backgroundColor: c.primary }]}><Icon name="check" size={12} color="#fff" /></View>}
              </Tap>
            );
          })}
        </ScrollView>
        <Tap onPress={save} disabled={!picked.length}
          style={[styles.save, { backgroundColor: c.accent, opacity: picked.length ? 1 : 0.45 }]}>
          <Text style={[tf('bold'), { color: '#fff', fontSize: 16 }]}>{t('showMyJobs')}</Text>
        </Tap>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { maxHeight: '85%', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 8 },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, marginBottom: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontSize: 19 },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  hint: { fontSize: 13.5, lineHeight: 19, marginTop: 4, marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 12 },
  cat: { width: '31.5%', alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 14, borderWidth: 1.5, minHeight: 86 },
  catText: { fontSize: 12, textAlign: 'center' },
  tick: { position: 'absolute', top: 6, right: 6, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  save: { height: 54, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
});
