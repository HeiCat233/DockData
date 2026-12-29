<script setup lang="ts">
import { refreshNotices } from '../composables/noticeRefresh';
import Icon from '../components/Icon.vue';
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { ReconciliationSummary, Scenario, Trace, Video } from '@dock/contracts';
import { SCENARIOS } from '@dock/contracts';
import { api } from '../api';
import StatusPill from '../components/StatusPill.vue';
import LoadingBlock from '../components/LoadingBlock.vue';
import ErrorState from '../components/ErrorState.vue';
import { useAuth } from '../composables/useAuth';
import { formatDateTime, formatNumber, qualityLabel } from '../utils/format';

const route = useRoute();
const router = useRouter();
const auth = useAuth();

const tab = ref<'pipeline' | 'quality'>(route.query.tab === 'quality' ? 'quality' : 'pipeline');
const traces = ref<Trace[]>([]);
const traceTotal = ref(0);
const statusFilter = ref(route.query.status === 'failed' ? 'failed' : '');
const page = ref(1);
const pageSize = 10;
const selectedTrace = ref<Trace | null>(null);
const scenarioLoading = ref('');
const replayLoading = ref(false);
const message = ref('');
const error = ref('');
const loading = ref(true);
const recon = ref<ReconciliationSummary | null>(null);
const reconLoading = ref(false);
const videos = ref<Video[]>([]);
const form = ref({
  userId: 'u-demo-1',
  videoId: 1,
  type: 'view' as 'view' | 'like' | 'dislike',
  watchMs: 60000,
});

const traceStatusLabel: Record<string, string> = {
  accepted: '已接受',
  duplicate: '幂等跳过',
  rejected: '已拒绝',
  failed: '失败',
};
const stepStatusLabel: Record<string, string> = {
  ok: '通过',
  skipped: '跳过',
  failed: '失败',
  rejected: '拒绝',
};

function requireAnalyst(): boolean {
  if (auth.isAnalyst.value) return true;
  message.value = '当前是只读演示，请登录 analyst 账号后操作。';
  auth.loginOpen.value = true;
  return false;
}

async function loadTraces() {
  loading.value = true;
  error.value = '';
  try {
    const result = await api.traces({
      status: statusFilter.value || undefined,
      page: page.value,
      pageSize,
    });
    traces.value = result.items;
    traceTotal.value = result.total;
    if (!selectedTrace.value && result.items.length) selectedTrace.value = result.items[0];
  } catch (e) {
    error.value = e instanceof Error ? e.message : '链路数据加载失败';
  } finally {
    loading.value = false;
  }
}

async function loadRecon() {
  try {
    recon.value = await api.reconciliation();
  } catch (e) {
    error.value = e instanceof Error ? e.message : '对账数据加载失败';
  }
}

async function simulate(scenario: Scenario) {
  if (!requireAnalyst()) return;
  scenarioLoading.value = scenario;
  message.value = '';
  try {
    const trace = await api.simulate(scenario);
    refreshNotices();
    if (trace.status === 'failed') tab.value = 'quality' === tab.value ? tab.value : 'pipeline';
    selectedTrace.value = trace;
    message.value = `已生成场景「${SCENARIOS.find((s) => s.key === scenario)?.label}」：${traceStatusLabel[trace.status] || trace.status}`;
    await loadTraces();
    await loadRecon();
  } catch (e) {
    message.value = e instanceof Error ? e.message : '场景执行失败';
  } finally {
    scenarioLoading.value = '';
  }
}

async function submitEvent() {
  if (!requireAnalyst()) return;
  message.value = '';
  try {
    const trace = await api.ingest({ ...form.value, watchMs: Number(form.value.watchMs) });
    refreshNotices();
    selectedTrace.value = trace;
    message.value = `已提交事件 ${trace.eventId}：${traceStatusLabel[trace.status] || trace.status}`;
    await loadTraces();
    await loadRecon();
  } catch (e) {
    message.value = e instanceof Error ? e.message : '提交失败';
  }
}

async function replay() {
  if (!selectedTrace.value || !requireAnalyst()) return;
  replayLoading.value = true;
  try {
    const trace = await api.replay(selectedTrace.value.traceId);
    refreshNotices();
    selectedTrace.value = trace;
    message.value = `重放完成：${traceStatusLabel[trace.status] || trace.status}（attempt ${trace.attempt}）`;
    await loadTraces();
    await loadRecon();
  } catch (e) {
    message.value = e instanceof Error ? e.message : '重放失败';
  } finally {
    replayLoading.value = false;
  }
}

async function runRecon() {
  if (!requireAnalyst()) return;
  reconLoading.value = true;
  try {
    recon.value = await api.runReconciliation();
    refreshNotices();
    message.value = `对账完成：${recon.value.status === 'pass' ? '通过' : recon.value.status === 'warning' ? '有异常待处理' : '失败'}`;
  } catch (e) {
    message.value = e instanceof Error ? e.message : '对账失败';
  } finally {
    reconLoading.value = false;
  }
}

function changeTab(next: 'pipeline' | 'quality') {
  tab.value = next;
  router.replace({ query: { ...route.query, tab: next } });
}

function selectTrace(trace: Trace) {
  selectedTrace.value = trace;
}

const pages = computed(() => Math.max(1, Math.ceil(traceTotal.value / pageSize)));

watch(statusFilter, () => {
  page.value = 1;
  void loadTraces();
});

onMounted(async () => {
  try {
    const videoResult = await api.videos({ pageSize: 100 });
    videos.value = videoResult.items;
  } catch {
    videos.value = [];
  }
  await Promise.all([loadTraces(), loadRecon(), auth.loadMe()]);
});
</script>

<template>
  <div class="page-shell">
    <header class="page-header">
      <div>
        <h1>数据链路实验室</h1>
        <p class="page-subtitle">模拟观看事件，追踪处理步骤并核对聚合结果。</p>
      </div>
      <div class="header-actions">
        <button
          class="secondary-button"
          :class="{ active: tab === 'pipeline' }"
          type="button"
          @click="changeTab('pipeline')"
        >
          链路实验
        </button>
        <button
          class="secondary-button"
          :class="{ active: tab === 'quality' }"
          type="button"
          @click="changeTab('quality')"
        >
          对账中心
        </button>
      </div>
    </header>

    <p v-if="message" class="inline-message" role="status">{{ message }}</p>
    <p v-if="!auth.isAnalyst.value" class="readonly-hint">
      当前为只读模式。<button
        class="text-link button-link"
        type="button"
        @click="auth.loginOpen.value = true"
      >
        登录 analyst 账号
      </button>
      后可提交事件、重放和对账。
    </p>

    <template v-if="tab === 'pipeline'">
      <section class="panel">
        <div class="panel-heading">
          <div>
            <h2>预设场景</h2>
          </div>
          <span class="muted small">选择场景，查看每个处理步骤</span>
        </div>
        <div class="scenario-grid">
          <button
            v-for="scenario in SCENARIOS"
            :key="scenario.key"
            class="scenario-card"
            type="button"
            :disabled="scenarioLoading === scenario.key"
            @click="simulate(scenario.key)"
          >
            <Icon :name="scenario.key === 'normal' ? 'check' : scenario.key" /><strong>{{
              scenario.label
            }}</strong>
            <span>{{ scenario.description }}</span>
            <em>{{ scenarioLoading === scenario.key ? '执行中…' : '运行 →' }}</em>
          </button>
        </div>
      </section>

      <section class="panel">
        <div class="panel-heading">
          <div>
            <h2>提交一条事件</h2>
          </div>
        </div>
        <form class="inline-form" @submit.prevent="submitEvent">
          <label><span>用户 ID</span><input v-model="form.userId" required /></label>
          <label
            ><span>视频</span
            ><select v-model.number="form.videoId">
              <option v-for="video in videos" :key="video.id" :value="video.id">
                {{ video.id }} · {{ video.title }}
              </option>
            </select></label
          >
          <label
            ><span>事件类型</span
            ><select v-model="form.type">
              <option value="view">view 观看</option>
              <option value="like">like 喜欢</option>
              <option value="dislike">dislike 不喜欢</option>
            </select></label
          >
          <label
            ><span>观看时长 ms</span><input v-model.number="form.watchMs" type="number" min="0" required
          /></label>
          <button class="primary-button" type="submit">提交事件</button>
        </form>
      </section>

      <div class="pipeline-layout">
        <section class="panel trace-list-panel">
          <div class="panel-heading">
            <div>
              <h2>链路轨迹</h2>
            </div>
            <select v-model="statusFilter" aria-label="筛选链路状态">
              <option value="">全部状态</option>
              <option value="accepted">已接受</option>
              <option value="duplicate">幂等跳过</option>
              <option value="rejected">已拒绝</option>
              <option value="failed">失败</option>
            </select>
          </div>
          <LoadingBlock v-if="loading" text="加载链路…" />
          <ErrorState v-else-if="error" :message="error" @retry="loadTraces" />
          <div v-else class="trace-list">
            <button
              v-for="trace in traces"
              :key="trace.traceId"
              type="button"
              class="trace-row"
              :class="{ selected: selectedTrace?.traceId === trace.traceId }"
              @click="selectTrace(trace)"
            >
              <StatusPill
                :status="trace.status"
                :label="traceStatusLabel[trace.status] || trace.status"
              />
              <span class="trace-id">{{ trace.eventId }}</span>
              <span class="muted small">{{ formatDateTime(trace.createdAt) }}</span>
            </button>
            <p v-if="!traces.length" class="empty-inline">没有符合条件的链路。</p>
          </div>
          <div class="pager">
            <button
              class="secondary-button"
              type="button"
              :disabled="page <= 1"
              @click="
                page -= 1;
                loadTraces();
              "
            >
              上一页
            </button>
            <span class="muted small">{{ page }} / {{ pages }}</span>
            <button
              class="secondary-button"
              type="button"
              :disabled="page >= pages"
              @click="
                page += 1;
                loadTraces();
              "
            >
              下一页
            </button>
          </div>
        </section>

        <section class="panel trace-detail-panel">
          <template v-if="selectedTrace">
            <div class="panel-heading">
              <div>
                <h2>{{ selectedTrace.eventId }}</h2>
              </div>
              <StatusPill
                :status="selectedTrace.status"
                :label="traceStatusLabel[selectedTrace.status] || selectedTrace.status"
              />
            </div>
            <p class="muted small">
              追踪编号 <span class="code">{{ selectedTrace.traceId }}</span> · 第
              {{ selectedTrace.attempt }} 次尝试
            </p>
            <ol class="step-list" :key="selectedTrace.traceId + selectedTrace.attempt">
              <li
                v-for="(step, index) in selectedTrace.steps"
                :key="`${step.name}-${index}`"
                class="step-item"
                :style="{ animationDelay: index * 45 + 'ms' }"
              >
                <span class="step-index">{{ index + 1 }}</span>
                <div>
                  <div class="step-title">
                    {{ step.name }}
                    <StatusPill
                      :status="step.status"
                      :label="stepStatusLabel[step.status] || step.status"
                    />
                  </div>
                  <p>{{ step.detail }}</p>
                </div>
              </li>
            </ol>
            <p v-if="selectedTrace.error" class="form-error">{{ selectedTrace.error }}</p>
            <div class="detail-actions">
              <button
                v-if="selectedTrace.status === 'failed'"
                class="primary-button"
                type="button"
                :disabled="replayLoading"
                @click="replay"
              >
                {{ replayLoading ? '重放中…' : '重放这条失败事件' }}
              </button>
              <span class="muted small">重放成功后，同一事件只计数一次。</span>
            </div>
            <details v-if="selectedTrace.payload" class="payload-details">
              <summary>查看事件参数</summary>
              <pre>{{ JSON.stringify(selectedTrace.payload, null, 2) }}</pre>
            </details>
          </template>
          <p v-else class="empty-inline">选择左侧一条链查看步骤。</p>
        </section>
      </div>
    </template>

    <template v-else>
      <section class="panel">
        <div class="panel-heading">
          <div>
            <h2>对账中心</h2>
          </div>
          <button class="primary-button" type="button" :disabled="reconLoading" @click="runRecon">
            {{ reconLoading ? '对账中…' : '运行一次对账' }}
          </button>
        </div>
        <LoadingBlock v-if="!recon" text="加载对账摘要…" />
        <template v-else>
          <div class="quality-banner" :class="`banner-${recon.status}`">
            <StatusPill :status="recon.status" :label="qualityLabel(recon.status)" />
            <strong>{{
              recon.status === 'pass'
                ? '有效事件与聚合结果一致。'
                : recon.status === 'warning'
                  ? '有失败链路待处理，聚合差异为 0。'
                  : '有效事件与聚合结果不一致，需要排查。'
            }}</strong>
            <span class="muted small">最近对账：{{ formatDateTime(recon.lastRunAt) }}</span>
          </div>
          <div class="quality-grid six">
            <div>
              <span>尝试数</span><strong>{{ formatNumber(recon.attempts) }}</strong>
            </div>
            <div>
              <span>有效事件</span><strong>{{ formatNumber(recon.accepted) }}</strong>
            </div>
            <div>
              <span>已拒绝</span><strong>{{ formatNumber(recon.rejected) }}</strong>
            </div>
            <div>
              <span>幂等跳过</span><strong>{{ formatNumber(recon.duplicate) }}</strong>
            </div>
            <div>
              <span>失败链路</span
              ><strong :class="{ danger: recon.failed > 0 }">{{ recon.failed }}</strong>
            </div>
            <div>
              <span>聚合总数</span><strong>{{ formatNumber(recon.aggregateTotal) }}</strong>
            </div>
          </div>
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>指标标识</th>
                  <th class="num">事件侧</th>
                  <th class="num">聚合侧</th>
                  <th class="num">差异</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in recon.metrics" :key="item.key">
                  <td>
                    <span class="code">{{ item.key }}</span>
                  </td>
                  <td class="num">{{ formatNumber(item.eventTotal) }}</td>
                  <td class="num">{{ formatNumber(item.aggregateTotal) }}</td>
                  <td class="num" :class="{ danger: item.diff > 0 }">{{ item.diff }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </section>
    </template>
  </div>
</template>
