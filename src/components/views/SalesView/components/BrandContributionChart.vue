<template>
  <div class="bg-white rounded-lg shadow-md p-4">
    <div class="flex items-center justify-between mb-1">
      <h3 class="text-lg font-semibold">品牌佔比</h3>
      <span v-if="contributions.total" class="text-xs text-gray-400">
        合計 NT$ {{ Math.round(contributions.total).toLocaleString('zh-TW') }}
      </span>
    </div>

    <div
      v-show="!contributions.series.length"
      class="flex items-center justify-center text-gray-400 text-sm"
      style="height: 280px;"
    >
      暫無品牌資料
    </div>

    <div v-show="contributions.series.length" ref="containerRef">
      <apexchart
        ref="chartRef"
        type="donut"
        height="320"
        width="100%"
        :options="chartOptions"
        :series="contributions.series"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';

const props = defineProps({
  contributions: {
    type: Object,
    required: true,
    // { series: number[], labels: string[], colors: string[], total: number }
  },
});

const chartRef     = ref(null);
const containerRef = ref(null);

const chartOptions = computed(() => ({
  chart: {
    type: 'donut',
    toolbar: { show: false },
    animations: { enabled: false },
  },
  labels: props.contributions.labels,
  colors: props.contributions.colors,
  legend: {
    position: 'bottom',
    fontSize: '10px',
    itemMargin: { horizontal: 5, vertical: 2 },
    markers: { size: 8 },
    formatter: (label, opts) =>
      `${label}  ${opts.w.globals.seriesPercent[opts.seriesIndex][0].toFixed(1)}%`,
  },
  dataLabels: {
    enabled: true,
    formatter: (val) => val >= 5 ? `${val.toFixed(1)}%` : '',
    style: { fontSize: '10px', fontWeight: '600' },
    dropShadow: { enabled: false },
  },
  plotOptions: {
    pie: {
      donut: {
        size: '60%',
        labels: {
          show: true,
          total: {
            show: true,
            label: '品牌數',
            fontSize: '13px',
            color: '#6b7280',
            formatter: (w) => `${w.globals.series.length}`,
          },
        },
      },
    },
  },
  tooltip: {
    y: {
      formatter: (val) => `NT$ ${Math.round(val).toLocaleString('zh-TW')}`,
    },
  },
  stroke: { width: 2 },
}));

// v-show 兼容：寬度 0→非零時強制重繪（DashboardView 以 v-show 隱藏時寬度歸零）
let resizeObserver = null;
let lastWidth = 0;

onMounted(() => {
  if (!containerRef.value) return;
  resizeObserver = new ResizeObserver((entries) => {
    const width = entries[0]?.contentRect.width ?? 0;
    if (width > 0 && lastWidth === 0) {
      chartRef.value?.chart?.updateOptions({}, false, false);
    }
    lastWidth = width;
  });
  resizeObserver.observe(containerRef.value);
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
});
</script>
