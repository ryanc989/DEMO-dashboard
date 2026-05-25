<template>
  <div class="p-6 max-w-7xl mx-auto">
    <h1 class="text-2xl font-bold text-gray-800 mb-6">銷售分析</h1>

    <!-- Loading -->
    <LoadingSpinner v-if="loading" message="載入銷售資料中..." />

    <!-- Error -->
    <ErrorMessage
      v-else-if="error"
      :message="error"
      @retry="loadData"
    />

    <!-- Main Content -->
    <template v-else>
      <!-- Filter Section -->
      <div class="bg-white rounded-lg shadow-md p-4 mb-6">
        <div class="flex flex-wrap items-center gap-4">
          <!-- 日期 Pills -->
          <div class="flex flex-wrap gap-2">
            <template v-for="btn in datePills" :key="btn.value">
              <n-popover
                v-if="btn.value === 'custom'"
                v-model:show="customPopoverShow"
                trigger="click"
                placement="bottom-start"
                :show-arrow="false"
              >
                <template #trigger>
                  <button
                    @click="activeDatePreset = 'custom'"
                    :class="[
                      'px-3 py-1.5 rounded-full text-sm font-medium border transition-all',
                      activeDatePreset === 'custom'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-white text-gray-600 border-gray-300 hover:border-blue-400 hover:text-blue-600'
                    ]"
                  >{{ customLabel }}</button>
                </template>
                <div class="p-3 space-y-3" style="min-width: 560px;">
                  <div class="flex flex-wrap gap-1.5">
                    <button
                      v-for="s in dateShortcuts"
                      :key="s.label"
                      @click="applyShortcut(s)"
                      class="px-2.5 py-1 rounded text-xs font-medium border border-gray-200 bg-gray-50 text-gray-600 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 transition-all"
                    >{{ s.label }}</button>
                  </div>
                  <n-date-picker
                    v-model:value="customDateRange"
                    type="daterange"
                    clearable
                    panel
                  />
                  <div class="flex justify-end pt-1">
                    <button
                      @click="onCustomDateConfirm"
                      :disabled="!customDateRange"
                      class="px-4 py-1.5 rounded text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                    >確認</button>
                  </div>
                </div>
              </n-popover>
              <button
                v-else
                @click="applyDatePreset(btn.value)"
                :class="[
                  'px-3 py-1.5 rounded-full text-sm font-medium border transition-all',
                  activeDatePreset === btn.value
                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                    : 'bg-white text-gray-600 border-gray-300 hover:border-blue-400 hover:text-blue-600'
                ]"
              >{{ btn.label }}</button>
            </template>
          </div>

          <span v-if="activeDateBoundsLabel" class="text-xs text-gray-400 bg-gray-50 border border-gray-200 rounded-full px-3 py-1 inline-flex items-center gap-1">
            <svg class="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
            {{ activeDateBoundsLabel }}
          </span>

          <div class="h-6 w-px bg-gray-300 hidden sm:block"></div>

          <!-- 通路下拉（連接全域 store） -->
          <n-select
            :value="selectedChannel"
            :options="channelOptions"
            size="small"
            style="width: 160px"
            @update:value="updateChannel"
          />

          <!-- 品牌下拉（連接全域 store） -->
          <n-select
            :value="selectedBrand"
            :options="brandOptions"
            size="small"
            style="width: 130px"
            @update:value="updateBrand"
          />

          <div class="h-6 w-px bg-gray-300 hidden sm:block"></div>

          <!-- 排除外銷 toggle -->
          <button
            @click="toggleExcludeExport"
            :class="[
              'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium border transition-all',
              excludeExport
                ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                : 'bg-white text-gray-600 border-gray-300 hover:border-amber-400 hover:text-amber-600'
            ]"
          >
            <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728L5.636 5.636"/>
            </svg>
            排除外銷
          </button>
        </div>
      </div>

      <!-- KPI Cards -->
      <SalesKpiGroup :kpi="kpi" :top-brand-info="topBrandInfo" :period-labels="periodComparisonLabels" />

      <!-- ===== 業績快訊分析 ===== -->
      <div v-if="salesAnalysis" class="mb-6 rounded-xl shadow-md p-5 border-l-4" :style="{ background: salesAnalysis.status.bg, borderLeftColor: salesAnalysis.status.border }">
        <!-- Header -->
        <div class="flex flex-wrap items-center gap-3 mb-4">
          <span class="text-base font-bold text-gray-800">業績快訊</span>
          <span
            class="px-3 py-0.5 rounded-full text-xs font-bold border"
            :style="{ color: salesAnalysis.status.color, borderColor: salesAnalysis.status.border, background: 'rgba(255,255,255,0.7)' }"
          >● {{ salesAnalysis.status.label }}</span>
          <span class="text-xs text-gray-400 ml-auto hidden sm:block">{{ activeDateBoundsLabel }}</span>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <!-- 本期概覽 -->
          <div>
            <h4 class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2.5 flex items-center gap-1.5">
              <span class="inline-block w-1.5 h-1.5 rounded-full bg-gray-400"></span>本期概覽
            </h4>
            <div class="space-y-2">
              <p v-for="(line, i) in salesAnalysis.summaryLines" :key="i" class="text-sm text-gray-700 leading-relaxed">{{ line }}</p>
            </div>
          </div>

          <!-- 關鍵訊號 -->
          <div>
            <h4 class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2.5 flex items-center gap-1.5">
              <span class="inline-block w-1.5 h-1.5 rounded-full bg-gray-400"></span>關鍵訊號
            </h4>
            <ul class="space-y-2">
              <li v-for="(sig, i) in salesAnalysis.signals" :key="i" class="flex items-start gap-2 text-sm text-gray-700">
                <span class="shrink-0 leading-5">{{ sig.icon }}</span>
                <span class="leading-5">{{ sig.text }}</span>
              </li>
              <li v-if="!salesAnalysis.signals.length" class="text-sm text-gray-400 italic">暫無顯著訊號</li>
            </ul>
          </div>

          <!-- 建議行動 -->
          <div>
            <h4 class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2.5 flex items-center gap-1.5">
              <span class="inline-block w-1.5 h-1.5 rounded-full bg-gray-400"></span>建議行動
            </h4>
            <ul class="space-y-2">
              <li v-for="(action, i) in salesAnalysis.actions" :key="i" class="flex items-start gap-2 text-sm text-gray-700">
                <span
                  class="shrink-0 mt-0.5 w-5 h-5 rounded-full text-xs flex items-center justify-center font-bold bg-white border"
                  :style="{ borderColor: salesAnalysis.status.border, color: salesAnalysis.status.color }"
                >{{ i + 1 }}</span>
                <span class="leading-5">{{ action }}</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <!-- 通路業績監控：表格 + 圖表（兩個獨立 card） -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">

        <!-- 左 card：表格 -->
        <div class="bg-white rounded-lg shadow-md p-4">
          <h3 class="text-lg font-semibold mb-4">通路業績監控</h3>
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="border-b-2 border-gray-200 text-left">
                  <th class="py-3 px-4 font-semibold text-gray-600">通路指標</th>
                  <th class="py-3 px-4 font-semibold text-gray-600 text-right">營收總額</th>
                  <th class="py-3 px-4 font-semibold text-gray-600 text-right">銷售數量</th>
                  <th class="py-3 px-4 font-semibold text-gray-600 text-right">MoM%</th>
                  <th class="py-3 px-4 font-semibold text-gray-600 text-right">YoY%</th>
                </tr>
              </thead>
              <tbody>
                <template v-for="group in channelDashboardData" :key="group.name">
                  <tr
                    class="border-b border-gray-100 bg-gray-50 cursor-pointer hover:bg-gray-100 transition-colors"
                    @click="toggleGroup(group.name)"
                  >
                    <td class="py-3 px-4 font-semibold text-gray-800">
                      <span class="inline-block w-4 mr-1 text-gray-400">
                        {{ expandedGroups.includes(group.name) ? '▼' : '▶' }}
                      </span>
                      {{ group.label }}
                    </td>
                    <td class="py-3 px-4 text-right font-semibold">{{ formatCurrency(group.revenue) }}</td>
                    <td class="py-3 px-4 text-right font-semibold">{{ group.quantity.toLocaleString() }}</td>
                    <td class="py-3 px-4 text-right font-semibold" :class="momYoyClass(group.mom)">
                      {{ formatGrowth(group.mom) }}
                    </td>
                    <td class="py-3 px-4 text-right font-semibold" :class="momYoyClass(group.yoy)">
                      {{ formatGrowth(group.yoy) }}
                    </td>
                  </tr>
                  <template v-if="expandedGroups.includes(group.name)">
                    <tr
                      v-for="child in group.children"
                      :key="child.name"
                      class="group border-b border-gray-50 hover:bg-blue-50 transition-colors cursor-pointer"
                      title="點擊查看 O2O 通路分析"
                      @click="scrollToO2O(child)"
                    >
                      <td class="py-2 px-4 pl-10 text-gray-600 group-hover:text-blue-700 group-hover:underline group-hover:underline-offset-2 group-hover:decoration-blue-300 transition-colors">
                        {{ child.label }}
                      </td>
                      <td class="py-2 px-4 text-right text-gray-700">{{ formatCurrency(child.revenue) }}</td>
                      <td class="py-2 px-4 text-right text-gray-700">{{ child.quantity.toLocaleString() }}</td>
                      <td class="py-2 px-4 text-right" :class="momYoyClass(child.mom)">
                        {{ formatGrowth(child.mom) }}
                      </td>
                      <td class="py-2 px-4 text-right" :class="momYoyClass(child.yoy)">
                        {{ formatGrowth(child.yoy) }}
                      </td>
                    </tr>
                  </template>
                </template>
              </tbody>
            </table>
          </div>
        </div>

        <!-- 右 card：圖表 -->
        <div class="bg-white rounded-lg shadow-md p-4">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-lg font-semibold">業績分布</h3>
            <div class="flex items-center gap-2">
              <div class="flex gap-0.5 bg-gray-100 rounded-md p-0.5">
                <button
                  v-for="m in [{v:'revenue',l:'營收'},{v:'quantity',l:'銷量'}]"
                  :key="m.v"
                  @click="channelChartMetric = m.v"
                  class="px-2.5 py-0.5 text-xs rounded transition-colors"
                  :class="channelChartMetric === m.v ? 'bg-white text-blue-700 font-semibold shadow-sm' : 'text-gray-500 hover:text-gray-700'"
                >{{ m.l }}</button>
              </div>
              <div class="flex gap-0.5 bg-gray-100 rounded-md p-0.5">
                <button
                  v-for="g in [{v:'mom',l:'MoM'},{v:'yoy',l:'YoY'}]"
                  :key="g.v"
                  @click="channelChartGrowth = g.v"
                  class="px-2.5 py-0.5 text-xs rounded transition-colors"
                  :class="channelChartGrowth === g.v ? 'bg-white text-blue-700 font-semibold shadow-sm' : 'text-gray-500 hover:text-gray-700'"
                >{{ g.l }}</button>
              </div>
            </div>
          </div>
          <div class="text-xs text-gray-400 mb-1 text-center">{{ channelChartTitle }}</div>
          <div ref="channelMonitorChartRef" style="width:100%; height:300px;"></div>
        </div>

      </div>

      <!-- Charts：全通路 / 電商 / 門市 -->
      <div class="mb-6">
        <n-tabs v-model:value="activeChartTab" type="line" @update:value="onChartTabChange">

          <n-tab-pane name="all" display-directive="show">
            <template #tab>
              <span class="flex items-center gap-2">
                <span class="w-2 h-2 rounded-full bg-gray-400 inline-block"></span>全通路
              </span>
            </template>
            <div class="grid grid-cols-1 lg:grid-cols-4 gap-6 pt-2">
              <div class="lg:col-span-2">
                <SalesTrendChart title="趨勢圖" :options="lineChartOptions" v-model:granularity="trendGranularity" />
              </div>
              <div class="bg-white rounded-lg shadow-md p-4">
                <h3 class="text-lg font-semibold mb-2">通路營收占比</h3>
                <div ref="pieChartRef" style="width: 100%; height: 300px;"></div>
              </div>
              <BrandContributionChart :contributions="brandContributions" />
            </div>
          </n-tab-pane>

          <n-tab-pane name="ecom" display-directive="show">
            <template #tab>
              <span class="flex items-center gap-2">
                <span class="w-2 h-2 rounded-full bg-blue-500 inline-block"></span>電商
              </span>
            </template>
            <div class="pt-2">
              <div class="flex items-center gap-2 mb-3">
                <span class="text-xs text-gray-400">MOMO · PCHOME · SHOPEE · BH官網 · 好好運動 · FRIDAY · YAHOO · 東森</span>
                <ChannelSettings
                  class="ml-auto"
                  :share-threshold="channelConfig.shareThreshold"
                  :growth-threshold="channelConfig.growthThreshold"
                  @update:share-threshold="v => updateChannelConfig('shareThreshold', v)"
                  @update:growth-threshold="v => updateChannelConfig('growthThreshold', v)"
                />
              </div>
              <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <SalesTrendChart
                  title="趨勢圖"
                  :options="ecomLineChartOptions"
                  v-model:granularity="ecomTrendGranularity"
                  accent-color="blue"
                  :filter-options="ecomFilterOptions"
                  :selected-items="ecSelectedItems"
                  @toggle-item="toggleEcomItem"
                />
                <div class="bg-white rounded-lg shadow-md p-4 border-t-2 border-blue-400">
                  <h3 class="text-lg font-semibold mb-4 text-blue-700">電商平台占比</h3>
                  <div ref="ecomPieChartRef" style="width: 100%; height: 300px;"></div>
                </div>
              </div>
            </div>
          </n-tab-pane>

          <n-tab-pane name="store" display-directive="show">
            <template #tab>
              <span class="flex items-center gap-2">
                <span class="w-2 h-2 rounded-full bg-purple-500 inline-block"></span>門市
              </span>
            </template>
            <div class="pt-2">
              <div class="flex items-center gap-2 mb-3">
                <span class="text-xs text-gray-400">高雄店 · 台南店 · 北屯店 · 員林店 · 竹北店 · 巨城店 · 環球青埔店 · 頭份店</span>
              </div>
              <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <SalesTrendChart
                  title="趨勢圖"
                  :options="storeLineChartOptions"
                  v-model:granularity="storeTrendGranularity"
                  accent-color="purple"
                  :filter-options="storeFilterOptions"
                  :selected-items="storeSelectedItems"
                  @toggle-item="toggleStoreItem"
                />
                <div class="bg-white rounded-lg shadow-md p-4 border-t-2 border-purple-400">
                  <h3 class="text-lg font-semibold mb-4 text-purple-700">門市通路占比</h3>
                  <div ref="storePieChartRef" style="width: 100%; height: 300px;"></div>
                </div>
              </div>
            </div>
          </n-tab-pane>

        </n-tabs>
      </div>

      <!-- Top 10 Table -->
      <TopProductTable
        :rows="top10Products"
        :growth-rows="growthTop10Products"
        :decline-rows="declineTop10Products"
        :mainline-rows="mainlineDeclineProducts"
        :metric="topProductsGrowthMetric"
        @update:metric="topProductsGrowthMetric = $event"
        @row-click="navigateToProduct"
      />

      <!-- ==================== O2O 通路監控 ==================== -->
      <O2OMonitorPanel
        ref="o2oSectionRef"
        v-model:tab="o2oTab"
        :store-cards="storeCardData"
        :ecom-cards="ecomCardData"
      />
    </template>
  </div>
</template>

<script setup>
import { ref, watch, nextTick } from 'vue';
import { NSelect, NDatePicker, NPopover, NTabs, NTabPane } from 'naive-ui';
import * as echarts from 'echarts';
import SalesKpiGroup          from '@/components/views/SalesView/components/SalesKpiGroup.vue';
import SalesTrendChart        from '@/components/views/SalesView/components/SalesTrendChart.vue';
import TopProductTable        from '@/components/views/SalesView/components/TopProductTable.vue';
import O2OMonitorPanel        from '@/components/views/SalesView/components/O2OMonitorPanel.vue';
import ChannelSettings        from '@/components/views/SalesView/components/ChannelSettings.vue';
import BrandContributionChart from '@/components/views/SalesView/components/BrandContributionChart.vue';
import LoadingSpinner    from '@/components/common/LoadingSpinner.vue';
import ErrorMessage      from '@/components/common/ErrorMessage.vue';
import { useSalesLogic } from '@/composables/useSalesLogic';
import { useNavigationStore } from '@/stores/navigation';

// ===== Business logic =====
const {
  loading, error, loadData, excludeExport, toggleExcludeExport,
  activeDateBoundsLabel, selectedChannel, selectedBrand,
  activeDatePreset, customDateRange, customPopoverShow, customLabel,
  datePills, dateShortcuts, channelOptions, brandOptions,
  applyDatePreset, applyShortcut, onCustomDateConfirm, updateChannel, updateBrand,
  expandedGroups, toggleGroup,
  channelChartMetric, channelChartGrowth, channelChartTitle,
  channelDashboardData,
  kpi, salesAnalysis,
  top10Products, growthTop10Products, declineTop10Products, mainlineDeclineProducts,
  topProductsGrowthMetric, periodComparisonLabels,
  brandContributions, topBrandInfo,
  o2oTab, storeCardData, ecomCardData,
  ecomFilterOptions, storeFilterOptions,
  ecSelectedItems, storeSelectedItems, toggleEcomItem, toggleStoreItem,
  trendGranularity, ecomTrendGranularity, storeTrendGranularity,
  lineChartOptions, ecomLineChartOptions, storeLineChartOptions,
  pieChartOptions, ecomPieChartOptions, storePieChartOptions, channelMonitorChartOptions,
  formatCurrency, formatGrowth, momYoyClass,
  channelConfig, updateChannelConfig,
} = useSalesLogic();

// ===== Chart tabs =====
const activeChartTab = ref('all');

function onChartTabChange(tab) {
  nextTick(() => {
    if (tab === 'all'   && pieChart)            pieChart.resize();
    if (tab === 'ecom'  && ecomPieChart)        ecomPieChart.resize();
    if (tab === 'store' && storePieChart)       storePieChart.resize();
  });
}

// ===== Navigation =====
const navStore      = useNavigationStore();
const o2oSectionRef = ref(null);

const CHANNEL_TO_O2O_TAB = {
  store: ['高雄店', '台南店', '家福經國店', '竹北店', '員林店', '北屯店', '巨城店', '環球青埔店', '頭份店', '沙鹿店', '達康', '花蓮店'],
};

function navigateToProduct(productName) {
  navStore.pushProduct(productName);
  navStore.requestNavigate('product');
}

function scrollToO2O(child) {
  const isStore = CHANNEL_TO_O2O_TAB.store.some(s => child.label.includes(s) || child.name.includes(s));
  o2oTab.value = isStore ? 'store' : 'ecom';
  nextTick(() => {
    if (o2oSectionRef.value) {
      o2oSectionRef.value.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
}

// ===== Imperative ECharts management =====
const pieChartRef            = ref(null);
const ecomPieChartRef        = ref(null);
const storePieChartRef       = ref(null);
const channelMonitorChartRef = ref(null);

let pieChart            = null;
let ecomPieChart        = null;
let storePieChart       = null;
let channelMonitorChart = null;

function initCharts() {
  if (pieChartRef.value && !pieChart) {
    pieChart = echarts.init(pieChartRef.value);
    if (pieChartOptions.value) pieChart.setOption(pieChartOptions.value, true);
  }
  if (ecomPieChartRef.value && !ecomPieChart) {
    ecomPieChart = echarts.init(ecomPieChartRef.value);
    if (ecomPieChartOptions.value) ecomPieChart.setOption(ecomPieChartOptions.value, true);
  }
  if (storePieChartRef.value && !storePieChart) {
    storePieChart = echarts.init(storePieChartRef.value);
    if (storePieChartOptions.value) storePieChart.setOption(storePieChartOptions.value, true);
  }
  if (channelMonitorChartRef.value && !channelMonitorChart) {
    channelMonitorChart = echarts.init(channelMonitorChartRef.value);
    if (channelMonitorChartOptions.value) channelMonitorChart.setOption(channelMonitorChartOptions.value, true);
  }
}

// Dispose charts when loading starts (DOM elements removed by v-if/v-else),
// then re-initialize on the fresh DOM elements when loading ends.
watch(loading, async (isLoading) => {
  if (isLoading) {
    if (pieChart)            { pieChart.dispose();            pieChart = null; }
    if (ecomPieChart)        { ecomPieChart.dispose();        ecomPieChart = null; }
    if (storePieChart)       { storePieChart.dispose();       storePieChart = null; }
    if (channelMonitorChart) { channelMonitorChart.dispose(); channelMonitorChart = null; }
  } else {
    await nextTick();
    await nextTick();
    initCharts();
  }
});

// Reactively sync chart options → echarts instances
watch(pieChartOptions,            opts => { if (pieChart            && opts) pieChart.setOption(opts,            true); });
watch(ecomPieChartOptions,        opts => { if (ecomPieChart        && opts) ecomPieChart.setOption(opts,        true); });
watch(storePieChartOptions,       opts => { if (storePieChart       && opts) storePieChart.setOption(opts,       true); });
watch(channelMonitorChartOptions, opts => { if (channelMonitorChart && opts) channelMonitorChart.setOption(opts, true); });
</script>
