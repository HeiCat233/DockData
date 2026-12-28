<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { useAuth } from '../composables/useAuth';

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ (e: 'update:open', value: boolean): void }>();
const auth = useAuth();
const username = ref('analyst');
const password = ref('analyst123');
const error = ref('');
const loading = ref(false);

watch(
  () => props.open,
  (open) => {
    if (open) {
      error.value = '';
      nextTick(() => document.querySelector<HTMLInputElement>('.modal-card input')?.focus());
      username.value = 'analyst';
      password.value = 'analyst123';
    }
  },
);

function close() {
  emit('update:open', false);
}

async function submit() {
  error.value = '';
  loading.value = true;
  try {
    await auth.login(username.value.trim(), password.value);
    emit('update:open', false);
  } catch (e) {
    error.value = e instanceof Error ? e.message : '登录失败';
  } finally {
    loading.value = false;
  }
}

function useDemo(name: 'reviewer' | 'analyst') {
  username.value = name;
  password.value = `${name}123`;
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="modal-backdrop" @click.self="close">
      <section
        @keydown.esc="close"
        class="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-title"
      >
        <button class="modal-close" type="button" aria-label="关闭登录窗口" @click="close">×</button>
        <img src="/favicon.svg" width="36" height="36" alt="" />
        <h2 id="login-title">登录演示账号</h2>
        <p class="muted">选择只读账号查看数据，或使用分析账号提交事件和发布规则。</p>
        <div class="demo-accounts">
          <button type="button" class="chip-button" @click="useDemo('reviewer')">
            只读账号 · reviewer
          </button>
          <button type="button" class="chip-button" @click="useDemo('analyst')">
            分析账号 · analyst
          </button>
        </div>
        <form class="form-stack" @submit.prevent="submit">
          <label>
            <span>用户名</span>
            <input v-model="username" name="username" autocomplete="username" required />
          </label>
          <label>
            <span>密码</span>
            <input
              v-model="password"
              name="password"
              type="password"
              autocomplete="current-password"
              required
            />
          </label>
          <p v-if="error" class="form-error" role="alert">{{ error }}</p>
          <button class="primary-button" type="submit" :disabled="loading">
            {{ loading ? '登录中…' : '登录' }}
          </button>
        </form>
      </section>
    </div>
  </Teleport>
</template>
