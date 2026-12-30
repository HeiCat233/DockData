import { Component, computed, inject, input, signal, viewChild, ElementRef } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Chart } from './chart';
import { Api, reason } from './api';

const titles = {
  views: '播放量',
  likes: '点赞量',
  comments: '评论量',
  shares: '分享量',
  posts: '投稿量',
  five: '5 秒完播率',
  bounce: '2 秒跳出率',
  clicks: '封面点击率',
  seconds: '平均播放时长',
  complete: '完播率',
  saves: '收藏量',
  likeRate: '点赞率',
  saveRate: '收藏率',
  visits: '主页访问量',
  fans: '粉丝增量',
};
type Metric = keyof typeof titles;
type Row = { date: string } & Partial<Record<Metric, number | null>>;
type Work = Row & { type: string; name: string };
type Data = { days: Row[]; items: Work[] };
type Alert = { title: string; detail: string; work?: Work; date?: string };
const pct: Metric[] = ['five', 'bounce', 'clicks', 'complete', 'likeRate', 'saveRate'];
function value(r: Row, k: Metric) {
  if (k === 'likeRate' || k === 'saveRate') {
    const n = r[k === 'likeRate' ? 'likes' : 'saves'];
    return n != null && n >= 0 && r.views && r.views > 0 ? n / r.views : null;
  }
  return r[k] ?? null;
}
function fmt(v: number | null, k: Metric) {
  if (v === null) return '—';
  if (pct.includes(k)) return (v * 100).toFixed(2) + '%';
  return k === 'seconds' ? v.toFixed(2) + ' 秒' : v.toLocaleString('zh-CN');
}
function median(ns: number[]) {
  ns.sort((a, b) => a - b);
  return (ns[Math.floor((ns.length - 1) / 2)] + ns[Math.floor(ns.length / 2)]) / 2;
}
function dateShift(date: string, n: number) {
  return new Date(Date.parse(date) + 86400000 * n).toISOString().slice(0, 10);
}
export function warnings(data: Data) {
  const alerts: Alert[] = [];
  for (const w of data.items) {
    if ((w.views ?? 0) < 100) continue;
    const metrics: Metric[] = w.type === '视频' ? ['complete', 'likeRate'] : ['likeRate', 'saveRate'];
    for (const k of metrics) {
      const current = value(w, k);
      const peers = data.items
        .filter((v) => v !== w && v.type === w.type && (v.views ?? 0) >= 100)
        .map((v) => value(v, k))
        .filter((n): n is number => n !== null);
      if (current === null || peers.length < 5) continue;
      const middle = median(peers);
      if (middle > 0 && current < middle * 0.7)
        alerts.push({
          title: w.name + ' · ' + titles[k] + '偏低',
          work: w,
          detail:
            fmt(current, k) +
            '，低于同类中位数 ' +
            fmt(middle, k) +
            ' 的 70%（参照 ' +
            peers.length +
            ' 条' +
            w.type +
            '）',
        });
    }
  }
  const byDate = new Map(data.days.map((d) => [d.date, d]));
  for (const d of data.days) {
    const week = Array.from({ length: 7 }, (_, i) => byDate.get(dateShift(d.date, -i - 1)));
    if (d.views == null || d.views < 0 || week.some((r) => r?.views == null || r.views < 0)) continue;
    const mean = week.reduce((n, r) => n + r!.views!, 0) / 7;
    if (Math.abs(d.views - mean) >= 20 && (d.views >= mean * 2 || d.views <= mean / 2))
      alerts.unshift({
        date: d.date,
        title: d.date + ' · 播放量' + (d.views > mean ? '上升' : '下降'),
        detail: '当日 ' + d.views + ' 次，前 7 日均值 ' + mean.toFixed(1) + ' 次',
      });
    if (
      d.views >= 100 &&
      d.likes != null &&
      d.likes >= 0 &&
      week.every((r) => r!.likes != null && r!.likes! >= 0) &&
      mean * 7 >= 100
    ) {
      const base = week.reduce((n, r) => n + r!.likes!, 0) / (mean * 7);
      if (d.likes / d.views < base * 0.7)
        alerts.unshift({
          date: d.date,
          title: d.date + ' · 点赞率下降',
          detail:
            fmt(d.likes / d.views, 'likeRate') +
            '，低于前 7 日点赞率 ' +
            fmt(base, 'likeRate') +
            ' 的 70%',
        });
    }
  }
  return alerts;
}

@Component({
  selector: 'dock-creator',
  imports: [Chart, RouterLink],
  templateUrl: './creator.html',
  styleUrl: './creator.css',
})
export class Creator {
  page = input.required<string>();
  api = inject(Api);
  router = inject(Router);
  dialog = viewChild.required<ElementRef<HTMLDialogElement>>('panel');
  data = signal<Data>({ days: [], items: [] });
  busy = signal(false);
  error = signal('');
  message = signal('');
  range = signal(90);
  selected = signal('');
  metric = signal<Metric>('views');
  sort = signal<Metric>('views');
  type = signal('全部');
  chosen = signal<string[]>([]);
  titles = titles;
  pct = pct;
  fmt = fmt;
  value = value;
  totals: Metric[] = ['views', 'likes', 'comments', 'shares', 'posts'];
  trends: Metric[] = [...this.totals, 'five', 'bounce', 'clicks', 'seconds'];
  comparisons: Metric[] = [
    'views',
    'likes',
    'likeRate',
    'saves',
    'saveRate',
    'comments',
    'shares',
    'complete',
    'five',
    'bounce',
    'seconds',
    'clicks',
    'visits',
    'fans',
  ];
  alerts = computed(() => warnings(this.data()));
  issues = computed(() => {
    const issues: string[] = [];
    for (const r of [...this.data().days, ...this.data().items]) {
      const label = 'name' in r ? r.name : r.date;
      const missing: string[] = [];
      for (const [k, v] of Object.entries(r)) {
        if (v === null) missing.push(titles[k as Metric]);
        if (typeof v === 'number' && v < 0 && k !== 'fans')
          issues.push(label + ' · ' + titles[k as Metric] + ' ' + v + '，保留原值，请核对');
      }
      if (missing.length) issues.push(label + ' · 缺少' + missing.join('、'));
    }
    const days = this.data().days;
    for (let i = 1; i < days.length; i++) {
      if (dateShift(days[i - 1].date, 1) !== days[i].date)
        issues.push(days[i - 1].date + ' 与 ' + days[i].date + ' 之间缺少日报');
    }
    return issues;
  });
  days = computed(() => {
    const source = this.data().days;
    if (!source.length) return [];
    const end = source[source.length - 1].date;
    const byDate = new Map(source.map((d) => [d.date, d]));
    return Array.from({ length: this.range() }, (_, i): Row => {
      const date = dateShift(end, i - this.range() + 1);
      return byDate.get(date) ?? { date };
    }).filter((d) => d.date >= source[0].date);
  });
  labels = computed(() => this.days().map((d) => d.date));
  lines = computed(() => [
    {
      name: titles[this.metric()],
      values: this.days().map((d) => {
        const n = value(d, this.metric());
        return n !== null && n < 0 ? null : n;
      }),
    },
  ]);
  focus = computed(() => this.days().find((d) => d.date === this.selected()) ?? this.days().at(-1));
  total(k: Metric) {
    const ns = this.days()
      .map((d) => value(d, k))
      .filter((n): n is number => n !== null);
    return ns.length ? ns.reduce((a, b) => a + b, 0) : null;
  }
  ranking = computed(() =>
    this.data()
      .items.filter((w) => w.views != null && w.views >= 0)
      .sort((a, b) => b.views! - a.views!)
      .slice(0, 5),
  );
  showWork(w: Work) {
    this.type.set('全部');
    this.chosen.set([w.name]);
    this.router.navigateByUrl('/explore');
  }
  works = computed(() =>
    this.data()
      .items.filter((w) => this.type() === '全部' || w.type === this.type())
      .sort((a, b) => (value(b, this.sort()) ?? -Infinity) - (value(a, this.sort()) ?? -Infinity)),
  );
  columns = computed(() =>
    Array.from(new Set<Metric>([this.sort(), 'views', 'likeRate', 'saves', 'complete'])),
  );
  compare = computed(() =>
    this.chosen()
      .map((n) => this.data().items.find((w) => w.name === n)!)
      .filter(Boolean),
  );
  width(w: Work, k: Metric, rows: Work[]) {
    return Math.max(
      0,
      ((value(w, k) ?? 0) / Math.max(0.000001, ...rows.map((r) => value(r, k) ?? 0))) * 100,
    );
  }
  toggle(w: Work) {
    this.chosen.update((a) =>
      a.includes(w.name) ? a.filter((n) => n !== w.name) : a.length < 4 ? [...a, w.name] : a,
    );
  }
  openAlerts() {
    this.dialog().nativeElement.showModal();
  }
  follow(a: Alert) {
    this.dialog().nativeElement.close();
    if (a.work) {
      this.type.set(a.work.type);
      this.chosen.set([a.work.name]);
      this.router.navigateByUrl('/explore');
    } else if (a.date) {
      this.range.set(
        Math.max(
          90,
          Math.ceil((Date.parse(this.data().days.at(-1)!.date) - Date.parse(a.date)) / 86400000) + 1,
        ),
      );
      this.metric.set(a.title.includes('点赞') ? 'likes' : 'views');
      this.selected.set(a.date);
      this.router.navigateByUrl('/report');
    }
  }
  constructor() {
    void this.load();
  }
  async load(input?: HTMLInputElement) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const files = Array.from(input?.files ?? []);
      if (
        input &&
        (!files.length ||
          files.length > 10 ||
          files.reduce((n, f) => n + f.size, 0) > 740000 ||
          files.some((f) => !f.name.toLowerCase().endsWith('.xlsx') || f.size > 600000))
      )
        throw new Error('请选择 1–10 个 XLSX 文件，单份最多 600 KB，合计最多 740 KB');
      const contents = await Promise.all(
        files.map(async (f) => {
          let s = '';
          for (const byte of new Uint8Array(await f.arrayBuffer())) s += String.fromCharCode(byte);
          return btoa(s);
        }),
      );
      const result = await this.api.creator<
        Data & { added: number; updated: number; unchanged: number }
      >(input ? contents : undefined);
      this.data.set(result);
      if (input) {
        this.message.set(
          '新增 ' +
            result.added +
            ' 条，更新 ' +
            result.updated +
            ' 条，跳过重复 ' +
            result.unchanged +
            ' 条',
        );
        this.chosen.set([]);
        this.selected.set('');
      }
    } catch (e) {
      this.error.set(e instanceof Error && e.message.startsWith('请选择') ? e.message : reason(e));
    } finally {
      this.busy.set(false);
      if (input) input.value = '';
    }
  }
  csv() {
    const lines = [
      ['日期', ...this.trends.map((k) => titles[k])],
      ...this.days().map((d) => [
        d.date,
        ...this.trends.map((k) => {
          const n = value(d, k);
          return n === null ? '' : this.pct.includes(k) ? fmt(n, k) : String(n);
        }),
      ]),
    ];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob(['\uFEFF' + lines.map((r) => r.join(',')).join('\r\n')], { type: 'text/csv' }),
    );
    a.download = '抖音日报-' + this.labels().at(-1) + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
}
