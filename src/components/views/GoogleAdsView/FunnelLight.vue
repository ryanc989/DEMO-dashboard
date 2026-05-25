<template>
  <div
    class="rounded-lg p-3 border"
    :class="cardClass"
  >
    <div class="flex items-center gap-1.5 mb-1">
      <span class="w-2.5 h-2.5 rounded-full inline-block flex-shrink-0" :class="dotClass"></span>
      <span class="text-xs font-semibold text-gray-600 leading-none">{{ label }}</span>
      <span v-if="isReference" class="text-[10px] text-gray-400 ml-1 leading-none">參考</span>
    </div>
    <div class="font-mono text-sm font-bold text-gray-800">{{ valueText }}</div>
    <div v-if="deltaText" class="text-xs text-gray-500 mt-0.5">{{ deltaText }}</div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  label:       { type: String, required: true },
  metrics:     { type: String, required: true },
  valueText:   { type: String, default: '—' },
  deltaText:   { type: String, default: null },
  light:       { type: String, default: 'gray' },
  isReference: { type: Boolean, default: false },
})

const dotClass = computed(() => ({
  green:  'bg-green-500',
  yellow: 'bg-yellow-400',
  red:    'bg-red-500',
  gray:   'bg-gray-300',
}[props.light] ?? 'bg-gray-300'))

const cardClass = computed(() => ({
  green:  'border-green-200 bg-green-50',
  yellow: 'border-yellow-200 bg-yellow-50',
  red:    'border-red-200 bg-red-50',
  gray:   'border-gray-200 bg-white',
}[props.light] ?? 'border-gray-200 bg-white'))
</script>
