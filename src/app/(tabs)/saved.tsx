import { useMemo } from 'react';
import { View } from 'react-native';
import { Hero } from '@/components/Header';
import { JobList } from '@/components/JobList';
import { EmptyState, useStatusBar } from '@/components/ui';
import { BottomBanner } from '@/lib/ads';
import { useI18n } from '@/lib/i18n';
import { useApp } from '@/lib/store';
import { useTheme } from '@/lib/theme';

/** Saved jobs - its own tab in the bottom bar (the heart in the header was hard to notice). */
export default function Saved() {
  useStatusBar('hero');
  const c = useTheme();
  const { t } = useI18n();
  // select the stable map, not Object.values (a new array per read loops zustand v5 -> crash)
  const savedMap = useApp((s) => s.saved);
  const saved = useMemo(() => Object.values(savedMap).filter((j) => j && j.id && j.title).reverse(), [savedMap]);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <JobList jobs={saved} header={<View style={{ marginBottom: 12 }}><Hero title={t('savedJobs')} subtitle={saved.length ? `${saved.length} ${t('jobsWord')}` : undefined} /></View>}
        empty={<EmptyState icon="heart-outline" title={t('savedEmpty')} hint={t('savedEmptyHint')} />} />
      <BottomBanner />
    </View>
  );
}
