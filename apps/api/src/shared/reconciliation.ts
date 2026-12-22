import type {
  MetricKey,
  ReconciliationMetricDiff,
  ReconciliationSummary,
  RuleConfig,
} from '@dock/contracts';
import type { DatabaseSync } from 'node:sqlite';

export function computeReconciliation(
  db: DatabaseSync,
  ruleVersionId: number,
): ReconciliationSummary {
  const rule = db
    .prepare('SELECT config_json FROM rule_versions WHERE id = ?')
    .get(ruleVersionId) as { config_json: string } | undefined;
  if (!rule) throw new Error(`rule version ${ruleVersionId} not found`);
  const config = JSON.parse(rule.config_json) as RuleConfig;

  const traceRows = db
    .prepare('SELECT status, COUNT(*) AS count FROM pipeline_traces GROUP BY status')
    .all() as Array<{ status: string; count: number }>;
  const traceCounts: Record<string, number> = {};
  for (const row of traceRows) traceCounts[row.status] = Number(row.count);

  const accepted = Number(
    (db.prepare('SELECT COUNT(*) AS count FROM events').get() as { count: number }).count,
  );

  const eventCounts = db
    .prepare('SELECT type, COUNT(*) AS count FROM events GROUP BY type')
    .all() as Array<{ type: string; count: number }>;
  const byType: Record<string, number> = {};
  for (const row of eventCounts) byType[row.type] = Number(row.count);

  const completeEventCount = Number(
    (
      db
        .prepare(
          `SELECT COUNT(*) AS count FROM events e JOIN videos v ON v.id = e.video_id
           WHERE e.type = 'view' AND e.watch_ms >= v.duration_sec * 1000 * ? / 100`,
        )
        .get(config.completionThresholdPct) as { count: number }
    ).count,
  );

  const aggregateRow = db
    .prepare(
      `SELECT
        COALESCE(SUM(watch_count), 0) AS watch_count,
        COALESCE(SUM(watch_like_count), 0) AS watch_like_count,
        COALESCE(SUM(watch_dislike_count), 0) AS watch_dislike_count,
        COALESCE(SUM(watch_complete_count), 0) AS watch_complete_count
       FROM daily_aggregates WHERE rule_version = ?`,
    )
    .get(ruleVersionId) as {
    watch_count: number;
    watch_like_count: number;
    watch_dislike_count: number;
    watch_complete_count: number;
  };

  const metrics: ReconciliationMetricDiff[] = [
    {
      key: 'watch_count' as MetricKey,
      eventTotal: byType.view ?? 0,
      aggregateTotal: Number(aggregateRow.watch_count),
      diff: 0,
    },
    {
      key: 'watch_like_count' as MetricKey,
      eventTotal: byType.like ?? 0,
      aggregateTotal: Number(aggregateRow.watch_like_count),
      diff: 0,
    },
    {
      key: 'watch_dislike_count' as MetricKey,
      eventTotal: byType.dislike ?? 0,
      aggregateTotal: Number(aggregateRow.watch_dislike_count),
      diff: 0,
    },
    {
      key: 'watch_complete_count' as MetricKey,
      eventTotal: completeEventCount,
      aggregateTotal: Number(aggregateRow.watch_complete_count),
      diff: 0,
    },
  ].map((item) => ({ ...item, diff: Math.abs(item.eventTotal - item.aggregateTotal) }));

  const diff = metrics.reduce((sum, item) => sum + item.diff, 0);
  const failed = traceCounts.failed ?? 0;
  const status = diff > 0 ? 'fail' : failed > 0 ? 'warning' : 'pass';

  return {
    status,
    attempts: Object.values(traceCounts).reduce((sum, count) => sum + count, 0),
    accepted,
    rejected: traceCounts.rejected ?? 0,
    duplicate: traceCounts.duplicate ?? 0,
    failed,
    aggregateTotal: Number(aggregateRow.watch_count),
    diff,
    metrics,
    lastRunAt: null,
  };
}
