import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Field } from '@/components/community';
import { confirmAction, Icon, Tap, useStatusBar } from '@/components/ui';
import { track } from '@/lib/analytics';
import { CV_TEMPLATES, type CvData, type CvRow, type CvTemplate, downloadCv, EMPTY_CV, exportCv, validateCv } from '@/lib/cv';
import { useI18n } from '@/lib/i18n';
import type { Key } from '@/lib/lang/en';
import { useApp } from '@/lib/store';
import { font, useTheme } from '@/lib/theme';

export default function CvBuilder() {
  useStatusBar('hero');
  const c = useTheme();
  const { t, tf } = useI18n();
  const insets = useSafeAreaInsets();
  const saved = useApp((s) => s.cv);
  const profile = useApp((s) => s.profile);
  const [cv, setCv] = useState<CvData>(() => saved ?? { ...EMPTY_CV, name: profile?.name ?? '', phone: profile?.whatsapp ?? '' });
  const [busy, setBusy] = useState<'download' | 'share' | null>(null);
  const [done, setDone] = useState(false);
  // the template is chosen first; "Change" brings this picker back
  const [choosing, setChoosing] = useState(!cv.template);
  const [err, setErr] = useState<string | null>(null);
  // field errors show only after the first "Make PDF" tap, then update live while the user fixes them
  const [tried, setTried] = useState(false);
  const errors = useMemo(() => (tried ? validateCv(cv) : {}), [cv, tried]);
  const fe = (k: keyof typeof errors) => (errors[k] ? t(errors[k] as Key) : null);

  // autosave drafts (debounced) so nothing typed is ever lost
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => useApp.getState().set({ cv }), 600);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [cv]);

  const f = (k: keyof CvData) => (v: string) => setCv((p) => ({ ...p, [k]: v }));
  type List = 'education' | 'experience' | 'certificates' | 'awards';
  const setRow = (list: List, i: number, k: keyof CvRow, v: string) =>
    setCv((p) => ({ ...p, [list]: (p[list] ?? []).map((r, j) => (j === i ? { ...r, [k]: v } : r)) }));
  const addRow = (list: List) => setCv((p) => ({ ...p, [list]: [...(p[list] ?? []), { a: '', b: '', c: '' }] }));
  const delRow = (list: List, i: number) => confirmAction(t('removeConfirm'), t('remove'), t('cancel'),
    () => setCv((p) => ({ ...p, [list]: (p[list] ?? []).filter((_, j) => j !== i) })));

  // optional passport-style photo: square crop, shrunk to 300px so the saved draft stays small
  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
    if (res.canceled || !res.assets[0]) return;
    const small = await manipulateAsync(res.assets[0].uri, [{ resize: { width: 300, height: 300 } }], { compress: 0.7, format: SaveFormat.JPEG, base64: true });
    if (small.base64) setCv((p) => ({ ...p, photo: `data:image/jpeg;base64,${small.base64}` }));
  };

  const make = async (kind: 'download' | 'share') => {
    setTried(true);
    if (Object.keys(validateCv(cv)).length) { setErr(t('cvFixErrors')); return; }
    setErr(null);
    setDone(false);
    setBusy(kind);
    try {
      if (kind === 'download') {
        if (await downloadCv(cv)) { setDone(true); Alert.alert(t('cvSaved')); }
      } else {
        await exportCv(cv);
      }
      track('cv_created', { photo: !!cv.photo, template: cv.template ?? 'modern', kind });
    } catch {
      setErr(t('errorGeneric'));
    } finally {
      setBusy(null);
    }
  };

  const pickTemplate = (id: CvTemplate) => { setCv((p) => ({ ...p, template: id })); setChoosing(false); };

  if (choosing) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <ScrollView contentContainerStyle={{ paddingBottom: 30 + insets.bottom }}>
          <LinearGradient colors={[c.heroA, c.heroB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={[styles.hero, { paddingTop: insets.top + 10 }]}>
            <Tap onPress={() => (cv.template ? setChoosing(false) : router.back())} style={styles.back}><Icon name="arrow-left" size={22} color="#fff" /></Tap>
            <Text style={[styles.h1, tf('bold')]}>{t('cvPickTemplate')}</Text>
            <Text style={[styles.sub, tf()]}>{t('cvPickTemplateHint')}</Text>
          </LinearGradient>
          <View style={styles.tplGrid}>
            {CV_TEMPLATES.map((tp) => (
              <Tap key={tp.id} onPress={() => pickTemplate(tp.id)}
                style={[styles.tplCard, { backgroundColor: c.card, borderColor: cv.template === tp.id ? c.blue : c.border }]}>
                <TemplatePreview id={tp.id} color={tp.color} />
                <Text style={[tf('bold'), { color: c.text, fontSize: 15, marginTop: 10 }]}>{t(`cvTpl.${tp.id}` as Key)}</Text>
                <Text style={[tf(), { color: c.blue, fontSize: 13 }]}>{t('cvUseTemplate')}</Text>
              </Tap>
            ))}
          </View>
        </ScrollView>
      </View>
    );
  }

  const rowsBlock = (list: List, heads: [string, string, string]) => (
    <View>
      {(cv[list] ?? []).map((r, i) => (
        <View key={i} style={[styles.rowCard, { backgroundColor: c.cardAlt }]}>
          <View style={styles.rowHead}>
            <Text style={[styles.rowNum, { color: c.primary }]}>#{i + 1}</Text>
            <Tap onPress={() => delRow(list, i)} haptic={false}><Icon name="close-circle-outline" size={20} color={c.faint} /></Tap>
          </View>
          <Field label={heads[0]} value={r.a} onChange={(v) => setRow(list, i, 'a', v)} maxLength={80} />
          <Field label={heads[1]} value={r.b} onChange={(v) => setRow(list, i, 'b', v)} maxLength={100} />
          <Field label={heads[2]} value={r.c} onChange={(v) => setRow(list, i, 'c', v)} maxLength={60} />
        </View>
      ))}
      <Tap onPress={() => addRow(list)} style={[styles.add, { borderColor: c.primary }]}>
        <Icon name="plus" size={18} color={c.primary} />
        <Text style={[tf('bold'), { color: c.primary, fontSize: 13 }]}>{t('addRow')}</Text>
      </Tap>
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 + insets.bottom }} keyboardShouldPersistTaps="handled">
        <LinearGradient colors={[c.heroA, c.heroB, c.heroC]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={[styles.hero, { paddingTop: insets.top + 10 }]}>
          <Tap onPress={() => router.back()} style={styles.back}><Icon name="arrow-left" size={22} color="#fff" /></Tap>
          <Text style={[styles.h1, tf('bold')]}>📄 {t('cvBuilder')}</Text>
          <Text style={[styles.sub, tf()]}>{t('cvSub')}</Text>
          <Icon name="file-account" size={150} color="rgba(255,255,255,0.08)" style={styles.deco} />
        </LinearGradient>

        <View style={{ padding: 16 }}>
          <View style={[styles.tplRow, { backgroundColor: c.card, borderColor: c.border }]}>
            <Icon name="palette-outline" size={20} color={c.primary} />
            <Text style={[tf(), { color: c.text, flex: 1, fontSize: 14 }]}>{t('cvTemplate')}: <Text style={tf('bold')}>{t(`cvTpl.${cv.template ?? 'modern'}` as Key)}</Text></Text>
            <Tap onPress={() => setChoosing(true)}><Text style={[tf('bold'), { color: c.blue, fontSize: 14 }]}>{t('change')}</Text></Tap>
          </View>
          <Section title={t('profileTitle')} icon="account-outline" />
          <View style={styles.photoRow}>
            <Tap onPress={pickPhoto} style={[styles.photo, { backgroundColor: c.cardAlt, borderColor: c.border }]}>
              {cv.photo ? <Image source={{ uri: cv.photo }} style={styles.photoImg} /> : <Icon name="camera-plus-outline" size={30} color={c.faint} />}
            </Tap>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={[tf('bold'), { color: c.text, fontSize: 14 }]}>{t('cvPhoto')}</Text>
              <Text style={[tf(), { color: c.sub, fontSize: 12 }]}>{t('cvPhotoHint')}</Text>
              {!!cv.photo && (
                <Tap onPress={() => confirmAction(t('removeConfirm'), t('remove'), t('cancel'), () => setCv((p) => ({ ...p, photo: undefined })))} haptic={false}>
                  <Text style={[tf('bold'), { color: c.danger, fontSize: 12.5 }]}>{t('remove')}</Text>
                </Tap>
              )}
            </View>
          </View>
          <Field label={t('fullName')} value={cv.name} onChange={f('name')} required maxLength={60} error={fe('name')} />
          <View style={styles.two}>
            <View style={{ flex: 1 }}><Field label={t('nationality')} value={cv.nationality ?? ''} onChange={f('nationality')} placeholder="Pakistani" required maxLength={40} error={fe('nationality')} /></View>
            <View style={{ flex: 1 }}><Field label={t('dob')} value={cv.dob} onChange={f('dob')} placeholder="DD-MM-YYYY" required maxLength={10} error={fe('dob')} /></View>
          </View>
          <Field label={t('passport')} value={cv.passport ?? ''} onChange={f('passport')} maxLength={20} />
          <Field label={t('phone')} value={cv.phone} onChange={f('phone')} keyboard="phone-pad" placeholder="+966 5X XXX XXXX" required maxLength={18} error={fe('phone')} />
          <Field label={t('email')} value={cv.email} onChange={f('email')} keyboard="email-address" placeholder="name@gmail.com" maxLength={80} error={fe('email')} />
          <Field label={t('address')} value={cv.address} onChange={f('address')} maxLength={150} />
          <Field label={t('objective')} value={cv.objective} onChange={f('objective')} multiline maxLength={500} />

          <Section title={t('education')} icon="school-outline" />
          {rowsBlock('education', [t('degree'), t('institute'), t('yearMarks')])}

          <Section title={t('experience')} icon="briefcase-outline" />
          {rowsBlock('experience', [t('jobTitleCv'), t('employerName'), t('duration')])}

          <Section title={t('certificates')} icon="certificate-outline" />
          {rowsBlock('certificates', [t('certName'), t('institute'), t('year')])}

          <Section title={t('awards')} icon="trophy-outline" />
          {rowsBlock('awards', [t('awardName'), t('givenBy'), t('year')])}

          <Section title={t('skills')} icon="star-outline" />
          <Field label={t('skills')} value={cv.skills} onChange={f('skills')} placeholder="MS Office, Typing 40 wpm, Communication" maxLength={300} />
          <Field label={t('languages')} value={cv.languages} onChange={f('languages')} maxLength={100} />
          {err && <Text style={[styles.err, tf(), { color: c.danger }]}>{err}</Text>}
          {done && <Text style={[styles.err, tf('bold'), { color: c.ok }]}>{t('cvSaved')}</Text>}
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 14, backgroundColor: c.card, borderTopColor: c.border }]}>
        <View style={styles.btnRow}>
          <Tap onPress={() => make('download')} disabled={!!busy} style={[styles.btn, { flex: 1.4, backgroundColor: c.accent }]}>
            {busy === 'download' ? <ActivityIndicator color="#fff" /> : (
              <>
                <Icon name="download" size={22} color="#fff" />
                <Text style={[styles.btnText, tf('bold')]}>{t('cvDownload')}</Text>
              </>
            )}
          </Tap>
          <Tap onPress={() => make('share')} disabled={!!busy} style={[styles.btn, styles.btnOutline, { flex: 1, borderColor: c.primary }]}>
            {busy === 'share' ? <ActivityIndicator color={c.primary} /> : (
              <>
                <Icon name="share-variant" size={20} color={c.primary} />
                <Text style={[styles.btnText, tf('bold'), { color: c.primary }]}>{t('share')}</Text>
              </>
            )}
          </Tap>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

/** Small drawing of each CV design for the picker. */
function TemplatePreview({ id, color }: { id: CvTemplate; color: string }) {
  const line = (w: `${number}%`, h = 4, o = 0.18) => <View style={{ width: w, height: h, borderRadius: 2, backgroundColor: color, opacity: o, marginTop: 5 }} />;
  if (id === 'sidebar') {
    return (
      <View style={[styles.paper, { flexDirection: 'row' }]}>
        <View style={{ width: '36%', backgroundColor: color, borderRadius: 4, padding: 5, alignItems: 'center' }}>
          <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.75)' }} />
          {[0, 1, 2, 3].map((i) => <View key={i} style={{ width: '90%', height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.55)', marginTop: 5 }} />)}
        </View>
        <View style={{ flex: 1, paddingLeft: 6 }}>{line('70%', 5, 0.9)}{line('100%')}{line('90%')}{line('60%', 5, 0.9)}{line('100%')}{line('80%')}</View>
      </View>
    );
  }
  const head = id === 'modern'
    ? <View style={{ height: 26, borderRadius: 4, backgroundColor: color, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 5, gap: 5 }}><View style={{ width: 16, height: 16, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.8)' }} /><View style={{ width: '50%', height: 5, borderRadius: 2, backgroundColor: '#fff' }} /></View>
    : id === 'classic'
      ? <View style={{ alignItems: 'center', borderBottomWidth: 2, borderColor: color, paddingBottom: 4 }}><View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: color, opacity: 0.3 }} /><View style={{ width: '60%', height: 5, borderRadius: 2, backgroundColor: color, marginTop: 4 }} /></View>
      : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, borderBottomWidth: 3, borderColor: color, paddingBottom: 4 }}><View style={{ width: 16, height: 16, borderRadius: 3, backgroundColor: '#bbb' }} /><View style={{ width: '50%', height: 5, borderRadius: 2, backgroundColor: '#333' }} /></View>;
  return <View style={styles.paper}>{head}{line('45%', 4, 0.9)}{line('100%')}{line('85%')}{line('45%', 4, 0.9)}{line('100%')}{line('70%')}</View>;
}

function Section({ title, icon }: { title: string; icon: any }) {
  const c = useTheme();
  const { tf } = useI18n();
  return (
    <View style={styles.section}>
      <Icon name={icon} size={18} color={c.primary} />
      <Text style={[tf('bold'), { color: c.text, fontSize: 15 }]}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 18, paddingBottom: 26, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: 'hidden' },
  back: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  h1: { color: '#fff', fontSize: 24 },
  sub: { color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 2 },
  deco: { position: 'absolute', right: -30, bottom: -30 },
  section: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, marginBottom: 12 },
  two: { flexDirection: 'row', gap: 10 },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 16 },
  photo: { width: 84, height: 84, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photoImg: { width: '100%', height: '100%' },
  rowCard: { borderRadius: 16, padding: 12, marginBottom: 10 },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  rowNum: { fontFamily: font.bold, fontSize: 13 },
  add: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', height: 44, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', marginBottom: 6 },
  err: { textAlign: 'center', fontSize: 13, marginTop: 6 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  btnRow: { flexDirection: 'row', gap: 10 },
  btn: { flexDirection: 'row', gap: 8, height: 54, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  btnOutline: { borderWidth: 2, backgroundColor: 'transparent' },
  tplGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, padding: 16 },
  tplCard: { width: '47.8%', borderRadius: 16, borderWidth: 2, padding: 12, alignItems: 'center' },
  paper: { width: '100%', aspectRatio: 0.72, backgroundColor: '#fff', borderRadius: 6, padding: 8, borderWidth: 1, borderColor: '#e3e6ec' },
  tplRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, marginBottom: 14 },
  btnText: { color: '#fff', fontSize: 16 },
});
