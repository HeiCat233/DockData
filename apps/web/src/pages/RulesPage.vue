<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import type { RuleConfig, RuleImpact, RuleListResponse, RuleVersion } from '@dock/contracts';
import { api } from '../api';
import StatusPill from '../components/StatusPill.vue';
import LoadingBlock from '../components/LoadingBlock.vue';
import ErrorState from '../components/ErrorState.vue';
import { useAuth } from '../composables/useAuth';
import { formatDateTime, formatNumber } from '../utils/format';

const auth = useAuth();
const data = ref<RuleListResponse | null>(null);
const loading = ref(true);
const error = ref('');
const message = ref('');
const impact = ref<RuleImpact | null>(null);
const draft = ref<RuleVersion | null>(null);
const edit = reactive<RuleConfig>({
  completionThresholdPct: 95,
  viewDedupeMinutes: 30,
  likeDedupeHours: 24,
  maxViewsPerUserPerDay: 20,
  minWatchMs: 1000,
});

function requireAnalyst(): boolean {
  if (auth.isAnalyst.value) return true;
  message.value = '当前是只读演示，请登录 analyst 账号后操作。';
  auth.loginOpen.value = true;
  return false;
}

function applyActive(active: RuleVersion) {
  Object.assign(edit, active.config);
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    data.value = await api.rules();
    applyActive(data.value.active);
  } catch (e) {
    error.value = e instanceof Error ? e.message : '规则加载失败';
  } finally {
    loading.value = false;
  }
}

async function preview() {
  if (!data.value) return;
  message.value = '';
  try {
    impact.value = await api.previewImpact(data.value.active.id, { ...edit });
  } catch (e) {
    message.value = e instanceof Error ? e.message : '影响预览失败';
  }
}

async function saveDraft() {
  if (!requireAnalyst()) return;
  message.value = '';
  try {
    draft.value = await api.draftRule({ ...edit });
    message.value = `已保存草稿 v${draft.value.version}（未发布）。`;
    data.value = await api.rules();
  } catch (e) {
    message.value = e instanceof Error ? e.message : '保存草稿失败';
  }
}

async function publish() {
  if (!requireAnalyst()) return;
  message.value = '';
  try {
    let target = draft.value;
    if (!target) target = await api.draftRule({ ...edit });
    const result = await api.publishRule(target.id);
    data.value = await api.rules();
    applyActive(result.active);
    draft.value = null;
    impact.value = null;
    message.value = `已发布 v${result.active.version} 并重算 ${result.recalculated.aggregates} 个聚合单元。`;
  } catch (e) {
    message.value = e instanceof Error ? e.message : '发布失败';
  }
}

async function recalculate() {
  if (!requireAnalyst()) return;
  message.value = '';
  try {
    const result = await api.recalculate(data.value?.active.id);
    message.value = `重算完成：${JSON.stringify(result.result)}`;
  } catch (e) {
    message.value = e instanceof Error ? e.message : '重算失败';
  }
}

onMounted(async () => {
  await load();
  await auth.loadMe();
});
</script>

<template>
  <div class="page-shell">
    <header class="page-header">
      <div>
        <div class="eyebrow">GOVERNANCE / 04</div>
        <h1>口径治理</h1>
        <p class="page-subtitle">规则改阈值、预览影响、发布版本、重算聚合；让“改口径”有记录、可回滚。</p>
      </div>
      <div class="header-actions">
        <button class="secondary-button" type="button" @click="recalculate">重算当前版本</button>
        <button class="primary-button" type="button" @click="publish">发布并重算</button>
      </div>
    </header>

    <p v-if="message" class="inline-message" role="status">{{ message }}</p>
    <p v-if="!auth.isAnalyst.value" class="readonly-hint">当前只读浏览；<button class="text-link button-link" type="button" @click="auth.loginOpen.value = true">登录 analyst 账号</button> 后可修改规则。</p>

    <LoadingBlock v-if="loading" text="加载规则…" />
    <ErrorState v-else-if="error" :message="error" @retry="load" />

    <template v-else-if="data">
      <div class="two-column">
        <section class="panel">
          <div class="panel-heading">
            <div>
              <div class="eyebrow">ACTIVE RULE</div>
              <h2>当前规则 v{{ data.active.version }}</h2>
            </div>
            <StatusPill status="ok" label="已发布" />
          </div>
          <div class="rule-form">
            <label><span>完播阈值 %</span><input v-model.number="edit.completionThresholdPct" type="number" min="50" max="100" /></label>
            <label><span>观看去重窗口（分钟）</span><input v-model.number="edit.viewDedupeMinutes" type="number" min="1" max="1440" /></label>
            <label><span>点赞/点踩去重（小时）</span><input v-model.number="edit.likeDedupeHours" type="number" min="1" max="168" /></label>
            <label><span>单用户每日观看上限</span><input v-model.number="edit.maxViewsPerUserPerDay" type="number" min="1" max="1000" /></label>
            <label><span>最小有效观看时长（ms）</span><input v-model.number="edit.minWatchMs" type="number" min="0" max="600000" /></label>
          </div>
          <div class="detail-actions">
            <button class="secondary-button" type="button" @click="preview">预览影响</button>
            <button class="secondary-button" type="button" @click="saveDraft">保存草稿</button>
            <button class="primary-button" type="button" @click="publish">发布并重算</button>
          </div>
          <div v-if="impact" class="impact-box" role="status">
            <strong>影响预览（v{{ data.active.version }} → 新草稿）</strong>
            <p>完播阈值 {{ impact.thresholdBefore }}% → {{ impact.thresholdAfter }}%</p>
            <p>完播数 {{ formatNumber(impact.beforeCompleteCount) }} → {{ formatNumber(impact.afterCompleteCount) }}，受影响观看 {{ formatNumber(impact.affectedViews) }} 条。</p>
            <p class="muted small">发布后会重建对应规则版本的日聚合；旧版本仍保留在版本历史中。</p>
          </div>
        </section>

        <section class="panel">
          <div class="panel-heading">
            <div>
              <div class="eyebrow">METRICS</div>
              <h2>指标定义</h2>
            </div>
            <span class="muted small">{{ data.metrics.length }} 个</span>
          </div>
          <ul class="metric-list">
            <li v-for="metric in data.metrics" :key="metric.key">
              <div><strong>{{ metric.name }}</strong><span class="code">{{ metric.key }}</span></div>
              <p>{{ metric.description }}</p>
            </li>
          </ul>
        </section>
      </div>

      <section class="panel">
        <div class="panel-heading">
          <div>
            <div class="eyebrow">VERSIONS</div>
            <h2>版本历史</h2>
          </div>
        </div>
        <div class="table-scroll">
          <table class="data-table">
            <thead><tr><th>版本</th><th>状态</th><th>完播阈值</th><th>创建时间</th><th>发布时间</th></tr></thead>
            <tbody>
              <tr v-for="version in data.versions" :key="version.id">
                <td>v{{ version.version }}</td>
                <td><StatusPill :status="version.status === 'published' ? 'ok' : 'draft'" :label="version.status === 'published' ? '已发布' : '草稿'" /></td>
                <td>{{ version.config.completionThresholdPct }}%</td>
                <td>{{ formatDateTime(version.createdAt) }}</td>
                <td>{{ formatDateTime(version.publishedAt) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>
