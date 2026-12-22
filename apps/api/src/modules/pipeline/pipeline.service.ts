import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  PipelineEventInput,
  Scenario,
  Trace,
  TraceStep,
  TraceStatus,
  RuleConfig,
} from '@dock/contracts';
import { DatabaseService } from '../../shared/database.service';
import { GovernanceService } from '../governance/governance.module';
import { CatalogService } from '../catalog/catalog.module';
import { dateInShanghai, nowIso } from '../../shared/time';
import { isComplete } from '../../shared/aggregates';

interface TraceRow {
  trace_id: string;
  event_id: string;
  status: TraceStatus;
  steps_json: string;
  error: string | null;
  attempt: number;
  payload_json: string | null;
  created_at: string;
  updated_at: string;
}

interface EventRow {
  event_id: string;
  user_id: string;
  video_id: number;
  type: 'view' | 'like' | 'dislike';
  watch_ms: number;
  occurred_at: string;
  occurred_date: string;
  received_at: string;
  rule_version: number;
}

interface VideoRow {
  id: number;
  title: string;
  category_id: number;
  parent_category_id: number;
  duration_sec: number;
}

function traceFromRow(row: TraceRow): Trace {
  return {
    traceId: row.trace_id,
    eventId: row.event_id,
    status: row.status,
    steps: JSON.parse(row.steps_json) as TraceStep[],
    error: row.error,
    attempt: row.attempt,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    payload: row.payload_json ? (JSON.parse(row.payload_json) as Record<string, unknown>) : null,
  };
}

@Injectable()
export class PipelineService {
  constructor(
    private readonly db: DatabaseService,
    private readonly governance: GovernanceService,
    private readonly catalog: CatalogService,
  ) {}

  private activeRule(): { id: number; config: RuleConfig } {
    const active = this.governance.activeRule();
    return { id: active.id, config: active.config };
  }

  processEvent(
    input: PipelineEventInput,
    options: { simulateFailure?: boolean; traceId?: string; insertTrace?: boolean; occurredAtOverride?: string } = {},
  ): Trace {
    const traceId = options.traceId ?? `tr-${randomUUID()}`;
    const now = nowIso();
    const payload: Record<string, unknown> = { ...input };
    const eventId = input.eventId?.trim() || `evt-${randomUUID()}`;
    payload.eventId = eventId;
    const steps: TraceStep[] = [];
    const push = (name: string, status: TraceStep['status'], detail: string, durationMs = 0) =>
      steps.push({ name, status, detail, durationMs });

    const failTrace = (status: TraceStatus, error: string | null): Trace => {
      const trace: Trace = {
        traceId,
        eventId,
        status,
        steps,
        error,
        attempt: 1,
        createdAt: now,
        updatedAt: now,
        payload,
      };
      if (options.insertTrace !== false) {
        this.insertTrace(trace);
      }
      return trace;
    };

    const video = this.db.get<VideoRow>(
      'SELECT id, title, category_id, parent_category_id, duration_sec FROM videos WHERE id = ?',
      [Number(input.videoId)],
    );
    const type = input.type;
    const validType = type === 'view' || type === 'like' || type === 'dislike';
    const watchMs = Number(input.watchMs ?? 0);
    let occurredAt = now;
    let occurredDate = dateInShanghai(new Date());
    if (input.occurredAt) {
      const parsed = new Date(input.occurredAt);
      if (Number.isNaN(parsed.getTime())) {
        push('校验', 'rejected', 'occurredAt 不是合法时间');
        push('幂等', 'skipped', '校验未通过');
        push('去重/防刷', 'skipped', '校验未通过');
        push('写入事件', 'skipped', '未写入');
        push('更新聚合', 'skipped', '未更新');
        return failTrace('rejected', 'occurredAt 不是合法时间');
      }
      occurredAt = parsed.toISOString();
      occurredDate = dateInShanghai(parsed);
    }
    if (!input.userId?.trim() || !video || !validType || !Number.isFinite(watchMs)) {
      const detail = !video ? `视频 ${input.videoId} 不存在` : !validType ? '事件类型不合法' : '缺少 userId 或 watchMs 不合法';
      push('校验', 'rejected', detail);
      push('幂等', 'skipped', '校验未通过');
      push('去重/防刷', 'skipped', '校验未通过');
      push('写入事件', 'skipped', '未写入');
      push('更新聚合', 'skipped', '未更新');
      return failTrace('rejected', detail);
    }
    if (new Date(occurredAt).getTime() > Date.now() + 5 * 60 * 1000) {
      push('校验', 'rejected', 'occurredAt 不能超过当前时间 5 分钟');
      push('幂等', 'skipped', '校验未通过');
      push('去重/防刷', 'skipped', '校验未通过');
      push('写入事件', 'skipped', '未写入');
      push('更新聚合', 'skipped', '未更新');
      return failTrace('rejected', 'occurredAt 不能超过当前时间 5 分钟');
    }
    push('校验', 'ok', '字段与视频校验通过');

    const existing = this.db.get<{ event_id: string }>('SELECT event_id FROM events WHERE event_id = ?', [eventId]);
    if (existing) {
      push('幂等', 'skipped', 'eventId 已存在，跳过重复写入');
      push('去重/防刷', 'skipped', '幂等命中，不再执行');
      push('写入事件', 'skipped', '未写入');
      push('更新聚合', 'skipped', '未重复计数');
      return failTrace('duplicate', null);
    }
    push('幂等', 'ok', 'eventId 未处理过');

    const rule = this.activeRule();
    const config = rule.config;
    if (type === 'view') {
      const start = new Date(new Date(occurredAt).getTime() - config.viewDedupeMinutes * 60000).toISOString();
      const end = new Date(new Date(occurredAt).getTime() + config.viewDedupeMinutes * 60000).toISOString();
      const dup = this.db.get<{ ok: number }>(
        `SELECT 1 AS ok FROM events WHERE user_id = ? AND video_id = ? AND type = 'view'
         AND occurred_at BETWEEN ? AND ? LIMIT 1`,
        [input.userId, video.id, start, end],
      );
      if (dup) {
        push('去重/防刷', 'skipped', `命中观看去重窗口（${config.viewDedupeMinutes} 分钟）`);
        push('写入事件', 'skipped', '未写入');
        push('更新聚合', 'skipped', '未重复计数');
        return failTrace('duplicate', null);
      }
      const dailyCount = this.db.get<{ count: number }>(
        `SELECT COUNT(*) AS count FROM events WHERE user_id = ? AND occurred_date = ? AND type = 'view'`,
        [input.userId, occurredDate],
      )!.count;
      if (Number(dailyCount) >= config.maxViewsPerUserPerDay) {
        push('去重/防刷', 'rejected', `超过单用户每日观看上限 ${config.maxViewsPerUserPerDay}`);
        push('写入事件', 'skipped', '未写入');
        push('更新聚合', 'skipped', '未更新');
        return failTrace('rejected', '超过单用户每日观看上限');
      }
      if (watchMs < config.minWatchMs) {
        push('去重/防刷', 'rejected', `观看时长 ${watchMs}ms 小于最小有效时长 ${config.minWatchMs}ms`);
        push('写入事件', 'skipped', '未写入');
        push('更新聚合', 'skipped', '未更新');
        return failTrace('rejected', '观看时长达不到最小有效时长');
      }
    } else {
      const start = new Date(new Date(occurredAt).getTime() - config.likeDedupeHours * 3600000).toISOString();
      const end = new Date(new Date(occurredAt).getTime() + config.likeDedupeHours * 3600000).toISOString();
      const dup = this.db.get<{ ok: number }>(
        `SELECT 1 AS ok FROM events WHERE user_id = ? AND video_id = ? AND type = ? AND occurred_at BETWEEN ? AND ? LIMIT 1`,
        [input.userId, video.id, type, start, end],
      );
      if (dup) {
        push('去重/防刷', 'skipped', `命中${type === 'like' ? '点赞' : '点踩'}去重窗口（${config.likeDedupeHours} 小时）`);
        push('写入事件', 'skipped', '未写入');
        push('更新聚合', 'skipped', '未重复计数');
        return failTrace('duplicate', null);
      }
    }
    push('去重/防刷', 'ok', '通过规则检查');

    if (options.simulateFailure) {
      push('写入事件', 'failed', '模拟下游写入失败（事件未入账）');
      push('更新聚合', 'skipped', '写入失败，未更新聚合');
      return failTrace('failed', '模拟下游写入失败，可点击重放');
    }

    const event: EventRow = {
      event_id: eventId,
      user_id: input.userId,
      video_id: video.id,
      type,
      watch_ms: watchMs,
      occurred_at: occurredAt,
      occurred_date: occurredDate,
      received_at: now,
      rule_version: rule.id,
    };

    try {
      this.db.transaction(() => {
        this.db.run(
          `INSERT INTO events
           (event_id, user_id, video_id, type, watch_ms, occurred_at, occurred_date, received_at, rule_version)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [event.event_id, event.user_id, event.video_id, event.type, event.watch_ms, event.occurred_at, event.occurred_date, event.received_at, event.rule_version],
        );
        this.applyAggregate(event, video, rule.id, config);
      });
      push('写入事件', 'ok', `写入 events：${eventId}`);
      push('更新聚合', 'ok', `更新 ${occurredDate} 的日聚合（规则 ${rule.id}）`);
    } catch (error) {
      push('写入事件', 'failed', `写入失败：${(error as Error).message}`);
      push('更新聚合', 'skipped', '未更新');
      return failTrace('failed', (error as Error).message);
    }

    const trace: Trace = {
      traceId,
      eventId,
      status: 'accepted',
      steps,
      error: null,
      attempt: 1,
      createdAt: now,
      updatedAt: now,
      payload,
    };
    if (options.insertTrace !== false) this.insertTrace(trace);
    return trace;
  }

  private applyAggregate(event: EventRow, video: VideoRow, ruleVersionId: number, config: RuleConfig): void {
    this.db.run(
      `INSERT INTO daily_aggregates (date, video_id, rule_version) VALUES (?, ?, ?)
       ON CONFLICT(date, video_id, rule_version) DO NOTHING`,
      [event.occurred_date, event.video_id, ruleVersionId],
    );
    if (event.type === 'view') {
      this.db.run(
        'UPDATE daily_aggregates SET watch_count = watch_count + 1 WHERE date = ? AND video_id = ? AND rule_version = ?',
        [event.occurred_date, event.video_id, ruleVersionId],
      );
      if (isComplete(event.watch_ms, video.duration_sec, config)) {
        this.db.run(
          'UPDATE daily_aggregates SET watch_complete_count = watch_complete_count + 1 WHERE date = ? AND video_id = ? AND rule_version = ?',
          [event.occurred_date, event.video_id, ruleVersionId],
        );
      }
    } else if (event.type === 'like') {
      this.db.run(
        'UPDATE daily_aggregates SET watch_like_count = watch_like_count + 1 WHERE date = ? AND video_id = ? AND rule_version = ?',
        [event.occurred_date, event.video_id, ruleVersionId],
      );
    } else {
      this.db.run(
        'UPDATE daily_aggregates SET watch_dislike_count = watch_dislike_count + 1 WHERE date = ? AND video_id = ? AND rule_version = ?',
        [event.occurred_date, event.video_id, ruleVersionId],
      );
    }
  }

  private insertTrace(trace: Trace): void {
    this.db.run(
      `INSERT INTO pipeline_traces
       (trace_id, event_id, status, steps_json, error, attempt, payload_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        trace.traceId,
        trace.eventId,
        trace.status,
        JSON.stringify(trace.steps),
        trace.error,
        trace.attempt,
        trace.payload ? JSON.stringify(trace.payload) : null,
        trace.createdAt,
        trace.updatedAt,
      ],
    );
  }

  getTraces(query: { status?: string; page?: string; pageSize?: string }): {
    items: Trace[];
    total: number;
    page: number;
    pageSize: number;
  } {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));
    const params: unknown[] = [];
    let where = '';
    if (query.status && ['accepted', 'duplicate', 'rejected', 'failed'].includes(query.status)) {
      where = 'WHERE status = ?';
      params.push(query.status);
    }
    const total = this.db.get<{ count: number }>(`SELECT COUNT(*) AS count FROM pipeline_traces ${where}`, params)!.count;
    const rows = this.db.query<TraceRow>(
      `SELECT trace_id, event_id, status, steps_json, error, attempt, payload_json, created_at, updated_at
       FROM pipeline_traces ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    return { items: rows.map(traceFromRow), total: Number(total), page, pageSize };
  }

  getTrace(traceId: string): Trace {
    const row = this.db.get<TraceRow>(
      'SELECT trace_id, event_id, status, steps_json, error, attempt, payload_json, created_at, updated_at FROM pipeline_traces WHERE trace_id = ?',
      [traceId],
    );
    if (!row) throw new NotFoundException('链路轨迹不存在');
    return traceFromRow(row);
  }

  private randomVideo(): VideoRow {
    const rows = this.db.query<VideoRow>('SELECT id, title, category_id, parent_category_id, duration_sec FROM videos ORDER BY id');
    return rows[Math.floor(Math.random() * rows.length)];
  }

  simulate(scenario: Scenario): Trace {
    if (scenario === 'duplicate') {
      const row = this.db.get<EventRow>('SELECT * FROM events ORDER BY event_id LIMIT 1');
      if (!row) return this.processEvent({ userId: 'u-demo', videoId: 1, type: 'view', watchMs: 1000 });
      return this.processEvent({
        eventId: row.event_id,
        userId: row.user_id,
        videoId: row.video_id,
        type: row.type,
        watchMs: row.watch_ms,
        occurredAt: row.occurred_at,
      });
    }
    const video = this.randomVideo();
    const userId = `u-demo-${Math.floor(Math.random() * 900 + 100)}`;
    if (scenario === 'invalid') {
      return this.processEvent({ userId, videoId: 999999, type: 'view', watchMs: 1000 });
    }
    if (scenario === 'failure') {
      return this.processEvent(
        { userId, videoId: video.id, type: 'view', watchMs: Math.floor(video.duration_sec * 1000 * 0.7) },
        { simulateFailure: true },
      );
    }
    if (scenario === 'late') {
      const late = new Date(Date.now() - 3 * 86400000).toISOString();
      return this.processEvent({ userId, videoId: video.id, type: 'view', watchMs: Math.floor(video.duration_sec * 1000 * 0.8), occurredAt: late });
    }
    return this.processEvent({ userId, videoId: video.id, type: 'view', watchMs: Math.floor(video.duration_sec * 1000 * 0.7) });
  }

  replay(traceId: string): Trace {
    const original = this.getTrace(traceId);
    if (original.status !== 'failed') return original;
    const payload = (original.payload || {}) as unknown as PipelineEventInput;
    const result = this.processEvent(payload, { traceId, insertTrace: false });
    const attempt = original.attempt + 1;
    this.db.run(
      `UPDATE pipeline_traces SET status = ?, steps_json = ?, error = ?, attempt = ?, updated_at = ? WHERE trace_id = ?`,
      [result.status, JSON.stringify(result.steps), result.error, attempt, nowIso(), traceId],
    );
    return this.getTrace(traceId);
  }

  recalculate(ruleVersionId?: number): { jobId: string; status: string; result: unknown } {
    const jobId = `job-${randomUUID()}`;
    const now = nowIso();
    const result = this.governance.recalculate(ruleVersionId);
    this.db.run(
      `INSERT INTO jobs (id, type, status, progress, steps_json, result_json, error, created_at, finished_at)
       VALUES (?, 'recalculate', 'succeeded', 100, ?, ?, NULL, ?, ?)`,
      [
        jobId,
        JSON.stringify([{ name: '重算日聚合', status: 'ok', detail: `完成 ${result.aggregates} 个聚合单元` }]),
        JSON.stringify(result),
        now,
        now,
      ],
    );
    return { jobId, status: 'succeeded', result };
  }

  getJob(id: string): unknown {
    const row = this.db.get<{
      id: string;
      type: string;
      status: string;
      progress: number;
      steps_json: string | null;
      result_json: string | null;
      error: string | null;
      created_at: string;
      finished_at: string | null;
    }>('SELECT * FROM jobs WHERE id = ?', [id]);
    if (!row) throw new NotFoundException('任务不存在');
    return {
      id: row.id,
      type: row.type,
      status: row.status,
      progress: row.progress,
      steps: row.steps_json ? JSON.parse(row.steps_json) : [],
      result: row.result_json ? JSON.parse(row.result_json) : null,
      error: row.error,
      createdAt: row.created_at,
      finishedAt: row.finished_at,
    };
  }
}
