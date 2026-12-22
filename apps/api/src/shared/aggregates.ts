import type { RuleConfig } from '@dock/contracts';
import type { DatabaseSync } from 'node:sqlite';

export interface AggregateEvent {
  eventId: string;
  videoId: number;
  type: 'view' | 'like' | 'dislike';
  watchMs: number;
  occurredDate: string;
}

export interface VideoDuration {
  id: number;
  durationSec: number;
}

export function isComplete(watchMs: number, durationSec: number, config: RuleConfig): boolean {
  return watchMs >= durationSec * 1000 * (config.completionThresholdPct / 100);
}

export function applyEventToAggregate(
  db: DatabaseSync,
  event: AggregateEvent,
  video: VideoDuration,
  ruleVersionId: number,
  config: RuleConfig,
): void {
  db.prepare(
    `INSERT INTO daily_aggregates (date, video_id, rule_version)
     VALUES (?, ?, ?)
     ON CONFLICT(date, video_id, rule_version) DO NOTHING`,
  ).run(event.occurredDate, event.videoId, ruleVersionId);

  if (event.type === 'view') {
    db.prepare(
      `UPDATE daily_aggregates SET watch_count = watch_count + 1
       WHERE date = ? AND video_id = ? AND rule_version = ?`,
    ).run(event.occurredDate, event.videoId, ruleVersionId);
    if (isComplete(event.watchMs, video.durationSec, config)) {
      db.prepare(
        `UPDATE daily_aggregates SET watch_complete_count = watch_complete_count + 1
         WHERE date = ? AND video_id = ? AND rule_version = ?`,
      ).run(event.occurredDate, event.videoId, ruleVersionId);
    }
  } else if (event.type === 'like') {
    db.prepare(
      `UPDATE daily_aggregates SET watch_like_count = watch_like_count + 1
       WHERE date = ? AND video_id = ? AND rule_version = ?`,
    ).run(event.occurredDate, event.videoId, ruleVersionId);
  } else if (event.type === 'dislike') {
    db.prepare(
      `UPDATE daily_aggregates SET watch_dislike_count = watch_dislike_count + 1
       WHERE date = ? AND video_id = ? AND rule_version = ?`,
    ).run(event.occurredDate, event.videoId, ruleVersionId);
  }
}

export function rebuildAggregates(
  db: DatabaseSync,
  ruleVersionId: number,
): { events: number; aggregates: number } {
  const rule = db
    .prepare('SELECT config_json FROM rule_versions WHERE id = ?')
    .get(ruleVersionId) as { config_json: string } | undefined;
  if (!rule) throw new Error(`rule version ${ruleVersionId} not found`);
  const config = JSON.parse(rule.config_json) as RuleConfig;

  const events = db
    .prepare(
      `SELECT e.event_id, e.video_id, e.type, e.watch_ms, e.occurred_date, v.duration_sec
       FROM events e JOIN videos v ON v.id = e.video_id`,
    )
    .all() as Array<{
    event_id: string;
    video_id: number;
    type: 'view' | 'like' | 'dislike';
    watch_ms: number;
    occurred_date: string;
    duration_sec: number;
  }>;

  const map = new Map<
    string,
    { date: string; videoId: number; watch: number; like: number; dislike: number; complete: number }
  >();
  for (const event of events) {
    const key = `${event.occurred_date}|${event.video_id}`;
    let item = map.get(key);
    if (!item) {
      item = {
        date: event.occurred_date,
        videoId: event.video_id,
        watch: 0,
        like: 0,
        dislike: 0,
        complete: 0,
      };
      map.set(key, item);
    }
    if (event.type === 'view') {
      item.watch += 1;
      if (isComplete(event.watch_ms, event.duration_sec, config)) item.complete += 1;
    } else if (event.type === 'like') {
      item.like += 1;
    } else if (event.type === 'dislike') {
      item.dislike += 1;
    }
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM daily_aggregates WHERE rule_version = ?').run(ruleVersionId);
    const insert = db.prepare(
      `INSERT INTO daily_aggregates
       (date, video_id, rule_version, watch_count, watch_like_count, watch_dislike_count, watch_complete_count)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const item of map.values()) {
      insert.run(
        item.date,
        item.videoId,
        ruleVersionId,
        item.watch,
        item.like,
        item.dislike,
        item.complete,
      );
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return { events: events.length, aggregates: map.size };
}
