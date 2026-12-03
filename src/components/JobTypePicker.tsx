import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '@/lib/i18n';
import { syncTopics } from '@/lib/push';
import { categorize } from '@/lib/sources';
import { ALL_CATEGORIES, useApp } from '@/lib/store';
import { CATEGORY_META, font, useTheme } from '@/lib/theme';
import type { Category } from '@/lib/types';
import { Icon, type IconName, Tap } from './ui';

/**
 * "What is your field?" - pick one or more job types, or type your own work in the search line
 * (e.g. "warehouse") and pick that: then My job types shows ONLY jobs with that word.
 * Opens on its own the first time "My job types" is tapped.
 */
export function JobTypePicker({ visible, onClose, onSaved }: { visible: boolean; onClose: () => void; onSaved: () => void }) {
  const c = useTheme();
  const { t, tf } = useI18n();
  const insets = useSafeAreaInsets();
  const current = useApp((s) => s.alertCategories);
  const currentWords = useApp((s) => s.myKeywords);
  const [picked, setPicked] = useState<Category[]>([]);
  const [words, setWords] = useState<string[]>([]);
  const [q, setQ] = useState('');

  // start empty when the user never chose (all types on), otherwise show the current choice
  useEffect(() => {
    if (!visible) return;
    setPicked(current.length === ALL_CATEGORIES.length ? [] : current);
    setWords(currentWords);
    setQ('');
  }, [visible, current, currentWords]);

  const typed = q.trim();
  const cats = useMemo(() => {
    if (!typed) return ALL_CATEGORIES;
    const s = typed.toLowerCase();
    const guess = categorize(typed);
    return ALL_CATEGORIES.filter((k) => t(`cat.${k}`).toLowerCase().includes(s) || (k === guess && k !== 'other'));
  }, [typed, t]);

  const toggle = (k: Category) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));
  const toggleWord = (w: string) => setWords((p) => (p.some((x) => x.toLowerCase() === w.toLowerCase())
    ? p.filter((x) => x.toLowerCase() !== w.toLowerCase()) : [...p, w]));
  const addTyped = () => {
    if (!typed) return;
    if (!words.some((x) => x.toLowerCase() === typed.toLowerCase())) setWords((p) => [...p, typed]);
    setQ('');
  };
  const any = picked.length + words.length > 0;
  const save = () => {
    if (!any) return;
    // only own words picked: types go back to "all" (alerts keep every type), My jobs uses the words
    useApp.getState().set({ alertCategories: picked.length ? picked : [...ALL_CATEGORIES], myKeywords: words });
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

        {/* search line: filters the types, and whatever is typed can be picked as its own job type */}
        <View style={[styles.search, { backgroundColor: c.bg, borderColor: c.border }]}>
          <Icon name="magnify" size={20} color={c.faint} />
          <TextInput value={q} onChangeText={setQ} onSubmitEditing={addTyped} placeholder={t('typeYourWork')}
            placeholderTextColor={c.faint} returnKeyType="done" autoCorrect={false} style={[styles.input, { color: c.text }]} />
          {!!q && <Tap onPress={() => setQ('')}><Icon name="close-circle" size={18} color={c.faint} /></Tap>}
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 12 }}>
          {!!typed && (
            <Tap onPress={addTyped} scaleTo={0.98} style={[styles.wordRow, { borderColor: c.accent, backgroundColor: c.accent + '10' }]}>
              <Icon name="plus-circle" size={22} color={c.accent} />
              <Text style={[styles.wordText, tf('bold'), { color: c.text }]} numberOfLines={2}>
                {t('onlyJobsWith').replace('{x}', typed)}
              </Text>
            </Tap>
          )}
          {words.length > 0 && (
            <View style={styles.chips}>
              {words.map((w) => (
                <Tap key={w} onPress={() => toggleWord(w)} style={[styles.chip, { backgroundColor: c.primary }]}>
                  <Icon name="check" size={14} color="#fff" />
                  <Text style={[tf('bold'), { color: '#fff', fontSize: 13.5 }]}>{w}</Text>
                  <Icon name="close" size={14} color="#fff" />
                </Tap>
              ))}
            </View>
          )}
          <View style={styles.grid}>
            {cats.map((k) => {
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
          </View>
        </ScrollView>
        <Tap onPress={save} disabled={!any}
          style={[styles.save, { backgroundColor: c.accent, opacity: any ? 1 : 0.45 }]}>
          <Text style={[tf('bold'), { color: '#fff', fontSize: 16 }]}>{t('showMyJobs')}</Text>
        </Tap>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { maxHeight: '88%', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 8 },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, marginBottom: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontSize: 19 },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  hint: { fontSize: 13.5, lineHeight: 19, marginTop: 4, marginBottom: 10 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, marginBottom: 10 },
  input: { flex: 1, fontFamily: font.regular, fontSize: 15 },
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, marginBottom: 10 },
  wordText: { flex: 1, fontSize: 15 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 36, borderRadius: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cat: { width: '31.5%', alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 14, borderWidth: 1.5, minHeight: 86 },
  catText: { fontSize: 12, textAlign: 'center' },
  tick: { position: 'absolute', top: 6, right: 6, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  save: { height: 54, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
});
