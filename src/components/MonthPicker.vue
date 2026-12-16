<script setup lang="ts">
import { addMonths } from '../domain/calendar'
const props = defineProps<{ modelValue: string; max?: string }>()
const emit = defineEmits<{ 'update:modelValue': [string] }>()
function shift(n: number) {
  const m = addMonths(props.modelValue, n)
  if (!props.max || m <= props.max) emit('update:modelValue', m)
}
</script>
<template>
  <div class="month-picker">
    <button type="button" aria-label="上个月" @click="shift(-1)">‹</button
    ><input
      type="month"
      :value="modelValue"
      :max="max"
      aria-label="选择月份"
      @change="
        ($event.target as HTMLInputElement).value &&
        emit('update:modelValue', ($event.target as HTMLInputElement).value)
      "
    /><button
      type="button"
      aria-label="下个月"
      :disabled="!!max && modelValue >= max"
      @click="shift(1)"
    >
      ›
    </button>
  </div>
</template>
