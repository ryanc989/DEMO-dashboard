<template>
  <div class="bg-blue-50 rounded-lg shadow-md p-4 flex flex-col border border-blue-100">
    <div class="mb-1">
      <h3 class="text-base font-bold text-gray-800" style="font-size: 16px;">
        {{ productName ? `${productName} — 區域權重概覽` : '區域權重概覽' }}
      </h3>
      <p class="text-xs text-gray-400 mt-0.5">點擊區域查看縣市明細</p>
    </div>

    <div
      v-show="isEmpty"
      class="flex items-center justify-center text-gray-400 text-sm"
      :style="{ height: chartHeight + 'px' }"
    >
      {{ productName ? '無資料' : '請從上方選擇產品' }}
    </div>

    <div v-show="!isEmpty" ref="containerRef">
      <apexchart
        ref="chartRef"
        type="bar"
        :height="chartHeight"
        width="100%"
        :options="chartOptions"
        :series="series"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';

const props = defineProps({
  regionalPenetrationData: { type: Array, default: () => [] },
  selectedRegion:          { type: String, default: null },
  productName:             { type: String, default: '' },
  nationalAverage:         { type: Number, default: 0 },
});

const emit = defineEmits(['select-region']);

const chartRef     = ref(null);
const containerRef = ref(null);

const isEmpty     = computed(() => props.regionalPenetrationData.length === 0);
const chartHeight = 280;

const formatCurrency = (v) =>
  `NT$ ${Math.round(v || 0).toLocaleString('zh-TW')}`;

const series = computed(() => [{
  name: '滲透率',
  data: props.regionalPenetrationData.map(d =>
    parseFloat((d.penetration * 100).toFixed(2))
  ),
}]);

const chartOptions = computed(() => {
  const data    = props.regionalPenetrationData;
  const sel     = props.selectedRegion;
  const natAvg  = props.nationalAverage;
  const showRef = natAvg > 0;

  // Reserve headroom on the value axis so the reference line + label aren't clipped
  // when the national average exceeds every regional bar (e.g. niche product).
  const maxPen = Math.max(
    5,
    ...data.map(d => parseFloat((d.penetration * 100).toFixed(2))),
    showRef ? natAvg * 1.15 : 0,
  );

  // Selected bar → blue-500; unselected → gray-200
  const barColors   = data.map(d => d.city === sel ? '#3b82f6' : '#e5e7eb');
  // Label on blue-500 → white; label on gray-200 → gray-400
  const labelColors = data.map(d => d.city === sel ? '#ffffff' : '#9ca3af');

  return {
    chart: {
      type: 'bar',
      toolbar:    { show: false },
      animations: { enabled: true, speed: 300, easing: 'easeinout' },
      events: {
        dataPointSelection(_evt, _ctx, cfg) {
          const point = data[cfg.dataPointIndex];
          if (point) emit('select-region', point.city);
        },
      },
    },
    plotOptions: {
      bar: {
        horizontal:   true,
        barHeight:    '60%',
        borderRadius: 3,
        distributed:  true,
      },
    },
    stroke: { show: false },
    colors: barColors,
    xaxis: {
      categories: data.map(d => d.city),
      labels: {
        formatter: v => `${v}%`,
        style: { fontSize: '11px' },
      },
      min: 0,
      max: maxPen,
    },
    yaxis: {
      labels: {
        style: { fontSize: '14px', fontWeight: 700, colors: ['#374151'] },
      },
    },
    tooltip: {
      y: {
        formatter: (val, { dataPointIndex }) => {
          const d = data[dataPointIndex];
          if (!d) return `${val}%`;
          return `${val}%（${formatCurrency(d.productRevenue)} / ${formatCurrency(d.cityRevenue)}）`;
        },
      },
    },
    dataLabels: {
      enabled: true,
      formatter: val => `${val}%`,
      style: { fontSize: '11px', fontWeight: 600, colors: labelColors },
      offsetX: 5,
    },
    legend: { show: false },
    grid:   { padding: { right: 20, left: 0 } },
    annotations: showRef ? {
      xaxis: [{
        x:           natAvg,
        strokeDashArray: 4,
        borderColor: '#fbbf24',
        borderWidth: 2,
        label: {
          text:        `全台平均 ${natAvg.toFixed(2)}%`,
          borderColor: '#fbbf24',
          orientation: 'horizontal',
          position:    'top',
          offsetY:     -2,
          style: {
            color:      '#ffffff',
            background: '#fbbf24',
            fontSize:   '11px',
            fontWeight: 600,
            padding:    { left: 6, right: 6, top: 2, bottom: 2 },
          },
        },
      }],
    } : { xaxis: [] },
    states: {
      hover:  { filter: { type: 'lighten', value: 0.08 } },
      active: { filter: { type: 'none' } },
    },
  };
});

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
</script>

<style scoped>
:deep(.apexcharts-bar-area) {
  cursor: pointer;
}
</style>
