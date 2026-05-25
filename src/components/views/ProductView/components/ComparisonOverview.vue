<template>
  <div class="bg-white rounded-lg shadow-md p-5 mb-6">
    <h2 class="text-base font-semibold text-gray-700 mb-4">產品比較總覽</h2>

    <!-- C-1: 營收比較 + 均價趨勢 -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
      <div>
        <div class="text-sm font-medium text-gray-600 mb-2">產品營收比較</div>
        <div ref="revenueChartEl" style="width: 100%; height: 260px;"></div>
      </div>
      <div>
        <div class="text-sm font-medium text-gray-600 mb-2">每日均價趨勢</div>
        <div ref="trendChartEl" style="width: 100%; height: 260px;"></div>
      </div>
    </div>

    <!-- C-2: 通路佔比並排圓餅圖 -->
    <div>
      <div class="text-sm font-medium text-gray-600 mb-3">通路佔比</div>
      <div class="grid gap-4" :class="donutGridClass">
        <div
          v-for="(product, index) in products"
          :key="'donut-' + product.code"
          class="border border-gray-100 rounded-lg p-3"
        >
          <div
            class="text-sm font-semibold mb-2 truncate"
            :style="{ color: themeColors[index] }"
          >
            {{ product.name }}
          </div>
          <div
            :ref="(el) => { donutEls[index] = el; }"
            style="width: 100%; height: 200px;"
          ></div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import * as echarts from 'echarts';
import { normalizeChannelName, getChannelGroup } from '@/utils/dataProcessor';

const props = defineProps({
  // [{ code: String, name: String, data: Array<SalesRow> }]
  products: { type: Array, required: true },
  themeColors: { type: Array, required: true },
});

// ── Template refs ──
const revenueChartEl = ref(null);
const trendChartEl = ref(null);
// v-for 用普通陣列而非 ref，避免 v-for 更新時 reactive 層帶來額外開銷
const donutEls = [];

// ── ECharts 實例 ──
let revenueInst = null;
let trendInst = null;
let donutInstances = [];

// ── 圓餅圖欄數 ──
const donutGridClass = computed(() => {
  const n = props.products.length;
  if (n === 1) return 'grid-cols-1';
  if (n === 2) return 'grid-cols-2';
  if (n === 3) return 'grid-cols-3';
  return 'grid-cols-2 lg:grid-cols-4';
});

// ── 格式化工具 ──
const fmt = (v) => v == null ? 'NT$ 0' : `NT$ ${Math.round(v).toLocaleString('zh-TW')}`;

// ── 營收長條圖 option ──
function getRevenueCompareOption() {
  const names = props.products.map(p => p.name);
  const revenues = props.products.map(p =>
    p.data.reduce((s, r) => s + (Number(r.amount) || 0), 0)
  );
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => `${params[0].name}<br/>營收：${fmt(params[0].value)}`,
    },
    grid: { left: '3%', right: '4%', bottom: '3%', top: '12%', containLabel: true },
    xAxis: {
      type: 'category',
      data: names,
      axisLabel: { fontSize: 11, interval: 0, overflow: 'truncate', width: 80 },
    },
    yAxis: {
      type: 'value',
      axisLabel: { formatter: (v) => `${(v / 10000).toFixed(0)}萬` },
    },
    series: [{
      name: '營收',
      type: 'bar',
      data: revenues.map((val, i) => ({
        value: val,
        itemStyle: { color: props.themeColors[i], borderRadius: [4, 4, 0, 0] },
      })),
      label: {
        show: true,
        position: 'top',
        formatter: (params) => fmt(params.value),
        fontSize: 10,
        color: '#374151',
      },
      barMaxWidth: 60,
    }],
  };
}

// ── 多折線均價趨勢 option ──
function getTrendCompareOption() {
  const allDates = new Set();
  const dailyMaps = props.products.map(({ data }) => {
    const map = {};
    data.forEach(item => {
      if (!map[item.date]) map[item.date] = { rev: 0, qty: 0 };
      map[item.date].rev += (Number(item.amount) || 0);
      map[item.date].qty += (Number(item.quantity) || 0);
      allDates.add(item.date);
    });
    return map;
  });
  const dates = Array.from(allDates).sort();
  const series = props.products.map(({ name }, i) => ({
    name,
    type: 'line',
    smooth: true,
    symbol: 'circle',
    symbolSize: 4,
    itemStyle: { color: props.themeColors[i] },
    lineStyle: { color: props.themeColors[i], width: 2 },
    data: dates.map(d => {
      const e = dailyMaps[i][d];
      return (e && e.qty > 0) ? Math.round(e.rev / e.qty) : null;
    }),
    connectNulls: false,
  }));
  return {
    tooltip: {
      trigger: 'axis',
      formatter: (params) => {
        const lines = params
          .filter(p => p.value != null)
          .map(p => `<span style="color:${p.color}">●</span> ${p.seriesName}：${fmt(p.value)}`);
        return [params[0].name, ...lines].join('<br/>');
      },
    },
    legend: { top: 0, type: 'scroll', textStyle: { fontSize: 11 } },
    grid: { left: '3%', right: '4%', bottom: '3%', top: '14%', containLabel: true },
    xAxis: { type: 'category', data: dates, axisLabel: { rotate: 40, fontSize: 9 } },
    yAxis: { type: 'value', axisLabel: { formatter: (v) => `${(v / 1000).toFixed(0)}k` } },
    series,
  };
}

// ── 通路圓餅圖 option（接收已篩選的 data 陣列） ──
function getDonutOption(data) {
  const map = {};
  data.forEach(item => {
    const raw = item.channelRaw || item.channel;
    const group = getChannelGroup(raw);
    const ch = group === 'ecom' ? normalizeChannelName(raw) : raw;
    map[ch] = (map[ch] || 0) + (Number(item.amount) || 0);
  });
  const pieData = Object.entries(map)
    .sort(([, a], [, b]) => b - a)
    .map(([name, value]) => ({ name, value }));
  return {
    tooltip: {
      trigger: 'item',
      formatter: (p) => `${p.name}<br/>營收：${fmt(p.value)}<br/>佔比：${p.percent}%`,
    },
    legend: {
      orient: 'vertical', left: 0, top: 'center',
      textStyle: { fontSize: 10 },
      formatter: (name) => name.length > 8 ? name.slice(0, 8) + '…' : name,
    },
    series: [{
      type: 'pie',
      radius: ['38%', '65%'],
      center: ['65%', '50%'],
      data: pieData,
      label: { show: true, position: 'inside', formatter: '{d}%', fontSize: 11, fontWeight: 'bold', color: '#fff' },
      labelLine: { show: false },
      emphasis: { itemStyle: { shadowBlur: 8, shadowColor: 'rgba(0,0,0,0.3)' } },
    }],
  };
}

// ── 渲染所有圖表 ──
async function renderCharts() {
  await nextTick();

  // 營收長條圖
  if (revenueChartEl.value) {
    if (!revenueInst) revenueInst = echarts.init(revenueChartEl.value);
    revenueInst.setOption(getRevenueCompareOption(), true);
  }

  // 均價趨勢折線圖
  if (trendChartEl.value) {
    if (!trendInst) trendInst = echarts.init(trendChartEl.value);
    trendInst.setOption(getTrendCompareOption(), true);
  }

  // 圓餅圖：全部 dispose 後重建，避免 v-for keyed diff 後 DOM 脫鉤
  donutInstances.forEach(inst => inst.dispose());
  donutInstances = [];
  props.products.forEach((product, index) => {
    const el = donutEls[index];
    if (el) {
      const inst = echarts.init(el);
      inst.setOption(getDonutOption(product.data));
      donutInstances.push(inst);
    }
  });
}

function onResize() {
  revenueInst?.resize();
  trendInst?.resize();
  donutInstances.forEach(inst => inst.resize());
}

watch(() => props.products, renderCharts, { deep: true });

onMounted(() => {
  window.addEventListener('resize', onResize);
  renderCharts();
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize);
  revenueInst?.dispose();
  trendInst?.dispose();
  donutInstances.forEach(inst => inst.dispose());
});
</script>
