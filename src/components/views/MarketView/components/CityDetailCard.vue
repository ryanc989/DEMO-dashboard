<template>
  <div class="bg-white rounded-lg shadow-md mt-6 overflow-hidden">
    <div class="h-1.5 bg-blue-500"></div>
    <div class="p-5">

      <!-- 標題列 -->
      <div class="flex items-center justify-between mb-5">
        <div class="flex items-center gap-2">
          <span class="inline-block w-3 h-3 rounded-full bg-blue-500"></span>
          <h3 class="text-lg font-bold text-gray-800">
            {{ selectedCity ? selectedCity + ' 深入分析' : '全台合計' }}
          </h3>
          <span class="text-xs text-gray-400 bg-gray-50 border border-gray-200 rounded-full px-3 py-1 ml-2">
            {{ periodLabel }}
          </span>
        </div>
        <button
          v-if="selectedCity"
          @click="$emit('clearCity')"
          class="text-xs text-blue-500 hover:text-blue-700 border border-blue-200 rounded-full px-3 py-1 transition-all"
        >← 回全縣市</button>
      </div>

      <!-- KPI 列 -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <div class="bg-gray-50 rounded-lg p-3">
          <div class="text-xs text-gray-500 mb-1">營收</div>
          <div class="text-xl font-bold text-gray-800">{{ formatCurrency(cityKpi.revenue) }}</div>
        </div>
        <div class="bg-gray-50 rounded-lg p-3">
          <div class="text-xs text-gray-500 mb-1">銷售數量</div>
          <div class="text-xl font-bold text-gray-800">{{ cityKpi.qty.toLocaleString() }}</div>
        </div>
        <div class="bg-gray-50 rounded-lg p-3">
          <div class="text-xs text-gray-500 mb-1">平均客單價</div>
          <div class="text-xl font-bold text-gray-800">{{ formatCurrency(cityKpi.avgPrice) }}</div>
        </div>
        <div class="bg-gray-50 rounded-lg p-3">
          <div class="text-xs text-gray-500 mb-1">環比</div>
          <div class="text-xl font-bold flex items-center gap-1" :class="momClass(cityKpi.mom)">
            <span>{{ momArrow(cityKpi.mom) }}</span>
            <span>{{ formatMom(cityKpi.mom) }}</span>
          </div>
        </div>
      </div>

      <!-- 通路圓餅 + 月趨勢 -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        <div>
          <div class="text-sm font-medium text-gray-600 mb-2">通路佔比</div>
          <div ref="cityDonutRef" style="width:100%; height:220px;"></div>
        </div>
        <div>
          <div class="flex items-center justify-between mb-2">
            <div class="text-sm font-medium text-gray-600">營收趨勢</div>
            <div class="flex gap-1 bg-gray-100 rounded-md p-0.5">
              <button
                v-for="g in GRANULARITIES"
                :key="g.v"
                class="px-2.5 py-0.5 text-xs rounded transition-colors"
                :class="trendGranularity === g.v ? 'bg-white text-blue-700 font-semibold shadow-sm' : 'text-gray-500 hover:text-gray-700'"
                @click="trendGranularity = g.v"
              >{{ g.l }}</button>
            </div>
          </div>
          <div ref="cityTrendRef" style="width:100%; height:220px;"></div>
        </div>
      </div>

      <!-- 熱銷 TOP5 -->
      <div class="border-t border-gray-100 pt-5">
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <!-- 業績額 TOP5 -->
          <div>
            <div class="text-sm font-medium text-gray-600 mb-3">熱銷產品 Top 5（業績額）</div>
            <div class="space-y-2">
              <div
                v-for="(p, i) in cityTop5Revenue"
                :key="'rev-' + p.code"
                class="flex items-center gap-2"
              >
                <span class="w-5 text-xs font-bold text-center" :class="rankColor(i)">{{ i + 1 }}</span>
                <div class="flex-1 min-w-0">
                  <div class="flex justify-between items-center mb-0.5">
                    <span class="text-xs text-gray-700 truncate" :title="p.name">{{ p.code }} {{ p.name }}</span>
                    <span class="text-xs font-semibold text-gray-800 ml-2 whitespace-nowrap">{{ formatCurrency(p.revenue) }}</span>
                  </div>
                  <div class="h-1.5 rounded-full bg-gray-100 overflow-hidden">
                    <div
                      class="h-full rounded-full bg-blue-400 transition-all"
                      :style="{ width: cityTop5Revenue[0].revenue > 0 ? (p.revenue / cityTop5Revenue[0].revenue * 100) + '%' : '0%' }"
                    ></div>
                  </div>
                </div>
              </div>
              <div v-if="!cityTop5Revenue.length" class="text-xs text-gray-400">無資料</div>
            </div>
          </div>

          <!-- 銷量 TOP5 -->
          <div>
            <div class="text-sm font-medium text-gray-600 mb-3">熱銷產品 Top 5（銷售量）</div>
            <div class="space-y-2">
              <div
                v-for="(p, i) in cityTop5Qty"
                :key="'qty-' + p.code"
                class="flex items-center gap-2"
              >
                <span class="w-5 text-xs font-bold text-center" :class="rankColor(i)">{{ i + 1 }}</span>
                <div class="flex-1 min-w-0">
                  <div class="flex justify-between items-center mb-0.5">
                    <span class="text-xs text-gray-700 truncate" :title="p.name">{{ p.code }} {{ p.name }}</span>
                    <span class="text-xs font-semibold text-gray-800 ml-2 whitespace-nowrap">{{ p.qty.toLocaleString() }} 件</span>
                  </div>
                  <div class="h-1.5 rounded-full bg-gray-100 overflow-hidden">
                    <div
                      class="h-full rounded-full bg-teal-400 transition-all"
                      :style="{ width: cityTop5Qty[0].qty > 0 ? (p.qty / cityTop5Qty[0].qty * 100) + '%' : '0%' }"
                    ></div>
                  </div>
                </div>
              </div>
              <div v-if="!cityTop5Qty.length" class="text-xs text-gray-400">無資料</div>
            </div>
          </div>
        </div>
      </div>

    </div>
  </div>
</template>

<script setup>
import { ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import * as echarts from 'echarts';

const props = defineProps({
  cityKpi:           { type: Object, required: true },
  cityTop5Revenue:   { type: Array,  default: () => [] },
  cityTop5Qty:       { type: Array,  default: () => [] },
  selectedCity:      { type: String, default: null },
  selectedCityItems: { type: Array,  default: () => [] },
  salesData:         { type: Array,  default: () => [] },
  periodLabel:       { type: String, default: '' },
});

defineEmits(['clearCity']);

// ── 內部狀態 ──────────────────────────────────────────────────────────────────
const GRANULARITIES = [{ v: 'day', l: '日' }, { v: 'week', l: '週' }, { v: 'month', l: '月' }];
const trendGranularity = ref('month');

const cityDonutRef = ref(null);
const cityTrendRef = ref(null);
let cityDonut = null;
let cityTrend = null;
const resizeObservers = [];

// ── 顯示 helpers ──────────────────────────────────────────────────────────────
const formatCurrency = (v) => {
  if (!v && v !== 0) return 'NT$ 0';
  return `NT$ ${Math.round(v).toLocaleString('zh-TW')}`;
};
const formatMom = (mom) => mom == null ? 'N/A' : `${Math.abs(mom * 100).toFixed(1)}%`;
const momClass  = (mom) => mom == null ? 'text-gray-400' : mom >= 0 ? 'text-green-600' : 'text-red-500';
const momArrow  = (mom) => mom == null ? '–' : mom >= 0 ? '▲' : '▼';
const rankColor = (i)   => ['text-amber-500', 'text-slate-400', 'text-orange-400', 'text-gray-400', 'text-gray-400'][i] ?? 'text-gray-400';

// ── ResizeObserver ────────────────────────────────────────────────────────────
function observeResize(el, chart) {
  const ro = new ResizeObserver(() => chart?.resize());
  ro.observe(el);
  resizeObservers.push(ro);
}

// ── 趨勢聚合 ──────────────────────────────────────────────────────────────────
function aggregateByGranularity(dailyMap, granularity) {
  if (granularity === 'day') return dailyMap;
  const result = {};
  Object.entries(dailyMap).forEach(([date, value]) => {
    const d = new Date(date);
    let key;
    if (granularity === 'week') {
      const day  = d.getUTCDay();
      const diff = d.getUTCDate() - day + (day === 0 ? -6 : 1);
      const mon  = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), diff));
      key = mon.toISOString().slice(0, 10);
    } else {
      key = date.slice(0, 7);
    }
    result[key] = (result[key] || 0) + value;
  });
  return result;
}

// ── ECharts 渲染 ──────────────────────────────────────────────────────────────
async function renderCityDetailCharts() {
  await nextTick();
  await nextTick();

  // 通路圓餅
  if (cityDonutRef.value) {
    if (!cityDonut) {
      cityDonut = echarts.init(cityDonutRef.value);
      observeResize(cityDonutRef.value, cityDonut);
    }
    const map = {};
    props.selectedCityItems.forEach(item => {
      const ch = item.channel || 'OTHER';
      map[ch] = (map[ch] || 0) + item.amount;
    });
    const pieData  = Object.entries(map).sort(([, a], [, b]) => b - a).map(([name, value]) => ({ name, value }));
    const totalPie = pieData.reduce((s, d) => s + d.value, 0);
    cityDonut.setOption({
      tooltip: {
        trigger: 'item',
        formatter: (p) => `${p.name}<br/>營收：${formatCurrency(p.value)}<br/>佔比：${p.percent}%`,
      },
      legend: {
        orient: 'vertical', left: 0, top: 'center', textStyle: { fontSize: 10 },
        formatter: (name) => {
          const item = pieData.find(d => d.name === name);
          if (!item || totalPie === 0) return name;
          return `${name}  ${((item.value / totalPie) * 100).toFixed(1)}%`;
        },
      },
      series: [{
        type: 'pie', radius: ['38%', '65%'], center: ['65%', '50%'], data: pieData,
        label: { show: false }, labelLine: { show: false },
        emphasis: { itemStyle: { shadowBlur: 8, shadowColor: 'rgba(0,0,0,0.3)' } },
      }],
    }, true);
  }

  // 營收趨勢（全期歷史，不受日期篩選限制）
  if (cityTrendRef.value) {
    if (!cityTrend) {
      cityTrend = echarts.init(cityTrendRef.value);
      observeResize(cityTrendRef.value, cityTrend);
    }
    const dailyMap = {};
    props.salesData.forEach(item => {
      const city = (item.address || '').trim();
      if (!city) return;
      if (props.selectedCity && city !== props.selectedCity) return;
      const date = (item.date || '').slice(0, 10);
      if (!date) return;
      dailyMap[date] = (dailyMap[date] || 0) + item.amount;
    });
    const agg  = aggregateByGranularity(dailyMap, trendGranularity.value);
    const keys = Object.keys(agg).sort();
    cityTrend.setOption({
      tooltip: { trigger: 'axis', formatter: (params) => `${params[0].name}<br/>營收：${formatCurrency(params[0].value)}` },
      grid: { left: '3%', right: '4%', bottom: '3%', top: '5%', containLabel: true },
      xAxis: { type: 'category', data: keys, axisLabel: { rotate: 30, fontSize: 9 } },
      yAxis: { type: 'value', axisLabel: { formatter: (v) => `${(v / 10000).toFixed(0)}萬` } },
      series: [{
        type: 'line', data: keys.map(k => agg[k]), smooth: true,
        symbol: 'circle', symbolSize: 4,
        itemStyle: { color: '#3b82f6' }, lineStyle: { color: '#3b82f6', width: 2 },
        areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [{ offset: 0, color: '#3b82f6aa' }, { offset: 1, color: '#3b82f611' }] } },
      }],
    }, true);
  }
}

// ── Watches ───────────────────────────────────────────────────────────────────
watch(
  [() => props.selectedCityItems, () => props.salesData, () => props.selectedCity, trendGranularity],
  renderCityDetailCharts,
);

// ── 生命週期 ──────────────────────────────────────────────────────────────────
onMounted(renderCityDetailCharts);

onBeforeUnmount(() => {
  resizeObservers.forEach(ro => ro.disconnect());
  cityDonut?.dispose();
  cityDonut = null;
  cityTrend?.dispose();
  cityTrend = null;
});
</script>
