import type { MetricKey, QualitySummary } from '@dock/contracts';

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('zh-CN').format(value);
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return `${(value * 100).toFixed(1)}%`;
}

export function formatDelta(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export const METRIC_LABELS: Record<MetricKey, string> = {
  watch_count: '观看数量',
  watch_like_count: '观看喜欢数量',
  watch_dislike_count: '观看不喜欢数量',
  watch_complete_count: '观看完播数量',
  watch_like_rate: '观看喜欢率',
  watch_dislike_rate: '观看不喜欢率',
  watch_complete_rate: '观看完播率',
};

export function qualityLabel(status: QualitySummary['status']): string {
  if (status === 'pass') return '对账通过';
  if (status === 'warning') return '有异常待处理';
  return '对账失败';
}

export function downloadCsv(filename: string, rows: Array<Array<string | number | null | undefined>>): void {
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          let text = cell === null || cell === undefined ? '' : String(cell);
          if (/^[=+\-@]/.test(text)) text = `'${text}`;
          return `"${text.split('"').join('""')}"`;
        })
        .join(','),
    )
    .join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
