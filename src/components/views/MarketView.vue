<template>
  <div class="p-6 max-w-7xl mx-auto">
    <h1 class="text-2xl font-bold text-gray-800 mb-6">市場地域分析</h1>

    <LoadingSpinner v-if="loading" message="載入市場資料中..." />
    <ErrorMessage v-else-if="error" :message="error" @retry="loadData" />

    <template v-else>
      <!-- 篩選區 -->
      <div class="bg-white rounded-lg shadow-md p-4 mb-6">
        <div class="flex flex-wrap items-center gap-2">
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
                  @click="dateRange = 'custom'"
                  :class="[
                    'px-3 py-1.5 rounded-full text-sm font-medium border transition-all',
                    dateRange === 'custom'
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
              @click="dateRange = btn.value"
              :class="[
                'px-3 py-1.5 rounded-full text-sm font-medium border transition-all',
                dateRange === btn.value
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                  : 'bg-white text-gray-600 border-gray-300 hover:border-blue-400 hover:text-blue-600'
              ]"
            >{{ btn.label }}</button>
          </template>

          <span class="text-xs text-gray-400 bg-gray-50 border border-gray-200 rounded-full px-3 py-1 inline-flex items-center gap-1">
            <svg class="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
            {{ activeDateBoundsLabel }}
          </span>
        </div>
      </div>

      <!-- ① 全台縣市銷售排行 + 通路滲透 -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <MarketRankingCard
          :city-rankings="cityData"
          :consignment="consignmentData"
          :non-local-other="nonLocalOtherData"
          v-model:selected-city="selectedCity"
        />
        <ChannelPenetrationChart
          :city-rankings="cityData"
          :city-channel-data="cityChannelData"
          :channel-keys="channelKeys"
        />
      </div>

      <!-- 縣市詳細分析卡（連動 MarketRankingCard 的 selectedCity） -->
      <CityDetailCard
        class="mt-6"
        :city-kpi="cityKpi"
        :city-top5-revenue="cityTop5Revenue"
        :city-top5-qty="cityTop5Qty"
        :selected-city="selectedCity"
        :selected-city-items="selectedCityItems"
        :sales-data="salesData"
        :period-label="periodLabel"
        @clear-city="selectedCity = null"
      />

      <!-- ② 縣市產品基因矩陣（主動洞察） -->
      <CityProductRankGrid
        class="mt-6"
        :city-rankings="filteredCityRankData"
        :products="allCitiesTopProducts"
        v-model:active-region="activeMatrixRegion"
        @select-product="onGridSelectProduct"
      />

      <!-- 區隔線：避免兩個橫向長條圖區塊視覺混淆（僅在滲透分析展開時顯現） -->
      <n-divider v-if="selectedProductId" class="!my-8" />

      <!-- ③ 產品 / 品類滲透率分析區 -->
      <MarketPenetrationSection
        ref="penetrationRef"
        v-model="selectedProductId"
        :product-options="groupedProductOptions"
        :category-quick-options="categoryQuickOptions"
        :regional-penetration-data="regionalPenetrationData"
        :total-national-penetration="totalNationalPenetration"
        :city-detail-penetration-data="cityDetailPenetrationData"
        :selected-region="selectedRegion"
        :product-name="selectedProductName"
        :selected-trend-city="selectedTrendCity"
        :county-trend-data="countyTrendData"
        @update:selected-region="selectedRegion = $event"
        @update:selected-trend-city="selectedTrendCity = $event"
      />
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, nextTick } from 'vue';
import { NDatePicker, NPopover, NDivider } from 'naive-ui';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import ErrorMessage from '@/components/common/ErrorMessage.vue';
import MarketRankingCard from './MarketView/components/MarketRankingCard.vue';
import ChannelPenetrationChart from './MarketView/components/ChannelPenetrationChart.vue';
import CityDetailCard from './MarketView/components/CityDetailCard.vue';
import CityProductRankGrid from './MarketView/components/CityProductRankGrid.vue';
import MarketPenetrationSection from './MarketView/components/MarketPenetrationSection.vue';
import { useMarketLogic } from './MarketView/useMarketLogic.js';

// ── 資料邏輯（composable）────────────────────────────────────────────────────
const {
  salesData,
  loading,
  error,
  dateRange,
  customDateRange,
  selectedCity,
  selectedProductId,
  activeMatrixRegion,
  customLabel,
  activeDateBoundsLabel,
  cityData,
  filteredCityRankData,
  consignmentData,
  nonLocalOtherData,
  cityChannelData,
  channelKeys,
  cityKpi,
  cityTop5Revenue,
  cityTop5Qty,
  selectedCityItems,
  allCitiesTopProducts,
  groupedProductOptions,
  categoryQuickOptions,
  selectedProductName,
  cityPenetrationData,
  totalNationalPenetration,
  regionalPenetrationData,
  selectedRegion,
  cityDetailPenetrationData,
  selectedTrendCity,
  countyTrendData,
  loadData,
} = useMarketLogic();

// ── UI 狀態 ──────────────────────────────────────────────────────────────────
const customPopoverShow = ref(false);

// ── 日期篩選 UI config ────────────────────────────────────────────────────────
const datePills = [
  { label: '本月',     value: 'thisMonth' },
  { label: '上月',     value: 'lastMonth' },
  { label: '近 7 天',  value: '7days' },
  { label: '近 30 天', value: '30days' },
  { label: '近 90 天', value: '90days' },
  { label: '今年',     value: 'thisYear' },
  { label: '自訂',     value: 'custom' },
];

const dateShortcuts = (() => {
  const fmt     = (d) => d.getTime();
  const today   = () => new Date();
  const startOf = (d) => { d.setHours(0, 0, 0, 0); return d; };
  return [
    { label: '本週',     get() { const d = today(); const day = d.getDay(); const mon = new Date(d); mon.setDate(d.getDate() - (day === 0 ? 6 : day - 1)); return [fmt(startOf(mon)), fmt(startOf(today()))]; } },
    { label: '上週',     get() { const d = today(); const day = d.getDay(); const mon = new Date(d); mon.setDate(d.getDate() - (day === 0 ? 6 : day - 1) - 7); const sun = new Date(mon); sun.setDate(mon.getDate() + 6); return [fmt(startOf(mon)), fmt(startOf(sun))]; } },
    { label: '近 7 天',  get() { const s = today(); s.setDate(s.getDate() - 6);  return [fmt(startOf(s)), fmt(startOf(today()))]; } },
    { label: '近 14 天', get() { const s = today(); s.setDate(s.getDate() - 13); return [fmt(startOf(s)), fmt(startOf(today()))]; } },
    { label: '近 30 天', get() { const s = today(); s.setDate(s.getDate() - 29); return [fmt(startOf(s)), fmt(startOf(today()))]; } },
    { label: '近 90 天', get() { const s = today(); s.setDate(s.getDate() - 89); return [fmt(startOf(s)), fmt(startOf(today()))]; } },
    { label: '本月',     get() { const d = today(); const s = new Date(d.getFullYear(), d.getMonth(), 1); return [fmt(startOf(s)), fmt(startOf(today()))]; } },
    { label: '上月',     get() { const d = today(); const s = new Date(d.getFullYear(), d.getMonth() - 1, 1); const e = new Date(d.getFullYear(), d.getMonth(), 0); return [fmt(startOf(s)), fmt(startOf(e))]; } },
    { label: '今年',     get() { const d = today(); const s = new Date(d.getFullYear(), 0, 1); return [fmt(startOf(s)), fmt(startOf(today()))]; } },
  ];
})();

function applyShortcut(shortcut) {
  customDateRange.value = shortcut.get();
  dateRange.value = 'custom';
  customPopoverShow.value = false;
}

function onCustomDateConfirm() {
  if (customDateRange.value) { dateRange.value = 'custom'; customPopoverShow.value = false; }
}

// ── 傳遞給 CityDetailCard 的期間標籤 ─────────────────────────────────────────
const periodLabel = computed(() =>
  dateRange.value === 'custom'
    ? customLabel.value
    : datePills.find(d => d.value === dateRange.value)?.label ?? ''
);

// ── City DNA Grid 產品點擊 → 連動滲透率圖 + 平滑捲動 ─────────────────────────
const penetrationRef = ref(null);

async function onGridSelectProduct({ code }) {
  selectedProductId.value = code;
  await nextTick();
  penetrationRef.value?.scrollToSelf();
}

// ── 生命週期 ─────────────────────────────────────────────────────────────────
onMounted(loadData);
</script>
