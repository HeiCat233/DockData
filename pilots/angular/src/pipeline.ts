import { Component, inject, signal, computed, DestroyRef } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import {
  SCENARIOS,
  type Trace,
  type ReconciliationSummary,
  type Video,
  type Scenario,
  type PipelineEventInput,
} from '@dock/contracts';
import { formatDateTime, formatNumber, qualityLabel } from '@shared/format';
import { Api, reason } from './api';
import { Icon, Pill, Loading, Failure } from './ui';

@Component({
  selector: 'dock-pipeline',
  imports: [Icon, Pill, Loading, Failure],
  templateUrl: './pipeline.html',
})
export class Pipeline {
  auth = inject(Api);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private listId = 0;
  private summaryId = 0;
  tab = signal<'pipeline' | 'quality'>('pipeline');
  statusFilter = signal('');
  traces = signal<Trace[]>([]);
  selectedTrace = signal<Trace | null>(null);
  total = signal(0);
  page = signal(1);
  pages = computed(() => Math.max(1, Math.ceil(this.total() / 10)));
  scenarioLoading = signal('');
  replayLoading = signal(false);
  message = signal('');
  error = signal('');
  loading = signal(true);
  recon = signal<ReconciliationSummary | null>(null);
  reconLoading = signal(false);
  reconError = signal('');
  videos = signal<Video[]>([]);
  form: PipelineEventInput = { userId: 'u-demo-1', videoId: 1, type: 'view', watchMs: 60000 };
  SCENARIOS = SCENARIOS;
  JSON = JSON;
  formatDateTime = formatDateTime;
  formatNumber = formatNumber;
  qualityLabel = qualityLabel;
  traceStatusLabel: Record<string, string> = {
    accepted: '已接受',
    duplicate: '幂等跳过',
    rejected: '已拒绝',
    failed: '失败',
  };
  stepStatusLabel: Record<string, string> = {
    ok: '通过',
    skipped: '跳过',
    failed: '失败',
    rejected: '拒绝',
  };
  constructor() {
    const sub = this.route.queryParams.subscribe((q) => {
      this.tab.set(q['tab'] === 'quality' ? 'quality' : 'pipeline');
      const status = Object.hasOwn(this.traceStatusLabel, q['status']) ? q['status'] : '';
      if (this.statusFilter() !== status || !this.listId) {
        this.statusFilter.set(status);
        this.turn(0, true);
      }
    });
    inject(DestroyRef).onDestroy(() => sub.unsubscribe());
    this.auth
      .videos()
      .then((v) => this.videos.set(v.items))
      .catch((e) => this.message.set(reason(e)));
    void this.loadRecon();
  }
  private navigate(tab: string, status: string) {
    void this.router.navigate(['/pipeline'], {
      queryParams: { tab, status: status || null },
      replaceUrl: true,
    });
  }
  changeTab(tab: 'quality' | 'pipeline') {
    this.navigate(tab, this.statusFilter());
  }
  filter(status: string) {
    this.navigate('pipeline', status);
  }
  turn(delta: number, reset = false) {
    this.page.set(reset ? 1 : Math.max(1, Math.min(this.pages(), this.page() + delta)));
    this.selectedTrace.set(null);
    void this.loadTraces();
  }
  selectTrace(trace: Trace) {
    this.selectedTrace.set(trace);
  }
  async loadTraces() {
    const id = ++this.listId;
    this.loading.set(true);
    this.error.set('');
    try {
      const result = await this.auth.traces(this.page(), this.statusFilter());
      if (id !== this.listId) return;
      this.total.set(result.total);
      if (this.page() > this.pages()) {
        this.turn(0);
        return;
      }
      this.traces.set(result.items);
      if (!this.selectedTrace()) this.selectedTrace.set(result.items[0] ?? null);
    } catch (e) {
      if (id === this.listId) this.error.set(reason(e));
    } finally {
      if (id === this.listId) this.loading.set(false);
    }
  }
  private canWrite() {
    if (this.auth.analyst()) return true;
    this.message.set('当前是只读演示，请登录 analyst 账号后操作。');
    this.auth.show();
    return false;
  }
  async loadRecon(run = false) {
    if (run && (!this.canWrite() || this.reconLoading())) return;
    const id = ++this.summaryId;
    this.reconLoading.set(run);
    this.reconError.set('');
    try {
      const result = await this.auth.reconciliation(run);
      if (id !== this.summaryId) return;
      this.recon.set(result);
      if (run) {
        this.auth.refresh();
        this.message.set('对账完成：' + qualityLabel(result.status));
      }
    } catch (e) {
      if (id === this.summaryId) this.reconError.set(reason(e));
    } finally {
      if (id === this.summaryId) this.reconLoading.set(false);
    }
  }
  runRecon() {
    return this.loadRecon(true);
  }
  private async process(key: string, send: () => Promise<Trace>) {
    if (this.scenarioLoading() || !this.canWrite()) return;
    this.scenarioLoading.set(key);
    this.replayLoading.set(key === 'replay');
    this.message.set('');
    try {
      const trace = await send();
      this.auth.refresh();
      this.selectedTrace.set(trace);
      const label = this.traceStatusLabel[trace.status] || trace.status;
      this.message.set(
        key === 'replay'
          ? '重放完成：' + label + '（attempt ' + trace.attempt + '）'
          : key === 'manual'
            ? '已提交事件 ' + trace.eventId + '：' + label
            : '已生成场景「' + SCENARIOS.find((s) => s.key === key)?.label + '」：' + label,
      );
      this.page.set(1);
      await Promise.all([this.loadTraces(), this.loadRecon()]);
    } catch (e) {
      this.message.set(reason(e));
    } finally {
      this.scenarioLoading.set('');
      this.replayLoading.set(false);
    }
  }
  simulate(s: Scenario) {
    return this.process(s, () => this.auth.simulate(s));
  }
  submitEvent() {
    return this.process('manual', () => this.auth.ingest({ ...this.form }));
  }
  replay() {
    const t = this.selectedTrace();
    if (t?.status === 'failed') void this.process('replay', () => this.auth.replay(t.traceId));
  }
}
