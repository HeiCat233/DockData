<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import LoginModal from './components/LoginModal.vue';
import { useAuth } from './composables/useAuth';

const auth = useAuth();
const route = useRoute();
const router = useRouter();
const loginOpen = auth.loginOpen;

const nav = [
  { path: '/report', code: '01', label: '报告', caption: '交互式指标报告' },
  { path: '/explore', code: '02', label: '分析', caption: '下钻与对比' },
  { path: '/pipeline', code: '03', label: '链路', caption: '事件与对账' },
  { path: '/rules', code: '04', label: '口径', caption: '规则版本' },
];

const theme = ref(localStorage.getItem('dock-theme') || 'light');
const currentTitle = computed(() => (route.meta.title as string) || '视频指标观测台');

function applyTheme(value: string) {
  document.documentElement.dataset.theme = value;
  localStorage.setItem('dock-theme', value);
}

function toggleTheme() {
  theme.value = theme.value === 'light' ? 'dark' : 'light';
  applyTheme(theme.value);
}

function go(path: string) {
  router.push(path);
}

onMounted(() => {
  applyTheme(theme.value);
  void auth.loadMe();
});
</script>

<template>
  <div class="app-shell">
    <aside class="sidebar" aria-label="主导航">
      <div class="brand" @click="go('/report')">
        <span class="brand-mark">DD</span>
        <div><strong>DOCK DATA</strong><small>视频指标观测台</small></div>
      </div>
      <nav class="side-nav">
        <RouterLink v-for="item in nav" :key="item.path" :to="item.path" class="nav-item">
          <span class="nav-code">{{ item.code }}</span>
          <span><strong>{{ item.label }}</strong><small>{{ item.caption }}</small></span>
        </RouterLink>
      </nav>
      <div class="sidebar-foot">
        <div class="foot-line"><span>数据源</span><strong>SQLite / Demo</strong></div>
        <div class="foot-line"><span>规则引擎</span><strong>v1</strong></div>
        <p class="sidebar-note">固定种子演示数据；所有数字可下钻、可追溯。</p>
      </div>
    </aside>

    <div class="app-main">
      <header class="topbar">
        <div class="topbar-left">
          <span class="mobile-brand">DD</span>
          <span class="crumb">Dock Data</span><span class="crumb-sep">/</span><span>{{ currentTitle }}</span>
        </div>
        <div class="topbar-actions">
          <button class="icon-button" type="button" :aria-label="theme === 'light' ? '切换到暗色模式' : '切换到亮色模式'" @click="toggleTheme">
            {{ theme === 'light' ? '◐' : '◑' }}
          </button>
          <template v-if="auth.isLoggedIn.value">
            <span class="user-chip">{{ auth.user.value?.displayName }} · {{ auth.user.value?.role }}</span>
            <button class="text-link button-link" type="button" @click="auth.logout()">退出</button>
          </template>
          <button v-else class="secondary-button" type="button" @click="loginOpen = true">登录</button>
        </div>
      </header>

      <main class="content">
        <RouterView />
      </main>

      <nav class="mobile-nav" aria-label="移动端主导航">
        <RouterLink v-for="item in nav" :key="item.path" :to="item.path" class="mobile-nav-item">
          <span class="nav-code">{{ item.code }}</span><span>{{ item.label }}</span>
        </RouterLink>
      </nav>
    </div>

    <LoginModal v-model:open="loginOpen" />
  </div>
</template>
