<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { Category, DiagnosisResponse, ReportOverview } from '@dock/contracts';
import { api } from '../api';
import LineChart from '../components/LineChart.vue';
import KpiCard from '../components/KpiCard.vue';
import StatusPill from '../components/StatusPill.vue';
import LoadingBlock from '../components/LoadingBlock.vue';
import ErrorState from '../components/ErrorState.vue';
import { downloadCsv, formatDateTime, formatNumber, formatPercent, qualityLabel } from '../utils/format';

const route = useRoute();
const router = useRouter();

const range = ref(String(route.query.range || '30d'));
const granularity = ref(String(route.query.granularity || 'day'));
const categoryId = ref(String(route.query.categoryId || ''));
const compare = ref(String(route.query.compare ?? '1'));

const categories = ref<Category[]>([]);
const overview = ref<ReportOverview | null>(null);
const loading = ref(true);
const error = ref('');
const diagnosis = ref<DiagnosisResponse | null>(null);
const diagnosisLoading = ref(false);
const copied = ref(false);

const categoryOptions = computed(() => {
  const result: Array<{ value: string; label: string }> = [{ value: '', label: '全部分类' }];
  for (const top of categories.value) {
    result.push({ value: String(top.id), label: top.name });
    for (const child of top.children || []) {
      result.push({ value: String(child.id), label: `　${child.name}` });
    }
  }
  return result;
});

function delta(current: number, previous: number | null | undefined): number | null {
  if (previous === null || previous === undefined || previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function goExplore(videoId?: number) {
  router.push({
    path: '/explore',
    query: {
      range: range.value,
      granularity: granularity.value,
      categoryId: categoryId.value || undefined,
      videoId: videoId ? String(videoId) : undefined,
    },
  });
}

function syncUrl() {
  router.replace({
    query: {
      ...route.query,
      range: range.value,
      granularity: granularity.value,
      categoryId: categoryId.value || undefined,
      compare: compare.value,
    },
  });
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    overview.value = await api.overview({
      range: range.value,
      granularity: granularity.value as 'day' | 'week' | 'month',
      categoryId: categoryId.value || undefined,
      compare: compare.value,
    });
  } catch (e) {
    error.value = e instanceof Error ? e.message : '报告加载失败';
  } finally {
    loading.value = false;
  }
}

async function loadCategories() {
  try {
    categories.value = await api.categories();
  } catch {
    categories.value = [];
  }
}

async function runDiagnosis() {
  diagnosisLoading.value = true;
  try {
    diagnosis.value = await api.diagnosis({
      range: range.value,
      granularity: granularity.value as 'day' | 'week' | 'month',
      categoryId: categoryId.value || undefined,
      compare: compare.value,
    });
  } catch (e) {
    diagnosis.value = null;
    error.value = e instanceof Error ? e.message : '诊断失败';
  } finally {
    diagnosisLoading.value = false;
  }
}

function copyLink() {
  navigator.clipboard?.writeText(window.location.href).then(() => {
    copied.value = true;
    window.setTimeout(() => (copied.value = false), 1800);
  });
}

function exportCsv() {
  if (!overview.value) return;
  const rows: Array<Array<string | number | null | undefined>> = [
    ['日期', '观看数', '喜欢数', '不喜欢数', '完播数', '喜欢率', '不喜欢率', '完播率'],
    ...overview.value.trend.map((point) => [
      point.bucket,
      point.watchCount,
      point.likeCount,
      point.dislikeCount,
      point.completeCount,
      point.likeRate,
      point.dislikeRate,
      point.completeRate,
    ]),
  ];
  downloadCsv('dock-report.csv', rows);
}

watch([range, granularity, categoryId, compare], () => {
  syncUrl();
  diagnosis.value = null;
  void load();
});

onMounted(async () => {
  await Promise.all([loadCategories(), load()]);
});
</script>

<template>
  <div class="page-shell">
    <header class="page-header">
      <div>
        <div class="eyebrow">INTERACTIVE REPORT / 01</div>
        <h1>视频指标观测报告</h1>
        <p class="page-subtitle">
          观看 → 互动 → 完播 → 对账；所有数字都可以继续筛选和追溯。
        </p>
      </div>
      <div class="header-actions">
        <button class="secondary-button" type="button" @click="copyLink">{{ copied ? '已复制链接' : '复制分享链接' }}</button>
        <button class="secondary-button" type="button" @click="exportCsv">导出 CSV</button>
        <button class="primary-button" type="button" :disabled="diagnosisLoading" @click="runDiagnosis">
          {{ diagnosisLoading ? '诊断中…' : '运行诊断' }}
        </button>
      </div>
    </header>

    <section class="filter-bar" aria-label="报告筛选">
      <label>
        <span>时间范围</span>
        <select v-model="range">
          <option value="7d">近 7 天</option>
          <option value="30d">近 30 天</option>
          <option value="90d">近 90 天</option>
        </select>
      </label>
      <label>
        <span>时间粒度</span>
        <select v-model="granularity">
          <option value="day">按天</option>
          <option value="week">按周</option>
          <option value="month">按月</option>
        </select>
      </label>
      <label>
        <span>分类</span>
        <select v-model="categoryId">
          <option v-for="item in categoryOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
        </select>
      </label>
      <label class="checkbox-label">
        <input v-model="compare" type="checkbox" true-value="1" false-value="0" />
        <span>对比上期</span>
      </label>
      <span v-if="overview" class="filter-note">{{ overview.range.from }} → {{ overview.range.to }} · 规则 v{{ overview.rule.version }}</span>
    </section>

    <LoadingBlock v-if="loading" text="正在计算指标…" />
    <ErrorState v-else-if="error" :message="error" @retry="load" />

    <template v-else-if="overview">
      <section class="kpi-grid" aria-label="核心指标">
        <KpiCard
          label="观看数量"
          :value="formatNumber(overview.kpis.watchCount)"
          :delta="overview.previousKpis ? delta(overview.kpis.watchCount, overview.previousKpis.watchCount) : null"
          hint="有效观看事件"
          tone="accent"
        />
        <KpiCard
          label="观看喜欢数量"
          :value="formatNumber(overview.kpis.likeCount)"
          :delta="overview.previousKpis ? delta(overview.kpis.likeCount, overview.previousKpis.likeCount) : null"
          hint="点赞事件"
        />
        <KpiCard
          label="观看不喜欢数量"
          :value="formatNumber(overview.kpis.dislikeCount)"
          :delta="overview.previousKpis ? delta(overview.kpis.dislikeCount, overview.previousKpis.dislikeCount) : null"
          hint="点踩事件"
        />
        <KpiCard
          label="观看完播数量"
          :value="formatNumber(overview.kpis.completeCount)"
          :delta="overview.previousKpis ? delta(overview.kpis.completeCount, overview.previousKpis.completeCount) : null"
          hint="达到完播阈值"
        />
        <KpiCard label="喜欢率" :value="formatPercent(overview.kpis.likeRate)" hint="喜欢 ÷ 观看" />
        <KpiCard label="不喜欢率" :value="formatPercent(overview.kpis.dislikeRate)" hint="不喜欢 ÷ 观看" />
        <KpiCard label="完播率" :value="formatPercent(overview.kpis.completeRate)" hint="完播 ÷ 观看" tone="accent" />
        <KpiCard label="有效事件" :value="formatNumber(overview.quality.accepted)" hint="进入统计的事件数" />
      </section>

      <section class="panel chart-panel">
        <div class="panel-heading">
          <div>
            <div class="eyebrow">TREND</div>
            <h2>观看与完播趋势</h2>
          </div>
          <span class="muted small">{{ overview.range.label }} · {{ overview.range.granularity === 'day' ? '按天' : overview.range.granularity === 'week' ? '按周' : '按月' }}</span>
        </div>
        <LineChart
          :labels="overview.trend.map((point) => point.bucket)"
          :series="[
            { name: '观看数量', values: overview.trend.map((point) => point.watchCount) },
            { name: '完播数量', values: overview.trend.map((point) => point.completeCount) },
          ]"
          :height="240"
        />
      </section>

      <div class="two-column">
        <section class="panel">
          <div class="panel-heading">
            <div>
              <div class="eyebrow">COMPOSITION</div>
              <h2>一级分类构成</h2>
            </div>
            <span class="muted small">按观看数量</span>
          </div>
          <div class="bar-list">
            <div v-for="item in overview.composition" :key="item.categoryId" class="bar-row">
              <div class="bar-label"><span>{{ item.categoryName }}</span><strong>{{ formatNumber(item.watchCount) }}</strong></div>
              <div class="bar-track"><span class="bar-fill" :style="{ width: `${Math.max(4, item.share * 100)}%` }"></span></div>
              <div class="bar-share">{{ (item.share * 100).toFixed(1) }}%</div>
            </div>
            <p v-if="!overview.composition.length" class="empty-inline">当前筛选下没有数据。</p>
          </div>
        </section>

        <section class="panel quality-panel">
          <div class="panel-heading">
            <div>
              <div class="eyebrow">DATA QUALITY</div>
              <h2>数据质量与对账</h2>
            </div>
            <StatusPill :status="overview.quality.status" :label="qualityLabel(overview.quality.status)" />
          </div>
          <div class="quality-grid">
            <div><span>有效事件</span><strong>{{ formatNumber(overview.quality.accepted) }}</strong></div>
            <div><span>链路尝试</span><strong>{{ formatNumber(overview.quality.attempts) }}</strong></div>
            <div><span>失败链路</span><strong :class="{ danger: overview.quality.failed > 0 }">{{ overview.quality.failed }}</strong></div>
            <div><span>聚合总数</span><strong>{{ formatNumber(overview.quality.aggregateTotal) }}</strong></div>
            <div><span>差异</span><strong :class="{ danger: overview.quality.diff > 0 }">{{ overview.quality.diff }}</strong></div>
            <div><span>最近对账</span><strong class="small">{{ formatDateTime(overview.quality.lastRunAt) }}</strong></div>
          </div>
          <div class="quality-actions">
            <RouterLink class="text-link" to="/pipeline?tab=quality">去对账页处理 →</RouterLink>
          </div>
        </section>
      </div>

      <section class="panel">
        <div class="panel-heading">
          <div>
            <div class="eyebrow">TOP VIDEOS</div>
            <h2>观看 Top 视频</h2>
          </div>
          <button class="text-link button-link" type="button" @click="goExplore()">打开指标分析 →</button>
        </div>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>视频</th>
                <th>分类</th>
                <th class="num">观看</th>
                <th class="num">完播</th>
                <th class="num">喜欢率</th>
                <th class="num">完播率</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="video in overview.topVideos" :key="video.videoId" class="clickable-row" @click="goExplore(video.videoId)">
                <td>{{ video.title }}</td>
                <td>{{ video.categoryName }}</td>
                <td class="num">{{ formatNumber(video.watchCount) }}</td>
                <td class="num">{{ formatNumber(video.completeCount) }}</td>
                <td class="num">{{ formatPercent(video.likeRate) }}</td>
                <td class="num">{{ formatPercent(video.completeRate) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <div class="panel-heading">
          <div>
            <div class="eyebrow">METHODOLOGY</div>
            <h2>口径与规则</h2>
          </div>
          <span class="muted small">规则 v{{ overview.rule.version }} · 完播阈值 {{ overview.rule.config.completionThresholdPct }}% · 观看去重 {{ overview.rule.config.viewDedupeMinutes }} 分钟</span>
        </div>
        <details class="defs" open>
          <summary>展开 7 个指标定义</summary>
          <div class="def-grid">
            <div v-for="metric in overview.metricDefinitions" :key="metric.key" class="def-item">
              <strong>{{ metric.name }}</strong>
              <span class="code">{{ metric.key }}</span>
              <p>{{ metric.description }}</p>
            </div>
          </div>
        </details>
      </section>

      <section v-if="diagnosis" class="panel diagnosis-panel">
        <div class="panel-heading">
          <div>
            <div class="eyebrow">DIAGNOSIS</div>
            <h2>诊断任务</h2>
          </div>
          <StatusPill :status="diagnosis.status" :label="diagnosis.status === 'ok' ? '完成' : diagnosis.status === 'warning' ? '有提醒' : '需处理'" />
        </div>
        <p class="diagnosis-summary">{{ diagnosis.summary }}</p>
        <ol class="step-list">
          <li v-for="(step, index) in diagnosis.steps" :key="step.name" class="step-item">
            <span class="step-index">{{ index + 1 }}</span>
            <div>
              <div class="step-title">{{ step.name }} <StatusPill :status="step.status" :label="step.status === 'ok' ? '通过' : step.status === 'warning' ? '提醒' : '异常'" /></div>
              <p>{{ step.detail }}</p>
            </div>
          </li>
        </ol>
        <div class="recommendations">
          <strong>建议</strong>
          <ul>
            <li v-for="item in diagnosis.recommendations" :key="item">{{ item }}</li>
          </ul>
        </div>
      </section>
    </template>
  </div>
</template>
