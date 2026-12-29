import { Component, computed, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, of, Subscription } from 'rxjs';
import {
  METRIC_KEYS,
  type BreakdownRow,
  type Category,
  type MetricKey,
  type SeriesResponse,
} from '@dock/contracts';
import { METRIC_LABELS, downloadCsv, formatNumber, formatPercent } from '@shared/format';
import { align, colors, dates, lowIsBetter, metricOf, videoFlags } from '@shared/insights';
import { AnalysisService } from './analysis.service';
import { Chart, type Line } from './chart';

interface Filters {
  metric: MetricKey;
  dimension: 'video' | 'category';
  categoryId: string;
  granularity: 'day' | 'week' | 'month';
  range: string;
  compare: string;
  day: string;
}

function initial(q: Record<string, string>): Filters {
  const granularity = q.granularity === 'week' || q.granularity === 'month' ? q.granularity : 'day';
  return {
    metric: METRIC_KEYS.find((k) => k === q.metric) ?? 'watch_count',
    dimension: q.dimension === 'video' ? 'video' : 'category',
    categoryId: q.categoryId || '',
    granularity,
    range: ['7d', '90d'].includes(q.range) ? q.range : '30d',
    compare: q.compare === '0' ? '0' : '1',
    day: granularity === 'day' ? q.day || '' : '',
  };
}

@Component({ selector: 'dock-explore', imports: [Chart, RouterLink], templateUrl: './explore.html' })
export class ExploreComponent {
  private api = inject(AnalysisService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private requests = new Subscription();
  private trends = new Subscription();
  private drawerRequest = new Subscription();
  private cache = new Map<number, SeriesResponse>();
  private dialog = viewChild.required<ElementRef<HTMLDialogElement>>('drawer');
  filters = signal(initial(this.route.snapshot.queryParams));
  metrics = METRIC_KEYS;
  names = METRIC_LABELS;
  colors = colors;
  num = formatNumber;
  pct = formatPercent;
  loading = signal(true);
  error = signal('');
  categories = signal<Category[]>([]);
  categoryError = signal(false);
  series = signal<SeriesResponse | null>(null);
  pool = signal<BreakdownRow[]>([]);
  rows = signal<BreakdownRow[]>([]);
  picked = signal<number[]>([]);
  focus = signal<number | undefined>(undefined);
  anomaly = signal(false);
  sort = signal<'watchCount' | 'completeRate' | 'likeRate'>('watchCount');
  comparing = computed(() => this.picked().length >= 2);
  selected = computed(() => this.picked().flatMap((id) => this.pool().filter((r) => r.id === id)));
  percentage = computed(() => this.filters().metric.endsWith('_rate'));
  labels = computed(() => {
    const s = this.series();
    return s ? dates(s) : [];
  });
  filtered = computed(() => {
    const key = this.sort();
    const only = this.anomaly() && !this.filters().day && this.filters().dimension === 'video';
    return this.rows()
      .filter((r) => !only || videoFlags(r).length > 0)
      .sort((a, b) => (b[key] ?? -1) - (a[key] ?? -1));
  });
  lineLoading = signal(false);
  lineError = signal(false);
  videos = signal<SeriesResponse[]>([]);
  lines = computed<Line[]>(() => {
    const s = this.series(),
      labels = this.labels();
    if (!s) return [];
    if (this.comparing())
      return this.videos().map((v, i) => ({
        name: this.selected()[i].name,
        values: align(labels, v),
      }));
    const result = [{ name: '本期', values: align(labels, s) }];
    if (this.filters().compare === '1' && s.previousPoints.length) {
      // Shift daily dates by the full interval. Weekly/monthly buckets align from the end.
      const shift = Date.parse(s.to) - Date.parse(s.from) + 86400000;
      const previous = new Map(s.previousPoints.map((p) => [Date.parse(p.bucket), p.value]));
      const offset = s.previousPoints.length - labels.length;
      result.push({
        name: '上期',
        values: labels.map((key, i) =>
          s.granularity === 'day'
            ? (previous.get(Date.parse(key) - shift) ?? null)
            : (s.previousPoints[i + offset]?.value ?? null),
        ),
      });
    }
    return result;
  });
  scores = computed(() => this.selected().map((row) => metricOf(row, this.filters().metric)));
  best = computed(() => {
    const valid = this.scores().filter((v): v is number => v !== null);
    return !valid.length
      ? null
      : lowIsBetter(this.filters().metric)
        ? Math.min(...valid)
        : Math.max(...valid);
  });
  detail = signal<BreakdownRow | null>(null);
  detailLines = signal<Line[]>([]);
  detailBusy = signal(false);
  detailError = signal(false);
  flags = computed(() => {
    const row = this.detail();
    return !row || this.filters().day
      ? ''
      : videoFlags(row)
          .map((k) => (k === 'watch_complete_rate' ? '完播率低于 30%' : '点踩率高于 3%'))
          .join(' · ');
  });

  constructor() {
    this.loadCategories();
    let first = true;
    const routeChanges = this.route.queryParams.subscribe((params) => {
      const next = initial(params);
      if (!first && !params['videoId'] && JSON.stringify(next) === JSON.stringify(this.filters()))
        return;
      first = false;
      this.picked.set([]);
      this.anomaly.set(false);
      this.filters.set(next);
      this.load(Number(params['videoId']));
    });
    inject(DestroyRef).onDestroy(() => {
      routeChanges.unsubscribe();
      this.requests.unsubscribe();
      this.trends.unsubscribe();
      this.drawerRequest.unsubscribe();
    });
  }

  loadCategories() {
    this.categoryError.set(false);
    this.api.categories().subscribe({
      next: (items) => this.categories.set(items.flatMap((top) => [top, ...(top.children ?? [])])),
      error: () => this.categoryError.set(true),
    });
  }
  change(patch: Partial<Filters>) {
    const current = this.filters();
    const next = { ...current, ...patch };
    if (next.range !== current.range || next.granularity !== current.granularity) next.day = '';
    if (next.categoryId !== current.categoryId || next.dimension !== current.dimension) {
      this.picked.set([]);
      this.anomaly.set(false);
    }
    this.filters.set(next);
    this.syncUrl();
    this.load();
  }
  private syncUrl() {
    const q = this.filters();
    void this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: { ...q, day: q.day || null, categoryId: q.categoryId || null },
    });
  }
  chooseDay(day: string) {
    if (this.filters().granularity === 'day')
      this.change({ day: this.filters().day === day ? '' : day });
  }
  reset() {
    this.picked.set([]);
    this.anomaly.set(false);
    this.change({ categoryId: '', day: '' });
  }
  private query(): Record<string, string> {
    const { metric, range, granularity, compare, categoryId } = this.filters();
    return { metric, range, granularity, compare, ...(categoryId ? { categoryId } : {}) };
  }
  load(videoId?: number) {
    // Cancel the previous HTTP group before installing a new selection.
    this.requests.unsubscribe();
    this.trends.unsubscribe();
    this.close(false);
    this.cache.clear();
    this.loading.set(true);
    this.error.set('');
    const { day, dimension } = this.filters();
    const q = this.query(),
      detail = { ...q, dimension };
    this.requests = forkJoin({
      series: this.api.series(q),
      full: this.api.breakdown(detail),
      daily: day ? this.api.breakdown({ ...detail, day }) : of(null),
    }).subscribe({
      next: ({ series, full, daily }) => {
        this.series.set(series);
        this.pool.set(full.rows);
        this.rows.set((daily ?? full).rows);
        this.picked.update((ids) => ids.filter((id) => full.rows.some((row) => row.id === id)));
        this.loading.set(false);
        this.loadLines();
        const row = this.rows().find((r) => r.id === videoId);
        if (row && dimension === 'video') this.open(row);
      },
      error: (e) => {
        this.loading.set(false);
        this.error.set(e.error?.error?.message || '请检查数据服务后重试。');
      },
    });
  }
  toggle(id: number) {
    const ids = this.picked();
    if (ids.length >= 4 && !ids.includes(id)) return;
    this.picked.set(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
    this.loadLines();
  }
  private video(id: number) {
    const cached = this.cache.get(id);
    return cached ? of(cached) : this.api.series({ ...this.query(), videoId: String(id), compare: '0' });
  }
  loadLines() {
    this.trends.unsubscribe();
    this.focus.set(undefined);
    this.lineError.set(false);
    this.videos.set([]);
    this.lineLoading.set(this.comparing());
    if (!this.comparing()) return;
    const ids = this.picked();
    this.trends = forkJoin(ids.map((id) => this.video(id))).subscribe({
      next: (lines) => {
        lines.forEach((line, i) => this.cache.set(ids[i], line));
        this.videos.set(lines);
        this.lineLoading.set(false);
      },
      error: () => {
        this.lineLoading.set(false);
        this.lineError.set(true);
      },
    });
  }
  gap(value: number | null) {
    const best = this.best();
    if (best === null || value === null) return '暂无数据';
    const diff = Math.abs(best - value);
    return diff
      ? '相差 ' + (this.percentage() ? +(diff * 100).toFixed(2) + ' 个百分点' : formatNumber(diff))
      : '最优';
  }
  open(row: BreakdownRow) {
    if (this.filters().dimension === 'category') {
      this.change({ categoryId: String(row.id), dimension: 'video' });
      return;
    }
    if (this.comparing() && this.picked().includes(row.id))
      this.focus.set(this.picked().indexOf(row.id));
    this.drawerRequest.unsubscribe();
    this.detail.set(row);
    this.detailBusy.set(true);
    this.detailError.set(false);
    this.detailLines.set([]);
    const dialog = this.dialog().nativeElement;
    if (!dialog.open) dialog.showModal();
    this.drawerRequest = this.video(row.id).subscribe({
      next: (s) => {
        this.cache.set(row.id, s);
        this.detailLines.set([
          { name: this.names[this.filters().metric], values: align(this.labels(), s) },
        ]);
        this.detailBusy.set(false);
      },
      error: () => {
        this.detailBusy.set(false);
        this.detailError.set(true);
      },
    });
  }
  close(sync = true) {
    this.drawerRequest.unsubscribe();
    if (!this.detail()) return;
    this.dialog().nativeElement.close();
    this.detail.set(null);
    if (sync && this.route.snapshot.queryParams['videoId']) this.syncUrl();
  }
  exportRows() {
    const q = this.filters(),
      s = this.series();
    if (!s || this.loading() || this.error()) return;
    downloadCsv('dock-explore-' + q.dimension + '.csv', [
      [
        '统计区间',
        '维度ID',
        '名称',
        '观看数',
        '点赞数',
        '点踩数',
        '完播数',
        '点赞率',
        '点踩率',
        '完播率',
      ],
      ...this.filtered().map((r) => [
        q.day || s.from + ' ~ ' + s.to,
        r.id,
        r.name,
        r.watchCount,
        r.likeCount,
        r.dislikeCount,
        r.completeCount,
        r.likeRate,
        r.dislikeRate,
        r.completeRate,
      ]),
    ]);
  }
  exportComparison() {
    if (!this.comparing() || this.loading() || this.error() || this.lineLoading() || this.lineError())
      return;
    downloadCsv('dock-compare-' + this.filters().metric + '.csv', [
      ['日期 / ' + this.names[this.filters().metric], ...this.selected().map((r) => r.name)],
      ['区间汇总', ...this.scores()],
      ...this.labels().map((date, i) => [date, ...this.lines().map((line) => line.values[i])]),
    ]);
  }
}
