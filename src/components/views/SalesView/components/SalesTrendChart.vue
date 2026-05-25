<template>
  <div class="bg-white rounded-lg shadow-md p-4" :class="borderClass">
    <div class="flex items-start justify-between mb-3">
      <div class="flex items-center gap-3">
        <h3 class="text-lg font-semibold" :class="titleClass">{{ title }}</h3>
        <div class="flex gap-1 bg-gray-100 rounded-md p-0.5">
          <button
            v-for="g in GRANULARITY_OPTIONS"
            :key="g.v"
            class="px-2.5 py-0.5 text-xs rounded transition-colors"
            :class="granularity === g.v ? activeGranClass : 'text-gray-500 hover:text-gray-700'"
            @click="$emit('update:granularity', g.v)"
          >{{ g.l }}</button>
        </div>
      </div>
      <div v-if="filterOptions.length" class="flex flex-wrap gap-1.5 justify-end max-w-xs">
        <button
          v-for="opt in filterOptions"
          :key="opt.value"
          class="px-2 py-0.5 rounded-full text-xs border transition-colors"
          :style="selectedItems.includes(opt.value)
            ? { backgroundColor: opt.color, color: '#fff', borderColor: opt.color }
            : { backgroundColor: '#fff', color: '#6b7280', borderColor: '#d1d5db' }"
          @click="$emit('toggle-item', opt.value)"
        >{{ opt.label }}</button>
      </div>
    </div>
    <div ref="containerRef">
      <apexchart
        ref="chartRef"
        type="area"
        :height="height"
        width="100%"
        :options="options.chartOptions"
        :series="options.series"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';

const GRANULARITY_OPTIONS = [
  { v: 'day', l: '日' },
  { v: 'week', l: '週' },
  { v: 'month', l: '月' },
];

const props = defineProps({
  title: { type: String, required: true },
  options: { type: Object, required: true }, // { series: [], chartOptions: {} }
  granularity: { type: String, default: 'day' },
  accentColor: { type: String, default: '' }, // '' | 'blue' | 'purple'
  filterOptions: { type: Array, default: () => [] },
  selectedItems: { type: Array, default: () => [] },
  height: { type: String, default: '320px' },
});

defineEmits(['update:granularity', 'toggle-item']);

const chartRef = ref(null);
const containerRef = ref(null);

const borderClass = computed(() => {
  if (props.accentColor === 'blue') return 'border-t-2 border-blue-400';
  if (props.accentColor === 'purple') return 'border-t-2 border-purple-400';
  return '';
});

const titleClass = computed(() => {
  if (props.accentColor === 'blue') return 'text-blue-700';
  if (props.accentColor === 'purple') return 'text-purple-700';
  return '';
});

const activeGranClass = computed(() =>
  props.accentColor === 'purple'
    ? 'bg-white text-purple-700 font-semibold shadow-sm'
    : 'bg-white text-blue-700 font-semibold shadow-sm'
);

// v-show 兼容：宿主 view 被 DashboardView 以 v-show 隱藏時寬度為 0，
// 重新顯示時透過 ResizeObserver 偵測寬度 0→非零，強制圖表重繪。
let resizeObserver = null;
let lastWidth = 0;

onMounted(() => {
  if (!containerRef.value) return;
  resizeObserver = new ResizeObserver((entries) => {
    const width = entries[0]?.contentRect.width ?? 0;
    if (width > 0 && lastWidth === 0) {
      chartRef.value?.chart?.updateOptions({}, false, false);
    }
    lastWidth = width;
  });
  resizeObserver.observe(containerRef.value);
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
});
</script>
