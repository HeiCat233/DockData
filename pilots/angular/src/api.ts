import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type {
  AuthUser,
  LoginResponse,
  ReportOverview,
  DiagnosisResponse,
  Trace,
  Video,
  ReconciliationSummary,
  Scenario,
  PipelineEventInput,
  RuleConfig,
  RuleListResponse,
  RuleVersion,
  RuleImpact,
} from '@dock/contracts';

export function reason(e: unknown) {
  return e instanceof HttpErrorResponse
    ? e.error?.error?.message || '无法访问接口，请检查服务后重试。'
    : '操作失败，请重试。';
}
@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);
  user = signal<AuthUser | null>(null);
  analyst = computed(() => this.user()?.role === 'analyst');
  loginOpen = signal(false);
  revision = signal(0);
  private sessionId = 0;
  show() {
    this.loginOpen.set(true);
  }
  refresh() {
    this.revision.update((n) => n + 1);
  }
  private async request<T>(
    url: string,
    body?: unknown,
    params: Record<string, string | number> = {},
    method = body === undefined ? 'GET' : 'POST',
  ) {
    try {
      const result = await firstValueFrom(
        this.http.request<{ data: T }>(method, '/api/' + url, { body, params }),
      );
      return result.data;
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 401 && url !== 'auth/login') {
        this.user.set(null);
        this.show();
      }
      throw e;
    }
  }
  async me() {
    const id = ++this.sessionId;
    try {
      const result = await this.request<{ user: AuthUser | null }>('auth/me');
      if (id === this.sessionId) this.user.set(result.user);
    } catch {
      if (id === this.sessionId) this.user.set(null);
    }
  }
  async login(username: string, password: string) {
    ++this.sessionId;
    const result = await this.request<LoginResponse>('auth/login', { username, password });
    this.user.set(result.user);
    this.loginOpen.set(false);
  }
  async logout() {
    ++this.sessionId;
    await this.request('auth/logout', undefined, {}, 'POST');
    this.user.set(null);
  }
  creator<T>(files?:string[]) {
    return files ? this.request<T>('creator/import',{files}) : this.request<T>('creator');
  }
  overview(params: Record<string, string>) {
    return this.request<ReportOverview>('report/overview', undefined, params);
  }
  diagnosis(params: Record<string, string>) {
    return this.request<DiagnosisResponse>('report/diagnosis', undefined, params, 'POST');
  }
  videos() {
    return this.request<{ items: Video[] }>('catalog/videos', undefined, { pageSize: 100 });
  }
  traces(page: number, status: string) {
    return this.request<{ items: Trace[]; total: number }>('pipeline/traces', undefined, {
      page,
      pageSize: 10,
      ...(status ? { status } : {}),
    });
  }
  simulate(scenario: Scenario) {
    return this.request<Trace>('pipeline/simulate', { scenario });
  }
  ingest(input: PipelineEventInput) {
    return this.request<Trace>('pipeline/events', input);
  }
  replay(id: string) {
    return this.request<Trace>(
      'pipeline/traces/' + encodeURIComponent(id) + '/replay',
      undefined,
      {},
      'POST',
    );
  }
  reconciliation(run = false) {
    return this.request<ReconciliationSummary>(
      run ? 'reconciliation/runs' : 'reconciliation/summary',
      undefined,
      {},
      run ? 'POST' : 'GET',
    );
  }
  rules() {
    return this.request<RuleListResponse>('rules');
  }
  impact(id: number, config: RuleConfig) {
    return this.request<RuleImpact>('rules/' + id + '/impact', config);
  }
  draft(config: RuleConfig) {
    return this.request<RuleVersion>('rules/draft', config);
  }
  publish(id: number) {
    return this.request<{ active: RuleVersion; recalculated: { aggregates: number } }>(
      'rules/' + id + '/publish',
      undefined,
      {},
      'POST',
    );
  }
  recalculate(ruleVersionId: number) {
    return this.request<{ result: unknown }>('pipeline/recalculate', { ruleVersionId });
  }
}
