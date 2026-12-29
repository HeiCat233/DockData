import { BadRequestException, Controller, Get, Injectable, Module, Query } from '@nestjs/common';
import type {
  BreakdownResponse,
  BreakdownRow,
  CompositionItem,
  Granularity,
  KpiValues,
  MetricKey,
  ReportOverview,
  SeriesResponse,
  TopVideoItem,
  TrendPoint,
} from '@dock/contracts';
import { METRIC_KEYS } from '@dock/contracts';
import { DatabaseService } from '../../shared/database.service';
import { GovernanceService, GovernanceModule } from '../governance/governance.module';
import { calcKpis, emptyCounts, metricValue, RawCounts, roundRate } from '../../shared/metrics';
import {
  addDays,
  bucketOf,
  dateInShanghai,
  formatRangeLabel,
  normalizeGranularity,
  parseRangeDays,
  rangeFromEnd,
} from '../../shared/time';

interface AggregateRow {
  date: string;
  video_id: number;
  watch_count: number;
  watch_like_count: number;
  watch_dislike_count: number;
  watch_complete_count: number;
  title: string;
  category_id: number;
  parent_category_id: number;
  duration_sec: number;
}

interface CategoryRow {
  id: number;
  parent_id: number | null;
  name: string;
}

const METRIC_SET = new Set<string>(METRIC_KEYS);

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly governance: GovernanceService,
  ) {}

  private anchor(ruleVersionId: number): string {
    const row = this.db.get<{ maxDate: string | null }>(
      'SELECT MAX(date) AS maxDate FROM daily_aggregates WHERE rule_version = ?',
      [ruleVersionId],
    );
    return row?.maxDate || dateInShanghai(new Date());
  }

  private categoryFilter(categoryId?: string): { sql: string; params: unknown[] } {
    const id = categoryId ? Number(categoryId) : NaN;
    if (!Number.isFinite(id)) return { sql: '', params: [] };
    const category = this.db.get<CategoryRow>('SELECT id, parent_id, name FROM categories WHERE id = ?', [id]);
    if (!category) return { sql: '', params: [] };
    if (category.parent_id == null) {
      return { sql: ' AND v.parent_category_id = ?', params: [id] };
    }
    return { sql: ' AND v.category_id = ?', params: [id] };
  }

  private rows(
    ruleVersionId: number,
    from: string,
    to: string,
    options: { categoryId?: string; videoId?: string } = {},
  ): AggregateRow[] {
    const filter = this.categoryFilter(options.categoryId);
    const params: unknown[] = [ruleVersionId, from, to];
    let sql = `SELECT a.date, a.video_id, a.watch_count, a.watch_like_count, a.watch_dislike_count, a.watch_complete_count,
      v.title, v.category_id, v.parent_category_id, v.duration_sec
      FROM daily_aggregates a JOIN videos v ON v.id = a.video_id
      WHERE a.rule_version = ? AND a.date BETWEEN ? AND ?${filter.sql}`;
    params.push(...filter.params);
    if (options.videoId) {
      sql += ' AND a.video_id = ?';
      params.push(Number(options.videoId));
    }
    sql += ' ORDER BY a.date ASC, a.video_id ASC';
    return this.db.query<AggregateRow>(sql, params);
  }

  private sum(rows: AggregateRow[]): RawCounts {
    const counts = emptyCounts();
    for (const row of rows) {
      counts.watchCount += Number(row.watch_count);
      counts.likeCount += Number(row.watch_like_count);
      counts.dislikeCount += Number(row.watch_dislike_count);
      counts.completeCount += Number(row.watch_complete_count);
    }
    return counts;
  }

  private kpi(rows: AggregateRow[]): KpiValues {
    return calcKpis(this.sum(rows));
  }

  private group(rows: AggregateRow[], key: (row: AggregateRow) => string): Map<string, AggregateRow[]> {
    const map = new Map<string, AggregateRow[]>();
    for (const row of rows) {
      const k = key(row);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(row);
    }
    return map;
  }

  private trend(rows: AggregateRow[], granularity: Granularity): TrendPoint[] {
    const grouped = this.group(rows, (row) => bucketOf(row.date, granularity));
    return [...grouped.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([bucket, bucketRows]) => ({ bucket, ...this.kpi(bucketRows) }));
  }

  private composition(rows: AggregateRow[]): CompositionItem[] {
    const categories = new Map(
      this.db.query<CategoryRow>('SELECT id, parent_id, name FROM categories WHERE level = 1').map((c) => [c.id, c.name]),
    );
    const grouped = this.group(rows, (row) => String(row.parent_category_id));
    const total = rows.reduce((sum, row) => sum + Number(row.watch_count), 0);
    return [...grouped.entries()]
      .map(([id, bucketRows]) => {
        const watchCount = bucketRows.reduce((sum, row) => sum + Number(row.watch_count), 0);
        return {
          categoryId: Number(id),
          categoryName: categories.get(Number(id)) || '未分类',
          watchCount,
          share: total ? watchCount / total : 0,
        };
      })
      .sort((a, b) => b.watchCount - a.watchCount);
  }

  private topVideos(rows: AggregateRow[]): TopVideoItem[] {
    const categories = new Map(
      this.db.query<CategoryRow>('SELECT id, name FROM categories WHERE level = 1').map((c) => [c.id, c.name]),
    );
    const grouped = this.group(rows, (row) => String(row.video_id));
    return [...grouped.entries()]
      .map(([id, bucketRows]) => {
        const kpi = this.kpi(bucketRows);
        const first = bucketRows[0];
        return {
          videoId: Number(id),
          title: first.title,
          categoryName: categories.get(first.parent_category_id) || '未分类',
          watchCount: kpi.watchCount,
          likeCount: kpi.likeCount,
          dislikeCount: kpi.dislikeCount,
          completeCount: kpi.completeCount,
          likeRate: kpi.likeRate,
          dislikeRate: kpi.dislikeRate,
          completeRate: kpi.completeRate,
        };
      })
      .sort((a, b) => b.watchCount - a.watchCount)
      .slice(0, 5);
  }

  getOverviewCore(query: Record<string, string | undefined>): Omit<ReportOverview, 'quality'> {
    const active = this.governance.activeRule();
    const rangeDays = parseRangeDays(query.range);
    const granularity = normalizeGranularity(query.granularity);
    const anchor = this.anchor(active.id);
    const current = rangeFromEnd(anchor, rangeDays);
    const previous = rangeFromEnd(addDays(current.from, -1), rangeDays);
    const currentRows = this.rows(active.id, current.from, current.to, { categoryId: query.categoryId });
    const previousRows = this.rows(active.id, previous.from, previous.to, { categoryId: query.categoryId });
    const kpis = this.kpi(currentRows);
    const previousKpis = query.compare === '0' ? null : this.kpi(previousRows);

    return {
      range: {
        from: current.from,
        to: current.to,
        label: formatRangeLabel(rangeDays),
        days: rangeDays,
        granularity,
      },
      kpis,
      previousKpis,
      trend: this.trend(currentRows, granularity),
      composition: this.composition(currentRows),
      topVideos: this.topVideos(currentRows),
      rule: {
        versionId: active.id,
        version: active.version,
        config: active.config,
      },
      metricDefinitions: this.governance.metrics(),
    };
  }

  getSeries(query: Record<string, string | undefined>): SeriesResponse {
    const active = this.governance.activeRule();
    const metric = (METRIC_SET.has(query.metric || '') ? query.metric : 'watch_count') as MetricKey;
    const granularity = normalizeGranularity(query.granularity);
    const rangeDays = parseRangeDays(query.range);
    const anchor = this.anchor(active.id);
    const current = rangeFromEnd(anchor, rangeDays);
    const previous = rangeFromEnd(addDays(current.from, -1), rangeDays);
    const currentRows = this.rows(active.id, current.from, current.to, {
      categoryId: query.categoryId,
      videoId: query.videoId,
    });
    const previousRows = this.rows(active.id, previous.from, previous.to, {
      categoryId: query.categoryId,
      videoId: query.videoId,
    });
    const toPoints = (rows: AggregateRow[]) => {
      const grouped = this.group(rows, (row) => bucketOf(row.date, granularity));
      return [...grouped.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([bucket, bucketRows]) => ({
          bucket,
          value: metricValue(this.kpi(bucketRows), metric),
        }));
    };
    return {
      metric,
      granularity,
      from: current.from,
      to: current.to,
      points: toPoints(currentRows),
      previousPoints: query.compare === '0' ? [] : toPoints(previousRows),
    };
  }

  getBreakdown(query: Record<string, string | undefined>): BreakdownResponse {
    const active = this.governance.activeRule();
    const metric = (METRIC_SET.has(query.metric || '') ? query.metric : 'watch_count') as MetricKey;
    const dimension = query.dimension === 'video' ? 'video' : 'category';
    const rangeDays = parseRangeDays(query.range);
    const anchor = this.anchor(active.id);
    const current = rangeFromEnd(anchor, rangeDays);
    const day = query.day;
    if (day !== undefined && (
      !/^\d{4}-\d{2}-\d{2}$/.test(day) || day < current.from || day > current.to ||
      !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day
    )) throw new BadRequestException('日期必须在当前统计周期内');
    const rows = this.rows(active.id, day ?? current.from, day ?? current.to, { categoryId: query.categoryId });
    const categories = new Map(
      this.db.query<CategoryRow>('SELECT id, parent_id, name FROM categories').map((c) => [c.id, c.name]),
    );

    if (dimension === 'video') {
      const grouped = this.group(rows, (row) => String(row.video_id));
      return {
        dimension,
        metric,
        rows: [...grouped.entries()]
          .map(([id, bucketRows]) => {
            const first = bucketRows[0];
            return {
              id: Number(id),
              name: first.title,
              meta: categories.get(first.parent_category_id) || '未分类',
              ...this.kpi(bucketRows),
            };
          })
          .sort((a, b) => b.watchCount - a.watchCount),
      };
    }

    const grouped = this.group(rows, (row) => String(row.parent_category_id));
    return {
      dimension,
      metric,
      rows: [...grouped.entries()]
        .map(([id, bucketRows]) => ({
          id: Number(id),
          name: categories.get(Number(id)) || '未分类',
          meta: `${bucketRows.length} 个视频日聚合`,
          ...this.kpi(bucketRows),
        }))
        .sort((a, b) => b.watchCount - a.watchCount),
    } as BreakdownResponse;
  }
}

@Controller('analysis')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('series')
  series(@Query() query: Record<string, string>): SeriesResponse {
    return this.analytics.getSeries(query);
  }

  @Get('breakdown')
  breakdown(@Query() query: Record<string, string>): BreakdownResponse {
    return this.analytics.getBreakdown(query);
  }
}

@Module({
  imports: [GovernanceModule],
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
