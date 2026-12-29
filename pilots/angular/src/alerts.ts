import { Component, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { notices, type Notice } from '@shared/insights';
import { Api } from './api';
import { AnalysisService } from './analysis.service';

@Component({
  selector: 'dock-alerts',
  template: ` <button
      class="icon-button bell"
      aria-haspopup="dialog"
      aria-label="预警中心"
      (click)="panel.showModal(); refresh()"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M5 10a7 7 0 0 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7M10 21h4" />
      </svg>
      @if (failed() || items().length) {
        <span class="bell-count">{{ failed() ? '!' : items().length }}</span>
      }
    </button>
    <dialog #panel class="alerts" aria-labelledby="notice-title" (click)="panel.close()">
      <div class="notice-body" (click)="$event.stopPropagation()">
        <div class="panel-heading">
          <h2 id="notice-title">预警中心</h2>
          <button class="icon-button" aria-label="关闭预警" (click)="panel.close()">×</button>
        </div>
        <div class="alert-period">
          全站 · 近 {{ range().slice(0, -1) }} 天
          <button class="text-link button-link" [disabled]="loading()" (click)="refresh()">
            重新检测
          </button>
        </div>
        <p class="muted small">{{ period() }} · 比例预警至少需 100 次观看</p>
        @if (loading()) {
          <p role="status">正在检测…</p>
        } @else if (failed()) {
          <p role="alert">数据加载失败，请重新检测。</p>
        } @else if (!items().length) {
          <p>当前未发现符合规则的异常。</p>
        }
        @for (item of items(); track $index) {
          <button class="notice-row" (click)="panel.close(); follow(item)">
            <span [class]="item.critical ? 'critical' : 'warning'"
              >{{ item.critical ? '严重' : '提醒' }} · {{ item.scope }}</span
            >
            <strong>{{ item.title }}</strong
            ><small>{{ item.detail }}</small>
          </button>
        }
      </div>
    </dialog>`,
})
export class Alerts {
  private api = inject(Api);
  private analysis = inject(AnalysisService);
  private router = inject(Router);
  private version = 0;
  range = computed(() => {
    const range = this.router.lastSuccessfulNavigation()?.finalUrl?.queryParams['range'];
    return range === '7d' || range === '90d' ? range : '30d';
  });
  period = signal('');
  items = signal<Notice[]>([]);
  loading = signal(false);
  failed = signal(false);
  constructor() {
    effect(() => {
      this.router.lastSuccessfulNavigation();
      this.api.revision();
      void this.refresh();
    });
  }
  async refresh() {
    const id = ++this.version;
    this.loading.set(true);
    this.failed.set(false);
    this.items.set([]);
    this.period.set('');
    const q = { range: this.range(), compare: '1' };
    try {
      const [report, videos] = await Promise.all([
        this.api.overview(q),
        firstValueFrom(this.analysis.breakdown({ ...q, dimension: 'video' })),
      ]);
      if (id !== this.version) return;
      this.period.set(report.range.from + ' 至 ' + report.range.to);
      this.items.set(notices(report, videos.rows));
    } catch {
      if (id === this.version) this.failed.set(true);
    } finally {
      if (id === this.version) this.loading.set(false);
    }
  }
  follow(item: Notice) {
    if (item.destination)
      void this.router.navigate(['/pipeline'], {
        queryParams: item.destination === 'quality' ? { tab: 'quality' } : { status: 'failed' },
      });
    else
      void this.router.navigate(['/explore'], {
        queryParams: {
          metric: item.metric,
          range: this.range(),
          videoId: item.videoId,
          dimension: item.videoId ? 'video' : 'category',
        },
      });
  }
}
