<script setup lang="ts">
import { nextTick, computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type {
  BreakdownResponse,
  Category,
  MetricKey,
  SeriesResponse,
  BreakdownRow,
} from '@dock/contracts';
import { METRIC_DEFINITIONS } from '@dock/contracts';
import { api } from '../api';
import { align, dates, colors, videoFlags, metricOf, lowIsBetter } from '../utils/insights';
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

const day = ref(granularity.value === 'day' ? String(route.query.day || '') : '');
const picked = ref<number[]>([]);
const comparisons = ref<SeriesResponse[]>([]);
const lineLoading = ref(false);
const lineError = ref('');
let lineRequest = 0;
const cachedLines = new Map<number, SeriesResponse>();
const focused = ref<number>();
const pool = ref<BreakdownRow[]>([]);
const selected = computed(() => picked.value.flatMap((id) => pool.value.filter((row) => row.id === id)));
const comparing = computed(() => selected.value.length >= 2);
const labels = computed(() => (series.value ? dates(series.value) : []));
const rate = computed(() => metric.value.endsWith('_rate'));
const chartSeries = computed(() => {
  if (comparing.value)
    return comparisons.value.slice(0, selected.value.length).map((s, i) => ({
      name: selected.value[i].name,
      color: colors[i],
      values: align(labels.value, s),
    }));
  if (!series.value) return [];
  const s = series.value;
  const lines = [{ name: '本期', color: 'var(--accent)', values: align(labels.value, s) }];
  if (compare.value === '1' && s.previousPoints.length) {
    // Compare equally distant days, not the union of two disjoint calendars.
    const shift = Date.parse(s.to) - Date.parse(s.from) + 86400000;
    const prev = new Map(s.previousPoints.map((p) => [Date.parse(p.bucket), p.value]));
    const offset = s.previousPoints.length - labels.value.length;
    lines.push({
      name: '上期',
      color: '#94a3b8',
      values: labels.value.map((key, i) =>
        s.granularity === 'day'
          ? (prev.get(Date.parse(key) - shift) ?? null)
          : (s.previousPoints[i + offset]?.value ?? null),
      ),
    });
  }
  return lines;
});
const scores = computed(() => selected.value.map((r) => metricOf(r, metric.value)));
const best = computed(() => {
  const values = scores.value.filter((v): v is number => v !== null);
  if (!values.length) return null;
  return lowIsBetter(metric.value) ? Math.min(...values) : Math.max(...values);
});
function display(v: number | null) {
  return rate.value ? formatPercent(v) : formatNumber(v);
}
function gap(v: number | null) {
  if (best.value == null || v == null) return '暂无数据';
  const delta = Math.abs(best.value - v);
  if (!delta) return '最优';
  return '相差 ' + (rate.value ? +(delta * 100).toFixed(2) + ' 个百分点' : formatNumber(delta));
}
function exportComparison() {
  if (!comparing.value || lineLoading.value || lineError.value || loading.value || error.value) return;
  downloadCsv('dock-compare-' + metric.value + '.csv', [
    ['日期 / ' + METRIC_LABELS[metric.value], ...selected.value.map((r) => r.name)],
    ['区间汇总', ...scores.value],
    ...labels.value.map((date, i) => [date, ...chartSeries.value.map((line) => line.values[i])]),
  ]);
}

const filteredRows = computed(() => {
  let rows = [...(breakdown.value?.rows || [])];
  if (onlyAnomaly.value && !day && dimension.value === 'video') {
    rows = rows.filter((row) => videoFlags(row).length > 0);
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
      day: day.value || undefined,
      metric: metric.value,
      dimension: dimension.value,
      range: range.value,
      granularity: granularity.value,
      categoryId: categoryId.value || undefined,
      compare: compare.value,
    },
  });
}

let request = 0;
let detailRequest = 0;
async function load() {
  const id = ++request;
  ++lineRequest;
  cachedLines.clear();
  loading.value = true;
  closeDetail();
  error.value = '';
  try {
    const query = {
      metric: metric.value,
      range: range.value,
      granularity: granularity.value as 'day' | 'week' | 'month',
      categoryId: categoryId.value || undefined,
      compare: compare.value,
    };
    const detailQuery = { ...query, dimension: dimension.value };
    const all = api.breakdown(detailQuery);
    const [s, full, b] = await Promise.all([
      api.series(query),
      all,
      day.value ? api.breakdown({ ...detailQuery, day: day.value }) : all,
    ]);
    if (id !== request) return;
    pool.value = full.rows;
    series.value = s;
    breakdown.value = b;
    const available = picked.value.filter((key) => full.rows.some((r) => r.id === key));
    if (available.length !== picked.value.length) picked.value = available;
    else void loadLines();
  } catch (e) {
    if (id === request) error.value = e instanceof Error ? e.message : '分析数据加载失败';
  } finally {
    if (id === request) loading.value = false;
  }
}

async function loadLines() {
  const id = ++lineRequest;
  focused.value = undefined;
  lineError.value = '';
  comparisons.value = [];
  lineLoading.value = false;
  if (!comparing.value) return;
  lineLoading.value = true;
  try {
    const ids = selected.value.map((row) => row.id);
    const lines = await Promise.all(
      ids.map(
        (key) =>
          cachedLines.get(key) ??
          api.series({
            metric: metric.value,
            range: range.value,
            granularity: granularity.value as SeriesResponse['granularity'],
            categoryId: categoryId.value || undefined,
            videoId: String(key),
            compare: '0',
          }),
      ),
    );
    if (id !== lineRequest) return;
    ids.forEach((key, i) => cachedLines.set(key, lines[i]));
    comparisons.value = lines;
  } catch {
    if (id === lineRequest) lineError.value = '视频趋势加载失败，请重试';
  } finally {
    if (id === lineRequest) lineLoading.value = false;
  }
}
watch(picked, () => {
  if (!loading.value && !error.value) void loadLines();
});

function chooseDay(value: string) {
  if (granularity.value !== 'day') return;
  day.value = value === day.value ? '' : value;
}
function resetLinks() {
  day.value = '';
  categoryId.value = '';
  onlyAnomaly.value = false;
  picked.value = [];
}
function selectRow(row: BreakdownRow) {
  if (comparing.value && picked.value.includes(row.id)) {
    focused.value = picked.value.indexOf(row.id);
  }
  if (dimension.value === 'category') {
    categoryId.value = String(row.id);
    dimension.value = 'video';
  } else void openDetail(row);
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
  const id = ++detailRequest;
  selectedRow.value = row;
  detailLoading.value = true;
  detailSeries.value = null;
  await nextTick();
  if (id !== detailRequest) return;
  document.querySelector<HTMLButtonElement>('.drawer-panel .modal-close')?.focus();
  try {
    const result = await api.series({
      metric: metric.value,
      range: range.value,
      granularity: granularity.value as 'day' | 'week' | 'month',
      categoryId: categoryId.value || undefined,
      videoId: String(row.id),
      compare: '0',
    });
    if (id === detailRequest) detailSeries.value = result;
  } catch {
    if (id === detailRequest) detailSeries.value = null;
  } finally {
    if (id === detailRequest) detailLoading.value = false;
  }
}

function toggleDetail(id: number) {
  picked.value = picked.value.includes(id)
    ? picked.value.filter((key) => key !== id)
    : [...picked.value, id];
  closeDetail();
}

function closeDetail() {
  detailRequest++;
  selectedRow.value = null;
  detailSeries.value = null;
  if (route.query.videoId && !loading.value) syncUrl();
}

function exportCsv() {
  if (!breakdown.value || loading.value || error.value) return;
  const rows: Array<Array<string | number | null | undefined>> = [
    ['统计区间', '维度ID', '名称', '观看数', '点赞数', '点踩数', '完播数', '点赞率', '点踩率', '完播率'],
    ...filteredRows.value.map((row) => [
      day.value || series.value?.from + ' ~ ' + series.value?.to,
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

watch([dimension, categoryId], () => {
  if (picked.value.length) picked.value = [];
  onlyAnomaly.value = false;
});
watch([range, granularity], () => {
  day.value = '';
});
watch([metric, dimension, range, granularity, categoryId, compare, day], () => {
  syncUrl();
  void load();
});

onMounted(async () => {
  await Promise.all([loadCategories(), load()]);
  const queryVideoId = Number(route.query.videoId);
  if (request === 1 && queryVideoId && breakdown.value) {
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
        <button class="secondary-button" type="button" :disabled="loading || !!error" @click="exportCsv">
          导出当前表 CSV
        </button>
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
      <label v-if="!comparing" class="checkbox-label"
        ><input v-model="compare" type="checkbox" true-value="1" false-value="0" /><span
          >对比上期</span
        ></label
      >
    </section>

    <section class="compare-tools" aria-label="联动设置">
      <button v-if="dimension !== 'video'" class="primary-button" @click="dimension = 'video'">
        多视频对比
      </button>
      <template v-else>
        <strong>视频对比 · {{ picked.length }}/4</strong>
        <span v-if="picked.length < 2" class="muted small">在明细中勾选 2 至 4 条视频</span>
        <button
          v-for="(row, i) in selected"
          :key="row.id"
          class="pick-chip"
          :title="row.name"
          @click="picked = picked.filter((id) => id !== row.id)"
        >
          <i :style="{ background: colors[i] }"></i><span>{{ row.name }}</span> ×
        </button>
        <button
          v-if="comparing"
          class="text-link button-link"
          :disabled="loading || !!error || lineLoading || !!lineError"
          @click="exportComparison"
        >
          导出对比 CSV
        </button>
      </template>
      <button v-if="day" class="pick-chip" @click="day = ''">{{ day }} ×</button>
      <button
        v-if="picked.length || day || categoryId || onlyAnomaly"
        class="text-link button-link"
        @click="resetLinks"
      >
        清除联动
      </button>
    </section>
    <LoadingBlock v-if="loading" text="正在获取分析数据…" />
    <ErrorState v-else-if="error" :message="error" @retry="load" />

    <template v-else-if="series && breakdown">
      <section class="panel chart-panel">
        <div class="panel-heading">
          <div>
            <h2>{{ METRIC_LABELS[metric] }}{{ comparing ? ' · 视频对比' : '趋势' }}</h2>
            <span v-if="granularity === 'day'" class="muted small"
              >点击图表或按方向键后回车，查看当日明细</span
            >
          </div>
          <span class="muted small"
            >{{ comparing ? '区间汇总 · 点击数值突出曲线 · ' : '' }}{{ series.from }} →
            {{ series.to }}</span
          >
        </div>
        <div v-if="lineLoading" class="loading-lines" role="status">正在对齐视频趋势…</div>
        <ErrorState v-else-if="lineError" :message="lineError" @retry="loadLines" />
        <LineChart
          v-else
          :highlight="comparing ? focused : undefined"
          :percent="metric.endsWith('_rate')"
          :labels="labels"
          :selectable="granularity === 'day'"
          :selected="day"
          @select="chooseDay"
          :series="chartSeries"
          :height="250"
        />
        <div v-if="comparing" class="score-grid">
          <button
            v-for="(row, i) in selected"
            :key="row.id"
            :style="{ borderColor: colors[i] }"
            :aria-pressed="focused === i"
            @click="focused = focused === i ? undefined : i"
          >
            <span :title="row.name">{{ row.name }}</span>
            <strong>{{ display(scores[i]) }}</strong>
            <small :class="{ winner: scores[i] !== null && scores[i] === best }">{{
              gap(scores[i])
            }}</small>
          </button>
        </div>
      </section>

      <section class="panel">
        <div class="panel-heading">
          <div>
            <h2>{{ dimension === 'category' ? '一级分类' : '视频' }}明细{{ day ? ' · ' + day : '' }}</h2>
          </div>
          <div class="inline-controls">
            <label v-if="!day && dimension === 'video'" class="checkbox-label"
              ><input v-model="onlyAnomaly" type="checkbox" /><span>只看异常（≥100 次观看）</span></label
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
                <th v-if="dimension === 'video'">对比</th>
                <th>名称</th>
                <th class="num">观看数</th>
                <th class="num">点赞数</th>
                <th class="num">点踩数</th>
                <th class="num">完播数</th>
                <th class="num">点赞率</th>
                <th class="num">点踩率</th>
                <th class="num">完播率</th>
                <th v-if="dimension === 'video'" />
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in filteredRows"
                :key="row.id"
                class="clickable-row"
                :class="{ chosen: picked.includes(row.id) }"
                @click="selectRow(row)"
              >
                <td v-if="dimension === 'video'" @click.stop>
                  <input
                    v-model="picked"
                    type="checkbox"
                    :value="row.id"
                    :aria-label="'对比 ' + row.name"
                    :disabled="picked.length >= 4 && !picked.includes(row.id)"
                  />
                </td>
                <td>
                  <button class="button-link text-link" type="button">{{ row.name }}</button
                  ><span v-if="row.meta" class="muted small meta-text">{{ row.meta }}</span>
                </td>
                <td class="num">{{ formatNumber(row.watchCount) }}</td>
                <td class="num">{{ formatNumber(row.likeCount) }}</td>
                <td class="num">{{ formatNumber(row.dislikeCount) }}</td>
                <td class="num">{{ formatNumber(row.completeCount) }}</td>
                <td class="num">{{ formatPercent(row.likeRate) }}</td>
                <td class="num">{{ formatPercent(row.dislikeRate) }}</td>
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
        <div v-if="!day && videoFlags(selectedRow).length" class="video-alert">
          {{
            videoFlags(selectedRow)
              .map((key) => (key === 'watch_complete_rate' ? '完播率低于 30%' : '点踩率高于 3%'))
              .join(' · ')
          }}
        </div>
        <p class="muted">
          {{ day ? day + ' · ' : '' }}
          {{ selectedRow.meta }} · 观看 {{ formatNumber(selectedRow.watchCount) }} · 完播率
          {{ formatPercent(selectedRow.completeRate) }}
        </p>
        <button
          class="secondary-button"
          :disabled="picked.length >= 4 && !picked.includes(selectedRow.id)"
          @click="toggleDetail(selectedRow.id)"
        >
          {{
            picked.includes(selectedRow.id)
              ? '移出对比'
              : picked.length >= 4
                ? '已选满 4 条'
                : '加入对比'
          }}
        </button>
        <p class="muted small">区间趋势 · {{ METRIC_LABELS[metric] }}</p>
        <LoadingBlock v-if="detailLoading" text="加载视频趋势…" />
        <LineChart
          :percent="metric.endsWith('_rate')"
          v-else-if="detailSeries"
          :labels="detailSeries.points.map((p) => p.bucket)"
          :series="[{ name: METRIC_LABELS[metric], values: detailSeries.points.map((p) => p.value) }]"
          :selected="day"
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
