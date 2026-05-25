<template>
  <div ref="wrapperRef" class="bg-white rounded-lg shadow-md p-4 mt-4 border border-gray-100">
    <!-- Header -->
    <div class="flex items-start justify-between mb-1">
      <div>
        <h3 class="text-base font-semibold text-gray-800">
          {{ cityName }} — {{ productName || '產品' }} 滲透率趨勢（與去年同期對比）
        </h3>
        <p class="text-xs text-gray-400 mt-0.5">
          今年 vs 去年同期{{ trendData.granularity === 'weekly' ? '週' : '日' }}滲透率（%）
        </p>
      </div>
      <button
        class="text-xs text-gray-300 hover:text-gray-500 transition-colors mt-0.5 shrink-0"
        @click="$emit('close')"
      >✕ 關閉</button>
    </div>

    <!-- No-data placeholder -->
    <div
      v-if="isEmpty"
      class="flex items-center justify-center text-gray-400 text-sm"
      style="height: 240px;"
    >
      此區間內無 {{ cityName }} × 此產品的銷售紀錄
    </div>

    <!-- Chart -->
    <div v-else ref="containerRef">
      <apexchart
        ref="chartRef"
        type="area"
        :height="260"
        width="100%"
        :options="chartOptions"
        :series="trendData.series"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';

const props = defineProps({
  trendData:   {
    type:    Object,
    default: () => ({ granularity: 'daily', categories: [], series: [] }),
    // { granularity: 'daily'|'weekly', categories: string[], series: [{ name, data: number[] }] }
  },
  cityName:    { type: String, default: '' },
  productName: { type: String, default: '' },
});

defineEmits(['close']);

const chartRef     = ref(null);
const containerRef = ref(null);
const wrapperRef   = ref(null);

// With the 0-fallback policy, null no longer appears; check for any non-zero value instead.
const isEmpty = computed(() =>
  !props.trendData.series?.some(s => s.data?.some(v => v > 0))
);

const chartOptions = computed(() => ({
  chart: {
    type:       'area',
    toolbar:    { show: false },
    zoom:       { enabled: false },
    animations: { enabled: false },
    sparkline:  { enabled: false },
  },
  stroke: {
    curve:     'smooth',
    width:     [2.5, 1.5],
    dashArray: [0, 5],
  },
  fill: {
    type:     'gradient',
    gradient: {
      shadeIntensity: 1,
      type:           'vertical',
      opacityFrom:    [0.25, 0.12],
      opacityTo:      [0.02, 0.02],
    },
  },
  colors: ['#10b981', '#94a3b8'],
  markers: { size: 0, hover: { size: 4 } },
  xaxis: {
    categories: props.trendData.categories,
    tickAmount: Math.min(12, props.trendData.categories.length),
    labels:     { style: { fontSize: '10px', colors: '#9ca3af' } },
    axisBorder: { show: false },
    axisTicks:  { show: false },
  },
  yaxis: {
    labels: {
      formatter: v => (v === null || v === undefined) ? '' : `${v}%`,
      style:     { fontSize: '11px' },
    },
    min: 0,
  },
  tooltip: {
    shared: true,
    intersect: false,
    y: {
      formatter: v => (v === null || v === undefined) ? '無資料' : `${v.toFixed(2)}%`,
    },
    x: { formatter: (_, { dataPointIndex }) =>
      props.trendData.categories[dataPointIndex] ?? '' },
  },
  dataLabels: { enabled: false },
  legend: {
    show:            true,
    position:        'top',
    horizontalAlign: 'right',
    fontSize:        '12px',
    markers:         { width: 10, height: 3, radius: 2 },
    itemMargin:      { horizontal: 8 },
  },
  grid: {
    borderColor: '#f3f4f6',
    padding:     { right: 12, left: 0 },
  },
  noData: { text: '無資料', style: { color: '#9ca3af', fontSize: '13px' } },
}));

// ── ResizeObserver (v-show 寬度 0 → 非零時強制重繪) ────────────────────────────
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

onBeforeUnmount(() => resizeObserver?.disconnect());

// Expose the wrapper so the parent can scrollIntoView it.
defineExpose({ wrapperRef });
</script>
