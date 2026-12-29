import {
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import type { MetricDefinition, RuleConfig, RuleImpact, RuleListResponse, RuleVersion } from '@dock/contracts';
import { DEFAULT_RULE_CONFIG } from '@dock/contracts';
import { DatabaseService } from '../../shared/database.service';
import { ApiError } from '../../shared/errors';
import { rebuildAggregates } from '../../shared/aggregates';
import { Roles } from '../../shared/roles.decorator';

interface RuleRow {
  id: number;
  version: number;
  status: 'draft' | 'published';
  config_json: string;
  created_at: string;
  published_at: string | null;
}

function parseRule(row: RuleRow): RuleVersion {
  return {
    id: row.id,
    version: row.version,
    status: row.status,
    config: JSON.parse(row.config_json) as RuleConfig,
    createdAt: row.created_at,
    publishedAt: row.published_at,
  };
}

@Injectable()
export class GovernanceService {
  constructor(private readonly db: DatabaseService) {}

  activeRule(): RuleVersion {
    const row = this.db.get<RuleRow>(
      `SELECT id, version, status, config_json, created_at, published_at
       FROM rule_versions WHERE status = 'published' ORDER BY version DESC LIMIT 1`,
    );
    if (!row) throw new Error('没有已发布的规则版本');
    return parseRule(row);
  }

  ruleById(id: number): RuleVersion {
    const row = this.db.get<RuleRow>(
      'SELECT id, version, status, config_json, created_at, published_at FROM rule_versions WHERE id = ?',
      [id],
    );
    if (!row) throw new NotFoundException('规则版本不存在');
    return parseRule(row);
  }

  versions(): RuleVersion[] {
    return this.db
      .query<RuleRow>(
        'SELECT id, version, status, config_json, created_at, published_at FROM rule_versions ORDER BY version DESC',
      )
      .map(parseRule);
  }

  metrics(): MetricDefinition[] {
    const rows = this.db.query<{
      key: string;
      name: string;
      description: string;
      kind: 'base' | 'derived';
      formula_key: string;
      unit: 'count' | 'ratio';
      visible: number;
      sort: number;
    }>('SELECT key, name, description, kind, formula_key, unit, visible, sort FROM metric_definitions ORDER BY sort');
    return rows.map((row) => ({
      key: row.key as MetricDefinition['key'],
      name: row.name,
      description: row.description,
      kind: row.kind,
      formulaKey: row.formula_key,
      unit: row.unit,
      visible: Boolean(row.visible),
      sort: row.sort,
    }));
  }

  list(): RuleListResponse {
    return { active: this.activeRule(), versions: this.versions(), metrics: this.metrics() };
  }

  validateConfig(config: RuleConfig): RuleConfig {
    const numeric = [
      'completionThresholdPct',
      'viewDedupeMinutes',
      'likeDedupeHours',
      'maxViewsPerUserPerDay',
      'minWatchMs',
    ] as const;
    for (const key of numeric) {
      if (typeof config?.[key] !== 'number' || !Number.isFinite(config[key])) {
        throw new ApiError('INVALID_RULE_CONFIG', `规则字段 ${key} 必须是数字`, 400);
      }
    }
    if (config.completionThresholdPct < 50 || config.completionThresholdPct > 100) {
      throw new ApiError('INVALID_RULE_CONFIG', '完播阈值需在 50–100 之间', 400);
    }
    if (config.viewDedupeMinutes < 1 || config.viewDedupeMinutes > 1440) {
      throw new ApiError('INVALID_RULE_CONFIG', '观看去重窗口需在 1–1440 分钟之间', 400);
    }
    if (config.likeDedupeHours < 1 || config.likeDedupeHours > 168) {
      throw new ApiError('INVALID_RULE_CONFIG', '点赞/点踩去重窗口需在 1–168 小时之间', 400);
    }
    if (config.maxViewsPerUserPerDay < 1 || config.maxViewsPerUserPerDay > 1000) {
      throw new ApiError('INVALID_RULE_CONFIG', '单用户每日观看上限需在 1–1000 之间', 400);
    }
    if (config.minWatchMs < 0 || config.minWatchMs > 600000) {
      throw new ApiError('INVALID_RULE_CONFIG', '最小有效观看时长需在 0–600000 毫秒之间', 400);
    }
    return { ...DEFAULT_RULE_CONFIG, ...config };
  }

  draft(config: RuleConfig): RuleVersion {
    const safe = this.validateConfig(config);
    const latest = this.db.get<{ maxVersion: number | null }>(
      'SELECT MAX(version) AS maxVersion FROM rule_versions',
    );
    const version = (latest?.maxVersion ?? 0) + 1;
    const now = new Date().toISOString();
    const result = this.db.db
      .prepare(
        `INSERT INTO rule_versions (version, status, config_json, created_at, published_at)
         VALUES (?, 'draft', ?, ?, NULL)`,
      )
      .run(version, JSON.stringify(safe), now);
    const id = Number(result.lastInsertRowid);
    return this.ruleById(id);
  }

  impact(id: number, config: RuleConfig): RuleImpact {
    const before = this.ruleById(id).config;
    const after = this.validateConfig(config);
    const views = this.db.query<{ watch_ms: number; duration_sec: number }>(
      `SELECT e.watch_ms, v.duration_sec FROM events e JOIN videos v ON v.id = e.video_id WHERE e.type = 'view'`,
    );
    let beforeCount = 0;
    let afterCount = 0;
    let affected = 0;
    for (const view of views) {
      const was = view.watch_ms >= view.duration_sec * 1000 * (before.completionThresholdPct / 100);
      const will = view.watch_ms >= view.duration_sec * 1000 * (after.completionThresholdPct / 100);
      if (was) beforeCount += 1;
      if (will) afterCount += 1;
      if (was !== will) affected += 1;
    }
    return {
      thresholdBefore: before.completionThresholdPct,
      thresholdAfter: after.completionThresholdPct,
      beforeCompleteCount: beforeCount,
      afterCompleteCount: afterCount,
      affectedViews: affected,
    };
  }

  publish(id: number): { active: RuleVersion; recalculated: { events: number; aggregates: number } } {
    const version = this.ruleById(id);
    if (version.status === 'published') {
      const recalculated = rebuildAggregates(this.db.db, id);
      return { active: this.activeRule(), recalculated };
    }
    const now = new Date().toISOString();
    this.db.transaction(() => {
      this.db.run("UPDATE rule_versions SET status = 'draft' WHERE status = 'published'");
      this.db.run("UPDATE rule_versions SET status = 'published', published_at = ? WHERE id = ?", [now, id]);
    });
    const recalculated = rebuildAggregates(this.db.db, id);
    return { active: this.activeRule(), recalculated };
  }

  recalculate(id?: number): { ruleVersionId: number; events: number; aggregates: number } {
    const target = id ? this.ruleById(id) : this.activeRule();
    return { ruleVersionId: target.id, ...rebuildAggregates(this.db.db, target.id) };
  }
}

@Controller('rules')
export class GovernanceController {
  constructor(private readonly governance: GovernanceService) {}

  @Get()
  list(): RuleListResponse {
    return this.governance.list();
  }

  @Get(':id')
  get(@Param('id') id: string): RuleVersion {
    return this.governance.ruleById(Number(id));
  }

  @Get(':id/versions')
  versions(@Param('id') _id: string): RuleVersion[] {
    return this.governance.versions();
  }

  @Post('draft')
  @Roles('analyst')
  draft(@Body() body: RuleConfig): RuleVersion {
    return this.governance.draft(body);
  }

  @Post(':id/impact')
  @Roles('analyst')
  impact(@Param('id') id: string, @Body() body: RuleConfig): RuleImpact {
    return this.governance.impact(Number(id), body);
  }

  @Post(':id/publish')
  @Roles('analyst')
  publish(@Param('id') id: string) {
    return this.governance.publish(Number(id));
  }
}

@Module({
  controllers: [GovernanceController],
  providers: [GovernanceService],
  exports: [GovernanceService],
})
export class GovernanceModule {}
