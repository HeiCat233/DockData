<script setup lang="ts">
withDefaults(defineProps<{ text?: string }>(), { text: '正在加载…' });
</script>

<template>
  <div class="loading-block" role="status" aria-live="polite">
    <span class="loading-dot"></span>
    {{ text }}
  </div>
</template>
