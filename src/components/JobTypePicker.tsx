import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { track } from '@/lib/analytics';
import { useI18n } from '@/lib/i18n';
import { syncTopics } from '@/lib/push';
import { categorize } from '@/lib/sources';
import { ALL_CATEGORIES, useApp } from '@/lib/store';
import { CATEGORY_META, font, useTheme } from '@/lib/theme';
import type { Category } from '@/lib/types';
import { Icon, type IconName, Tap } from './ui';

/**
 * The one job-type list used everywhere (onboarding, Home, Jobs filter, Alerts): a search line on top,
 * then a plain list of types. Whatever is typed that is not a type (e.g. "warehouse") can be picked
 * too, as its own word ("Other"): then only jobs with that word show.
 */
function TypeList({ picked, words, onType, onWord, counts, single }: {
  picked: Category[];
  words: string[];
  onType: (k: Category) => void;
  onWord: (w: string) => void;
  counts?: Map<Category, number>;
  single?: boolean;
}) {
  const c = useTheme();
  const { t, tf } = useI18n();
  const [q, setQ] = useState('');
  const typed = q.trim();
  const cats = useMemo(() => {
    const all = counts ? [...ALL_CATEGORIES].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0)) : ALL_CATEGORIES;
    if (!typed) return all;
    const s = typed.toLowerCase();
    const guess = categorize(typed);
    return all.filter((k) => t(`cat.${k}`).toLowerCase().includes(s) || (k === guess && k !== 'other'));
  }, [typed, t, counts]);
  const addTyped = () => {
    if (!typed) return;
    onWord(typed);
    setQ('');
  };

  return (
    <>
      <View style={[styles.search, { backgroundColor: c.bg, borderColor: c.border }]}>
        <Icon name="magnify" size={20} color={c.faint} />
        <TextInput value={q} onChangeText={setQ} onSubmitEditing={addTyped} placeholder={t('typeYourWork')}
          placeholderTextColor={c.faint} returnKeyType="done" autoCorrect={false} style={[styles.input, { color: c.text }]} />
        {!!q && <Tap onPress={() => setQ('')}><Icon name="close-circle" size={18} color={c.faint} /></Tap>}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 12 }}>
        {/* "Other": the typed word itself */}
        {!!typed && (
          <Tap onPress={addTyped} scaleTo={0.98} style={[styles.wordRow, { borderColor: c.accent, backgroundColor: c.accent + '10' }]}>
            <Icon name={single ? 'magnify' : 'plus-circle'} size={22} color={c.accent} />
            <Text style={[styles.rowText, tf('bold'), { color: c.text }]} numberOfLines={2}>{t('onlyJobsWith').replace('{x}', typed)}</Text>
          </Tap>
        )}
        {!single && words.length > 0 && (
          <View style={styles.chips}>
            {words.map((w) => (
              <Tap key={w} onPress={() => onWord(w)} style={[styles.chip, { backgroundColor: c.primary }]}>
                <Icon name="check" size={14} color="#fff" />
                <Text style={[tf('bold'), { color: '#fff', fontSize: 13.5 }]}>{w}</Text>
                <Icon name="close" size={14} color="#fff" />
              </Tap>
            ))}
          </View>
        )}
        {cats.map((k) => {
          const on = picked.includes(k);
          const n = counts?.get(k);
          return (
            <Tap key={k} haptic={false} onPress={() => onType(k)}
              style={[styles.row, { backgroundColor: on ? c.primarySoft : 'transparent', borderBottomColor: c.border }]}>
              <View style={[styles.rowIcon, { backgroundColor: CATEGORY_META[k].colors[0] + '18' }]}>
                <Icon name={CATEGORY_META[k].icon as IconName} size={19} color={CATEGORY_META[k].colors[0]} />
              </View>
              <Text style={[styles.rowText, tf(on ? 'bold' : 'regular'), { color: on ? c.primary : c.text }]} numberOfLines={2}>{t(`cat.${k}`)}</Text>
              {n !== undefined && <Text style={[tf(), { color: c.sub, fontSize: 13 }]}>{n.toLocaleString()}</Text>}
              {single
                ? <Icon name="chevron-right" size={20} color={c.faint} />
                : <Icon name={on ? 'checkbox-marked' : 'checkbox-blank-outline'} size={24} color={on ? c.primary : c.faint} />}
            </Tap>
          );
        })}
      </ScrollView>
    </>
  );
}

function Sheet({ visible, onClose, title, hint, children }: { visible: boolean; onClose: () => void; title: string; hint?: string; children: React.ReactNode }) {
  const c = useTheme();
  const { tf } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      {/* the sheet moves above the keyboard, so the search line + its results stay visible */}
      <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: c.card, paddingBottom: insets.bottom + 14 }]}>
          <View style={[styles.handle, { backgroundColor: c.border }]} />
          <View style={styles.head}>
            <Text style={[styles.title, tf('bold'), { color: c.text }]}>{title}</Text>
            <Tap onPress={onClose} style={[styles.close, { backgroundColor: c.cardAlt }]}><Icon name="close" size={20} color={c.sub} /></Tap>
          </View>
          {!!hint && <Text style={[styles.hint, tf(), { color: c.sub }]}>{hint}</Text>}
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/**
 * "What is your field?" - the user's own job types (and typed words). They drive "Jobs for you",
 * "My job types" and the job alerts. Pick one or more, then Save.
 */
export function JobTypePicker({ visible, onClose, onSaved, title, saveLabel }: {
  visible: boolean; onClose: () => void; onSaved: () => void; title?: string; saveLabel?: string;
}) {
  const c = useTheme();
  const { t, tf } = useI18n();
  const current = useApp((s) => s.alertCategories);
  const currentWords = useApp((s) => s.myKeywords);
  const [picked, setPicked] = useState<Category[]>([]);
  const [words, setWords] = useState<string[]>([]);

  // start empty when the user never chose (all types on), otherwise show the current choice
  useEffect(() => {
    if (!visible) return;
    setPicked(current.length === ALL_CATEGORIES.length ? [] : current);
    setWords(currentWords);
  }, [visible, current, currentWords]);

  const toggle = (k: Category) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));
  const toggleWord = (w: string) => setWords((p) => (p.some((x) => x.toLowerCase() === w.toLowerCase())
    ? p.filter((x) => x.toLowerCase() !== w.toLowerCase()) : [...p, w]));
  const any = picked.length + words.length > 0;
  const save = () => {
    if (!any) return;
    // only own words picked: types go back to "all" (alerts keep every type), My jobs uses the words
    useApp.getState().set({ alertCategories: picked.length ? picked : [...ALL_CATEGORIES], myKeywords: words });
    syncTopics().catch(() => {});
    track('alert_created', { kind: 'job_types', types: picked.length, words: words.length });
    onSaved();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={title ?? t('pickYourField')} hint={t('pickYourFieldHint')}>
      <TypeList picked={picked} words={words} onType={toggle} onWord={toggleWord} />
      <Tap onPress={save} disabled={!any} style={[styles.save, { backgroundColor: c.accent, opacity: any ? 1 : 0.45 }]}>
        <Text style={[tf('bold'), { color: '#fff', fontSize: 16 }]}>
          {saveLabel ?? t('showMyJobs')}{any ? ` (${picked.length + words.length})` : ''}
        </Text>
      </Tap>
    </Sheet>
  );
}

/** Pick ONE job type (with job counts) or a typed word - for "View all job types" and the Jobs filter. */
export function JobTypeSheet({ visible, onClose, onPick, counts, current }: {
  visible: boolean; onClose: () => void; counts?: Map<Category, number>; current?: Category | null;
  onPick: (v: { cat?: Category; word?: string }) => void;
}) {
  const { t } = useI18n();
  return (
    <Sheet visible={visible} onClose={onClose} title={t('category')}>
      <TypeList single picked={current ? [current] : []} words={[]} counts={counts}
        onType={(k) => onPick({ cat: k })} onWord={(w) => onPick({ word: w })} />
    </Sheet>
  );
}

/** Short text of the user's picked types + words: "Driver, Warehouse" ('' = all types). */
export function useMyTypesLabel(): string {
  const { t } = useI18n();
  const cats = useApp((s) => s.alertCategories);
  const words = useApp((s) => s.myKeywords);
  const names = [...(cats.length === ALL_CATEGORIES.length ? [] : cats.map((k) => t(`cat.${k}`))), ...words];
  return names.join(', ');
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '88%', minHeight: '55%', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 8 },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, marginBottom: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  title: { flex: 1, fontSize: 19 },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  hint: { fontSize: 13.5, lineHeight: 19, marginBottom: 10 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, marginBottom: 8 },
  input: { flex: 1, fontFamily: font.regular, fontSize: 15 },
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 36, borderRadius: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingHorizontal: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderRadius: 10 },
  rowIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, fontSize: 15 },
  save: { height: 54, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
});
