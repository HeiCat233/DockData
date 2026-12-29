import { DatabaseService } from '../src/shared/database.service';
import { GovernanceService } from '../src/modules/governance/governance.module';
import { AnalyticsService } from '../src/modules/analytics/analytics.module';

describe('drill down to one day', () => {
  const db = new DatabaseService();
  let service: AnalyticsService;
  beforeAll(() => {
    process.env.DATABASE_PATH = ':memory:';
    process.env.SEED_ON_START = 'true';
    db.open();
    service = new AnalyticsService(db, new GovernanceService(db));
  });
  afterAll(() => db.onModuleDestroy());
  it('matches the video counts used by the trend', () => {
    const series = service.getSeries({ metric: 'watch_count', range: '7d' });
    for (const { bucket, value } of series.points) {
      const { rows } = service.getBreakdown({ dimension: 'video', day: bucket, range: '7d' });
      expect(rows.reduce((sum, r) => sum + r.watchCount, 0)).toBe(value);
    }
  });
  it('rejects invalid or out-of-window dates', () => {
    for (const day of ['bad', '2000-01-01', '2026-02-31']) {
      expect(() => service.getBreakdown({ day })).toThrow('日期');
    }
  });
});
