<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useId, watch } from 'vue';
import { formatNumber, formatPercent } from '../utils/format';
const props = withDefaults(
  defineProps<{
    labels: string[];
    series: { name: string; color?: string; values: (number | null)[] }[];
    height?: number;
    percent?: boolean;
    highlight?: number;
    selectable?: boolean;
    selected?: string;
  }>(),
  { height: 250 },
);
const emit = defineEmits<{ select: [bucket: string] }>();
function choose() {
  if (props.selectable && active.value !== null) emit('select', props.labels[active.value]);
}
const marker = computed(() => props.selected ? props.labels.indexOf(props.selected) : -1);
const uid = useId();
const box = ref<HTMLElement>();
const width = ref(820);
const active = ref<number | null>(null);
watch(
  () => props.labels,
  () => (active.value = null),
);
let observer: ResizeObserver;
onMounted(() => {
  observer = new ResizeObserver(([entry]) => (width.value = Math.max(160, entry.contentRect.width)));
  observer.observe(box.value!);
});
onUnmounted(() => observer?.disconnect());
const colors = ['var(--accent)', 'var(--teal)'];
const left = computed(() => (width.value < 400 ? 40 : 54));
const right = 14;
const bottom = computed(() => props.height - 30);
const values = computed(() =>
  props.series.flatMap((s) => s.values).filter((v): v is number => v !== null),
);
const scale = computed(() => {
  const raw = Math.max(1, ...values.value.map((v) => (props.percent ? v * 100 : v))) / 4;
  const unit = 10 ** Math.floor(Math.log10(raw));
  const step = Math.ceil(raw / unit) * unit;
  return 4 * (props.percent ? step / 100 : Math.max(1, step));
});
const fmt = (v: number | null) => (props.percent ? formatPercent(v) : formatNumber(v));
function x(i: number) {
  return (
    left.value +
    (width.value - left.value - right) *
      (props.labels.length === 1 ? 0.5 : i / (props.labels.length - 1))
  );
}
const y = (v: number) => bottom.value - ((bottom.value - 12) * v) / scale.value;
const ticks = computed(() => {
  const n = Math.min(props.labels.length, Math.max(2, Math.floor((width.value - left.value) / 88)));
  return Array.from({ length: n }, (_, i) =>
    Math.round((i * (props.labels.length - 1)) / Math.max(1, n - 1)),
  );
});
const plots = computed(() =>
  props.series.map((s, i) => {
    const chunks: { x: number; y: number }[][] = [];
    s.values.forEach((v, j) => {
      if (v === null) return;
      if (!j || s.values[j - 1] === null) chunks.push([]);
      chunks[chunks.length - 1].push({ x: x(j), y: y(v) });
    });
    return {
      color: s.color || colors[i],
      name: s.name,
      chunks: chunks.map((points) => {
        const d = 'M' + points.map((p) => p.x + ',' + p.y).join(' L');
        return { points, d, area: d + ' V' + bottom.value + ' H' + points[0].x + ' Z' };
      }),
    };
  }),
);
function move(e: MouseEvent) {
  const offset = e.clientX - (e.currentTarget as SVGElement).getBoundingClientRect().left;
  const last = props.labels.length - 1;
  active.value = Math.max(
    0,
    Math.min(last, Math.round(((offset - left.value) / (width.value - left.value - right)) * last)),
  );
}
function step(n: number) {
  active.value = Math.max(0, Math.min(props.labels.length - 1, (active.value ?? 0) + n));
}
</script>
<template>
  <div class="chart-wrap" ref="box">
    <div class="chart-legend">
      <span class="legend-item" v-for="(s,i) in plots" :key="i"
        ><i class="legend-dot" :style="{ background: s.color }" />{{ s.name }}</span
      >
    </div>
    <p v-if="!values.length" class="empty-inline">当前区间暂无可用数据</p>
    <div v-else class="plot">
      <svg
        class="line-chart"
        :viewBox="'0 0 ' + width + ' ' + height"
        role="img"
        tabindex="0"
        :aria-label="series.map((s) => s.name).join('、') + '趋势，使用左右键查看各期数据'"
        @click="move($event); choose()"
        @keydown.enter.prevent="choose"
        @pointermove="move"
        @pointerdown="move"
        @pointerleave="active = null"
        @blur="active = null"
        @focus="active = 0"
        @keydown.left.prevent="step(-1)"
        @keydown.right.prevent="step(1)"
        @keydown.esc="active = null"
      >
        <g v-for="k in [0, 1, 2, 3, 4]" :key="k" class="grid">
          <line :x1="left" :x2="width - right" :y1="y((k * scale) / 4)" :y2="y((k * scale) / 4)" />
          <text :x="left - 9" :y="y((k * scale) / 4) + 4" text-anchor="end">
            {{
              percent
                ? +(k * scale * 25).toFixed(2) + '%'
                : (k * scale) / 4 >= 1000
                  ? +((k * scale) / 4000).toFixed(2) + 'k'
                  : (k * scale) / 4
            }}
          </text>
        </g>
        <text
          v-for="i in ticks"
          :key="i"
          :x="x(i)"
          :y="height - 6"
          :text-anchor="i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'"
        >
          {{ labels[i].length === 10 ? labels[i].slice(5) : labels[i] }}
        </text>
        <g v-for="(s, i) in plots" :key="i" :color="s.color" :opacity="highlight == null || highlight === i ? 1 : 0.2">
          <defs>
            <linearGradient :id="uid + '-' + i" x2="0" y2="1">
              <stop stop-color="currentColor" stop-opacity=".17" />
              <stop offset="1" stop-color="currentColor" stop-opacity=".01" />
            </linearGradient>
          </defs>
          <g v-for="(part, j) in s.chunks" :key="j">
            <path :d="part.area" :fill="'url(#' + uid + '-' + i + ')'" />
            <path
              :d="part.d"
              stroke="currentColor"
              fill="none"
              :stroke-width="highlight === i ? 3.5 : 2.5"
              stroke-linejoin="round"
              stroke-linecap="round"
            />
            <circle
              v-for="p in part.points.length <= 8 ? part.points : []"
              :key="p.x"
              :cx="p.x"
              :cy="p.y"
              r="3.5"
              stroke="currentColor"
              stroke-width="2"
              fill="var(--surface)"
            />
          </g>
        </g>
        <line v-if="marker >= 0" :x1="x(marker)" :x2="x(marker)" y1="8" :y2="bottom"
          stroke="var(--accent)" stroke-width="2" opacity=".65" />
        <g v-if="active !== null">
          <line
            :x1="x(active)"
            :x2="x(active)"
            y1="8"
            :y2="bottom"
            stroke="var(--muted-2)"
            stroke-dasharray="4 4"
          />
          <template v-for="(s, i) in series" :key="i">
            <circle
              v-if="s.values[active] != null"
              :cx="x(active)"
              :cy="y(s.values[active]!)"
              :fill="plots[i].color"
              stroke="var(--surface)"
              stroke-width="2"
              r="5"
            />
          </template>
        </g>
      </svg>
      <div
        v-if="active !== null"
        class="tip"
        role="status"
        :style="{
          left:
            Math.max(0, Math.min(width - 155, x(active) + (x(active) > width / 2 ? -166 : 14))) + 'px',
        }"
      >
        {{ labels[active] }}
        <div v-for="(s,i) in series" :key="i">
          <span>{{ s.name }}</span> <strong>{{ fmt(s.values[active]) }}</strong>
        </div>
      </div>
    </div>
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
              <td><button v-if="selectable" class="text-link button-link" @click="emit('select', label)">{{ label }}</button><template v-else>{{ label }}</template></td>
              <td v-for="item in series" :key="item.name">{{ fmt(item.values[index]) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </details>
  </div>
</template>
