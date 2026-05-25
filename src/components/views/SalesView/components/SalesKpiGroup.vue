<template>
  <div
    :class="[
      'grid grid-cols-1 md:grid-cols-2 gap-6 mb-6',
      topBrandInfo ? 'lg:grid-cols-5' : 'lg:grid-cols-4',
    ]"
  >
    <KPICard
      title="總營收"
      :value="kpi.totalRevenue"
      type="currency"
      :mom="kpi.revenueMom"
      :yoy="kpi.revenueYoy"
      :mom-period-label="periodLabels?.mom"
      :yoy-period-label="periodLabels?.yoy"
    />
    <KPICard
      title="總數量"
      :value="kpi.totalQuantity"
      type="number"
      :mom="kpi.quantityMom"
      :yoy="kpi.quantityYoy"
      :mom-period-label="periodLabels?.mom"
      :yoy-period-label="periodLabels?.yoy"
    />
    <KPICard
      title="訂單數"
      :value="kpi.orderCount"
      type="number"
      :mom="kpi.orderMom"
      :yoy="kpi.orderYoy"
      :mom-period-label="periodLabels?.mom"
      :yoy-period-label="periodLabels?.yoy"
    />
    <KPICard
      title="平均客單價"
      :value="kpi.avgPrice"
      type="currency"
      :mom="kpi.avgPriceMom"
      :yoy="kpi.avgPriceYoy"
      :mom-period-label="periodLabels?.mom"
      :yoy-period-label="periodLabels?.yoy"
    />

    <!-- 品牌冠軍 — 僅在有品牌資料時顯示 -->
    <div
      v-if="topBrandInfo"
      class="bg-white rounded-lg shadow-md p-4 flex flex-col justify-between"
    >
      <p class="text-sm text-gray-500 mb-2">品牌冠軍</p>
      <div>
        <p class="text-2xl font-bold text-gray-800 truncate">{{ topBrandInfo.name }}</p>
        <p class="text-sm text-blue-600 font-medium mt-1">
          NT$ {{ Math.round(topBrandInfo.amount).toLocaleString('zh-TW') }}
        </p>
      </div>
      <p class="text-xs text-gray-400 mt-2">本期最高營收品牌</p>
    </div>
  </div>
</template>

<script setup>
import KPICard from '@/components/common/KPICard.vue';

defineProps({
  kpi: {
    type: Object,
    required: true,
  },
  topBrandInfo: {
    type: Object,
    default: null,
  },
  periodLabels: {
    type: Object,
    default: null, // { mom: string|null, yoy: string|null } — shown as tooltip when in MTD mode
  },
});
</script>
