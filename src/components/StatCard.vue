<script setup lang="ts">
import AppIcon from './AppIcon.vue'
defineProps<{ label: string; value: string; hint?: string; icon?: string; accent?: boolean }>()
</script>
<template>
  <article class="stat-card" :class="{ accent }">
    <div class="stat-label">
      {{ label }} <span v-if="icon" class="stat-icon"><AppIcon :name="icon" :size="19" /></span>
    </div>
    <div class="stat-value">{{ value }}</div>
    <div v-if="hint" class="muted small">{{ hint }}</div>
  </article>
</template>
