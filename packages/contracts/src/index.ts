export type MetricKey =
  | 'watch_count'
  | 'watch_like_count'
  | 'watch_dislike_count'
  | 'watch_complete_count'
  | 'watch_like_rate'
  | 'watch_dislike_rate'
  | 'watch_complete_rate';

export type Granularity = 'day' | 'week' | 'month';
export type RangeKey = '7d' | '30d' | '90d';
export type Role = 'reviewer' | 'analyst';

export interface MetricDefinition {
  key: MetricKey;
  name: string;
  description: string;
  kind: 'base' | 'derived';
  formulaKey: string;
  unit: 'count' | 'ratio';
  visible: boolean;
  sort: number;
}

export interface Category {
  id: number;
  parentId: number | null;
  name: string;
  level: 1 | 2;
  children?: Category[];
}

export interface Video {
  id: number;
  title: string;
  categoryId: number;
  parentCategoryId: number;
  durationSec: number;
}

export interface RuleConfig {
  completionThresholdPct: number;
  viewDedupeMinutes: number;
  likeDedupeHours: number;
  maxViewsPerUserPerDay: number;
  minWatchMs: number;
}

export interface RuleVersion {
  id: number;
  version: number;
  status: 'draft' | 'published';
  config: RuleConfig;
  createdAt: string;
  publishedAt: string | null;
}

export interface KpiValues {
  watchCount: number;
  likeCount: number;
  dislikeCount: number;
  completeCount: number;
  likeRate: number | null;
  dislikeRate: number | null;
  completeRate: number | null;
}

export interface TrendPoint extends KpiValues {
  bucket: string;
}

export interface CompositionItem {
  categoryId: number;
  categoryName: string;
  watchCount: number;
  share: number;
}

export interface TopVideoItem {
  videoId: number;
  title: string;
  categoryName: string;
  watchCount: number;
  likeCount: number;
  dislikeCount: number;
  completeCount: number;
  likeRate: number | null;
  dislikeRate: number | null;
  completeRate: number | null;
}

export interface QualitySummary {
  status: 'pass' | 'warning' | 'fail';
  attempts: number;
  accepted: number;
  rejected: number;
  duplicate: number;
  failed: number;
  aggregateTotal: number;
  diff: number;
  lastRunAt: string | null;
}

export interface ReportOverview {
  range: {
    from: string;
    to: string;
    label: string;
    days: number;
    granularity: Granularity;
  };
  kpis: KpiValues;
  previousKpis: KpiValues | null;
  trend: TrendPoint[];
  composition: CompositionItem[];
  topVideos: TopVideoItem[];
  quality: QualitySummary;
  rule: {
    versionId: number;
    version: number;
    config: RuleConfig;
  };
  metricDefinitions: MetricDefinition[];
}

export interface SeriesPoint {
  bucket: string;
  value: number | null;
}

export interface SeriesResponse {
  metric: MetricKey;
  granularity: Granularity;
  from: string;
  to: string;
  points: SeriesPoint[];
  previousPoints: SeriesPoint[];
}

export interface BreakdownRow extends KpiValues {
  id: number;
  name: string;
  meta?: string;
}

export interface BreakdownResponse {
  dimension: 'category' | 'video';
  metric: MetricKey;
  rows: BreakdownRow[];
}

export type TraceStatus = 'accepted' | 'duplicate' | 'rejected' | 'failed';
export type TraceStepStatus = 'ok' | 'skipped' | 'failed' | 'rejected';

export interface TraceStep {
  name: string;
  status: TraceStepStatus;
  detail: string;
  durationMs?: number;
}

export interface Trace {
  traceId: string;
  eventId: string;
  status: TraceStatus;
  steps: TraceStep[];
  error: string | null;
  attempt: number;
  createdAt: string;
  updatedAt: string;
  payload: Record<string, unknown> | null;
}

export interface ReconciliationMetricDiff {
  key: MetricKey;
  eventTotal: number;
  aggregateTotal: number;
  diff: number;
}

export interface ReconciliationSummary {
  status: 'pass' | 'warning' | 'fail';
  attempts: number;
  accepted: number;
  rejected: number;
  duplicate: number;
  failed: number;
  aggregateTotal: number;
  diff: number;
  metrics: ReconciliationMetricDiff[];
  lastRunAt: string | null;
}

export interface RuleImpact {
  thresholdBefore: number;
  thresholdAfter: number;
  beforeCompleteCount: number;
  afterCompleteCount: number;
  affectedViews: number;
}

export interface RuleListResponse {
  active: RuleVersion;
  versions: RuleVersion[];
  metrics: MetricDefinition[];
}

export interface PipelineEventInput {
  eventId?: string;
  userId: string;
  videoId: number;
  type: 'view' | 'like' | 'dislike';
  watchMs?: number;
  occurredAt?: string;
}

export type Scenario = 'normal' | 'duplicate' | 'invalid' | 'failure' | 'late';

export interface SimulateInput {
  scenario: Scenario;
}

export interface AuthUser {
  username: string;
  role: Role;
  displayName: string;
}

export interface LoginResponse {
  user: AuthUser;
}

export interface ApiErrorBody {
  error: {
    code: number | string;
    message: string;
    details?: unknown;
  };
}

export interface DiagnosisStep {
  name: string;
  status: 'ok' | 'warning' | 'failed';
  detail: string;
}

export interface DiagnosisResponse {
  status: 'ok' | 'warning' | 'failed';
  summary: string;
  steps: DiagnosisStep[];
  recommendations: string[];
}

export const METRIC_DEFINITIONS: MetricDefinition[] = [
  {
    key: 'watch_count',
    name: '观看数量',
    description: '有效观看事件次数；同一事件只计一次，并按规则做去重/防刷。',
    kind: 'base',
    formulaKey: 'count_view',
    unit: 'count',
    visible: true,
    sort: 1,
  },
  {
    key: 'watch_like_count',
    name: '观看喜欢数量',
    description: '点赞事件次数。',
    kind: 'base',
    formulaKey: 'count_like',
    unit: 'count',
    visible: true,
    sort: 2,
  },
  {
    key: 'watch_dislike_count',
    name: '观看不喜欢数量',
    description: '点踩事件次数。',
    kind: 'base',
    formulaKey: 'count_dislike',
    unit: 'count',
    visible: true,
    sort: 3,
  },
  {
    key: 'watch_complete_count',
    name: '观看完播数量',
    description: '观看时长达到视频时长 × 完播阈值的观看次数；阈值由规则版本控制。',
    kind: 'base',
    formulaKey: 'count_complete',
    unit: 'count',
    visible: true,
    sort: 4,
  },
  {
    key: 'watch_like_rate',
    name: '观看喜欢率',
    description: '喜欢数量 ÷ 观看数量；观看数为 0 时显示“—”。',
    kind: 'derived',
    formulaKey: 'like_rate',
    unit: 'ratio',
    visible: true,
    sort: 5,
  },
  {
    key: 'watch_dislike_rate',
    name: '观看不喜欢率',
    description: '不喜欢数量 ÷ 观看数量；观看数为 0 时显示“—”。',
    kind: 'derived',
    formulaKey: 'dislike_rate',
    unit: 'ratio',
    visible: true,
    sort: 6,
  },
  {
    key: 'watch_complete_rate',
    name: '观看完播率',
    description: '完播数量 ÷ 观看数量；观看数为 0 时显示“—”。',
    kind: 'derived',
    formulaKey: 'complete_rate',
    unit: 'ratio',
    visible: true,
    sort: 7,
  },
];

export const METRIC_KEYS: MetricKey[] = METRIC_DEFINITIONS.map((item) => item.key);

export const DEFAULT_RULE_CONFIG: RuleConfig = {
  completionThresholdPct: 95,
  viewDedupeMinutes: 30,
  likeDedupeHours: 24,
  maxViewsPerUserPerDay: 20,
  minWatchMs: 1000,
};

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 1, parentId: null, name: '评测类', level: 1 },
  { id: 2, parentId: null, name: '科普类', level: 1 },
  { id: 3, parentId: null, name: '解说类', level: 1 },
  { id: 4, parentId: 1, name: '数码产品类', level: 2 },
  { id: 5, parentId: 1, name: '汽车类', level: 2 },
  { id: 6, parentId: 1, name: '家居产品类', level: 2 },
  { id: 7, parentId: 2, name: '计算机与科学类', level: 2 },
  { id: 8, parentId: 2, name: '自然类', level: 2 },
  { id: 9, parentId: 3, name: '电影解说类', level: 2 },
];

export const DEFAULT_VIDEOS: Video[] = [
  { id: 1, title: '新款MacbookPro测评', categoryId: 4, parentCategoryId: 1, durationSec: 800 },
  { id: 2, title: 'RTX 5090显卡测评', categoryId: 4, parentCategoryId: 1, durationSec: 820 },
  { id: 3, title: '大疆DJI扫地机器人测评', categoryId: 6, parentCategoryId: 1, durationSec: 750 },
  { id: 4, title: '西昊C500办公椅测评', categoryId: 6, parentCategoryId: 1, durationSec: 890 },
  { id: 5, title: '小米su7讲解', categoryId: 5, parentCategoryId: 1, durationSec: 950 },
  { id: 6, title: '奥迪A5测评', categoryId: 5, parentCategoryId: 1, durationSec: 730 },
  { id: 7, title: '学 AI，看这个视频就够了！', categoryId: 7, parentCategoryId: 2, durationSec: 1002 },
  { id: 8, title: '人工智能发展到什么程度了？', categoryId: 7, parentCategoryId: 2, durationSec: 1200 },
  { id: 9, title: '恐龙之前的地球到底有多恐怖？', categoryId: 8, parentCategoryId: 2, durationSec: 1500 },
  {
    id: 10,
    title: '一部有明星有智斗有反转的高能爽片！高智商犯罪片《十一罗汉》',
    categoryId: 9,
    parentCategoryId: 3,
    durationSec: 2304,
  },
  {
    id: 11,
    title: '商业动画教科书！万字拆解《疯狂动物城》',
    categoryId: 9,
    parentCategoryId: 3,
    durationSec: 2304,
  },
];

export const SCENARIOS: Array<{ key: Scenario; label: string; description: string }> = [
  { key: 'normal', label: '正常观看', description: '生成一条新的观看事件并完成聚合。' },
  { key: 'duplicate', label: '重复事件', description: '复用已有 eventId，验证幂等跳过。' },
  { key: 'invalid', label: '非法事件', description: '视频不存在，验证拒绝与错误原因。' },
  { key: 'failure', label: '下游失败', description: '模拟写入失败，验证重放只生效一次。' },
  { key: 'late', label: '延迟到达', description: '事件发生在过去日期，补算到对应日期。' },
];
