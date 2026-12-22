<script setup lang="ts">
withDefaults(defineProps<{ status: string; label?: string }>(), {});
</script>

<template>
  <span class="status-pill" :class="`status-${status}`">{{ label || status }}</span>
</template>
