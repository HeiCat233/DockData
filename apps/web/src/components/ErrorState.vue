<script setup lang="ts">
defineProps<{ message?: string }>();
defineEmits<{ (e: 'retry'): void }>();
</script>

<template>
  <div class="error-block" role="alert">
    <strong>加载失败</strong>
    <p>{{ message || '请检查接口或稍后重试。' }}</p>
    <button class="secondary-button" type="button" @click="$emit('retry')">重试</button>
  </div>
</template>
