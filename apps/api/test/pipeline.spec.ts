import { DatabaseService } from '../src/shared/database.service';
import { GovernanceService } from '../src/modules/governance/governance.module';
import { CatalogService } from '../src/modules/catalog/catalog.module';
import { PipelineService } from '../src/modules/pipeline/pipeline.service';
import { computeReconciliation } from '../src/shared/reconciliation';

describe('pipeline idempotency and replay', () => {
  let db: DatabaseService;
  let governance: GovernanceService;
  let pipeline: PipelineService;

  beforeAll(() => {
    process.env.DATABASE_PATH = ':memory:';
    process.env.SEED_ON_START = 'true';
    db = new DatabaseService();
    db.open();
    governance = new GovernanceService(db);
    const catalog = new CatalogService(db);
    pipeline = new PipelineService(db, governance, catalog);
  });

  afterAll(() => {
    db.onModuleDestroy();
  });

  it('accepts a new view exactly once and increments the daily aggregate', () => {
    const before = db.get<{ total: number }>(
      'SELECT COALESCE(SUM(watch_count), 0) AS total FROM daily_aggregates WHERE rule_version = 1',
    )!.total;
    const trace = pipeline.processEvent({
      eventId: 'test-view-1',
      userId: 'test-user-1',
      videoId: 1,
      type: 'view',
      watchMs: 800 * 1000,
    });
    expect(trace.status).toBe('accepted');
    const after = db.get<{ total: number }>(
      'SELECT COALESCE(SUM(watch_count), 0) AS total FROM daily_aggregates WHERE rule_version = 1',
    )!.total;
    expect(after).toBe(before + 1);

    const duplicate = pipeline.processEvent({
      eventId: 'test-view-1',
      userId: 'test-user-1',
      videoId: 1,
      type: 'view',
      watchMs: 800 * 1000,
    });
    expect(duplicate.status).toBe('duplicate');
    expect(
      db.get<{ count: number }>("SELECT COUNT(*) AS count FROM events WHERE event_id = 'test-view-1'")!.count,
    ).toBe(1);
  });

  it('fails a simulated downstream write and replay counts it exactly once', () => {
    const before = db.get<{ count: number }>(
      "SELECT COUNT(*) AS count FROM events WHERE event_id = 'test-fail-1'",
    )!.count;
    const failed = pipeline.processEvent(
      { eventId: 'test-fail-1', userId: 'test-user-2', videoId: 2, type: 'view', watchMs: 800 * 1000 },
      { simulateFailure: true },
    );
    expect(failed.status).toBe('failed');
    expect(
      db.get<{ count: number }>("SELECT COUNT(*) AS count FROM events WHERE event_id = 'test-fail-1'")!.count,
    ).toBe(before);

    const replayed = pipeline.replay(failed.traceId);
    expect(replayed.status).toBe('accepted');
    expect(replayed.attempt).toBe(2);
    expect(
      db.get<{ count: number }>("SELECT COUNT(*) AS count FROM events WHERE event_id = 'test-fail-1'")!.count,
    ).toBe(1);

    const again = pipeline.replay(failed.traceId);
    expect(again.status).toBe('accepted');
    expect(
      db.get<{ count: number }>("SELECT COUNT(*) AS count FROM events WHERE event_id = 'test-fail-1'")!.count,
    ).toBe(1);
  });

  it('seeded event side and aggregate side reconcile with zero diff', () => {
    const summary = computeReconciliation(db.db, 1);
    expect(summary.diff).toBe(0);
    expect(summary.metrics.every((item) => item.diff === 0)).toBe(true);
  });

  it('previews threshold impact without changing the active rule', () => {
    const active = governance.activeRule();
    const impact = governance.impact(active.id, { ...active.config, completionThresholdPct: 80 });
    expect(impact.affectedViews).toBeGreaterThan(0);
    expect(impact.afterCompleteCount).toBeGreaterThan(impact.beforeCompleteCount);
  });
});
