<template>
  <div class="bg-white rounded-xl shadow-sm p-4" style="min-height: 320px;">
    <apexchart
      v-if="series.length && series[0]?.data?.length"
      type="bar"
      height="320"
      :options="chartOptions"
      :series="series"
    />
    <div v-else class="flex items-center justify-center h-40 text-gray-400 text-sm">無資料</div>
  </div>
</template>

<script setup>
import VueApexCharts from 'vue3-apexcharts'
const apexchart = VueApexCharts

const props = defineProps({
  series: { type: Array, default: () => [] },
  chartOptions: { type: Object, default: () => ({}) },
})
</script>
