import {
  DEFAULT_CATEGORIES,
  DEFAULT_RULE_CONFIG,
  DEFAULT_VIDEOS,
  METRIC_DEFINITIONS,
} from '@dock/contracts';
import type { DatabaseSync } from 'node:sqlite';
import { computeReconciliation } from './reconciliation';
import { hashPassword } from './password';
import { addDays, dateInShanghai, nowIso, toShanghaiIso } from './time';

function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ACCEPTED_STEPS = JSON.stringify([
  { name: '校验', status: 'ok', detail: '字段与视频校验通过' },
  { name: '幂等', status: 'ok', detail: 'eventId 未处理过' },
  { name: '去重/防刷', status: 'ok', detail: '通过规则检查' },
  { name: '写入事件', status: 'ok', detail: '写入 events' },
  { name: '更新聚合', status: 'ok', detail: '更新 daily_aggregates' },
]);

export function seedDatabase(db: DatabaseSync): void {
  const now = nowIso();
  const anchor = dateInShanghai(new Date());
  const start = addDays(anchor, -89);
  const random = mulberry32(42);
  const videos = new Map(DEFAULT_VIDEOS.map((video) => [video.id, video]));

  db.exec('BEGIN IMMEDIATE');
  try {
    const insertUser = db.prepare(
      'INSERT INTO users (username, password_hash, role, display_name, created_at) VALUES (?, ?, ?, ?, ?)',
    );
    insertUser.run(
      'reviewer',
      hashPassword(process.env.SEED_REVIEWER_PASSWORD || 'reviewer123'),
      'reviewer',
      '评审只读账号',
      now,
    );
    insertUser.run(
      'analyst',
      hashPassword(process.env.SEED_ANALYST_PASSWORD || 'analyst123'),
      'analyst',
      '分析演示账号',
      now,
    );

    const insertCategory = db.prepare(
      'INSERT INTO categories (id, parent_id, name, level) VALUES (?, ?, ?, ?)',
    );
    for (const category of DEFAULT_CATEGORIES) {
      insertCategory.run(category.id, category.parentId, category.name, category.level);
    }

    const insertVideo = db.prepare(
      'INSERT INTO videos (id, title, category_id, parent_category_id, duration_sec) VALUES (?, ?, ?, ?, ?)',
    );
    for (const video of DEFAULT_VIDEOS) {
      insertVideo.run(
        video.id,
        video.title,
        video.categoryId,
        video.parentCategoryId,
        video.durationSec,
      );
    }

    const insertMetric = db.prepare(
      `INSERT INTO metric_definitions
       (key, name, description, kind, formula_key, unit, visible, sort)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const metric of METRIC_DEFINITIONS) {
      insertMetric.run(
        metric.key,
        metric.name,
        metric.description,
        metric.kind,
        metric.formulaKey,
        metric.unit,
        metric.visible ? 1 : 0,
        metric.sort,
      );
    }

    db.prepare(
      `INSERT INTO rule_versions (version, status, config_json, created_at, published_at)
       VALUES (1, 'published', ?, ?, ?)`,
    ).run(JSON.stringify(DEFAULT_RULE_CONFIG), now, now);

    const insertEvent = db.prepare(
      `INSERT INTO events
       (event_id, user_id, video_id, type, watch_ms, occurred_at, occurred_date, received_at, rule_version)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    );
    const insertTrace = db.prepare(
      `INSERT INTO pipeline_traces
       (trace_id, event_id, status, steps_json, error, attempt, payload_json, created_at, updated_at)
       VALUES (?, ?, 'accepted', ?, NULL, 1, NULL, ?, ?)`,
    );

    const aggregates = new Map<
      string,
      { date: string; videoId: number; watch: number; like: number; dislike: number; complete: number }
    >();
    const aggregateFor = (date: string, videoId: number) => {
      const key = `${date}|${videoId}`;
      let item = aggregates.get(key);
      if (!item) {
        item = { date, videoId, watch: 0, like: 0, dislike: 0, complete: 0 };
        aggregates.set(key, item);
      }
      return item;
    };

    const insertAccepted = (
      eventId: string,
      userId: string,
      videoId: number,
      type: 'view' | 'like' | 'dislike',
      watchMs: number,
      occurredAt: string,
      occurredDate: string,
    ) => {
      insertEvent.run(eventId, userId, videoId, type, watchMs, occurredAt, occurredDate, occurredAt);
      insertTrace.run(`tr-seed-${eventId}`, eventId, ACCEPTED_STEPS, occurredAt, occurredAt);
    };

    let firstEventId = '';
    for (let dayIndex = 0; dayIndex < 90; dayIndex += 1) {
      const date = addDays(start, dayIndex);
      const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
      const weekendBoost = weekday === 0 || weekday === 6 ? 4 : 0;

      for (const video of DEFAULT_VIDEOS) {
        let base = 14 + Math.floor(random() * 10) + weekendBoost;
        if (video.id === 7) base += 5;
        if (video.id === 10 || video.id === 11) base += 3;
        if (video.id === 7 && dayIndex === 60) base += 65;
        const views = Math.max(1, base);

        for (let index = 0; index < views; index += 1) {
          const userId = `u${1000 + Math.floor(random() * 700)}`;
          const hour = Math.floor(random() * 24);
          const minute = Math.floor(random() * 60);
          const occurredAt = toShanghaiIso(date, hour, minute);
          const completeProbability = video.id === 8 ? 0.16 : video.id === 7 ? 0.52 : 0.4;
          const complete = random() < completeProbability;
          const watchMs = complete
            ? video.durationSec * 1000
            : Math.floor(video.durationSec * 1000 * (0.05 + random() * 0.8));
          const eventId = `seed-${date}-${video.id}-v-${index}`;
          if (!firstEventId) firstEventId = eventId;
          insertAccepted(eventId, userId, video.id, 'view', watchMs, occurredAt, date);
          const item = aggregateFor(date, video.id);
          item.watch += 1;
          if (complete) item.complete += 1;
        }

        const likeCount = Math.floor(views * (0.05 + random() * 0.05));
        for (let index = 0; index < likeCount; index += 1) {
          const userId = `u${1000 + Math.floor(random() * 700)}`;
          const occurredAt = toShanghaiIso(date, Math.floor(random() * 24), Math.floor(random() * 60));
          const eventId = `seed-${date}-${video.id}-l-${index}`;
          insertAccepted(eventId, userId, video.id, 'like', 0, occurredAt, date);
          aggregateFor(date, video.id).like += 1;
        }

        const dislikeCount = Math.floor(views * (0.03 + random() * 0.03));
        for (let index = 0; index < dislikeCount; index += 1) {
          const userId = `u${1000 + Math.floor(random() * 700)}`;
          const occurredAt = toShanghaiIso(date, Math.floor(random() * 24), Math.floor(random() * 60));
          const eventId = `seed-${date}-${video.id}-d-${index}`;
          insertAccepted(eventId, userId, video.id, 'dislike', 0, occurredAt, date);
          aggregateFor(date, video.id).dislike += 1;
        }
      }
    }

    const insertAggregate = db.prepare(
      `INSERT INTO daily_aggregates
       (date, video_id, rule_version, watch_count, watch_like_count, watch_dislike_count, watch_complete_count)
       VALUES (?, ?, 1, ?, ?, ?, ?)`,
    );
    for (const item of aggregates.values()) {
      insertAggregate.run(
        item.date,
        item.videoId,
        item.watch,
        item.like,
        item.dislike,
        item.complete,
      );
    }

    // 两条异常尝试：幂等重复 + 非法事件，便于首次打开对账页就有内容可看。
    const duplicateAt = toShanghaiIso(anchor, 23, 58);
    db.prepare(
      `INSERT INTO pipeline_traces
       (trace_id, event_id, status, steps_json, error, attempt, payload_json, created_at, updated_at)
       VALUES (?, ?, 'duplicate', ?, NULL, 1, ?, ?, ?)`,
    ).run(
      `tr-seed-duplicate-${firstEventId}`,
      firstEventId,
      JSON.stringify([
        { name: '校验', status: 'ok', detail: '字段与视频校验通过' },
        { name: '幂等', status: 'skipped', detail: 'eventId 已存在，跳过重复写入' },
        { name: '去重/防刷', status: 'skipped', detail: '幂等命中，不再执行' },
        { name: '写入事件', status: 'skipped', detail: '未写入' },
        { name: '更新聚合', status: 'skipped', detail: '未重复计数' },
      ]),
      JSON.stringify({
        eventId: firstEventId,
        userId: 'seed-duplicate',
        videoId: videos.get(1)?.id ?? 1,
        type: 'view',
        watchMs: 1000,
      }),
      duplicateAt,
      duplicateAt,
    );

    const rejectedAt = toShanghaiIso(anchor, 23, 59);
    db.prepare(
      `INSERT INTO pipeline_traces
       (trace_id, event_id, status, steps_json, error, attempt, payload_json, created_at, updated_at)
       VALUES (?, ?, 'rejected', ?, ?, 1, ?, ?, ?)`,
    ).run(
      'tr-seed-rejected-1',
      'seed-invalid-1',
      JSON.stringify([
        { name: '校验', status: 'rejected', detail: '视频 999999 不存在' },
        { name: '幂等', status: 'skipped', detail: '校验未通过' },
        { name: '去重/防刷', status: 'skipped', detail: '校验未通过' },
        { name: '写入事件', status: 'skipped', detail: '未写入' },
        { name: '更新聚合', status: 'skipped', detail: '未更新' },
      ]),
      '视频不存在',
      JSON.stringify({
        eventId: 'seed-invalid-1',
        userId: 'u-invalid',
        videoId: 999999,
        type: 'view',
        watchMs: 1000,
      }),
      rejectedAt,
      rejectedAt,
    );

    const summary = computeReconciliation(db, 1);
    db.prepare(
      'INSERT INTO reconciliation_runs (status, summary_json, created_at) VALUES (?, ?, ?)',
    ).run(summary.status, JSON.stringify(summary), now);

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
