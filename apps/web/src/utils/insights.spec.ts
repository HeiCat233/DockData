import { describe, expect, it } from 'vitest';
import { align, dates, notices, videoFlags } from './insights';
import type { ReportOverview, SeriesResponse } from '@dock/contracts';

const base = {
  watchCount: 100,
  completeCount: 30,
  dislikeCount: 3,
  likeCount: 10,
  completeRate: 0.3,
  dislikeRate: 0.03,
  likeRate: 0.1,
};
const quality: ReportOverview['quality'] = {
  status: 'pass',
  attempts: 0,
  accepted: 0,
  rejected: 0,
  duplicate: 0,
  failed: 0,
  aggregateTotal: 0,
  diff: 0,
  lastRunAt: null,
};
const report = { kpis: base, previousKpis: base, quality };

describe('insight thresholds', () => {
  it('ignores small samples, including missing denominators', () => {
    for (const watchCount of [0, 99])
      expect(videoFlags({ ...base, watchCount, completeCount: 0, dislikeCount: 9 })).toEqual([]);
  });
  it('requires strict inequality for both video flags', () => {
    expect(videoFlags(base)).toEqual([]);
    expect(videoFlags({ ...base, completeCount: 29, dislikeCount: 4 })).toEqual([
      'watch_complete_rate',
      'watch_dislike_rate',
    ]);
  });
  it('evaluates counts before display rounding', () => {
    expect(videoFlags({ ...base, watchCount: 100000, completeCount: 29999 })).toEqual([
      'watch_complete_rate',
    ]);
  });
  it('compares relative change only against a usable previous period', () => {
    const check = (watchCount: number, likeCount: number) =>
      notices({ ...report, kpis: { ...base, watchCount, likeCount } }, []).map((n) => n.metric);
    expect(check(70, 0)).toEqual([]);
    expect(check(69, 0)).toEqual(['watch_count']);
    expect(check(100, 8)).toEqual([]);
    expect(check(100, 7)).toEqual(['watch_like_rate']);
    expect(notices({ ...report, previousKpis: null }, [])).toEqual([]);
    expect(notices({ ...report, previousKpis: { ...base, watchCount: 0 } }, [])).toEqual([]);
  });
  it('separates reconciliation, trace and video destinations', () => {
    const list = notices({ ...report, quality: { ...quality, diff: 3, failed: 1 } }, [
      { ...base, id: 7, name: '视频', completeCount: 15, completeRate: 0.15 },
    ]);
    expect(list.map((i) => i.destination ?? i.videoId)).toEqual(['quality', 'failed', 7]);
  });
  it('keeps zero and gaps distinct when aligning dates', () => {
    const s: SeriesResponse = {
      from: '2026-12-01',
      to: '2026-12-03',
      metric: 'watch_count',
      granularity: 'day',
      points: [
        { bucket: '2026-12-03', value: 9 },
        { bucket: '2026-12-01', value: 0 },
      ],
      previousPoints: [],
    };
    expect(align(dates(s), s)).toEqual([0, null, 9]);
  });
});
