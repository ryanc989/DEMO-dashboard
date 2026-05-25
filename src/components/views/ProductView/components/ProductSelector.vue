<template>
  <div class="bg-white rounded-lg shadow-md p-4 mb-6">
    <div class="flex items-center gap-2 mb-2">
      <h2 class="text-base font-semibold text-gray-700">選擇產品（最多 4 個）</h2>
      <span class="text-xs text-gray-400">近 30 天熱銷：</span>
      <div class="flex flex-wrap gap-1.5">
        <n-tooltip
          v-for="p in top10HotProducts"
          :key="p.code"
          trigger="hover"
          placement="bottom"
        >
          <template #trigger>
            <button
              @click="$emit('add-hot-product', p.code)"
              :disabled="selectedProducts.includes(p.code)"
              class="px-2 py-0.5 rounded-full text-xs border transition-all"
              :class="selectedProducts.includes(p.code)
                ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-default'
                : 'bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100 cursor-pointer'"
            >
              {{ p.code }}
            </button>
          </template>
          <div class="text-xs space-y-0.5">
            <div class="font-semibold">{{ p.name }}</div>
            <div>銷售額：NT$ {{ Math.round(p.revenue).toLocaleString('zh-TW') }}</div>
            <div>銷售量：{{ p.qty }} 件</div>
          </div>
        </n-tooltip>
      </div>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div v-for="(_slot, index) in 4" :key="index" class="flex flex-col">
        <div
          class="h-1 rounded-t-sm mb-2"
          :style="{ backgroundColor: themeColors[index] }"
        ></div>
        <n-select
          :value="selectedProducts[index] ?? null"
          :options="availableOptions(index)"
          filterable
          clearable
          :filter="smartFilter"
          :placeholder="`產品 ${index + 1}...`"
          @update:value="(val) => $emit('product-select', index, val)"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { NSelect, NTooltip } from 'naive-ui';

const props = defineProps({
  selectedProducts: { type: Array, required: true },
  top10HotProducts: { type: Array, required: true },
  themeColors: { type: Array, required: true },
  allOptions: { type: Array, required: true },
});

defineEmits(['add-hot-product', 'product-select']);

function availableOptions(index) {
  const others = props.selectedProducts.filter((v, i) => i !== index && v !== null);
  return props.allOptions.filter(opt => !others.includes(opt.value));
}

function smartFilter(pattern, option) {
  const q = pattern.toLowerCase();
  return option.code.toLowerCase().includes(q) || option.name.toLowerCase().includes(q);
}
</script>
