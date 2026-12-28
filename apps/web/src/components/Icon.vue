<script setup lang="ts">
defineProps<{ name: string }>();
const paths: Record<string, string> = {
  moon: 'M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M5 21a7 6 0 0 1 14 0',
  share: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  pulse: 'M2 12h5l3-9 4 18 3-9h5',
  date: 'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4',
  play: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M10 8.5l5 3.5-5 3.5z',
  check: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
  like: 'M7 10H3v11h4zM7 10l5-8q3 0 2 4l-1 3h6q3 0 2 4l-2 7q-.2 1-2 1H7',
  duplicate: 'M9 9h11v11H9zM5 15H3V3h12v2',
  invalid: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M6 6l12 12',
  failure: 'M12 3 2 21h20zM12 10v4m0 3v.1',
  late: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2',
  menu: 'M3 6h18M3 12h18M3 18h18',
  close: 'M5 5l14 14M19 5 5 19',
};
</script>
<template>
  <svg
    class="glyph"
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path
      :d="paths[name === 'dislike' ? 'like' : name]"
      :transform="name === 'dislike' ? 'rotate(180 12 12)' : undefined"
    />
  </svg>
</template>
