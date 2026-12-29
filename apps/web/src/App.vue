<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AlertCenter from './components/AlertCenter.vue';
import LoginModal from './components/LoginModal.vue';
import Icon from './components/Icon.vue';
import { useAuth } from './composables/useAuth';
const auth = useAuth();
const loginOpen = auth.loginOpen;
const route = useRoute();
const nav = { report: '指标报告', explore: '指标分析', pipeline: '链路实验室', rules: '口径治理' };
const open = ref(false);
const revision = ref(0);
function getTheme() {
  try {
    const theme = window.localStorage?.getItem('dock-theme');
    if (theme) return theme === 'dark';
  } catch {
    /* Storage may be disabled. */
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}
const dark = ref(getTheme());
watch(
  dark,
  (value) => {
    document.documentElement.dataset.theme = value ? 'dark' : 'light';
  },
  { immediate: true },
);
watch(dark, (value) => {
  try {
    window.localStorage?.setItem('dock-theme', value ? 'dark' : 'light');
  } catch {
    /* Keep the in-memory selection. */
  }
});
watch(
  () => route.path,
  () => {
    open.value = false;
    window.scrollTo(0, 0);
    document.title = route.meta.title + ' · Dock Data';
  },
  { immediate: true },
);
onMounted(() => void auth.loadMe());
</script>
<template>
  <a class="skip" href="#main">跳至内容</a>
  <header class="mast" @keydown.esc="open = false">
    <div class="wrap toolbar">
      <RouterLink class="wordmark" to="/report"
        ><img src="/favicon.svg" width="33" height="33" alt="" />Dock Data</RouterLink
      >
      <nav id="navigation" :class="{ open }" aria-label="主导航">
        <RouterLink v-for="(label, path) in nav" :key="path" :to="'/' + path" @click="open = false">{{
          label
        }}</RouterLink>
      </nav>
      <div class="tools">
        <button
          class="icon-button"
          :aria-label="dark ? '切换浅色主题' : '切换深色主题'"
          @click="dark = !dark"
        >
          <Icon :name="dark ? 'sun' : 'moon'" />
        </button>
        <AlertCenter @revisit="revision++" />
        <template v-if="auth.isLoggedIn.value">
          <span class="user-chip" :title="auth.user.value?.role">{{
            auth.user.value?.displayName
          }}</span>
          <button class="text-link button-link" @click="auth.logout()">退出</button>
        </template>
        <button
          v-else
          class="secondary-button"
          @click="
            open = false;
            loginOpen = true;
          "
        >
          <Icon name="user" />登录
        </button>
        <button
          class="icon-button toggle"
          aria-controls="navigation"
          :aria-expanded="open"
          aria-label="主菜单"
          @click="open = !open"
        >
          <Icon :name="open ? 'close' : 'menu'" />
        </button>
      </div>
    </div>
  </header>
  <main class="wrap" id="main" @click="open = false"><RouterView :key="revision" /></main>
  <LoginModal v-model:open="loginOpen" />
</template>
