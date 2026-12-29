import type {
  AuthUser,
  BreakdownResponse,
  DiagnosisResponse,
  LoginResponse,
  MetricKey,
  PipelineEventInput,
  RangeKey,
  ReconciliationSummary,
  ReportOverview,
  RuleConfig,
  RuleImpact,
  RuleListResponse,
  RuleVersion,
  Scenario,
  SeriesResponse,
  Trace,
  Video,
  Category,
} from '@dock/contracts';
import { apiRequest } from './client';

export interface OverviewQuery {
  range?: RangeKey | string;
  granularity?: 'day' | 'week' | 'month';
  categoryId?: string;
  compare?: string;
}

export interface SeriesQuery extends OverviewQuery {
  metric?: MetricKey | string;
  videoId?: string;
}

export interface BreakdownQuery extends OverviewQuery {
  day?: string;
  metric?: MetricKey | string;
  dimension?: 'category' | 'video';
}

export interface TraceListResponse {
  items: Trace[];
  total: number;
  page: number;
  pageSize: number;
}

export interface VideoListResponse {
  items: Video[];
  total: number;
  page: number;
  pageSize: number;
}

export const api = {
  health: () => apiRequest<{ status: string; db: string; time: string }>('/health'),
  login: (username: string, password: string) =>
    apiRequest<LoginResponse>('/auth/login', { method: 'POST', body: { username, password } }),
  logout: () => apiRequest<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  me: () => apiRequest<{ user: AuthUser | null }>('/auth/me'),

  categories: () => apiRequest<Category[]>('/catalog/categories'),
  videos: (query?: Record<string, string | number | undefined>) =>
    apiRequest<VideoListResponse>('/catalog/videos', { query }),
  video: (id: number) => apiRequest<Video>(`/catalog/videos/${id}`),

  overview: (query: OverviewQuery) => apiRequest<ReportOverview>('/report/overview', { query: query as never }),
  series: (query: SeriesQuery) => apiRequest<SeriesResponse>('/analysis/series', { query: query as never }),
  breakdown: (query: BreakdownQuery) =>
    apiRequest<BreakdownResponse>('/analysis/breakdown', { query: query as never }),
  diagnosis: (query: OverviewQuery) =>
    apiRequest<DiagnosisResponse>('/report/diagnosis', { method: 'POST', query: query as never }),

  traces: (query?: { status?: string; page?: number; pageSize?: number }) =>
    apiRequest<TraceListResponse>('/pipeline/traces', { query: query as never }),
  trace: (traceId: string) => apiRequest<Trace>(`/pipeline/traces/${traceId}`),
  simulate: (scenario: Scenario) =>
    apiRequest<Trace>('/pipeline/simulate', { method: 'POST', body: { scenario } }),
  ingest: (body: PipelineEventInput) => apiRequest<Trace>('/pipeline/events', { method: 'POST', body }),
  replay: (traceId: string) =>
    apiRequest<Trace>(`/pipeline/traces/${traceId}/replay`, { method: 'POST' }),

  reconciliation: () => apiRequest<ReconciliationSummary>('/reconciliation/summary'),
  runReconciliation: () => apiRequest<ReconciliationSummary>('/reconciliation/runs', { method: 'POST' }),

  rules: () => apiRequest<RuleListResponse>('/rules'),
  draftRule: (config: RuleConfig) => apiRequest<RuleVersion>('/rules/draft', { method: 'POST', body: config }),
  previewImpact: (id: number, config: RuleConfig) =>
    apiRequest<RuleImpact>(`/rules/${id}/impact`, { method: 'POST', body: config }),
  publishRule: (id: number) =>
    apiRequest<{ active: RuleVersion; recalculated: { events: number; aggregates: number } }>(`/rules/${id}/publish`, { method: 'POST' }),
  recalculate: (ruleVersionId?: number) =>
    apiRequest<{ jobId: string; status: string; result: unknown }>('/pipeline/recalculate', {
      method: 'POST',
      body: { ruleVersionId },
    }),

  resetDemo: () => apiRequest<{ ok: boolean }>('/ops/reset-demo', { method: 'POST' }),
};
