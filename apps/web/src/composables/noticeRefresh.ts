import { ref } from 'vue';

// Refresh the badge only after a write succeeds.
export const noticeRevision = ref(0);
export function refreshNotices() {
  noticeRevision.value++;
}
