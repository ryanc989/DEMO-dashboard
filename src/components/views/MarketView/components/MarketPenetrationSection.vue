<template>
  <Transition name="slide-down">
    <div v-if="modelValue" ref="sectionRef">
      <!-- ① 產品滲透診斷篩選 -->
      <h3 class="text-base font-bold text-gray-800 mb-2">1. 產品滲透診斷篩選</h3>
      <div class="bg-white rounded-lg shadow-md p-4 mb-6">
        <div class="flex items-center gap-3">
          <span class="text-sm font-medium text-gray-700 whitespace-nowrap">選擇產品 / 品類：</span>
          <n-select
            :value="modelValue"
            :options="skuOnlyOptions"
            placeholder="搜尋個別產品代碼..."
            filterable
            clearable
            style="min-width: 320px;"
            @update:value="$emit('update:modelValue', $event)"
          />
          <span
            v-if="isCategorySelection"
            class="text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full px-2.5 py-0.5 font-medium shrink-0"
          >品類彙整</span>
          <button
            class="ml-auto text-xs text-gray-400 hover:text-gray-600 transition-colors shrink-0"
            @click="$emit('update:modelValue', null)"
          >收起 ✕</button>
        </div>

        <!-- 品類快捷按鈕 -->
        <div v-if="categoryQuickOptions.length" class="flex flex-wrap gap-2 mt-3 pt-3 border-t border-gray-100">
          <span class="text-sm font-bold text-gray-700 self-center shrink-0">品類：</span>
          <n-button
            v-for="opt in categoryQuickOptions"
            :key="opt.value"
            size="small"
            :type="opt.value === modelValue ? 'primary' : 'default'"
            :secondary="opt.value !== modelValue && !opt.isStrategic"
            :strong="opt.value === modelValue || opt.isStrategic"
            @click="$emit('update:modelValue', opt.value)"
          >{{ opt.shortLabel }}</n-button>
        </div>
      </div>

      <!-- ② / ③ 左右聯動圖表 (L2) -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        <div>
          <h3 class="text-base font-bold text-gray-800 mb-2">2. 全台四大區域概覽</h3>
          <RegionalPenetrationChart
            :regional-penetration-data="regionalPenetrationData"
            :national-average="totalNationalPenetration"
            :selected-region="selectedRegion"
            :product-name="productName"
            @select-region="$emit('update:selectedRegion', $event)"
          />
        </div>
        <div>
          <h3 class="text-base font-bold text-gray-800 mb-2">3. 區域內縣市排行明細</h3>
          <CityPenetrationChart
            :city-detail-penetration-data="cityDetailPenetrationData"
            :selected-region="selectedRegion"
            :product-name="productName"
            @select-city="onSelectCity"
          />
        </div>
      </div>

      <!-- 第三層：縣市趨勢圖 (L3) -->
      <CountyTrendChart
        v-if="selectedTrendCity"
        ref="trendChartRef"
        :trend-data="countyTrendData"
        :city-name="selectedTrendCity"
        :product-name="productName"
        @close="$emit('update:selectedTrendCity', null)"
      />
    </div>
  </Transition>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue';
import { NSelect, NButton } from 'naive-ui';
import RegionalPenetrationChart from './RegionalPenetrationChart.vue';
import CityPenetrationChart from './CityPenetrationChart.vue';
import CountyTrendChart from './CountyTrendChart.vue';

const props = defineProps({
  modelValue:                { type: String, default: null },
  productOptions:            { type: Array,  default: () => [] },
  categoryQuickOptions:      { type: Array,  default: () => [] },
  regionalPenetrationData:   { type: Array,  default: () => [] },
  totalNationalPenetration:  { type: Number, default: 0 },
  cityDetailPenetrationData: { type: Array,  default: () => [] },
  selectedRegion:            { type: String, default: null },
  productName:               { type: String, default: '' },
  selectedTrendCity:         { type: String, default: null },
  countyTrendData:           {
    type:    Object,
    default: () => ({ categories: [], series: [] }),
  },
});

const emit = defineEmits(['update:modelValue', 'update:selectedRegion', 'update:selectedTrendCity']);

const sectionRef    = ref(null);
const trendChartRef = ref(null);

const isCategorySelection = computed(() => props.modelValue?.startsWith('cat:'));

const skuOnlyOptions = computed(() =>
  props.productOptions.map(group => ({
    ...group,
    children: group.children?.filter(c => !String(c.value).startsWith('cat:')) ?? [],
  })).filter(group => group.children?.length > 0)
);

function onSelectCity(city) {
  emit('update:selectedTrendCity', city);
}

// Scroll to trend chart whenever it appears.
watch(() => props.selectedTrendCity, async (city) => {
  if (!city) return;
  await nextTick();
  trendChartRef.value?.wrapperRef?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});

defineExpose({
  scrollToSelf() {
    sectionRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },
});
</script>

<style scoped>
.slide-down-enter-active,
.slide-down-leave-active {
  transition: all 0.35s ease;
  overflow: hidden;
}
.slide-down-enter-from,
.slide-down-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}
</style>
