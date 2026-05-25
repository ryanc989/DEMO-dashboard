<template>
  <div class="bg-white rounded-xl shadow-sm border p-4" :class="borderClass">
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-2">
        <span class="w-3 h-3 rounded-full flex-shrink-0" :class="dotClass"></span>
        <span class="font-bold text-gray-800">{{ accountName }}</span>
      </div>
      <div class="text-right">
        <span class="text-sm font-mono font-semibold text-gray-700">{{ spendText }}</span>
        <span v-if="deltaSpendText" class="text-xs text-gray-500 ml-1">{{ deltaSpendText }}</span>
      </div>
    </div>

    <div v-if="campaignCount > 0 || redCount > 0 || yellowCount > 0" class="flex items-center gap-2 mt-1.5">
      <span v-if="campaignCount > 0" class="text-xs text-gray-400">📋 {{ campaignCount }} 個活動</span>
      <span v-if="redCount > 0" class="text-xs text-red-600">🔴 {{ redCount }} 個</span>
      <span v-if="yellowCount > 0" class="text-xs text-amber-600">🟡 {{ yellowCount }} 個</span>
      <span v-if="periodLabel" class="text-xs text-gray-400 ml-auto">{{ periodLabel }}</span>
    </div>

    <div class="grid grid-cols-2 gap-2 mt-3">
      <FunnelLight v-if="lights.reach"      v-bind="lights.reach" />
      <FunnelLight v-if="lights.click"      v-bind="lights.click" />
      <FunnelLight v-if="lights.conversion" v-bind="lights.conversion" />
      <FunnelLight v-if="lights.roas"       v-bind="lights.roas" />
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import FunnelLight from './FunnelLight.vue'

const props = defineProps({
  accountName:    { type: String, required: true },
  overall:        { type: String, default: 'gray' },
  lights:         { type: Object, default: () => ({}) },
  spendText:      { type: String, default: '—' },
  deltaSpendText: { type: String, default: null },
  redCount:       { type: Number, default: 0 },
  yellowCount:    { type: Number, default: 0 },
  campaignCount:  { type: Number, default: 0 },
  periodLabel:    { type: String, default: '' },
})

const dotClass = computed(() => ({
  green:  'bg-green-500',
  yellow: 'bg-yellow-400',
  red:    'bg-red-500',
  gray:   'bg-gray-300',
}[props.overall] ?? 'bg-gray-300'))

const borderClass = computed(() => ({
  green:  'border-green-200',
  yellow: 'border-yellow-200',
  red:    'border-red-200',
  gray:   'border-gray-200',
}[props.overall] ?? 'border-gray-200'))
</script>
