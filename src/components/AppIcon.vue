<script setup lang="ts">
defineProps<{ name: string; size?: number }>()
const paths: Record<string, string> = {
  home: 'M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z',
  assets: 'M3 7h17a1 1 0 0 1 1 1v12H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14v3 M21 12h-5a2 2 0 0 0 0 4h5',
  flow: 'M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4',
  plan: 'M4 20V5m0 15h16M7 15l4-5 4 3 5-8',
  settings:
    'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M9 3h6l1 3 3 1 2 4-2 2v4l-4 3-3-1-3 1-4-3v-4l-2-2 2-4 3-1z',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  plus: 'M12 5v14M5 12h14',
  shield: 'M12 2 3 6v6c0 5 4 8 9 10 5-2 9-5 9-10V6z M8 12l3 3 5-6',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  calendar: 'M4 6h16v15H4z M4 10h16M8 3v5m8-5v5',
  layers: 'M3 8l9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  wallet: 'M3 7l15-4v4 M3 7h18v13H3z M21 12h-5v4h5',
  logo: 'M3 18 9 7l4 7 4-9 5 13 M5 18h15',
}
</script>
<template>
  <svg
    :width="size ?? 22"
    :height="size ?? 22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="paths[name] ?? paths.logo" />
  </svg>
</template>
