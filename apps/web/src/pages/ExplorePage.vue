<script setup lang="ts">
import { nextTick, computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { BreakdownResponse, Category, MetricKey, SeriesResponse, Video } from '@dock/contracts';
import { METRIC_DEFINITIONS } from '@dock/contracts';
import { api } from '../api';
import LineChart from '../components/LineChart.vue';
import LoadingBlock from '../components/LoadingBlock.vue';
import ErrorState from '../components/ErrorState.vue';
import { downloadCsv, formatNumber, formatPercent, METRIC_LABELS } from '../utils/format';

const route = useRoute();
const router = useRouter();

const metric = ref<MetricKey>((route.query.metric as MetricKey) || 'watch_count');
const dimension = ref<'category' | 'video'>(
  (route.query.dimension as 'category' | 'video') || 'category',
);
const range = ref(String(route.query.range || '30d'));
const granularity = ref(String(route.query.granularity || 'day'));
const categoryId = ref(String(route.query.categoryId || ''));
const compare = ref(String(route.query.compare ?? '1'));
const onlyAnomaly = ref(false);
const sortMode = ref<'watch' | 'completeRate' | 'likeRate'>('watch');

const categories = ref<Category[]>([]);
const series = ref<SeriesResponse | null>(null);
const breakdown = ref<BreakdownResponse | null>(null);
const loading = ref(true);
const error = ref('');
const selectedRow = ref<BreakdownResponse['rows'][number] | null>(null);
const detailSeries = ref<SeriesResponse | null>(null);
const detailLoading = ref(false);

const categoryOptions = computed(() => {
  const result: Array<{ value: string; label: string }> = [{ value: '', label: '全部分类' }];
  for (const top of categories.value) {
    result.push({ value: String(top.id), label: top.name });
    for (const child of top.children || [])
      result.push({ value: String(child.id), label: `　${child.name}` });
  }
  return result;
});

const metricOptions = METRIC_DEFINITIONS.map((item) => ({
  value: item.key,
  label: METRIC_LABELS[item.key],
}));

const currentMap = computed(() => new Map((series.value?.points || []).map((p) => [p.bucket, p.value])));
const previousMap = computed(
  () => new Map((series.value?.previousPoints || []).map((p) => [p.bucket, p.value])),
);
const labels = computed(() => {
  const all = new Set([...currentMap.value.keys(), ...previousMap.value.keys()]);
  return [...all].sort();
});
const chartSeries = computed<Array<{ name: string; color?: string; values: Array<number | null> }>>(
  () => {
    const result: Array<{ name: string; color?: string; values: Array<number | null> }> = [
      { name: '本期', values: labels.value.map((label) => currentMap.value.get(label) ?? null) },
    ];
    if (compare.value === '1' && previousMap.value.size) {
      result.push({
        name: '上期',
        color: '#94a3b8',
        values: labels.value.map((label) => previousMap.value.get(label) ?? null),
      });
    }
    return result;
  },
);

const filteredRows = computed(() => {
  let rows = [...(breakdown.value?.rows || [])];
  if (onlyAnomaly.value) {
    rows = rows.filter(
      (row) =>
        (row.completeRate !== null && row.completeRate < 0.3) ||
        (row.dislikeRate !== null && row.dislikeRate > 0.03),
    );
  }
  return rows.sort((a, b) => {
    if (sortMode.value === 'completeRate') return (b.completeRate ?? -1) - (a.completeRate ?? -1);
    if (sortMode.value === 'likeRate') return (b.likeRate ?? -1) - (a.likeRate ?? -1);
    return b.watchCount - a.watchCount;
  });
});

function syncUrl() {
  router.replace({
    query: {
      ...route.query,
      videoId: undefined,
      metric: metric.value,
      dimension: dimension.value,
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
    const query = {
      metric: metric.value,
      range: range.value,
      granularity: granularity.value as 'day' | 'week' | 'month',
      categoryId: categoryId.value || undefined,
      compare: compare.value,
    };
    const [s, b] = await Promise.all([
      api.series(query),
      api.breakdown({ ...query, dimension: dimension.value }),
    ]);
    series.value = s;
    breakdown.value = b;
  } catch (e) {
    error.value = e instanceof Error ? e.message : '分析数据加载失败';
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

async function openDetail(row: BreakdownResponse['rows'][number]) {
  if (dimension.value !== 'video') return;
  selectedRow.value = row;
  await nextTick();
  document.querySelector<HTMLButtonElement>('.drawer-panel .modal-close')?.focus();
  detailLoading.value = true;
  try {
    detailSeries.value = await api.series({
      metric: metric.value,
      range: range.value,
      granularity: granularity.value as 'day' | 'week' | 'month',
      categoryId: categoryId.value || undefined,
      videoId: String(row.id),
      compare: '0',
    });
  } catch {
    detailSeries.value = null;
  } finally {
    detailLoading.value = false;
  }
}

function closeDetail() {
  selectedRow.value = null;
  detailSeries.value = null;
}

function exportCsv() {
  if (!breakdown.value) return;
  const rows: Array<Array<string | number | null | undefined>> = [
    ['维度ID', '名称', '观看数', '点赞数', '点踩数', '完播数', '点赞率', '点踩率', '完播率'],
    ...filteredRows.value.map((row) => [
      row.id,
      row.name,
      row.watchCount,
      row.likeCount,
      row.dislikeCount,
      row.completeCount,
      row.likeRate,
      row.dislikeRate,
      row.completeRate,
    ]),
  ];
  downloadCsv(`dock-explore-${dimension.value}.csv`, rows);
}

watch([metric, dimension, range, granularity, categoryId, compare], () => {
  syncUrl();
  selectedRow.value = null;
  void load();
});

onMounted(async () => {
  await Promise.all([loadCategories(), load()]);
  const queryVideoId = Number(route.query.videoId);
  if (queryVideoId && breakdown.value) {
    const row = breakdown.value.rows.find((item) => item.id === queryVideoId);
    if (row) void openDetail(row);
  }
});
</script>

<template>
  <div class="page-shell">
    <header class="page-header">
      <div>
        <h1>指标分析</h1>
        <p class="page-subtitle">按分类或视频对比趋势，查看单个视频的表现。</p>
      </div>
      <div class="header-actions">
        <button class="secondary-button" type="button" @click="exportCsv">导出当前表 CSV</button>
        <RouterLink class="secondary-button" to="/report">返回报告</RouterLink>
      </div>
    </header>

    <section class="filter-bar" aria-label="分析筛选">
      <label
        ><span>指标</span
        ><select v-model="metric">
          <option v-for="item in metricOptions" :key="item.value" :value="item.value">
            {{ item.label }}
          </option>
        </select></label
      >
      <label
        ><span>维度</span
        ><select v-model="dimension">
          <option value="category">一级分类</option>
          <option value="video">视频</option>
        </select></label
      >
      <label
        ><span>时间范围</span
        ><select v-model="range">
          <option value="7d">近 7 天</option>
          <option value="30d">近 30 天</option>
          <option value="90d">近 90 天</option>
        </select></label
      >
      <label
        ><span>时间粒度</span
        ><select v-model="granularity">
          <option value="day">按天</option>
          <option value="week">按周</option>
          <option value="month">按月</option>
        </select></label
      >
      <label
        ><span>分类</span
        ><select v-model="categoryId">
          <option v-for="item in categoryOptions" :key="item.value" :value="item.value">
            {{ item.label }}
          </option>
        </select></label
      >
      <label class="checkbox-label"
        ><input v-model="compare" type="checkbox" true-value="1" false-value="0" /><span
          >对比上期</span
        ></label
      >
    </section>

    <LoadingBlock v-if="loading" text="正在获取分析数据…" />
    <ErrorState v-else-if="error" :message="error" @retry="load" />

    <template v-else-if="series && breakdown">
      <section class="panel chart-panel">
        <div class="panel-heading">
          <div>
            <h2>{{ METRIC_LABELS[metric] }}趋势</h2>
          </div>
          <span class="muted small">{{ series.from }} → {{ series.to }}</span>
        </div>
        <LineChart
          :percent="metric.endsWith('_rate')"
          :labels="labels"
          :series="chartSeries"
          :height="250"
        />
      </section>

      <section class="panel">
        <div class="panel-heading">
          <div>
            <h2>{{ dimension === 'category' ? '一级分类' : '视频' }}明细</h2>
          </div>
          <div class="inline-controls">
            <label class="checkbox-label"
              ><input v-model="onlyAnomaly" type="checkbox" /><span
                >只看异常（完播率 &lt; 30% 或 点踩率 &gt; 3%）</span
              ></label
            >
            <label
              ><span class="sr-only">排序</span
              ><select v-model="sortMode">
                <option value="watch">按观看数</option>
                <option value="completeRate">按完播率</option>
                <option value="likeRate">按点赞率</option>
              </select></label
            >
          </div>
        </div>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>名称</th>
                <th class="num">观看数</th>
                <th class="num">点赞数</th>
                <th class="num">点踩数</th>
                <th class="num">完播数</th>
                <th class="num">点赞率</th>
                <th class="num">完播率</th>
                <th v-if="dimension === 'video'" />
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in filteredRows"
                :key="row.id"
                :class="{ 'clickable-row': dimension === 'video' }"
                @click="dimension === 'video' && openDetail(row)"
              >
                <td>
                  {{ row.name }}<span v-if="row.meta" class="muted small meta-text">{{ row.meta }}</span>
                </td>
                <td class="num">{{ formatNumber(row.watchCount) }}</td>
                <td class="num">{{ formatNumber(row.likeCount) }}</td>
                <td class="num">{{ formatNumber(row.dislikeCount) }}</td>
                <td class="num">{{ formatNumber(row.completeCount) }}</td>
                <td class="num">{{ formatPercent(row.likeRate) }}</td>
                <td class="num">{{ formatPercent(row.completeRate) }}</td>
                <td v-if="dimension === 'video'">
                  <button class="text-link button-link" type="button">查看趋势</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="!filteredRows.length" class="empty-inline">当前筛选下没有行数据。</p>
      </section>
    </template>

    <div v-if="selectedRow" class="drawer-backdrop" @click.self="closeDetail">
      <aside
        @keydown.esc="closeDetail"
        class="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-title"
      >
        <button class="modal-close" type="button" aria-label="关闭视频详情" @click="closeDetail">
          ×
        </button>

        <h2 id="detail-title">{{ selectedRow.name }}</h2>
        <p class="muted">
          {{ selectedRow.meta }} · 观看 {{ formatNumber(selectedRow.watchCount) }} · 完播率
          {{ formatPercent(selectedRow.completeRate) }}
        </p>
        <LoadingBlock v-if="detailLoading" text="加载视频趋势…" />
        <LineChart
          :percent="metric.endsWith('_rate')"
          v-else-if="detailSeries"
          :labels="detailSeries.points.map((p) => p.bucket)"
          :series="[{ name: METRIC_LABELS[metric], values: detailSeries.points.map((p) => p.value) }]"
          :height="220"
        />
        <p v-else class="empty-inline">暂无趋势数据。</p>
        <div class="drawer-metrics">
          <div>
            <span>观看数</span><strong>{{ formatNumber(selectedRow.watchCount) }}</strong>
          </div>
          <div>
            <span>点赞率</span><strong>{{ formatPercent(selectedRow.likeRate) }}</strong>
          </div>
          <div>
            <span>点踩率</span><strong>{{ formatPercent(selectedRow.dislikeRate) }}</strong>
          </div>
          <div>
            <span>完播率</span><strong>{{ formatPercent(selectedRow.completeRate) }}</strong>
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>
