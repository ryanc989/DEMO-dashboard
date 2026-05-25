<template>
  <div class="bg-white rounded-lg shadow-md p-4">
    <h3 class="text-lg font-semibold mb-4">通路滲透率（各縣市 Top 10）</h3>
    <div
      v-show="isEmpty"
      class="flex items-center justify-center text-gray-400 text-sm"
      style="height: 420px;"
    >
      無資料
    </div>
    <div v-show="!isEmpty" ref="containerRef">
      <apexchart
        ref="chartRef"
        type="bar"
        height="420"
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
  cityRankings: {
    type: Array,
    default: () => [],
    // Array<{ city: string, revenue: number, qty: number, orders: number }>
  },
  cityChannelData: {
    type: Object,
    default: () => ({}),
    // Record<city: string, Record<channel: string, revenue: number>>
  },
  channelKeys: {
    type: Array,
    default: () => [],
    // string[] — normalized channel keys, already excluding 'OTHER'
  },
});

const chartRef = ref(null);
const containerRef = ref(null);

const top10Cities = computed(() => props.cityRankings.slice(0, 10).map(d => d.city));

const activeChannels = computed(() =>
  props.channelKeys.filter(ch =>
    top10Cities.value.some(city => (props.cityChannelData[city]?.[ch] || 0) > 0)
  )
);

const isEmpty = computed(() => top10Cities.value.length === 0);

const COLORS = ['#3498db', '#e67e22', '#27ae60', '#9b59b6', '#e74c3c', '#f1c40f', '#1abc9c', '#95a5a6'];

const formatCurrency = (v) => {
  if (!v && v !== 0) return 'NT$ 0';
  return `NT$ ${Math.round(v).toLocaleString('zh-TW')}`;
};

const series = computed(() =>
  activeChannels.value.map(ch => ({
    name: ch,
    data: top10Cities.value.map(city => props.cityChannelData[city]?.[ch] || 0),
  }))
);

const chartOptions = computed(() => ({
  chart: {
    type: 'bar',
    stacked: true,
    toolbar: { show: false },
    animations: { enabled: false },
  },
  plotOptions: {
    bar: { horizontal: false, columnWidth: '60%' },
  },
  colors: COLORS,
  xaxis: {
    categories: top10Cities.value,
    labels: { rotate: -30, style: { fontSize: '11px' } },
  },
  yaxis: {
    labels: { formatter: (v) => `${(v / 10000).toFixed(0)}萬` },
  },
  legend: { position: 'top', horizontalAlign: 'center' },
  tooltip: {
    shared: true,
    intersect: false,
    y: {
      formatter: (val, { dataPointIndex, w }) => {
        const total = w.globals.stackedSeriesTotals[dataPointIndex];
        const pct = total > 0 ? ((val / total) * 100).toFixed(1) : 0;
        return `${formatCurrency(val)} (${pct}%)`;
      },
    },
  },
  dataLabels: { enabled: false },
  grid: { padding: { bottom: 20 } },
}));

// v-show 兼容：當容器從 display:none 變為可見時（寬度 0→非零），強制圖表重繪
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
