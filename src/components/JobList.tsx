import { FlatList, type ListRenderItem, View } from 'react-native';
import { type ReactElement, useEffect, useMemo, useState } from 'react';
import { NativeAdCard } from '@/lib/ads';
import { NATIVE_AD_EVERY } from '@/lib/config';
import type { Job } from '@/lib/types';
import { JobCard } from './JobCard';
import { brandRefreshControl, JobCardSkeleton, useTabBarSpace } from './ui';

const PAGE = 30;

type Row = { type: 'job'; job: Job } | { type: 'ad'; key: string };

/** Job list with a native ad card after every NATIVE_AD_EVERY jobs (clearly marked "Ad"). */
export function JobList({ jobs, header, footer, empty, refreshing, onRefresh, loading }: {
  jobs: Job[];
  header?: ReactElement;
  footer?: ReactElement;
  empty?: ReactElement;
  refreshing?: boolean;
  onRefresh?: () => void;
  loading?: boolean;
}) {
  const space = useTabBarSpace();
  // pages: the first PAGE jobs render, more are added as the user scrolls near the end
  const [shown, setShown] = useState(PAGE);
  useEffect(() => setShown(PAGE), [jobs]);
  const rows = useMemo(() => {
    const out: Row[] = [];
    jobs.slice(0, shown).forEach((job, i) => {
      out.push({ type: 'job', job });
      if ((i + 1) % NATIVE_AD_EVERY === 0) out.push({ type: 'ad', key: `ad-${i}` });
    });
    return out;
  }, [jobs, shown]);

  const render: ListRenderItem<Row> = ({ item }) => (item.type === 'job' ? <JobCard job={item.job} /> : <NativeAdCard />);

  return (
    <FlatList
      data={rows}
      keyExtractor={(r) => (r.type === 'job' ? r.job.id : r.key)}
      renderItem={render}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      ListEmptyComponent={loading ? <View>{[0, 1, 2].map((i) => <JobCardSkeleton key={i} />)}</View> : empty}
      contentContainerStyle={{ paddingBottom: space }}
      refreshControl={onRefresh ? brandRefreshControl(!!refreshing, onRefresh) : undefined}
      onEndReached={() => shown < jobs.length && setShown((n) => n + PAGE)}
      onEndReachedThreshold={0.6}
      initialNumToRender={8}
      maxToRenderPerBatch={8}
      windowSize={9}
      removeClippedSubviews
      keyboardShouldPersistTaps="handled"
    />
  );
}
