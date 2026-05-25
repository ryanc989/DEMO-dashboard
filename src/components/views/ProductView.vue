<template>
  <div class="p-6 max-w-7xl mx-auto">
    <h1 class="text-2xl font-bold text-gray-800 mb-4">產品分析</h1>

    <!-- Tab 切換列 -->
    <div class="flex border-b border-gray-200 mb-6">
      <button
        v-for="tab in tabs"
        :key="tab.key"
        class="px-5 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors"
        :class="activeTab === tab.key
          ? 'border-blue-500 text-blue-600'
          : 'border-transparent text-gray-500 hover:text-gray-700'"
        @click="activeTab = tab.key"
      >
        {{ tab.label }}
      </button>
    </div>

    <!-- ── 分頁 1：產品比較分析 ── -->
    <div v-show="activeTab === 'analysis'">
      <LoadingSpinner v-if="loading" message="載入產品資料中..." />
      <ErrorMessage v-else-if="error" :message="error" @retry="loadData" />

      <template v-else>
        <ProductFilterBar
          v-model:dateRange="dateRange"
          v-model:customDateRange="customDateRange"
          v-model:customPopoverShow="customPopoverShow"
          v-model:selectedChannels="selectedChannels"
          :activeDateBoundsLabel="activeDateBoundsLabel"
        />
        <ProductSelector
          :selectedProducts="selectedProducts"
          :top10HotProducts="top10HotProducts"
          :themeColors="themeColors"
          :allOptions="allOptions"
          @add-hot-product="addHotProduct"
          @product-select="handleProductSelect"
        />
        <ComparisonOverview
          v-if="activeProducts.length > 0"
          :products="comparisonProducts"
          :themeColors="themeColors"
        />
        <ProductAnalysisCard
          v-for="(productCode, index) in activeProducts"
          :key="productCode"
          :productCode="productCode"
          :productName="getProductName(productCode)"
          :index="index"
          :color="themeColors[index]"
          :data="getFilteredData(productCode)"
          :prevData="getPrevPeriodData(productCode)"
        />
        <div
          v-if="activeProducts.length === 0"
          class="bg-blue-50 border border-blue-200 rounded-lg p-8 text-center"
        >
          <p class="text-lg text-blue-700 mb-2">請在上方選擇至少一個產品</p>
          <p class="text-sm text-blue-600">可同時比較最多 4 個產品</p>
        </div>
      </template>
    </div>

    <!-- ── 分頁 2：月度目標 vs 實績 ── -->
    <div v-show="activeTab === 'estimates'">
      <MonthlyEstimatesTab />
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import ErrorMessage from '@/components/common/ErrorMessage.vue';
import ProductFilterBar from './ProductView/components/ProductFilterBar.vue';
import ProductSelector from './ProductView/components/ProductSelector.vue';
import ComparisonOverview from './ProductView/components/ComparisonOverview.vue';
import ProductAnalysisCard from './ProductView/components/ProductAnalysisCard.vue';
import MonthlyEstimatesTab from './ProductView/components/MonthlyEstimatesTab.vue';
import { useProductLogic } from './ProductView/useProductLogic.js';

const tabs = [
  { key: 'analysis',  label: '產品比較分析' },
  { key: 'estimates', label: '重點產品分析' },
];
const activeTab = ref('analysis');

const {
  themeColors,
  loading, error,
  dateRange, customDateRange, customPopoverShow, selectedChannels, selectedProducts,
  activeDateBoundsLabel,
  allOptions, top10HotProducts,
  activeProducts, comparisonProducts,
  loadData,
  addHotProduct, handleProductSelect,
  getProductName, getFilteredData, getPrevPeriodData,
} = useProductLogic();
</script>
