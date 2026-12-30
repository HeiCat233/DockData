import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { seedDatabase } from './seed';

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS creator_stats (
  id INTEGER PRIMARY KEY,
  source_key TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  payload TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  username TEXT PRIMARY KEY,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  display_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY,
  parent_id INTEGER,
  name TEXT NOT NULL,
  level INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS videos (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  category_id INTEGER NOT NULL,
  parent_category_id INTEGER NOT NULL,
  duration_sec INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  event_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  video_id INTEGER NOT NULL,
  type TEXT NOT NULL,
  watch_ms INTEGER NOT NULL DEFAULT 0,
  occurred_at TEXT NOT NULL,
  occurred_date TEXT NOT NULL,
  received_at TEXT NOT NULL,
  rule_version INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_occurred_date ON events(occurred_date);
CREATE INDEX IF NOT EXISTS idx_events_video ON events(video_id);
CREATE INDEX IF NOT EXISTS idx_events_user_video_type ON events(user_id, video_id, type, occurred_at);

CREATE TABLE IF NOT EXISTS pipeline_traces (
  trace_id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  status TEXT NOT NULL,
  steps_json TEXT NOT NULL,
  error TEXT,
  attempt INTEGER NOT NULL DEFAULT 1,
  payload_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_traces_status ON pipeline_traces(status);
CREATE INDEX IF NOT EXISTS idx_traces_created ON pipeline_traces(created_at);

CREATE TABLE IF NOT EXISTS daily_aggregates (
  date TEXT NOT NULL,
  video_id INTEGER NOT NULL,
  rule_version INTEGER NOT NULL,
  watch_count INTEGER NOT NULL DEFAULT 0,
  watch_like_count INTEGER NOT NULL DEFAULT 0,
  watch_dislike_count INTEGER NOT NULL DEFAULT 0,
  watch_complete_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (date, video_id, rule_version)
);
CREATE INDEX IF NOT EXISTS idx_aggregates_date ON daily_aggregates(date, rule_version);

CREATE TABLE IF NOT EXISTS rule_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  version INTEGER NOT NULL,
  status TEXT NOT NULL,
  config_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  published_at TEXT
);

CREATE TABLE IF NOT EXISTS metric_definitions (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  kind TEXT NOT NULL,
  formula_key TEXT NOT NULL,
  unit TEXT NOT NULL,
  visible INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS reconciliation_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  status TEXT NOT NULL,
  summary_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  status TEXT NOT NULL,
  progress INTEGER NOT NULL DEFAULT 0,
  steps_json TEXT,
  result_json TEXT,
  error TEXT,
  created_at TEXT NOT NULL,
  finished_at TEXT
);
`;

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private database: DatabaseSync | null = null;

  onModuleInit(): void {
    this.open();
  }

  onModuleDestroy(): void {
    this.database?.close();
    this.database = null;
  }

  get db(): DatabaseSync {
    return this.open();
  }

  open(): DatabaseSync {
    if (this.database) return this.database;
    const configured = process.env.DATABASE_PATH;
    const path = configured
      ? configured === ':memory:'
        ? ':memory:'
        : resolve(configured)
      : resolve(__dirname, '../../../../data/app.sqlite');
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    const db = new DatabaseSync(path);
    db.exec(SCHEMA);
    const count = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
    if (Number(count.count) === 0 && process.env.SEED_ON_START !== 'false') {
      seedDatabase(db);
    }
    this.database = db;
    return db;
  }

  query<T>(sql: string, params: unknown[] = []): T[] {
    const statement = this.db.prepare(sql);
    return statement.all(...(params as never[])) as T[];
  }

  get<T>(sql: string, params: unknown[] = []): T | undefined {
    const statement = this.db.prepare(sql);
    return statement.get(...(params as never[])) as T | undefined;
  }

  run(sql: string, params: unknown[] = []): void {
    const statement = this.db.prepare(sql);
    statement.run(...(params as never[]));
  }

  transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  resetAndSeed(): void {
    const db = this.db;
    const tables = [
      'events',
      'pipeline_traces',
      'daily_aggregates',
      'reconciliation_runs',
      'jobs',
      'rule_versions',
      'metric_definitions',
      'videos',
      'categories',
      'sessions',
      'users',
    ];
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const table of tables) db.exec(`DELETE FROM ${table}`);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    seedDatabase(db);
  }
}
