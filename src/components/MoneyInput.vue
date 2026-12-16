<script setup lang="ts">
import { parseMoney, moneyInput } from '../domain/money'
const props = defineProps<{
  modelValue: string
  required?: boolean
  placeholder?: string
  readonly?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [string] }>()
function format() {
  if (!props.modelValue || props.readonly) return
  try {
    emit('update:modelValue', moneyInput(parseMoney(props.modelValue, true)))
  } catch {
    /* 保留输入以便修正 */
  }
}
</script>
<template>
  <div class="money-input">
    <input
      inputmode="decimal"
      :required="required"
      :readonly="readonly"
      :placeholder="placeholder ?? '请输入金额'"
      :value="modelValue"
      @blur="format"
      @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
    />
  </div>
</template>
