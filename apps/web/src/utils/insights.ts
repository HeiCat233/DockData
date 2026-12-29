import type {
  BreakdownRow,
  KpiValues,
  MetricKey,
  ReportOverview,
  SeriesResponse,
} from '@dock/contracts';
import { formatPercent } from './format';

const columns: Record<MetricKey, keyof KpiValues> = {
  watch_count: 'watchCount',
  watch_complete_count: 'completeCount',
  watch_like_count: 'likeCount',
  watch_dislike_count: 'dislikeCount',
  watch_like_rate: 'likeRate',
  watch_complete_rate: 'completeRate',
  watch_dislike_rate: 'dislikeRate',
};
export const metricOf = (row: KpiValues, metric: MetricKey) => row[columns[metric]];
export const lowIsBetter = (metric: MetricKey) => metric.startsWith('watch_dislike');
export const colors = ['var(--accent)', 'var(--teal)', '#e18b29', '#a477ee'];

export function dates(s: SeriesResponse) {
  if (s.granularity !== 'day') return s.points.map((p) => p.bucket);
  const from = Date.parse(s.from);
  return Array.from({ length: (Date.parse(s.to) - from) / 86400000 + 1 }, (_, i) =>
    new Date(from + i * 86400000).toISOString().slice(0, 10),
  );
}
export function align(labels: string[], s: SeriesResponse) {
  const points = new Map(s.points.map((p) => [p.bucket, p.value]));
  return labels.map((label) => points.get(label) ?? null);
}
export function videoFlags(row: KpiValues): MetricKey[] {
  if (row.watchCount < 100) return [];
  const keys: MetricKey[] = [];
  if (row.completeCount * 100 < row.watchCount * 30) keys.push('watch_complete_rate');
  if (row.dislikeCount * 100 > row.watchCount * 3) keys.push('watch_dislike_rate');
  return keys;
}

export interface Notice {
  title: string;
  scope: string;
  detail: string;
  critical?: boolean;
  metric?: MetricKey;
  videoId?: number;
  destination?: 'quality' | 'failed';
}

export function notices(
  report: Pick<ReportOverview, 'kpis' | 'previousKpis' | 'quality'>,
  rows: BreakdownRow[],
) {
  const { kpis: now, previousKpis: prev, quality } = report;
  const list: Notice[] = [];
  if (quality.diff)
    list.push({
      title: '对账差异',
      scope: '全库',
      detail: '累计差异 ' + quality.diff + ' 次，查看对账明细',
      critical: true,
      destination: 'quality',
    });
  if (quality.failed)
    list.push({
      title: '链路处理失败',
      scope: '全库',
      detail: quality.failed + ' 条失败记录待处理',
      critical: true,
      destination: 'failed',
    });
  if (prev && prev.watchCount > 0 && now.watchCount * 10 < prev.watchCount * 7) {
    list.push({
      title: '观看量骤降',
      scope: '全站',
      metric: 'watch_count',
      critical: true,
      detail: prev.watchCount + ' → ' + now.watchCount + '，降幅超过 30%',
    });
  }
  if (
    prev &&
    Math.min(now.watchCount, prev.watchCount) >= 100 &&
    prev.likeCount > 0 &&
    now.likeCount * prev.watchCount * 5 < prev.likeCount * now.watchCount * 4
  ) {
    list.push({
      title: '点赞率下降',
      scope: '全站',
      metric: 'watch_like_rate',
      detail: formatPercent(prev.likeRate) + ' → ' + formatPercent(now.likeRate) + '，相对降幅超过 20%',
    });
  }
  for (const row of rows)
    for (const metric of videoFlags(row)) {
      const low = metric === 'watch_complete_rate';
      list.push({
        title: row.name,
        videoId: row.id,
        scope: '视频',
        metric,
        detail:
          (low ? '完播率 ' : '点踩率 ') +
          formatPercent(metricOf(row, metric)) +
          (low ? '，低于 30%' : '，高于 3%') +
          ' · ' +
          row.watchCount +
          ' 次观看',
      });
    }
  return list;
}
