<script setup lang="ts">
import { computed, useId } from 'vue';
import Icon from './Icon.vue';
const props = defineProps<{
  label: string;
  value: string;
  icon: string;
  points: (number | null)[];
  delta: number | null;
  compare: boolean;
}>();
const id = useId();
const segments = computed(() => {
  const values = props.points.filter((v): v is number => v !== null);
  const min = Math.min(...values),
    max = Math.max(...values);
  const lines: string[][] = [];
  props.points.forEach((v, i) => {
    if (v === null) return;
    if (!i || props.points[i - 1] === null) lines.push([]);
    lines[lines.length - 1].push(
      [
        (100 * i) / Math.max(1, props.points.length - 1),
        max === min ? 18 : 33 - (29 * (v - min)) / (max - min),
      ].join(','),
    );
  });
  return lines;
});
</script>
<template>
  <button class="kpi-card" :class="icon" :aria-label="label + ' ' + value + '，查看分析'">
    <span class="kpi-label"
      ><i><Icon :name="icon" /></i>{{ label }}</span
    >
    <strong class="kpi-value">{{ value }}</strong>
    <span class="kpi-foot" v-if="compare"
      >较上期
      <b
        v-if="delta !== null"
        :class="delta === 0 ? '' : delta > 0 !== (icon === 'dislike') ? 'up' : 'down'"
        >{{ delta === 0 ? '' : delta > 0 ? '↑' : '↓' }} {{ Math.abs(delta).toFixed(1) }}%</b
      >
      <span v-else>—</span>
    </span>
    <span v-else class="kpi-foot">查看分析 ↗</span>
    <svg v-if="points.length > 1" class="spark" viewBox="0 0 100 44" aria-hidden="true">
      <defs>
        <linearGradient :id="id" x2="0" y2="1">
          <stop stop-color="currentColor" stop-opacity=".23" />
          <stop offset="1" stop-color="currentColor" stop-opacity="0" />
        </linearGradient>
      </defs>
      <g v-for="(line, i) in segments" :key="i">
        <polygon
          :fill="'url(#' + id + ')'"
          :points="
            line[0].split(',')[0] +
            ',44 ' +
            line.join(' ') +
            ' ' +
            line[line.length - 1].split(',')[0] +
            ',44'
          "
        />
        <polyline
          :points="line.join(' ')"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linejoin="round"
        />
      </g>
    </svg>
  </button>
</template>
