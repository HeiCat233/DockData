import { computed, ref } from 'vue';
import type { AuthUser } from '@dock/contracts';
import { api } from '../api';

const user = ref<AuthUser | null>(null);
const loaded = ref(false);
const loginOpen = ref(false);

export function useAuth() {
  async function loadMe(): Promise<void> {
    if (loaded.value) return;
    try {
      const result = await api.me();
      user.value = result.user;
    } catch {
      user.value = null;
    } finally {
      loaded.value = true;
    }
  }

  async function login(username: string, password: string): Promise<void> {
    const result = await api.login(username, password);
    user.value = result.user;
    loaded.value = true;
    loginOpen.value = false;
  }

  async function logout(): Promise<void> {
    try {
      await api.logout();
    } finally {
      user.value = null;
    }
  }

  return {
    user,
    loaded,
    loginOpen,
    isAnalyst: computed(() => user.value?.role === 'analyst'),
    isLoggedIn: computed(() => Boolean(user.value)),
    loadMe,
    login,
    logout,
  };
}
