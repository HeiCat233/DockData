<script setup lang="ts">
defineProps<{
  label: string;
  value: string;
  hint?: string;
  delta?: number | null;
  tone?: 'default' | 'accent' | 'warning';
}>();
</script>

<template>
  <article class="kpi-card" :class="tone && `kpi-${tone}`">
    <div class="kpi-label">{{ label }}</div>
    <div class="kpi-value">{{ value }}</div>
    <div class="kpi-foot">
      <span v-if="delta !== undefined && delta !== null" class="kpi-delta" :class="delta >= 0 ? 'up' : 'down'">
        {{ delta >= 0 ? '↑' : '↓' }} {{ Math.abs(delta).toFixed(1) }}%
      </span>
      <span class="kpi-hint">{{ hint }}</span>
    </div>
  </article>
</template>
