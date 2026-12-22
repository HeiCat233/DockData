import type { Granularity } from '@dock/contracts';

export const TIME_ZONE = 'Asia/Shanghai';

export function dateInShanghai(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function addDays(dateStr: string, days: number): string {
  const date = new Date(`${dateStr}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function rangeFromEnd(end: string, days: number): { from: string; to: string } {
  return { from: addDays(end, -(days - 1)), to: end };
}

export function daysBetween(from: string, to: string): number {
  const start = new Date(`${from}T00:00:00.000Z`).getTime();
  const end = new Date(`${to}T00:00:00.000Z`).getTime();
  return Math.round((end - start) / 86400000) + 1;
}

export function parseRangeDays(range?: string): number {
  if (range === '7d') return 7;
  if (range === '90d') return 90;
  return 30;
}

export function normalizeGranularity(value?: string): Granularity {
  if (value === 'week' || value === 'month') return value;
  return 'day';
}

export function bucketOf(dateStr: string, granularity: Granularity): string {
  if (granularity === 'month') return dateStr.slice(0, 7);
  if (granularity === 'day') return dateStr;
  const date = new Date(`${dateStr}T00:00:00.000Z`);
  const day = date.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  date.setUTCDate(date.getUTCDate() + diff);
  return date.toISOString().slice(0, 10);
}

export function formatRangeLabel(days: number): string {
  return `近 ${days} 天`;
}

export function toShanghaiIso(dateStr: string, hour = 12, minute = 0): string {
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return new Date(`${dateStr}T${hh}:${mm}:00+08:00`).toISOString();
}
