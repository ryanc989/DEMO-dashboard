<template>
  <div class="bg-white rounded-lg shadow-md p-5">
    <div class="flex items-center justify-between mb-4 gap-3 flex-wrap">
      <div>
        <h2 class="text-base font-semibold text-gray-800">{{ activeRegion }} － 縣市產品基因矩陣</h2>
        <p class="text-xs text-gray-400 mt-0.5">點擊長條查看區域滲透率 ｜ 長條長度＝營收、顏色深淺＝滲透率</p>
      </div>
      <div class="flex items-center gap-3">
        <n-radio-group
          :value="activeRegion"
          size="small"
          @update:value="$emit('update:activeRegion', $event)"
        >
          <n-radio-button v-for="r in REGIONS" :key="r" :value="r">{{ r }}</n-radio-button>
        </n-radio-group>
        <span class="text-xs text-gray-400 bg-gray-50 border border-gray-200 rounded-full px-3 py-1 shrink-0">
          Top 5 / 縣市
        </span>
      </div>
    </div>

    <div
      v-if="cityRankings.length"
      class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
    >
      <CityTreemap
        v-for="(item, index) in cityRankings"
        :key="`${activeRegion}-${item.city}`"
        :rank="index + 1"
        :city="item.city"
        :total-revenue="item.revenue"
        :share-ratio="totalRevenue > 0 ? item.revenue / totalRevenue : 0"
        :products="products[item.city] || []"
        @select-product="$emit('selectProduct', $event)"
      />
    </div>
    <div v-else class="text-center text-sm text-gray-400 py-12">
      此區域於目前期間無銷售資料
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { NRadioGroup, NRadioButton } from 'naive-ui';
import CityTreemap from './CityTreemap.vue';

const props = defineProps({
  cityRankings:  { type: Array,  default: () => [] },
  products:      { type: Object, default: () => ({}) },
  activeRegion:  { type: String, default: '北部' },
});

defineEmits(['selectProduct', 'update:activeRegion']);

const REGIONS = ['北部', '中部', '南部', '東部離島'];

const totalRevenue = computed(() =>
  props.cityRankings.reduce((s, c) => s + c.revenue, 0)
);
</script>
