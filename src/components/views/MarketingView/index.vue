<template>
  <div class="p-6 max-w-7xl mx-auto">
    <h1 class="text-2xl font-bold text-gray-800 mb-6">廣告分析</h1>

    <!-- Loading -->
    <LoadingSpinner v-if="loading" message="載入廣告資料中..." />

    <!-- Error -->
    <ErrorMessage v-else-if="error" :message="error" @retry="loadData" />

    <!-- Main Content -->
    <template v-else>

      <!-- ① 篩選條件（月份選擇器永遠顯示） -->
      <section class="mb-6">
        <div class="flex items-center gap-2 mb-3">
          <span class="w-1 h-5 bg-gray-400 rounded-full inline-block"></span>
          <h2 class="text-sm font-semibold text-gray-400 uppercase tracking-widest">篩選條件</h2>
        </div>
        <div class="bg-white rounded-lg shadow-md p-4">
          <div class="flex flex-wrap items-center gap-6">
            <div>
              <label class="text-sm text-gray-600 mb-1 block">月份</label>
              <n-select
                v-model:value="selectedMonth"
                :options="monthOptions"
                style="width: 160px"
              />
            </div>
            <div>
              <label class="text-sm text-gray-600 mb-1 block">平台</label>
              <n-select
                v-model:value="selectedPlatform"
                :options="platformOptions"
                style="width: 150px"
              />
            </div>
          </div>
        </div>
      </section>

      <!-- 空資料提示 -->
      <div v-if="marketingData.length === 0" class="bg-white rounded-lg shadow-md p-10 flex flex-col items-center gap-3 text-gray-400">
        <svg class="w-12 h-12 text-gray-300" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 17h6m-7 4h8a2 2 0 002-2V7l-5-5H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
        </svg>
        <p class="text-base font-medium">本月無廣告數據紀錄</p>
        <p class="text-sm">資料範圍：2024-10 ～ 2026-05，請選擇對應月份。</p>
      </div>

      <!-- Tabs -->
      <n-tabs v-if="marketingData.length > 0" v-model:value="activeTab" type="line" size="large" class="mb-4">
        <n-tab-pane name="overview" tab="📊 成效總覽" display-directive="show">

          <!-- ② 概覽 -->
          <MarketingKpiGroup :kpi="kpi" />

          <!-- ③ 廣告效率 -->
          <AdEfficiencyView ref="adEfficiencyRef" :rows="adEfficiencyRows" :estimates-map="estimatesMap" />

          <!-- ④ 活動策略 -->
          <AdDetailTable
            :filtered-data="filteredData"
            :campaign-meta="campaignMeta"
            :sales-data="salesData"
            :selected-month="selectedMonth"
            :active-tab="activeTab"
          />

          <!-- ⑤ 圖表分析 + 廣告類型戰略分析 -->
          <MarketingTrendChart :filtered-data="filteredData" :active-tab="activeTab" />

        </n-tab-pane>

        <n-tab-pane name="audit" tab="🩺 排程健檢 (AI Audit)" display-directive="show">
          <AdScheduleHealth
            :marketing-data="marketingData"
            :selected-month="selectedMonth"
            :campaign-meta="campaignMeta"
          />
        </n-tab-pane>
      </n-tabs>

    </template>
  </div>
</template>

<script setup>
import { NSelect, NTabs, NTabPane } from 'naive-ui';
import AdScheduleHealth from './components/AdScheduleHealth.vue';
import AdDetailTable from './components/AdDetailTable.vue';
import MarketingTrendChart from './components/MarketingTrendChart.vue';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import ErrorMessage from '@/components/common/ErrorMessage.vue';
import AdEfficiencyView from '@/components/views/AdEfficiencyView.vue';
import MarketingKpiGroup from './components/MarketingKpiGroup.vue';
import { useMarketingLogic } from './useMarketingLogic.js';

const {
  loading,
  error,
  marketingData,
  salesData,
  campaignMeta,
  selectedMonth,
  selectedPlatform,
  activeTab,
  adEfficiencyRef,
  platformOptions,
  monthOptions,
  adEfficiencyRows,
  estimatesMap,
  filteredData,
  kpi,
  loadData,
} = useMarketingLogic();
</script>
