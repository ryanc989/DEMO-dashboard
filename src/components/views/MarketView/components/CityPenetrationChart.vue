<template>
  <div class="bg-white rounded-lg shadow-md p-4 flex flex-col border border-emerald-100">
    <div class="mb-1">
      <h3 class="text-base font-bold text-gray-800" style="font-size: 16px;">
        {{ selectedRegion
          ? (productName ? `${productName} — ${selectedRegion} 執行明細` : `${selectedRegion} 執行明細`)
          : '執行明細' }}
      </h3>
      <p class="text-xs text-gray-400 mt-0.5">
        各縣市對此產品的營收佔比（高滲透 ＝ 當地銷售集中於此品）
      </p>
    </div>

    <div
      v-show="isEmpty"
      class="flex items-center justify-center text-gray-400 text-sm"
      :style="{ height: minHeight + 'px' }"
    >
      {{ selectedRegion ? '無資料' : '請點擊左側區域' }}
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
  cityDetailPenetrationData: { type: Array,  default: () => [] },
  selectedRegion:            { type: String, default: null },
  productName:               { type: String, default: '' },
});

const emit = defineEmits(['select-city']);

const chartRef     = ref(null);
const containerRef = ref(null);

const minHeight   = 280;
const isEmpty     = computed(() => props.cityDetailPenetrationData.length === 0);
const chartHeight = computed(() =>
  Math.max(minHeight, props.cityDetailPenetrationData.length * 46)
);

const formatCurrency = (v) =>
  `NT$ ${Math.round(v || 0).toLocaleString('zh-TW')}`;

// Interpolate between emerald-100 (#d1fae5) and emerald-700 (#047857) by ratio [0,1].
const GREEN_LOW  = [209, 250, 229];
const GREEN_HIGH = [4,   120, 87];

function penetrationToColor(ratio) {
  const r = Math.round(GREEN_LOW[0] + (GREEN_HIGH[0] - GREEN_LOW[0]) * ratio);
  const g = Math.round(GREEN_LOW[1] + (GREEN_HIGH[1] - GREEN_LOW[1]) * ratio);
  const b = Math.round(GREEN_LOW[2] + (GREEN_HIGH[2] - GREEN_LOW[2]) * ratio);
  return `rgb(${r},${g},${b})`;
}

const series = computed(() => [{
  name: '滲透率',
  data: props.cityDetailPenetrationData.map(d =>
    parseFloat((d.penetration * 100).toFixed(2))
  ),
}]);

const chartOptions = computed(() => {
  const data   = props.cityDetailPenetrationData;
  const maxPen = Math.max(5, ...data.map(d =>
    parseFloat((d.penetration * 100).toFixed(2))
  ));

  // Relative ratio within this region (0 = lowest, 1 = highest penetration).
  const maxRaw = data.length > 0 ? Math.max(...data.map(d => d.penetration)) : 1;
  const ratios = data.map(d => (maxRaw > 0 ? d.penetration / maxRaw : 0));

  const barColors   = ratios.map(r => penetrationToColor(r));
  // White label on dark bars (ratio > 0.55), dark green on light bars.
  const labelColors = ratios.map(r => r > 0.55 ? '#ffffff' : '#065f46');

  return {
    chart: {
      type: 'bar',
      toolbar:    { show: false },
      animations: { enabled: true, speed: 300, easing: 'easeinout' },
      events: {
        dataPointSelection(_evt, _ctx, cfg) {
          const point = data[cfg.dataPointIndex];
          if (point) emit('select-city', point.city);
        },
      },
    },
    plotOptions: {
      bar: {
        horizontal:   true,
        barHeight:    '55%',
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
    states: {
      hover: { filter: { type: 'lighten', value: 0.05 } },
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
