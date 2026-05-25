<template>
  <section class="mb-6">
    <div class="flex items-center gap-2 mb-3">
      <span class="w-1 h-5 bg-blue-500 rounded-full inline-block"></span>
      <h2 class="text-sm font-semibold text-blue-500 uppercase tracking-widest">概覽</h2>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-3 gap-6">

      <!-- 廣告費用 -->
      <div class="bg-white rounded-lg shadow-md p-5 flex flex-col gap-3">
        <div class="text-sm text-gray-500 font-medium">廣告費用</div>
        <div class="flex items-end justify-between">
          <div title="當月廣告編排表中所有廣告的總預算上限" class="cursor-default">
            <div class="text-xs text-gray-400 mb-0.5">廣告預算 ⓘ</div>
            <div class="text-xl font-bold text-gray-700">{{ formatCurrency(kpi.totalBudget) }}</div>
          </div>
          <div class="text-right cursor-default" title="當月實際已花費的廣告費用（來自廣告編排表「實際花費」欄）">
            <div class="text-xs text-gray-400 mb-0.5">實際花費 ⓘ</div>
            <div class="text-xl font-bold text-blue-600">{{ formatCurrency(kpi.totalSpend) }}</div>
          </div>
        </div>
        <div>
          <div class="flex justify-between text-xs text-gray-400 mb-1">
            <span class="cursor-default" title="實際花費 ÷ 廣告預算。超過 95% 為紅色警示，超過 80% 為黃色預警">預算使用率 ⓘ</span>
            <span>{{ kpi.budgetUsageRate }}%</span>
          </div>
          <n-progress
            type="line"
            :percentage="kpi.budgetUsageRate"
            :color="kpi.budgetUsageRate > 95 ? '#ef4444' : kpi.budgetUsageRate > 80 ? '#f59e0b' : '#3b82f6'"
            rail-color="#e5e7eb"
            :height="8"
            :show-indicator="false"
          />
        </div>
      </div>

      <!-- 當月業績 -->
      <div class="bg-white rounded-lg shadow-md p-5 flex flex-col gap-3">
        <div class="text-sm text-gray-500 font-medium cursor-default" title="當月選定日期範圍內，與廣告產品對應的銷售總額">當月業績 ⓘ</div>
        <div class="text-2xl font-bold text-gray-800">{{ formatCurrency(kpi.totalRevenue) }}</div>
        <div class="flex items-center gap-2">
          <div
            class="bg-gray-100 rounded-md px-3 py-1.5 flex items-center gap-2 cursor-default"
            title="Return on Ad Spend（廣告投資報酬率）&#10;計算：總業績 ÷ 實際花費&#10;綠色 ≥ 3｜黃色 ≥ 2｜紅色 &lt; 2"
          >
            <span class="text-xs text-gray-500">整體 ROAS ⓘ</span>
            <span
              class="text-base font-bold"
              :class="kpi.overallROAS >= 3 ? 'text-green-600' : kpi.overallROAS >= 2 ? 'text-yellow-500' : 'text-red-500'"
            >{{ roasDisplay }}</span>
          </div>
          <span class="text-xs text-gray-400">（每元廣告費帶來 {{ roasDisplay }} 元業績）</span>
        </div>
      </div>

      <!-- 本月進度 -->
      <div class="bg-white rounded-lg shadow-md p-5 flex flex-col gap-3">
        <div class="text-sm text-gray-500 font-medium">本月進度</div>
        <div>
          <div class="flex justify-between text-xs text-gray-400 mb-1">
            <span class="cursor-default" title="今天是本月第幾天 ÷ 本月總天數">天數進度 ⓘ</span>
            <span>{{ kpi.daysElapsed }} / {{ kpi.totalDays }} 天</span>
          </div>
          <n-progress
            type="line"
            :percentage="kpi.monthProgress"
            color="#6366f1"
            rail-color="#e5e7eb"
            :height="8"
            :show-indicator="false"
          />
          <div class="text-right text-xs text-indigo-500 font-medium mt-0.5">{{ kpi.monthProgress }}%</div>
        </div>
        <div>
          <div class="flex justify-between text-xs text-gray-400 mb-1">
            <span
              class="cursor-default"
              title="當月實際業績 ÷ 目標業績（目標來自廣告編排表「預估業績目標」欄）&#10;綠色 ≥ 100%｜黃色 ≥ 80%｜紅色 &lt; 80%"
            >業績目標達成 ⓘ</span>
            <span>{{ formatCurrency(kpi.totalRevenue) }} / {{ formatCurrency(kpi.targetRevenue) }}</span>
          </div>
          <n-progress
            type="line"
            :percentage="Math.min(kpi.revenueProgress, 100)"
            :color="kpi.revenueProgress >= 100 ? '#10b981' : kpi.revenueProgress >= 80 ? '#f59e0b' : '#ef4444'"
            rail-color="#e5e7eb"
            :height="8"
            :show-indicator="false"
          />
          <div
            class="text-right text-xs font-medium mt-0.5"
            :class="kpi.revenueProgress >= 100 ? 'text-green-600' : kpi.revenueProgress >= 80 ? 'text-yellow-500' : 'text-red-500'"
          >{{ kpi.revenueProgress }}%</div>
        </div>
      </div>

    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { NProgress } from 'naive-ui';

const props = defineProps({
  kpi: {
    type: Object,
    required: true,
  },
});

// overallROAS 為 0 時（totalSpend === 0）顯示 N/A
const roasDisplay = computed(() =>
  props.kpi.overallROAS === 0 ? 'N/A' : props.kpi.overallROAS.toFixed(2)
);

function formatCurrency(amount) {
  if (!amount && amount !== 0) return 'NT$ 0';
  return `NT$ ${Math.round(amount).toLocaleString('zh-TW')}`;
}
</script>
