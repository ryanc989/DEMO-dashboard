<template>
  <div class="bg-white rounded-lg shadow-md p-6 flex flex-col gap-2">
    <div class="text-sm text-gray-500 font-medium">{{ title }}</div>
    <div class="text-2xl font-bold text-gray-800">{{ displayValue }}</div>
    <div v-if="mom" class="flex items-center gap-1 text-sm">
      <span :class="momColorClass">
        {{ mom.status === 'up' ? '▲' : mom.status === 'down' ? '▼' : '—' }}
        {{ mom.display }}
      </span>
      <n-tooltip v-if="momPeriodLabel" trigger="hover" :show-arrow="false">
        <template #trigger>
          <span class="text-gray-400 cursor-help border-b border-dashed border-gray-300 leading-tight">vs 上月</span>
        </template>
        {{ momPeriodLabel }}
      </n-tooltip>
      <span v-else class="text-gray-400">vs 上月</span>
    </div>
    <div v-if="yoy" class="flex items-center gap-1 text-sm">
      <span :class="yoyColorClass">
        {{ yoy.status === 'up' ? '▲' : yoy.status === 'down' ? '▼' : '—' }}
        {{ yoy.display }}
      </span>
      <n-tooltip v-if="yoyPeriodLabel" trigger="hover" :show-arrow="false">
        <template #trigger>
          <span class="text-gray-400 cursor-help border-b border-dashed border-gray-300 leading-tight">vs 去年同期</span>
        </template>
        {{ yoyPeriodLabel }}
      </n-tooltip>
      <span v-else class="text-gray-400">vs 去年同期</span>
    </div>
    <div v-if="subtitle" class="text-xs text-gray-400 mt-1">{{ subtitle }}</div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { formatCurrency, formatPercent } from '@/utils/dataProcessor';

const props = defineProps({
  title: { type: String, required: true },
  value: { type: Number, required: true },
  type: { type: String, default: 'number' },
  mom: { type: Object, default: null },
  yoy: { type: Object, default: null },
  subtitle: { type: String, default: '' },
  momPeriodLabel: { type: String, default: null },
  yoyPeriodLabel: { type: String, default: null },
});

const displayValue = computed(() => {
  if (props.type === 'currency') return formatCurrency(props.value);
  if (props.type === 'percent') return formatPercent(props.value);
  return props.value.toLocaleString('zh-TW');
});

const momColorClass = computed(() => {
  if (!props.mom) return '';
  if (props.mom.status === 'up') return 'text-green-500';
  if (props.mom.status === 'down') return 'text-red-500';
  return 'text-gray-400';
});

const yoyColorClass = computed(() => {
  if (!props.yoy) return '';
  if (props.yoy.status === 'up') return 'text-blue-500';
  if (props.yoy.status === 'down') return 'text-orange-500';
  return 'text-gray-400';
});
</script>
