<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
import * as echarts from 'echarts/core'
import { LineChart, BarChart, PieChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { EChartsCoreOption } from 'echarts/core'
echarts.use([
  LineChart,
  BarChart,
  PieChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  CanvasRenderer,
])
const props = defineProps<{ option: EChartsCoreOption }>()
const el = ref<HTMLDivElement | null>(null)
let chart: ReturnType<typeof echarts.init> | undefined, observer: ResizeObserver | undefined
onMounted(() => {
  if (el.value) {
    chart = echarts.init(el.value)
    chart.setOption(props.option)
    observer = new ResizeObserver(() => chart?.resize())
    observer.observe(el.value)
  }
})
watch(
  () => props.option,
  (o) => chart?.setOption(o, true),
  { deep: true },
)
onBeforeUnmount(() => {
  observer?.disconnect()
  chart?.dispose()
})
</script>
<template>
  <div ref="el" class="chart" role="img" aria-label="财务数据图表，详细数据见相邻表格" />
</template>
<style scoped>
.chart {
  height: 280px;
  width: 100%;
  min-width: 0;
}
</style>
