<script setup lang="ts">
import Icon from '../components/Icon.vue';
import { computed, nextTick, onMounted, ref, watch } from 'vue';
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

function delta(current: number | null, previous: number | null | undefined): number | null {
  if (current == null || previous === null || previous === undefined || previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

const metrics = [
  { field: 'watchCount', key: 'watch_count', label: '观看量', icon: 'play' },
  { field: 'completeRate', key: 'watch_complete_rate', label: '完播率', icon: 'check' },
  { field: 'likeRate', key: 'watch_like_rate', label: '点赞率', icon: 'like' },
  { field: 'dislikeRate', key: 'watch_dislike_rate', label: '点踩率', icon: 'dislike' },
] as const;
const totals = [
  { field: 'completeCount', key: 'watch_complete_count', label: '完播量' },
  { field: 'likeCount', key: 'watch_like_count', label: '点赞量' },
  { field: 'dislikeCount', key: 'watch_dislike_count', label: '点踩量' },
] as const;
const periods = { day: '日', week: '周', month: '月' };
function filterCategory(id: number) {
  categoryId.value = categoryId.value === String(id) ? '' : String(id);
}

function goExplore(videoId?: number, metric?: string) {
  router.push({
    path: '/explore',
    query: {
      metric,
      compare: compare.value,
      dimension: videoId ? 'video' : undefined,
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

let requestId = 0;
async function load() {
  const id = ++requestId;
  loading.value = true;
  error.value = '';
  try {
    const result = await api.overview({
      range: range.value,
      granularity: granularity.value as 'day' | 'week' | 'month',
      categoryId: categoryId.value || undefined,
      compare: compare.value,
    });
    if (id === requestId) overview.value = result;
  } catch (e) {
    if (id !== requestId) return;
    error.value = e instanceof Error ? e.message : '报告加载失败';
  } finally {
    if (id === requestId) loading.value = false;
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
  const id = requestId;
  try {
    const result = await api.diagnosis({
      range: range.value,
      granularity: granularity.value as 'day' | 'week' | 'month',
      categoryId: categoryId.value || undefined,
      compare: compare.value,
    });
    if (id !== requestId) return;
    diagnosis.value = result;
    await nextTick();
    document.querySelector('.diagnosis-panel')?.scrollIntoView({ block: 'start' });
  } catch (e) {
    if (id !== requestId) return;
    diagnosis.value = null;
    error.value = e instanceof Error ? e.message : '诊断失败';
  } finally {
    diagnosisLoading.value = false;
  }
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(window.location.href);
    copied.value = true;
    window.setTimeout(() => (copied.value = false), 1800);
  } catch {
    window.prompt('复制当前报告链接', window.location.href);
  }
}

function exportCsv() {
  if (!overview.value || loading.value || error.value) return;
  const rows: Array<Array<string | number | null | undefined>> = [
    ['日期', '观看数', '点赞数', '点踩数', '完播数', '点赞率', '点踩率', '完播率'],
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
  <div class="page-shell report">
    <header class="page-header">
      <div class="report-title">
        <h1>数据概览</h1>
        <span class="source">演示数据</span>
      </div>
      <div class="header-actions">
        <button class="secondary-button" @click="copyLink">
          <Icon name="share" />{{ copied ? '已复制' : '分享报告' }}
        </button>
        <button class="secondary-button" @click="exportCsv" :disabled="!overview || loading || !!error">
          <Icon name="download" />导出 CSV
        </button>
        <button class="primary-button" :disabled="diagnosisLoading" @click="runDiagnosis">
          <Icon name="pulse" />{{ diagnosisLoading ? '诊断中…' : '运行诊断' }}
        </button>
      </div>
    </header>
    <section class="ranges" aria-label="报告筛选">
      <div class="segments">
        <button
          v-for="n in [7, 30, 90]"
          :key="n"
          :aria-pressed="range === n + 'd'"
          @click="range = n + 'd'"
        >
          近 {{ n }} 天
        </button>
      </div>
      <label class="category-pick"
        ><span>分类</span
        ><select v-model="categoryId" aria-label="视频分类">
          <option v-for="item in categoryOptions" :key="item.value" :value="item.value">
            {{ item.label }}
          </option>
        </select></label
      >
      <label class="compare"
        ><input v-model="compare" type="checkbox" true-value="1" false-value="0" />对比上期</label
      >
      <span v-if="overview && !loading && !error" class="calendar"
        ><Icon name="date" />{{ overview.range.from }} 至 {{ overview.range.to }}</span
      >
    </section>
    <LoadingBlock v-if="loading" text="正在计算指标…" />
    <ErrorState v-else-if="error" :message="error" @retry="load" />
    <template v-else-if="overview">
      <section class="kpi-grid" aria-label="核心指标">
        <KpiCard
          v-for="m in metrics"
          :key="m.key"
          :label="m.label"
          :icon="m.icon"
          :value="
            m.field === 'watchCount'
              ? formatNumber(overview.kpis[m.field])
              : formatPercent(overview.kpis[m.field])
          "
          :delta="delta(overview.kpis[m.field], overview.previousKpis?.[m.field])"
          :points="overview.trend.map((p) => p[m.field])"
          :compare="compare === '1'"
          @click="goExplore(undefined, m.key)"
        />
      </section>
      <section class="panel chart-panel">
        <div class="panel-heading">
          <div><h2>观看与完播趋势</h2><span v-if="granularity === 'day'" class="muted small">选择日期查看当日视频</span></div>
          <div class="segments period">
            <button
              v-for="(name, key) in periods"
              :key="key"
              :aria-pressed="granularity === key"
              @click="granularity = key"
            >
              {{ name }}
            </button>
          </div>
        </div>
        <LineChart
          :labels="overview.trend.map((p) => p.bucket)"
          :series="[
            { name: '观看量', values: overview.trend.map((p) => p.watchCount) },
            { name: '完播量', values: overview.trend.map((p) => p.completeCount) },
          ]"
          :selectable="granularity === 'day'"
          @select="day => router.push({ path: '/explore', query: { day, range, categoryId: categoryId || undefined, dimension: 'video' } })"
          :height="252"
        />
        <div class="totals">
          <button v-for="m in totals" :key="m.key" @click="goExplore(undefined, m.key)">
            {{ m.label }} <strong>{{ formatNumber(overview.kpis[m.field]) }}</strong> ↗
          </button>
        </div>
      </section>
      <div class="two-column">
        <section class="panel">
          <div class="panel-heading">
            <div>
              <h2>分类观看占比</h2>
            </div>
            <button v-if="categoryId" class="text-link button-link" @click="categoryId = ''">清除分类</button>
            <span v-else class="muted small">点击分类筛选</span>
          </div>
          <div class="bar-list">
            <div v-for="item in overview.composition" :key="item.categoryId" class="bar-row link-bar" role="button" tabindex="0"
              @click="filterCategory(item.categoryId)" @keydown.enter.prevent="filterCategory(item.categoryId)"
              @keydown.space.prevent="filterCategory(item.categoryId)">
              <div class="bar-label">
                <span>{{ item.categoryName }}</span
                ><strong>{{ formatNumber(item.watchCount) }}</strong>
              </div>
              <div class="bar-track">
                <span class="bar-fill" :style="{ width: `${item.share * 100}%` }"></span>
              </div>
              <div class="bar-share">{{ (item.share * 100).toFixed(1) }}%</div>
            </div>
            <p v-if="!overview.composition.length" class="empty-inline">当前筛选下没有数据。</p>
          </div>
        </section>

        <section class="panel">
          <div class="panel-heading">
            <div>
              <h2>热门视频排行</h2>
            </div>
            <button class="text-link button-link" type="button" @click="goExplore()">
              打开指标分析 →
            </button>
          </div>
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>视频</th>
                  <th>分类</th>
                  <th class="num">观看</th>
                  <th class="num">完播</th>
                  <th class="num">点赞率</th>
                  <th class="num">完播率</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(video, index) in overview.topVideos"
                  :key="video.videoId"
                  class="clickable-row"
                  @click="goExplore(video.videoId)"
                >
                  <td>
                    <button class="rank button-link">
                      <b>{{ index + 1 }}</b
                      >{{ video.title }}
                    </button>
                  </td>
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
      </div>
      <section class="panel quality-panel">
        <div class="panel-heading">
          <div>
            <h2>数据质量与对账</h2>
          </div>
          <StatusPill :status="overview.quality.status" :label="qualityLabel(overview.quality.status)" />
        </div>
        <div class="quality-grid">
          <div>
            <span>有效事件</span><strong>{{ formatNumber(overview.quality.accepted) }}</strong>
          </div>
          <div>
            <span>链路尝试</span><strong>{{ formatNumber(overview.quality.attempts) }}</strong>
          </div>
          <div>
            <span>失败链路</span
            ><strong :class="{ danger: overview.quality.failed > 0 }">{{
              overview.quality.failed
            }}</strong>
          </div>
          <div>
            <span>聚合总数</span><strong>{{ formatNumber(overview.quality.aggregateTotal) }}</strong>
          </div>
          <div>
            <span>差异</span
            ><strong :class="{ danger: overview.quality.diff > 0 }">{{ overview.quality.diff }}</strong>
          </div>
          <div>
            <span>最近对账</span
            ><strong class="small">{{ formatDateTime(overview.quality.lastRunAt) }}</strong>
          </div>
        </div>
        <div class="quality-actions">
          <RouterLink class="text-link" to="/pipeline?tab=quality">去对账页处理 →</RouterLink>
        </div>
      </section>
      <section class="panel">
        <div class="panel-heading">
          <div>
            <h2>口径与规则</h2>
          </div>
          <span class="muted small"
            >规则 v{{ overview.rule.version }} · 完播阈值
            {{ overview.rule.config.completionThresholdPct }}% · 观看去重
            {{ overview.rule.config.viewDedupeMinutes }} 分钟</span
          >
        </div>
        <details class="defs">
          <summary>查看 7 个指标定义</summary>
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
            <h2>诊断任务</h2>
          </div>
          <StatusPill
            :status="diagnosis.status"
            :label="
              diagnosis.status === 'ok' ? '完成' : diagnosis.status === 'warning' ? '有提醒' : '需处理'
            "
          />
        </div>
        <p class="diagnosis-summary">{{ diagnosis.summary }}</p>
        <ol class="step-list">
          <li v-for="(step, index) in diagnosis.steps" :key="step.name" class="step-item">
            <span class="step-index">{{ index + 1 }}</span>
            <div>
              <div class="step-title">
                {{ step.name }}
                <StatusPill
                  :status="step.status"
                  :label="step.status === 'ok' ? '通过' : step.status === 'warning' ? '提醒' : '异常'"
                />
              </div>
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
