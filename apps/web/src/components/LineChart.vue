<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    labels: string[];
    series: Array<{ name: string; color?: string; values: Array<number | null> }>;
    height?: number;
    title?: string;
  }>(),
  { height: 230 },
);

const colors = ['#0f766e', '#2563eb', '#b45309', '#b91c1c'];
const width = 820;
const padding = { left: 48, right: 16, top: 18, bottom: 30 };
const plotHeight = computed(() => props.height - padding.top - padding.bottom);
const plotWidth = width - padding.left - padding.right;
const maxValue = computed(() => {
  const values = props.series.flatMap((s) => s.values).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  return Math.max(1, ...values);
});
const ticks = computed(() => [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxValue.value * t)));

function x(index: number): number {
  if (props.labels.length <= 1) return padding.left;
  return padding.left + (index / (props.labels.length - 1)) * plotWidth;
}

function y(value: number): number {
  return padding.top + (1 - value / maxValue.value) * plotHeight.value;
}

function path(values: Array<number | null>): string {
  let d = '';
  let started = false;
  values.forEach((value, index) => {
    if (value === null || value === undefined) {
      started = false;
      return;
    }
    const command = started ? 'L' : 'M';
    d += `${command}${x(index).toFixed(1)},${y(value).toFixed(1)} `;
    started = true;
  });
  return d.trim();
}

const labelIndexes = computed(() => {
  const n = props.labels.length;
  if (n <= 6) return props.labels.map((_, index) => index);
  const step = Math.ceil((n - 1) / 5);
  const indexes = [0];
  for (let i = step; i < n - 1; i += step) indexes.push(i);
  indexes.push(n - 1);
  return [...new Set(indexes)];
});

function compact(value: number): string {
  if (value >= 10000) return `${(value / 10000).toFixed(1)}万`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return String(value);
}
</script>

<template>
  <div class="chart-wrap">
    <div v-if="title" class="chart-title">{{ title }}</div>
    <div class="chart-legend" aria-hidden="true">
      <span v-for="(item, index) in series" :key="item.name" class="legend-item">
        <i class="legend-dot" :style="{ background: item.color || colors[index % colors.length] }"></i>
        {{ item.name }}
      </span>
    </div>
    <svg
      class="line-chart"
      :viewBox="`0 0 ${width} ${height}`"
      role="img"
      :aria-label="`${title || '趋势图'}：${series.map((s) => s.name).join('、')}`"
    >
      <g class="grid" aria-hidden="true">
        <template v-for="(tick, index) in ticks" :key="tick">
          <line
            :x1="padding.left"
            :x2="width - padding.right"
            :y1="padding.top + (1 - index / 4) * plotHeight"
            :y2="padding.top + (1 - index / 4) * plotHeight"
          />
          <text
            :x="padding.left - 8"
            :y="padding.top + (1 - index / 4) * plotHeight + 4"
            text-anchor="end"
          >
            {{ compact(tick) }}
          </text>
        </template>
      </g>
      <g class="x-labels" aria-hidden="true">
        <text
          v-for="index in labelIndexes"
          :key="index"
          :x="x(index)"
          :y="height - 8"
          :text-anchor="index === 0 ? 'start' : index === labels.length - 1 ? 'end' : 'middle'"
        >
          {{ labels[index]?.slice(5) || labels[index] }}
        </text>
      </g>
      <g v-for="(item, seriesIndex) in series" :key="item.name" class="series">
        <path
          :d="path(item.values)"
          fill="none"
          :stroke="item.color || colors[seriesIndex % colors.length]"
          stroke-width="2.5"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
        <circle
          v-for="(value, index) in item.values"
          v-show="value !== null && value !== undefined"
          :key="index"
          :cx="x(index)"
          :cy="value === null ? 0 : y(value as number)"
          r="2.6"
          :fill="item.color || colors[seriesIndex % colors.length]"
        />
      </g>
    </svg>
    <details class="data-table-details">
      <summary>查看图表数据表</summary>
      <div class="table-scroll">
        <table class="data-table compact">
          <thead>
            <tr>
              <th>时间</th>
              <th v-for="item in series" :key="item.name">{{ item.name }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(label, index) in labels" :key="label">
              <td>{{ label }}</td>
              <td v-for="item in series" :key="item.name">{{ item.values[index] ?? '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </details>
  </div>
</template>
