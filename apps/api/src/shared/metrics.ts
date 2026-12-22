import type { KpiValues, MetricKey } from '@dock/contracts';

export interface RawCounts {
  watchCount: number;
  likeCount: number;
  dislikeCount: number;
  completeCount: number;
}

export function emptyCounts(): RawCounts {
  return { watchCount: 0, likeCount: 0, dislikeCount: 0, completeCount: 0 };
}

export function roundRate(value: number, total: number): number | null {
  if (!total) return null;
  return Math.round((value / total) * 10000) / 10000;
}

export function calcKpis(counts: RawCounts): KpiValues {
  return {
    watchCount: counts.watchCount,
    likeCount: counts.likeCount,
    dislikeCount: counts.dislikeCount,
    completeCount: counts.completeCount,
    likeRate: roundRate(counts.likeCount, counts.watchCount),
    dislikeRate: roundRate(counts.dislikeCount, counts.watchCount),
    completeRate: roundRate(counts.completeCount, counts.watchCount),
  };
}

export function metricValue(kpis: KpiValues, metric: MetricKey): number | null {
  switch (metric) {
    case 'watch_count':
      return kpis.watchCount;
    case 'watch_like_count':
      return kpis.likeCount;
    case 'watch_dislike_count':
      return kpis.dislikeCount;
    case 'watch_complete_count':
      return kpis.completeCount;
    case 'watch_like_rate':
      return kpis.likeRate;
    case 'watch_dislike_rate':
      return kpis.dislikeRate;
    case 'watch_complete_rate':
      return kpis.completeRate;
    default:
      return null;
  }
}

export function formatPercent(value: number | null): string {
  if (value === null || value === undefined) return '—';
  return `${(value * 100).toFixed(1)}%`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('zh-CN').format(value);
}

export function pctChange(current: number, previous: number | null | undefined): number | null {
  if (previous === null || previous === undefined || previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}
