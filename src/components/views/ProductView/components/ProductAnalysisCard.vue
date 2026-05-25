<template>
  <div class="bg-white rounded-lg shadow-md mb-6 overflow-hidden">
    <div class="h-1.5" :style="{ backgroundColor: color }"></div>

    <div class="p-5">
      <!-- 標題列 -->
      <div class="flex items-center justify-between mb-4">
        <div class="flex items-center gap-2">
          <span
            class="inline-block w-3 h-3 rounded-full flex-shrink-0"
            :style="{ backgroundColor: color }"
          ></span>
          <h3 class="text-lg font-bold text-gray-800">
            {{ productName }}
            <span class="text-sm font-normal text-gray-400 ml-1">{{ productCode }}</span>
          </h3>
        </div>
        <span class="text-xs text-gray-400 bg-gray-50 border border-gray-200 rounded-full px-3 py-1">銷售深入分析</span>
      </div>

      <!-- KPI 數據列 -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <div class="bg-gray-50 rounded-lg p-3">
          <div class="text-xs text-gray-500 mb-1">營收</div>
          <div class="text-xl font-bold text-gray-800">{{ formatCurrency(kpi.revenue) }}</div>
        </div>
        <div class="bg-gray-50 rounded-lg p-3">
          <div class="text-xs text-gray-500 mb-1">銷售數量</div>
          <div class="text-xl font-bold text-gray-800">{{ kpi.qty.toLocaleString() }}</div>
        </div>
        <div class="bg-gray-50 rounded-lg p-3">
          <div class="text-xs text-gray-500 mb-1">平均售價</div>
          <div class="text-xl font-bold text-gray-800">{{ formatCurrency(kpi.avgPrice) }}</div>
        </div>
        <div class="bg-gray-50 rounded-lg p-3">
          <div class="text-xs text-gray-500 mb-1">月增率 (MoM)</div>
          <div class="text-xl font-bold flex items-center gap-1" :class="momClass">
            <span>{{ momArrow }}</span>
            <span>{{ formatMom(kpi.mom) }}</span>
          </div>
        </div>
      </div>

      <!-- 圖表列 -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <div>
          <div class="text-sm font-medium text-gray-600 mb-2">價格趨勢</div>
          <div ref="priceChartEl" style="width: 100%; height: 240px;"></div>
        </div>
        <div>
          <div class="text-sm font-medium text-gray-600 mb-2">通路營收分佈</div>
          <div ref="channelChartEl" style="width: 100%; height: 240px;"></div>
        </div>
      </div>

      <!-- 地區排名 -->
      <div class="border-t border-gray-100 pt-4">
        <div class="text-sm font-medium text-gray-600 mb-3" title="依送貨地址縣市統計銷售額分佈">客戶地區分佈 ⓘ</div>
        <div v-if="regionData.insights.length" class="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div class="space-y-1.5">
            <div
              v-for="(insight, i) in regionData.insights"
              :key="insight.city"
              class="flex items-center justify-between text-sm rounded-lg px-3 py-2"
              :class="[
                i === 0 ? 'bg-amber-50 border border-amber-200' :
                i === 1 ? 'bg-slate-50 border border-slate-200' :
                          'bg-orange-50 border border-orange-200'
              ]"
              :title="`${insight.city} 銷售額佔比 ${insight.share}%`"
            >
              <span
                class="font-semibold"
                :class="i === 0 ? 'text-amber-700' : i === 1 ? 'text-slate-600' : 'text-orange-700'"
              >{{ insight.medal }} {{ insight.city }}</span>
              <span
                class="font-bold text-base"
                :class="i === 0 ? 'text-amber-600' : i === 1 ? 'text-slate-500' : 'text-orange-600'"
              >{{ insight.share }}%</span>
            </div>
          </div>
          <div class="flex flex-wrap gap-1.5 content-start">
            <span
              v-for="tag in regionData.tags.slice(3)"
              :key="tag.region"
              class="inline-block px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-500 border border-gray-200"
            >
              {{ tag.region }} {{ tag.share }}%
            </span>
          </div>
        </div>
        <div v-else class="text-xs text-gray-400">無地址資料</div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import * as echarts from 'echarts';
import { normalizeChannelName, getChannelGroup } from '@/utils/dataProcessor';

const props = defineProps({
  productCode: { type: String, required: true },
  productName: { type: String, required: true },
  index:       { type: Number, required: true },
  color:       { type: String, required: true },
  data:        { type: Array,  required: true },
  prevData:    { type: Array,  required: true },
});

// ── KPI ──
const kpi = computed(() => {
  const revenue = props.data.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const qty     = props.data.reduce((s, r) => s + (Number(r.quantity) || 0), 0);
  const avgPrice = qty > 0 ? revenue / qty : 0;
  const prevRevenue = props.prevData.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const mom = prevRevenue > 0 ? (revenue - prevRevenue) / prevRevenue : null;
  return { revenue, qty, avgPrice, mom };
});

const momClass  = computed(() => kpi.value.mom == null ? 'text-gray-400' : kpi.value.mom >= 0 ? 'text-green-600' : 'text-red-500');
const momArrow  = computed(() => kpi.value.mom == null ? '–' : kpi.value.mom >= 0 ? '▲' : '▼');

const formatCurrency = (v) =>
  v == null ? 'NT$ 0' : `NT$ ${Math.round(v).toLocaleString('zh-TW')}`;

function formatMom(mom) {
  if (mom == null) return 'N/A';
  return `${Math.abs(mom * 100).toFixed(1)}%`;
}

// ── 地區分佈 ──
const TAG_COLORS = [
  { bg: '#fee2e2', text: '#991b1b' },
  { bg: '#ffedd5', text: '#9a3412' },
  { bg: '#fef9c3', text: '#854d0e' },
  { bg: '#dcfce7', text: '#166534' },
  { bg: '#dbeafe', text: '#1e40af' },
  { bg: '#f3e8ff', text: '#6b21a8' },
  { bg: '#fce7f3', text: '#9d174d' },
  { bg: '#e0f2fe', text: '#075985' },
];

function getCity(address) {
  if (!address) return '';
  const m = address.replace(/^\d+/, '').match(/^(.+?[市縣])/);
  return m ? m[1] : '';
}

const regionData = computed(() => {
  const regionRevenue = {};
  let totalRev = 0;
  props.data.forEach(d => {
    const city = getCity(d.address);
    if (!city) return;
    const amt = Number(d.amount) || 0;
    regionRevenue[city] = (regionRevenue[city] || 0) + amt;
    totalRev += amt;
  });
  const sorted = Object.entries(regionRevenue)
    .map(([region, revenue], idx) => {
      const share = totalRev > 0 ? parseFloat(((revenue / totalRev) * 100).toFixed(1)) : 0;
      const colorSet = TAG_COLORS[idx % TAG_COLORS.length];
      return { region, share, bgColor: colorSet.bg, textColor: colorSet.text };
    })
    .sort((a, b) => b.share - a.share);
  const medals = ['🥇', '🥈', '🥉'];
  const insights = sorted.slice(0, 3).map((r, i) => ({ city: r.region, share: r.share, medal: medals[i] }));
  return { insights, tags: sorted };
});

// ── ECharts ──
const priceChartEl   = ref(null);
const channelChartEl = ref(null);
let priceInst   = null;
let channelInst = null;

function getPriceOption() {
  const daily = {};
  props.data.forEach(item => {
    if (!daily[item.date]) daily[item.date] = { rev: 0, qty: 0 };
    daily[item.date].rev += (Number(item.amount) || 0);
    daily[item.date].qty += (Number(item.quantity) || 0);
  });
  const sorted = Object.entries(daily).sort(([a], [b]) => a.localeCompare(b));
  const dates  = sorted.map(([d]) => d);
  const prices = sorted.map(([, v]) => v.qty > 0 ? Math.round(v.rev / v.qty) : 0);

  return {
    tooltip: { trigger: 'axis', formatter: (p) => `${p[0].name}<br/>均價：${formatCurrency(p[0].value)}` },
    grid: { left: '3%', right: '4%', bottom: '3%', top: '5%', containLabel: true },
    xAxis: { type: 'category', data: dates, axisLabel: { rotate: 40, fontSize: 9 } },
    yAxis: { type: 'value', axisLabel: { formatter: (v) => `${(v / 1000).toFixed(0)}k` } },
    series: [{
      name: '均價', type: 'line', data: prices, smooth: true, symbol: 'circle', symbolSize: 4,
      itemStyle: { color: props.color },
      lineStyle: { color: props.color, width: 2 },
      areaStyle: {
        color: {
          type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [{ offset: 0, color: props.color + 'aa' }, { offset: 1, color: props.color + '11' }],
        },
      },
    }],
  };
}

function getChannelOption() {
  const map = {};
  props.data.forEach(item => {
    const raw   = item.channelRaw || item.channel;
    const group = getChannelGroup(raw);
    const ch    = group === 'ecom' ? normalizeChannelName(raw) : raw;
    map[ch] = (map[ch] || 0) + (Number(item.amount) || 0);
  });
  const sortedEntries = Object.entries(map).sort(([, a], [, b]) => a - b);

  return {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (p) => `${p[0].name}<br/>營收：${formatCurrency(p[0].value)}` },
    grid: { left: '3%', right: '8%', bottom: '3%', top: '5%', containLabel: true },
    xAxis: { type: 'value', axisLabel: { formatter: (v) => `${(v / 10000).toFixed(0)}萬` } },
    yAxis: { type: 'category', data: sortedEntries.map(([name]) => name), axisLabel: { fontSize: 10 } },
    series: [{
      name: '營收', type: 'bar',
      data: sortedEntries.map(([, v]) => v),
      itemStyle: { color: props.color, borderRadius: [0, 3, 3, 0] },
      label: { show: false },
    }],
  };
}

async function renderCharts() {
  await nextTick();
  if (priceChartEl.value) {
    if (!priceInst) priceInst = echarts.init(priceChartEl.value);
    priceInst.setOption(getPriceOption(), true);
  }
  if (channelChartEl.value) {
    if (!channelInst) channelInst = echarts.init(channelChartEl.value);
    channelInst.setOption(getChannelOption(), true);
  }
}

function onResize() {
  priceInst?.resize();
  channelInst?.resize();
}

watch(() => props.data, renderCharts, { deep: true });

onMounted(() => {
  window.addEventListener('resize', onResize);
  renderCharts();
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize);
  priceInst?.dispose();
  channelInst?.dispose();
});
</script>
