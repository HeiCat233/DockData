import { calcKpis, metricValue, roundRate } from '../src/shared/metrics';

describe('metric formulas', () => {
  it('calculates rates from base counts', () => {
    const kpis = calcKpis({ watchCount: 1000, likeCount: 52, dislikeCount: 18, completeCount: 401 });
    expect(kpis.likeRate).toBe(0.052);
    expect(kpis.dislikeRate).toBe(0.018);
    expect(kpis.completeRate).toBe(0.401);
  });

  it('returns null for zero denominator instead of NaN', () => {
    const kpis = calcKpis({ watchCount: 0, likeCount: 0, dislikeCount: 0, completeCount: 0 });
    expect(kpis.likeRate).toBeNull();
    expect(kpis.dislikeRate).toBeNull();
    expect(kpis.completeRate).toBeNull();
    expect(roundRate(1, 0)).toBeNull();
  });

  it('maps metric keys consistently', () => {
    const kpis = calcKpis({ watchCount: 200, likeCount: 10, dislikeCount: 5, completeCount: 80 });
    expect(metricValue(kpis, 'watch_count')).toBe(200);
    expect(metricValue(kpis, 'watch_like_count')).toBe(10);
    expect(metricValue(kpis, 'watch_dislike_count')).toBe(5);
    expect(metricValue(kpis, 'watch_complete_count')).toBe(80);
    expect(metricValue(kpis, 'watch_like_rate')).toBe(0.05);
    expect(metricValue(kpis, 'watch_dislike_rate')).toBe(0.025);
    expect(metricValue(kpis, 'watch_complete_rate')).toBe(0.4);
  });
});
