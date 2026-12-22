import { Controller, Get, Injectable, Module, Post, Query } from '@nestjs/common';
import type { DiagnosisResponse, QualitySummary, ReportOverview } from '@dock/contracts';
import { AnalyticsService } from '../analytics/analytics.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { ReconciliationModule, ReconciliationService } from '../reconciliation/reconciliation.module';
import { GovernanceService, GovernanceModule } from '../governance/governance.module';
import { CatalogModule } from '../catalog/catalog.module';

@Injectable()
export class ReportingService {
  constructor(
    private readonly analytics: AnalyticsService,
    private readonly reconciliation: ReconciliationService,
    private readonly governance: GovernanceService,
  ) {}

  private quality(): QualitySummary {
    const summary = this.reconciliation.summary();
    return {
      status: summary.status,
      attempts: summary.attempts,
      accepted: summary.accepted,
      rejected: summary.rejected,
      duplicate: summary.duplicate,
      failed: summary.failed,
      aggregateTotal: summary.aggregateTotal,
      diff: summary.diff,
      lastRunAt: summary.lastRunAt,
    };
  }

  overview(query: Record<string, string | undefined>): ReportOverview {
    return { ...this.analytics.getOverviewCore(query), quality: this.quality() };
  }

  diagnosis(query: Record<string, string | undefined>): DiagnosisResponse {
    const overview = this.overview(query);
    const steps: DiagnosisResponse['steps'] = [];
    const q = overview.quality;

    if (q.diff === 0 && q.failed === 0) {
      steps.push({ name: '数据完整性', status: 'ok', detail: `有效事件 ${q.accepted} 条，聚合总数 ${q.aggregateTotal}，差异 0；无失败链路。` });
    } else {
      steps.push({
        name: '数据完整性',
        status: q.diff > 0 ? 'failed' : 'warning',
        detail: `差异 ${q.diff}，失败链路 ${q.failed} 条；请到链路页处理。`,
      });
    }

    const currentWatch = overview.kpis.watchCount;
    const previousWatch = overview.previousKpis?.watchCount;
    if (previousWatch === null || previousWatch === undefined || previousWatch === 0) {
      steps.push({ name: '趋势对比', status: 'warning', detail: '上期没有可比观看数，无法计算环比。' });
    } else {
      const change = Math.round(((currentWatch - previousWatch) / previousWatch) * 1000) / 10;
      steps.push({
        name: '趋势对比',
        status: change < -10 ? 'warning' : 'ok',
        detail: `观看数 ${currentWatch}，上期 ${previousWatch}，环比 ${change >= 0 ? '+' : ''}${change}%。`,
      });
    }

    const top = overview.composition[0];
    steps.push({
      name: '维度贡献',
      status: 'ok',
      detail: top
        ? `观看数最高的一级分类是「${top.categoryName}」，占 ${(top.share * 100).toFixed(1)}%（${top.watchCount} 次观看）。`
        : '当前筛选下没有可分析的一级分类数据。',
    });

    steps.push({
      name: '口径版本',
      status: 'ok',
      detail: `当前使用规则 v${overview.rule.version}，完播阈值 ${overview.rule.config.completionThresholdPct}%，观看去重 ${overview.rule.config.viewDedupeMinutes} 分钟。`,
    });

    const lowest = [...overview.topVideos]
      .filter((item) => item.completeRate !== null)
      .sort((a, b) => (a.completeRate ?? 0) - (b.completeRate ?? 0))[0];
    const recommendations: string[] = [];
    if (q.diff > 0) recommendations.push('先到“链路/对账”页运行对账，并重放差异事件。');
    if (q.failed > 0) recommendations.push('存在失败链路，到“链路实验”页对 failed 记录点击重放。');
    if (lowest) recommendations.push(`关注《${lowest.title}》的完播率 ${((lowest.completeRate ?? 0) * 100).toFixed(1)}%，可尝试缩短前 3 秒或调整标题。`);
    if (!recommendations.length) recommendations.push('数据完整，可继续按分类下钻查看趋势。');

    const status = steps.some((step) => step.status === 'failed')
      ? 'failed'
      : steps.some((step) => step.status === 'warning')
        ? 'warning'
        : 'ok';
    return {
      status,
      summary: `近 ${overview.range.days} 天观看数 ${overview.kpis.watchCount}，完播率 ${overview.kpis.completeRate === null ? '—' : (overview.kpis.completeRate * 100).toFixed(1) + '%'}；规则 v${overview.rule.version}。`,
      steps,
      recommendations,
    };
  }
}

@Controller('report')
export class ReportingController {
  constructor(private readonly reporting: ReportingService) {}

  @Get('overview')
  overview(@Query() query: Record<string, string>): ReportOverview {
    return this.reporting.overview(query);
  }

  @Post('diagnosis')
  diagnosis(@Query() query: Record<string, string>): DiagnosisResponse {
    return this.reporting.diagnosis(query);
  }
}

@Module({
  imports: [AnalyticsModule, ReconciliationModule, GovernanceModule, CatalogModule],
  controllers: [ReportingController],
  providers: [ReportingService],
  exports: [ReportingService],
})
export class ReportingModule {}
