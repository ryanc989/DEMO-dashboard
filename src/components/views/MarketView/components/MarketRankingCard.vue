<template>
  <div class="bg-white rounded-lg shadow-md p-4">
    <h3 class="text-lg font-semibold mb-1">縣市營收排行 Top 10</h3>
    <p class="text-xs text-gray-400 mb-3">點擊縣市切換上方分析；再點一次回全台合計</p>

    <div v-if="isEmpty" class="flex items-center justify-center text-gray-400 text-sm" style="height: 420px;">
      無資料
    </div>
    <div v-else ref="chartRef" style="width: 100%; height: 420px;"></div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import * as echarts from 'echarts';

const props = defineProps({
  cityRankings: {
    type: Array,
    default: () => [],
    // Array<{ city: string, revenue: number, qty: number, orders: number }>
  },
  consignment: {
    type: Object,
    default: () => ({ revenue: 0, qty: 0, orders: 0, breakdown: {} }),
    // { revenue: number, qty: number, orders: number, breakdown: Record<string, number> }
  },
  nonLocalOther: {
    type: Object,
    default: () => ({ revenue: 0, qty: 0, orders: 0, breakdown: {} }),
    // { revenue: number, qty: number, orders: number, breakdown: Record<string, number> }
  },
  selectedCity: {
    type: String,
    default: null,
  },
});

const emit = defineEmits(['update:selectedCity']);

const chartRef = ref(null);
let chart = null;
let resizeObserver = null;

const isEmpty = computed(() =>
  props.cityRankings.length === 0 &&
  props.consignment.revenue === 0 &&
  props.nonLocalOther.revenue === 0
);

const formatCurrency = (v) => {
  if (!v && v !== 0) return 'NT$ 0';
  return `NT$ ${Math.round(v).toLocaleString('zh-TW')}`;
};

const CITY_COLORS = [
  '#1d4ed8', '#2563eb', '#3b82f6', '#60a5fa', '#7c3aed',
  '#8b5cf6', '#a78bfa', '#0891b2', '#0e7490', '#164e63',
];

function buildChartOption() {
  const top10 = props.cityRankings.slice(0, 10);

  const bars = [
    ...top10.map((d, i) => ({
      name: d.city,
      value: d.revenue,
      itemStyle: {
        color: props.selectedCity === d.city ? '#f59e0b' : CITY_COLORS[i % CITY_COLORS.length],
        borderRadius: [0, 4, 4, 0],
      },
      _tooltip: `${d.city}<br/>營收：${formatCurrency(d.revenue)}`,
    })),
    ...(props.consignment.revenue > 0 ? [{
      name: '寄倉',
      value: props.consignment.revenue,
      itemStyle: { color: '#f39c12', borderRadius: [0, 4, 4, 0] },
      _tooltip: (() => {
        const lines = Object.entries(props.consignment.breakdown)
          .sort((a, b) => b[1] - a[1])
          .map(([raw, amt]) => `　${raw}：${formatCurrency(amt)}`).join('<br/>');
        return `寄倉（無送貨地址）<br/>合計：${formatCurrency(props.consignment.revenue)}<br/>${lines}`;
      })(),
    }] : []),
    ...(props.nonLocalOther.revenue > 0 ? [{
      name: '其他',
      value: props.nonLocalOther.revenue,
      itemStyle: { color: '#95a5a6', borderRadius: [0, 4, 4, 0] },
      _tooltip: (() => {
        const lines = Object.entries(props.nonLocalOther.breakdown)
          .sort((a, b) => b[1] - a[1])
          .map(([raw, amt]) => `　${raw}：${formatCurrency(amt)}`).join('<br/>');
        return `其他（達康 / 電話 / 外銷 / 商用 等）<br/>合計：${formatCurrency(props.nonLocalOther.revenue)}<br/>${lines}`;
      })(),
    }] : []),
  ];

  // ECharts 橫條由下往上，反轉讓 Top1 在最頂
  const reversed = [...bars].reverse();

  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) =>
        params[0].data._tooltip || `${params[0].name}<br/>營收：${formatCurrency(params[0].value)}`,
    },
    grid: { left: '15%', right: '8%', bottom: '3%', top: '3%', containLabel: true },
    xAxis: {
      type: 'value',
      axisLabel: { formatter: (v) => `${(v / 1000000).toFixed(1)}M` },
    },
    yAxis: {
      type: 'category',
      data: reversed.map(b => b.name),
      axisLabel: { fontSize: 12 },
    },
    series: [{
      name: '營收',
      type: 'bar',
      cursor: 'pointer',
      data: reversed.map(b => ({ value: b.value, itemStyle: b.itemStyle, _tooltip: b._tooltip })),
      label: {
        show: true,
        position: 'right',
        formatter: (p) => `${(p.value / 10000).toFixed(0)}萬`,
        fontSize: 11,
      },
    }],
  };
}

function initChart() {
  if (!chartRef.value || chart) return;
  chart = echarts.init(chartRef.value);

  resizeObserver = new ResizeObserver(() => chart?.resize());
  resizeObserver.observe(chartRef.value);

  chart.on('click', (params) => {
    if (params.componentType !== 'series') return;
    const name = params.name;
    if (name === '寄倉' || name === '其他') return;
    emit('update:selectedCity', props.selectedCity === name ? null : name);
  });

  chart.setOption(buildChartOption(), true);
}

function updateChart() {
  if (!chart) return;
  chart.setOption(buildChartOption(), true);
}

watch([() => props.cityRankings, () => props.consignment, () => props.nonLocalOther, () => props.selectedCity], updateChart);

onMounted(initChart);

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  chart?.dispose();
  chart = null;
});
</script>
