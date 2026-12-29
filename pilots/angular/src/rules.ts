import { Component, inject, signal } from '@angular/core';
import {
  DEFAULT_RULE_CONFIG,
  type RuleListResponse,
  type RuleConfig,
  type RuleImpact,
  type RuleVersion,
} from '@dock/contracts';
import { formatDateTime, formatNumber } from '@shared/format';
import { Api, reason } from './api';
import { Pill, Loading, Failure } from './ui';

@Component({ selector: 'dock-rules', imports: [Pill, Loading, Failure], templateUrl: './rules.html' })
export class Rules {
  auth = inject(Api);
  data = signal<RuleListResponse | null>(null);
  edit = signal<RuleConfig>({ ...DEFAULT_RULE_CONFIG });
  busy = signal(false);
  loading = signal(true);
  error = signal('');
  message = signal('');
  impact = signal<RuleImpact | null>(null);
  private draft: RuleVersion | null = null;
  formatDateTime = formatDateTime;
  formatNumber = formatNumber;
  constructor() {
    void this.load();
  }
  async load() {
    this.loading.set(true);
    this.error.set('');
    try {
      const data = await this.auth.rules();
      this.data.set(data);
      this.edit.set({ ...data.active.config });
    } catch (e) {
      this.error.set(reason(e));
    } finally {
      this.loading.set(false);
    }
  }
  modify(key: keyof RuleConfig, value: number) {
    this.edit.update((c) => ({ ...c, [key]: value }));
    this.impact.set(null);
    this.draft = null;
    this.message.set('');
  }
  private async execute(task: (id: number) => Promise<void>, write = true) {
    const data = this.data();
    if (this.busy() || !data) return;
    if (write && !this.auth.analyst()) {
      this.auth.show();
      return;
    }
    this.busy.set(true);
    this.message.set('');
    try {
      await task(data.active.id);
    } catch (e) {
      this.message.set(reason(e));
    } finally {
      this.busy.set(false);
    }
  }
  preview() {
    return this.execute(async (id) => this.impact.set(await this.auth.impact(id, this.edit())), false);
  }
  saveDraft() {
    return this.execute(async () => {
      this.draft = await this.auth.draft(this.edit());
      this.message.set('已保存草稿 v' + this.draft.version + '（未发布）。');
      this.data.set(await this.auth.rules());
    });
  }
  publish() {
    return this.execute(async () => {
      this.draft ??= await this.auth.draft(this.edit());
      const result = await this.auth.publish(this.draft.id);
      this.draft = null;
      this.impact.set(null);
      this.auth.refresh();
      this.edit.set({ ...result.active.config });
      this.message.set(
        '已发布 v' +
          result.active.version +
          ' 并重算 ' +
          result.recalculated.aggregates +
          ' 个聚合单元。',
      );
      await this.load();
    });
  }
  recalculate() {
    return this.execute(async (id) => {
      const job = await this.auth.recalculate(id);
      this.auth.refresh();
      this.message.set('重算完成：' + JSON.stringify(job.result));
    });
  }
}
