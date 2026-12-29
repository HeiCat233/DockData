import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { formatNumber, formatPercent } from '@shared/format';
import { colors } from '@shared/insights';

export interface Line {
  name: string;
  values: (number | null)[];
}
let chartId = 0;

@Component({ selector: 'dock-chart', templateUrl: './chart.html' })
export class Chart {
  labels = input.required<string[]>();
  lines = input.required<Line[]>();
  percent = input(false);
  selected = input('');
  selectable = input(false);
  highlight = input<number>();
  height = input(250);
  picked = output<string>();
  uid = 'plot' + ++chartId;
  colors = colors;
  width = signal(800);
  active = signal<number | null>(null);
  left = computed(() => (this.width() < 400 ? 40 : 54));
  bottom = computed(() => this.height() - 30);
  marker = computed(() => this.labels().indexOf(this.selected()));
  values = computed(() =>
    this.lines()
      .flatMap((l) => l.values)
      .filter((v): v is number => v !== null),
  );
  max = computed(() => {
    const factor = this.percent() ? 100 : 1;
    const raw = Math.max(1, ...this.values().map((v) => v * factor)) / 4;
    const unit = 10 ** Math.floor(Math.log10(raw));
    const step = Math.ceil(raw / unit) * unit;
    return 4 * (this.percent() ? step / 100 : Math.max(1, step));
  });
  ticks = computed(() => {
    const last = this.labels().length - 1;
    const n = Math.min(last + 1, Math.max(2, Math.floor((this.width() - this.left()) / 88)));
    return Array.from({ length: n }, (_, i) => Math.round((i * last) / Math.max(1, n - 1)));
  });
  // Keep gaps for missing days. A measured zero still belongs to the line.
  plots = computed(() =>
    this.lines().map((line) => {
      const chunks: { x: number; y: number }[][] = [];
      line.values.forEach((v, i) => {
        if (v === null) return;
        if (i === 0 || line.values[i - 1] === null) chunks.push([]);
        chunks[chunks.length - 1].push({ x: this.x(i), y: this.y(v) });
      });
      return chunks.map((points) => {
        const path = 'M' + points.map((p) => p.x + ',' + p.y).join(' L');
        return { path, points, area: path + ' V' + this.bottom() + ' H' + points[0].x + ' Z' };
      });
    }),
  );
  constructor() {
    const resize = new ResizeObserver(([e]) => this.width.set(Math.max(160, e.contentRect.width)));
    resize.observe(inject(ElementRef).nativeElement);
    inject(DestroyRef).onDestroy(() => resize.disconnect());
  }
  x(i: number) {
    return (
      this.left() +
      (this.width() - this.left() - 14) *
        (this.labels().length === 1 ? 0.5 : i / (this.labels().length - 1))
    );
  }
  y(value: number) {
    return this.bottom() - ((this.bottom() - 12) * value) / this.max();
  }
  fmt(v: number | null) {
    return this.percent() ? formatPercent(v) : formatNumber(v);
  }
  tick(k: number) {
    const v = (this.max() * k) / 4;
    return this.percent() ? +(100 * v).toFixed(2) + '%' : v >= 1000 ? +(v / 1000).toFixed(2) + 'k' : v;
  }
  tip(i: number) {
    return Math.max(
      0,
      Math.min(this.width() - 155, this.x(i) + (this.x(i) > this.width() / 2 ? -166 : 14)),
    );
  }
  point(index: number) {
    this.active.set(Math.max(0, Math.min(this.labels().length - 1, index)));
  }
  move(e: MouseEvent) {
    const rect = (e.currentTarget as SVGElement).getBoundingClientRect();
    const x = ((e.clientX - rect.left) * this.width()) / rect.width;
    this.point(
      Math.round(((x - this.left()) / (this.width() - this.left() - 14)) * (this.labels().length - 1)),
    );
  }
  choose() {
    const i = this.active();
    if (this.selectable() && i !== null && this.labels()[i]) this.picked.emit(this.labels()[i]);
  }
}
