<template>
  <div class="bg-white rounded-lg shadow-md p-4">
    <!-- 標題列 + 返回按鈕 -->
    <div class="flex items-center gap-3 mb-1">
      <h3 class="text-lg font-semibold">{{ chartTitle }}</h3>
      <n-button
        v-if="currentLevel === 'city'"
        size="small"
        secondary
        @click="drillUp"
      >← 返回全台概覽</n-button>
    </div>
    <p class="text-xs text-gray-400 mb-3">
      {{ currentLevel === 'region'
        ? '點擊區域可展開各縣市明細'
        : '各縣市對此產品的營收佔比（高滲透 ＝ 當地銷售集中於此品）' }}
    </p>

    <div
      v-show="isEmpty"
      class="flex items-center justify-center text-gray-400 text-sm"
      style="height: 220px;"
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
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { NButton } from 'naive-ui';
import { REGION_MAP } from '../useMarketLogic.js';

const props = defineProps({
  penetrationData: {
    type: Array,
    default: () => [],
    // Array<{ city, penetration, productRevenue, cityRevenue }>
  },
  regionalPenetrationData: {
    type: Array,
    default: () => [],
    // same shape but city field holds region name
  },
  productName: { type: String, default: '' },
});

const chartRef     = ref(null);
const containerRef = ref(null);

// ── Drill-down state ──────────────────────────────────────────────────────────
const currentLevel  = ref('region');   // 'region' | 'city'
const activeRegion  = ref(null);

function drillDown(region) {
  activeRegion.value = region;
  currentLevel.value = 'city';
}

function drillUp() {
  currentLevel.value = 'region';
  activeRegion.value = null;
}

// Reset when the user switches to a different product/category.
watch(() => props.penetrationData, () => {
  currentLevel.value = 'region';
  activeRegion.value = null;
});

// ── Display data ──────────────────────────────────────────────────────────────
const displayData = computed(() => {
  if (currentLevel.value === 'region') return props.regionalPenetrationData;
  return props.penetrationData
    .filter(d => (REGION_MAP[d.city] || '其他') === activeRegion.value)
    .sort((a, b) => b.penetration - a.penetration);
});

const isEmpty = computed(() => props.penetrationData.length === 0);

const chartTitle = computed(() => {
  if (!props.productName) return '產品區域滲透率';
  if (currentLevel.value === 'region') return `${props.productName} 區域概覽`;
  return `${props.productName} — ${activeRegion.value}`;
});

const chartHeight = computed(() => {
  if (currentLevel.value === 'region') return 220;
  return Math.max(200, displayData.value.length * 50);
});

// ── Chart config ──────────────────────────────────────────────────────────────
const formatCurrency = (v) =>
  `NT$ ${Math.round(v || 0).toLocaleString('zh-TW')}`;

const series = computed(() => [{
  name: '滲透率',
  data: displayData.value.map(d => parseFloat((d.penetration * 100).toFixed(2))),
}]);

const chartOptions = computed(() => {
  const isRegion   = currentLevel.value === 'region';
  const axisFontSz = isRegion ? '16px' : '14px';
  const maxPen     = Math.max(100, ...displayData.value.map(d => parseFloat((d.penetration * 100).toFixed(2))));

  return {
    chart: {
      type: 'bar',
      toolbar: { show: false },
      animations: { enabled: false },
      events: {
        dataPointSelection(_evt, _ctx, cfg) {
          if (!isRegion) return;
          const point = displayData.value[cfg.dataPointIndex];
          if (point) drillDown(point.city);
        },
      },
    },
    plotOptions: {
      bar: {
        horizontal:  true,
        barHeight:   isRegion ? '60%' : '55%',
        borderRadius: 3,
      },
    },
    colors: ['#10b981'],
    xaxis: {
      categories: displayData.value.map(d => d.city),
      labels: {
        formatter: (v) => `${v}%`,
        style: { fontSize: '11px' },
      },
      min: 0,
      max: maxPen,
    },
    yaxis: {
      labels: { style: { fontSize: axisFontSz } },
    },
    tooltip: {
      y: {
        formatter: (val, { dataPointIndex }) => {
          const d = displayData.value[dataPointIndex];
          if (!d) return `${val}%`;
          const hint = isRegion ? '（點擊展開）' : '';
          return `${val}%（${formatCurrency(d.productRevenue)} / ${formatCurrency(d.cityRevenue)}）${hint}`;
        },
      },
    },
    dataLabels: {
      enabled: true,
      formatter: (val) => `${val}%`,
      style: { fontSize: '10px', colors: ['#065f46'] },
      offsetX: 5,
    },
    legend: { show: false },
    grid:   { padding: { right: 20 } },
    states: {
      hover:  { filter: { type: 'lighten', value: 0.05 } },
      active: { filter: { type: 'darken',  value: 0.15 } },
    },
  };
});

// ── ResizeObserver (v-show 寬度 0 → 非零時強制重繪) ──────────────────────────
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
