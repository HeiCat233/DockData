import {
  DEFAULT_CATEGORIES,
  DEFAULT_RULE_CONFIG,
  DEFAULT_VIDEOS,
  METRIC_DEFINITIONS,
  METRIC_KEYS,
} from '@dock/contracts';
import type {
  AuthUser,
  BreakdownResponse,
  DiagnosisResponse,
  KpiValues,
  MetricKey,
  ReportOverview,
  RuleConfig,
  RuleImpact,
  RuleListResponse,
  RuleVersion,
  Scenario,
  SeriesResponse,
  TopVideoItem,
  Trace,
  TraceStep,
  TrendPoint,
  QualitySummary,
} from '@dock/contracts';
import type { RequestOptions } from '../api/client';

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

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function rate(part: number, whole: number): number | null {
  return whole ? round4(part / whole) : null;
}

interface Daily {
  date: string;
  videoId: number;
  watch: number;
  like: number;
  dislike: number;
  complete: number;
}

const random = mulberry32(42);
const end = today();
const start = addDays(end, -89);
const daily: Daily[] = [];

for (let dayIndex = 0; dayIndex < 90; dayIndex += 1) {
  const date = addDays(start, dayIndex);
  const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  const weekend = weekday === 0 || weekday === 6 ? 4 : 0;
  for (const video of DEFAULT_VIDEOS) {
    let base = 14 + Math.floor(random() * 10) + weekend;
    if (video.id === 7) base += 5;
    if (video.id === 10 || video.id === 11) base += 3;
    if (video.id === 7 && dayIndex === 60) base += 65;
    const watch = Math.max(1, base);
    const completeProb = video.id === 8 ? 0.16 : video.id === 7 ? 0.52 : 0.4;
    let complete = 0;
    for (let i = 0; i < watch; i += 1) if (random() < completeProb) complete += 1;
    const like = Math.floor(watch * (0.05 + random() * 0.05));
    const dislike = Math.floor(watch * (0.03 + random() * 0.03));
    daily.push({ date, videoId: video.id, watch, like, dislike, complete });
  }
}

const videoById = new Map(DEFAULT_VIDEOS.map((video) => [video.id, video]));
const categoryById = new Map(DEFAULT_CATEGORIES.map((category) => [category.id, category]));

function categoryFilter(categoryId?: string): (row: Daily) => boolean {
  if (!categoryId) return () => true;
  const id = Number(categoryId);
  const category = categoryById.get(id);
  if (!category) return () => true;
  return (row) => {
    const video = videoById.get(row.videoId)!;
    return category.level === 1 ? video.parentCategoryId === id : video.categoryId === id;
  };
}

function rangeDays(range?: string): number {
  if (range === '7d') return 7;
  if (range === '90d') return 90;
  return 30;
}

function rangeFromEnd(days: number): { from: string; to: string } {
  return { from: addDays(end, -(days - 1)), to: end };
}

function filterDaily(from: string, to: string, categoryId?: string): Daily[] {
  const filter = categoryFilter(categoryId);
  return daily.filter((row) => row.date >= from && row.date <= to && filter(row));
}

function sum(rows: Daily[]): { watch: number; like: number; dislike: number; complete: number } {
  return rows.reduce(
    (acc, row) => {
      acc.watch += row.watch;
      acc.like += row.like;
      acc.dislike += row.dislike;
      acc.complete += row.complete;
      return acc;
    },
    { watch: 0, like: 0, dislike: 0, complete: 0 },
  );
}

function kpi(rows: Daily[]): KpiValues {
  const s = sum(rows);
  return {
    watchCount: s.watch,
    likeCount: s.like,
    dislikeCount: s.dislike,
    completeCount: s.complete,
    likeRate: rate(s.like, s.watch),
    dislikeRate: rate(s.dislike, s.watch),
    completeRate: rate(s.complete, s.watch),
  };
}

function metricValue(k: KpiValues, metric: MetricKey): number | null {
  switch (metric) {
    case 'watch_count':
      return k.watchCount;
    case 'watch_like_count':
      return k.likeCount;
    case 'watch_dislike_count':
      return k.dislikeCount;
    case 'watch_complete_count':
      return k.completeCount;
    case 'watch_like_rate':
      return k.likeRate;
    case 'watch_dislike_rate':
      return k.dislikeRate;
    case 'watch_complete_rate':
      return k.completeRate;
    default:
      return null;
  }
}

function bucket(date: string, granularity: string): string {
  if (granularity === 'month') return date.slice(0, 7);
  if (granularity === 'day') return date;
  const d = new Date(`${date}T00:00:00.000Z`);
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

function trend(rows: Daily[], granularity: string): TrendPoint[] {
  const map = new Map<string, Daily[]>();
  for (const row of rows) {
    const key = bucket(row.date, granularity);
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(row);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => ({ bucket: key, ...kpi(value) }));
}

function composition(rows: Daily[]) {
  const map = new Map<number, { watch: number }>();
  for (const row of rows) {
    const video = videoById.get(row.videoId)!;
    if (!map.has(video.parentCategoryId)) map.set(video.parentCategoryId, { watch: 0 });
    map.get(video.parentCategoryId)!.watch += row.watch;
  }
  const total = rows.reduce((sumValue, row) => sumValue + row.watch, 0);
  return [...map.entries()]
    .map(([id, value]) => ({
      categoryId: id,
      categoryName: categoryById.get(id)?.name || '未分类',
      watchCount: value.watch,
      share: total ? value.watch / total : 0,
    }))
    .sort((a, b) => b.watchCount - a.watchCount);
}

function topVideos(rows: Daily[]): TopVideoItem[] {
  const map = new Map<number, Daily[]>();
  for (const row of rows) {
    if (!map.has(row.videoId)) map.set(row.videoId, []);
    map.get(row.videoId)!.push(row);
  }
  return [...map.entries()]
    .map(([id, value]) => {
      const video = videoById.get(id)!;
      const k = kpi(value);
      return {
        videoId: id,
        title: video.title,
        categoryName: categoryById.get(video.parentCategoryId)?.name || '未分类',
        watchCount: k.watchCount,
        likeCount: k.likeCount,
        dislikeCount: k.dislikeCount,
        completeCount: k.completeCount,
        likeRate: k.likeRate,
        dislikeRate: k.dislikeRate,
        completeRate: k.completeRate,
      };
    })
    .sort((a, b) => b.watchCount - a.watchCount)
    .slice(0, 5);
}

let activeVersion: RuleVersion = {
  id: 1,
  version: 1,
  status: 'published',
  config: { ...DEFAULT_RULE_CONFIG },
  createdAt: new Date().toISOString(),
  publishedAt: new Date().toISOString(),
};
const versions: RuleVersion[] = [activeVersion];

const now = new Date().toISOString();
let traceCounter = 1;
const traces: Trace[] = [
  makeTrace('accepted', 'seed-demo-1', '演示观看事件已入账', 1),
  makeTrace('duplicate', 'seed-demo-1', 'eventId 已存在，幂等跳过', 1),
  makeTrace('rejected', 'seed-invalid-1', '视频 999999 不存在', 1),
  makeTrace('failed', 'seed-failed-1', '模拟下游失败，待重放', 1),
];

function makeTrace(status: Trace['status'], eventId: string, detail: string, attempt: number): Trace {
  const stepStatus = status === 'accepted' ? 'ok' : status === 'failed' ? 'failed' : 'skipped';
  const steps: TraceStep[] = [
    { name: '校验', status: status === 'rejected' ? 'rejected' : 'ok', detail: status === 'rejected' ? detail : '字段与视频校验通过' },
    { name: '幂等', status: status === 'duplicate' ? 'skipped' : status === 'rejected' ? 'skipped' : 'ok', detail: status === 'duplicate' ? detail : 'eventId 检查' },
    { name: '去重/防刷', status: stepStatus, detail: '规则检查' },
    { name: '写入事件', status: status === 'failed' ? 'failed' : stepStatus, detail: detail },
    { name: '更新聚合', status: status === 'failed' ? 'skipped' : stepStatus, detail: status === 'failed' ? '未更新' : '聚合已更新' },
  ];
  return {
    traceId: `tr-mock-${traceCounter++}`,
    eventId,
    status,
    steps,
    error: status === 'failed' || status === 'rejected' ? detail : null,
    attempt,
    createdAt: now,
    updatedAt: now,
    payload: { eventId, userId: 'u-demo-1', videoId: 1, type: 'view', watchMs: 700000 },
  };
}

function qualitySummary(): QualitySummary {
  const counts = { accepted: 0, rejected: 0, duplicate: 0, failed: 0 };
  for (const trace of traces) counts[trace.status] += 1;
  const total = sum(daily);
  const accepted = total.watch + total.like + total.dislike;
  return {
    status: counts.failed > 0 ? 'warning' : 'pass',
    attempts: accepted + counts.rejected + counts.duplicate + counts.failed,
    accepted,
    rejected: counts.rejected,
    duplicate: counts.duplicate,
    failed: counts.failed,
    aggregateTotal: total.watch,
    diff: 0,
    lastRunAt: now,
  };
}

function mockReconciliation() {
  const q = qualitySummary();
  const total = sum(daily);
  return {
    ...q,
    metrics: [
      { key: 'watch_count' as MetricKey, eventTotal: total.watch, aggregateTotal: total.watch, diff: 0 },
      { key: 'watch_like_count' as MetricKey, eventTotal: total.like, aggregateTotal: total.like, diff: 0 },
      { key: 'watch_dislike_count' as MetricKey, eventTotal: total.dislike, aggregateTotal: total.dislike, diff: 0 },
      { key: 'watch_complete_count' as MetricKey, eventTotal: total.complete, aggregateTotal: total.complete, diff: 0 },
    ],
  };
}

function overview(query: Record<string, string | undefined>): ReportOverview {
  const days = rangeDays(query.range);
  const current = rangeFromEnd(days);
  const previous = rangeFromEnd(days);
  previous.to = addDays(current.from, -1);
  previous.from = addDays(current.from, -days);
  const currentRows = filterDaily(current.from, current.to, query.categoryId);
  const previousRows = filterDaily(previous.from, previous.to, query.categoryId);
  return {
    range: { ...current, label: `近 ${days} 天`, days, granularity: (query.granularity === 'week' || query.granularity === 'month' ? query.granularity : 'day') },
    kpis: kpi(currentRows),
    previousKpis: query.compare === '0' ? null : kpi(previousRows),
    trend: trend(currentRows, query.granularity === 'week' || query.granularity === 'month' ? query.granularity : 'day'),
    composition: composition(currentRows),
    topVideos: topVideos(currentRows),
    quality: qualitySummary(),
    rule: { versionId: activeVersion.id, version: activeVersion.version, config: activeVersion.config },
    metricDefinitions: METRIC_DEFINITIONS,
  };
}

function series(query: Record<string, string | undefined>): SeriesResponse {
  const metric = (METRIC_KEYS.includes((query.metric || 'watch_count') as MetricKey) ? query.metric : 'watch_count') as MetricKey;
  const days = rangeDays(query.range);
  const current = rangeFromEnd(days);
  const previous = { from: addDays(current.from, -days), to: addDays(current.from, -1) };
  const granularity = query.granularity === 'week' || query.granularity === 'month' ? query.granularity : 'day';
  const toPoints = (rows: Daily[]) => {
    const map = new Map<string, Daily[]>();
    for (const row of rows) {
      const key = bucket(row.date, granularity);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(row);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => ({ bucket: key, value: metricValue(kpi(value), metric) }));
  };
  const currentRows = filterDaily(current.from, current.to, query.categoryId).filter((row) => !query.videoId || row.videoId === Number(query.videoId));
  const previousRows = filterDaily(previous.from, previous.to, query.categoryId).filter((row) => !query.videoId || row.videoId === Number(query.videoId));
  return { metric, granularity, from: current.from, to: current.to, points: toPoints(currentRows), previousPoints: query.compare === '0' ? [] : toPoints(previousRows) };
}

function breakdown(query: Record<string, string | undefined>): BreakdownResponse {
  const metric = (METRIC_KEYS.includes((query.metric || 'watch_count') as MetricKey) ? query.metric : 'watch_count') as MetricKey;
  const days = rangeDays(query.range);
  const current = rangeFromEnd(days);
  const rows = filterDaily(current.from, current.to, query.categoryId)
    .filter(row => !query.day || row.date === query.day);
  if (query.dimension === 'video') {
    const map = new Map<number, Daily[]>();
    for (const row of rows) {
      if (!map.has(row.videoId)) map.set(row.videoId, []);
      map.get(row.videoId)!.push(row);
    }
    return {
      dimension: 'video',
      metric,
      rows: [...map.entries()].map(([id, value]) => {
        const video = videoById.get(id)!;
        return { id, name: video.title, meta: categoryById.get(video.parentCategoryId)?.name, ...kpi(value) };
      }).sort((a, b) => b.watchCount - a.watchCount),
    };
  }
  const map = new Map<number, Daily[]>();
  for (const row of rows) {
    const video = videoById.get(row.videoId)!;
    if (!map.has(video.parentCategoryId)) map.set(video.parentCategoryId, []);
    map.get(video.parentCategoryId)!.push(row);
  }
  return {
    dimension: 'category',
    metric,
    rows: [...map.entries()].map(([id, value]) => ({ id, name: categoryById.get(id)?.name || '未分类', meta: '一级分类', ...kpi(value) })).sort((a, b) => b.watchCount - a.watchCount),
  };
}

function diagnosis(query: Record<string, string | undefined>): DiagnosisResponse {
  const data = overview(query);
  const q = data.quality;
  const steps: DiagnosisResponse['steps'] = [
    { name: '数据完整性', status: q.diff === 0 && q.failed === 0 ? 'ok' : q.diff > 0 ? 'failed' : 'warning', detail: `有效事件 ${q.accepted} 条，失败链路 ${q.failed} 条，差异 ${q.diff}。` },
    { name: '趋势对比', status: 'ok', detail: `近 ${data.range.days} 天观看数 ${data.kpis.watchCount}，上期 ${data.previousKpis?.watchCount ?? '—'}。` },
    { name: '维度贡献', status: 'ok', detail: data.composition[0] ? `一级分类「${data.composition[0].categoryName}」占 ${(data.composition[0].share * 100).toFixed(1)}%。` : '暂无分类数据。' },
    { name: '口径版本', status: 'ok', detail: `规则 v${data.rule.version}，完播阈值 ${data.rule.config.completionThresholdPct}%。` },
  ];
  return { status: steps.some((s) => s.status === 'failed') ? 'failed' : steps.some((s) => s.status === 'warning') ? 'warning' : 'ok', summary: `观看数 ${data.kpis.watchCount}，完播率 ${data.kpis.completeRate === null ? '—' : (data.kpis.completeRate * 100).toFixed(1) + '%'}`, steps, recommendations: ['到链路页处理失败事件，或按分类下钻查看完播率。'] };
}

let mockUser: AuthUser | null = null;

function draftRule(id: number, config: RuleConfig): RuleVersion {
  const version: RuleVersion = { id: versions.length + 1, version: versions.length + 1, status: 'draft', config: { ...config }, createdAt: new Date().toISOString(), publishedAt: null };
  versions.unshift(version);
  return version;
}

function publishRule(id: number): { active: RuleVersion; recalculated: { events: number; aggregates: number } } {
  const target = versions.find((v) => v.id === id) || versions[0];
  for (const version of versions) version.status = version.id === target.id ? 'published' : 'draft';
  target.publishedAt = new Date().toISOString();
  activeVersion = target;
  const total = sum(daily);
  return { active: activeVersion, recalculated: { events: total.watch + total.like + total.dislike, aggregates: daily.length } };
}

function rulesResponse(): RuleListResponse {
  return { active: activeVersion, versions, metrics: METRIC_DEFINITIONS };
}

function findTrace(traceId: string): Trace | undefined {
  return traces.find((trace) => trace.traceId === traceId);
}

function simulate(scenario: Scenario): Trace {
  const trace = makeTrace(
    scenario === 'failure' ? 'failed' : scenario === 'invalid' ? 'rejected' : scenario === 'duplicate' ? 'duplicate' : 'accepted',
    `mock-${Date.now()}`,
    scenario === 'failure' ? '模拟下游失败，待重放' : scenario === 'invalid' ? '视频 999999 不存在' : '演示事件',
    1,
  );
  traces.unshift(trace);
  return trace;
}

export async function mockRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  await new Promise((resolve) => setTimeout(resolve, 80));
  const query = (options.query || {}) as Record<string, string | undefined>;
  const body = (options.body || {}) as Record<string, unknown>;
  const method = options.method || 'GET';

  if (path === '/auth/login' && method === 'POST') {
    const username = String(body.username || '');
    const password = String(body.password || '');
    if ((username === 'reviewer' || username === 'analyst') && password === `${username}123`) {
      mockUser = { username, role: username as 'reviewer' | 'analyst', displayName: username === 'analyst' ? '分析演示账号' : '评审只读账号' };
      return { user: mockUser } as T;
    }
    throw new Error('用户名或密码不正确（演示账号：reviewer123 / analyst123）');
  }
  if (path === '/auth/logout') {
    mockUser = null;
    return { ok: true } as T;
  }
  if (path === '/auth/me') return { user: mockUser } as T;
  if (path === '/health') return { status: 'ok', db: 'mock', time: new Date().toISOString() } as T;
  if (path === '/catalog/categories') return DEFAULT_CATEGORIES.filter((c) => c.parentId == null).map((c) => ({ ...c, children: DEFAULT_CATEGORIES.filter((child) => child.parentId === c.id) })) as T;
  if (path === '/catalog/videos') return { items: DEFAULT_VIDEOS, total: DEFAULT_VIDEOS.length, page: 1, pageSize: 20 } as T;
  if (path.startsWith('/catalog/videos/')) return (videoById.get(Number(path.split('/').pop())) || DEFAULT_VIDEOS[0]) as T;
  if (path === '/report/overview') return overview(query) as T;
  if (path === '/analysis/series') return series(query) as T;
  if (path === '/analysis/breakdown') return breakdown(query) as T;
  if (path === '/report/diagnosis') return diagnosis(query) as T;
  if (path === '/pipeline/traces') {
    const filtered = query.status ? traces.filter((t) => t.status === query.status) : traces;
    return { items: filtered, total: filtered.length, page: 1, pageSize: 20 } as T;
  }
  if (path.startsWith('/pipeline/traces/') && path.endsWith('/replay')) {
    const id = path.split('/')[3];
    const trace = findTrace(id);
    if (!trace) throw new Error('链路轨迹不存在');
    if (trace.status === 'failed') {
      trace.status = 'accepted';
      trace.attempt += 1;
      trace.error = null;
      trace.steps = trace.steps.map((step) => ({ ...step, status: 'ok', detail: step.name === '写入事件' ? '重放成功，写入 events' : step.detail }));
    }
    return trace as T;
  }
  if (path.startsWith('/pipeline/traces/')) {
    const trace = findTrace(path.split('/').pop() || '');
    if (!trace) throw new Error('链路轨迹不存在');
    return trace as T;
  }
  if (path === '/pipeline/simulate' && method === 'POST') return simulate(body.scenario as Scenario) as T;
  if (path === '/pipeline/events' && method === 'POST') return simulate('normal') as T;
  if (path === '/pipeline/recalculate' && method === 'POST') return { jobId: 'mock-job', status: 'succeeded', result: { aggregates: daily.length } } as T;
  if (path === '/jobs/mock-job') return { id: 'mock-job', status: 'succeeded', progress: 100 } as T;
  if (path === '/reconciliation/summary') return mockReconciliation() as T;
  if (path === '/reconciliation/runs' && method === 'POST') return mockReconciliation() as T;
  if (path === '/rules') return rulesResponse() as T;
  if (path === '/rules/draft' && method === 'POST') return draftRule(1, body as unknown as RuleConfig) as T;
  if (path.startsWith('/rules/') && path.endsWith('/impact') && method === 'POST') {
    const config = body as unknown as RuleConfig;
    const total = sum(daily);
    const before = total.complete;
    const factor = config.completionThresholdPct <= 95 ? 1 + ((95 - config.completionThresholdPct) / 100) * 0.8 : 1 - ((config.completionThresholdPct - 95) / 100) * 0.9;
    const after = Math.max(0, Math.round(before * factor));
    return { thresholdBefore: activeVersion.config.completionThresholdPct, thresholdAfter: config.completionThresholdPct, beforeCompleteCount: before, afterCompleteCount: after, affectedViews: Math.abs(after - before) } as RuleImpact as T;
  }
  if (path.startsWith('/rules/') && path.endsWith('/publish') && method === 'POST') return publishRule(Number(path.split('/')[2])) as T;
  if (path === '/ops/reset-demo') return { ok: true } as T;
  throw new Error(`mock 未实现：${method} ${path}`);
}
