<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { noticeRevision } from '../composables/noticeRefresh';
import { api } from '../api';
import { notices, type Notice } from '../utils/insights';
const route = useRoute();
const router = useRouter();
const emit = defineEmits<{ revisit: [] }>();
const panel = ref<HTMLDialogElement>();
const items = ref<Notice[]>([]);
const loading = ref(false);
const failed = ref(false);
const period = ref('');
const range = computed(() =>
  ['7d', '90d'].includes(String(route.query.range)) ? String(route.query.range) : '30d',
);
let version = 0;
async function refresh() {
  const id = ++version;
  const query = { range: range.value, compare: '1' };
  loading.value = true;
  failed.value = false;
  items.value = [];
  period.value = '';
  try {
    const [report, videos] = await Promise.all([
      api.overview(query),
      api.breakdown({ ...query, dimension: 'video' }),
    ]);
    if (id !== version) return;
    period.value = report.range.from + ' 至 ' + report.range.to;
    items.value = notices(report, videos.rows);
  } catch {
    if (id === version) failed.value = true;
  } finally {
    if (id === version) loading.value = false;
  }
}
watch([() => route.fullPath, noticeRevision], refresh, { immediate: true });
function show() {
  panel.value?.showModal();
  if (!loading.value) void refresh();
}
async function follow(item: Notice) {
  panel.value?.close();
  const target = item.destination
    ? {
        path: '/pipeline',
        query: item.destination === 'quality' ? { tab: 'quality' } : { status: 'failed' },
      }
    : {
        path: '/explore',
        query: {
          metric: item.metric,
          range: range.value,
          videoId: item.videoId?.toString(),
          dimension: item.videoId ? 'video' : 'category',
        },
      };
  const same = target.path === route.path;
  await router.push(target);
  if (same) emit('revisit');
}
</script>
<template>
  <button class="icon-button bell" aria-haspopup="dialog" aria-label="预警中心" @click="show">
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M5 10a7 7 0 0 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7M10 21h4" />
    </svg>
    <span v-if="failed || items.length" class="bell-count">{{ failed ? '!' : items.length }}</span>
  </button>
  <Teleport to="body">
    <dialog ref="panel" class="alerts" aria-labelledby="notice-title" @click.self="panel?.close()">
      <div class="notice-body">
        <div class="panel-heading">
          <h2 id="notice-title">预警中心</h2>
          <button class="icon-button" aria-label="关闭预警" @click="panel?.close()">×</button>
        </div>
        <div class="alert-period">
          全站 · 近 {{ range.slice(0, -1) }} 天
          <button class="text-link button-link" :disabled="loading" @click="refresh">重新检测</button>
        </div>
        <p class="muted small">{{ period }} · 比例预警至少需 100 次观看</p>
        <p v-if="loading" role="status">正在检测…</p>
        <p v-else-if="failed" role="alert">数据加载失败，请重新检测。</p>
        <p v-else-if="!items.length">当前未发现符合规则的异常。</p>
        <button
          v-for="item in items"
          :key="item.title + item.metric + item.videoId"
          class="notice-row"
          @click="follow(item)"
        >
          <span :class="item.critical ? 'critical' : 'warning'"
            >{{ item.critical ? '严重' : '提醒' }} · {{ item.scope }}</span
          >
          <strong>{{ item.title }}</strong>
          <small>{{ item.detail }}</small>
        </button>
      </div>
    </dialog>
  </Teleport>
</template>
