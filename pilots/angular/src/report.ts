import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { ReportOverview, DiagnosisResponse, Category } from '@dock/contracts';
import { formatDateTime, formatNumber, formatPercent, downloadCsv, qualityLabel } from '@shared/format';
import { Api, reason } from './api';
import { AnalysisService } from './analysis.service';
import { Icon, Kpi, Pill, Loading, Failure } from './ui';
import { Chart } from './chart';

@Component({
  selector: 'dock-report',
  imports: [Chart, Icon, Kpi, Pill, Loading, Failure, RouterLink],
  templateUrl: './report.html',
})
export class Report {
  private api = inject(Api);
  private router = inject(Router);
  private params = inject(ActivatedRoute).snapshot.queryParams;
  private version = 0;
  q = signal({
    range: ['7d', '90d'].includes(this.params['range']) ? String(this.params['range']) : '30d',
    granularity: ['week', 'month'].includes(this.params['granularity'])
      ? String(this.params['granularity'])
      : 'day',
    categoryId: String(this.params['categoryId'] || ''),
    compare: this.params['compare'] === '0' ? '0' : '1',
  });
  overview = signal<ReportOverview | null>(null);
  diagnosis = signal<DiagnosisResponse | null>(null);
  loading = signal(true);
  error = signal('');
  copied = signal(false);
  diagnosisLoading = signal(false);
  categories = signal<Category[]>([]);
  categoryOptions = computed(() => [
    { value: '', label: '全部分类' },
    ...this.categories()
      .flatMap((top) => [top, ...(top.children ?? [])])
      .map((c) => ({ value: String(c.id), label: (c.level === 2 ? '　' : '') + c.name })),
  ]);
  formatDateTime = formatDateTime;
  formatNumber = formatNumber;
  formatPercent = formatPercent;
  qualityLabel = qualityLabel;
  metrics = [
    { field: 'watchCount', key: 'watch_count', label: '观看量', icon: 'play' },
    { field: 'completeRate', key: 'watch_complete_rate', label: '完播率', icon: 'check' },
    { field: 'likeRate', key: 'watch_like_rate', label: '点赞率', icon: 'like' },
    { field: 'dislikeRate', key: 'watch_dislike_rate', label: '点踩率', icon: 'dislike' },
  ] as const;
  totals = [
    { field: 'completeCount', key: 'watch_complete_count', label: '完播量' },
    { field: 'likeCount', key: 'watch_like_count', label: '点赞量' },
    { field: 'dislikeCount', key: 'watch_dislike_count', label: '点踩量' },
  ] as const;
  periods = ['day', 'week', 'month'] as const;
  periodNames = { day: '日', week: '周', month: '月' };
  private trend = computed(() => this.overview()?.trend ?? []);
  labels = computed(() => this.trend().map((p) => p.bucket));
  lines = computed(() => [
    { name: '观看量', values: this.trend().map((p) => p.watchCount) },
    { name: '完播量', values: this.trend().map((p) => p.completeCount) },
  ]);
  sparks = computed(() => ({
    watchCount: this.lines()[0].values,
    completeRate: this.trend().map((p) => p.completeRate),
    likeRate: this.trend().map((p) => p.likeRate),
    dislikeRate: this.trend().map((p) => p.dislikeRate),
  }));
  constructor() {
    firstValueFrom(inject(AnalysisService).categories())
      .then((items) => this.categories.set(items))
      .catch(() => this.categories.set([]));
    void this.load();
  }
  delta(current: number | null, previous?: number | null) {
    return current == null || !previous
      ? null
      : Math.round(((current - previous) / previous) * 1000) / 10;
  }
  filterCategory(id: number) {
    this.change({ categoryId: this.q().categoryId === String(id) ? '' : String(id) });
  }
  private query() {
    const { categoryId, ...other } = this.q();
    return { ...other, ...(categoryId ? { categoryId } : {}) };
  }
  change(patch: Partial<ReturnType<Report['q']>>) {
    this.q.update((v) => ({ ...v, ...patch }));
    void this.router.navigate(['/report'], { queryParams: this.query(), replaceUrl: true });
    void this.load();
  }
  goExplore(videoId?: number, metric?: string) {
    void this.router.navigate(['/explore'], {
      queryParams: { ...this.query(), videoId, metric, dimension: videoId ? 'video' : undefined },
    });
  }
  goDay(day: string) {
    void this.router.navigate(['/explore'], {
      queryParams: { ...this.query(), day, dimension: 'video' },
    });
  }
  async load() {
    const id = ++this.version;
    this.loading.set(true);
    this.error.set('');
    this.diagnosis.set(null);
    this.diagnosisLoading.set(false);
    try {
      const result = await this.api.overview(this.query());
      if (id === this.version) this.overview.set(result);
    } catch (e) {
      if (id === this.version) this.error.set(reason(e));
    } finally {
      if (id === this.version) this.loading.set(false);
    }
  }
  async runDiagnosis() {
    const id = this.version;
    this.diagnosisLoading.set(true);
    try {
      const result = await this.api.diagnosis(this.query());
      if (id !== this.version) return;
      this.diagnosis.set(result);
      requestAnimationFrame(() =>
        document.querySelector('.diagnosis-panel')?.scrollIntoView({ block: 'start' }),
      );
    } catch (e) {
      if (id === this.version) this.error.set(reason(e));
    } finally {
      if (id === this.version) this.diagnosisLoading.set(false);
    }
  }
  async copyLink() {
    try {
      await navigator.clipboard.writeText(location.href);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1800);
    } catch {
      window.prompt('复制当前报告链接', location.href);
    }
  }
  exportCsv() {
    downloadCsv('dock-report.csv', [
      ['日期', '观看数', '点赞数', '点踩数', '完播数', '点赞率', '点踩率', '完播率'],
      ...this.trend().map((p) => [
        p.bucket,
        p.watchCount,
        p.likeCount,
        p.dislikeCount,
        p.completeCount,
        p.likeRate,
        p.dislikeRate,
        p.completeRate,
      ]),
    ]);
  }
}
