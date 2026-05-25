<template>
  <div v-if="anomalies.length === 0" class="bg-green-50 border border-green-200 rounded-lg px-4 py-2 mb-4">
    <span class="text-green-700 text-sm font-medium">✅ 各活動指標皆在正常區間</span>
  </div>

  <div
    v-else
    class="rounded-lg px-4 py-3 mb-4 border"
    :class="hasCritical ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'"
  >
    <!-- Header -->
    <div class="flex items-center justify-between mb-2">
      <span class="text-sm font-semibold" :class="hasCritical ? 'text-red-700' : 'text-amber-700'">
        ⚠️ 需要關注
      </span>
      <span class="text-xs text-gray-500">
        共 {{ filteredAnomalies.length }} 個警示
        <span v-if="selectedAccount" class="text-gray-400">（已篩選）</span>
      </span>
    </div>

    <!-- Summary pills + account filter -->
    <div class="flex flex-wrap items-center gap-2 mb-3">
      <span
        v-for="g in groups"
        :key="g.key"
        class="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border bg-white text-gray-600 border-gray-300"
      >
        <span>{{ g.label }}</span>
        <span
          class="rounded-full px-1.5 py-0.5 text-xs font-bold leading-none"
          :class="g.hasCritical ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-700'"
        >{{ g.items.length }}</span>
      </span>

      <!-- Account filter -->
      <div v-if="accountOptions.length > 1" class="flex items-center gap-1.5 ml-auto">
        <span class="text-xs text-gray-400">帳號：</span>
        <button
          class="px-2.5 py-1 rounded-full text-xs font-medium border transition"
          :class="selectedAccount === null
            ? 'bg-gray-700 text-white border-gray-700'
            : 'bg-white text-gray-600 border-gray-300 hover:border-gray-400'"
          @click="selectAccount(null)"
        >全部</button>
        <button
          v-for="name in accountOptions"
          :key="name"
          class="px-2.5 py-1 rounded-full text-xs font-medium border transition"
          :class="selectedAccount === name
            ? 'bg-gray-700 text-white border-gray-700'
            : 'bg-white text-gray-600 border-gray-300 hover:border-gray-400'"
          @click="selectAccount(name)"
        >{{ abbr(name) }}</button>
      </div>
    </div>

    <!-- All groups shown simultaneously -->
    <div class="border-t grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-x-4 gap-y-4 pt-3"
      :class="hasCritical ? 'border-red-200' : 'border-amber-200'"
    >
      <div v-for="g in groups" :key="g.key">
        <div class="text-[10px] font-semibold text-gray-500 mb-1.5 tracking-wider">{{ g.label }}</div>
        <ul class="space-y-1.5">
          <li
            v-for="(a, i) in visibleItemsFor(g)"
            :key="i"
            class="flex items-start gap-1.5 text-xs"
          >
            <span
              class="mt-0.5 w-2 h-2 rounded-full flex-shrink-0"
              :class="a.severity === 'critical' ? 'bg-red-500' : 'bg-amber-400'"
            ></span>
            <div class="min-w-0">
              <div class="flex items-center gap-1 mb-0.5 flex-wrap">
                <span class="flex-shrink-0 px-1.5 py-0.5 rounded bg-white/70 text-gray-500 text-[10px] leading-none font-medium">{{ abbr(a.帳號名稱) }}</span>
                <span class="font-medium text-gray-700 truncate">{{ a.廣告活動名稱 }}</span>
              </div>
              <div class="text-gray-500">{{ a.message }}</div>
            </div>
          </li>
        </ul>
        <button
          v-if="g.items.length > PAGE"
          class="mt-1.5 text-xs text-blue-600 hover:text-blue-800 underline"
          @click="toggleExpand(g.key)"
        >
          {{ expandedGroups[g.key] ? '收起' : `顯示全部 ${g.items.length} 個` }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'

const props = defineProps({
  anomalies: { type: Array, default: () => [] },
})

const PAGE = 5

const ACCOUNT_ABBR = {
  'www.i-bh.com.tw':    'i-BH',
  'shop.howhowfit.com': '好好運動',
}
function abbr(name) {
  if (!name) return ''
  const match = Object.entries(ACCOUNT_ABBR).find(([k]) => name.includes(k))
  return match ? match[1] : name.slice(0, 4)
}

const DEFS = [
  { key: '花費異常', label: '💸 花費異常', types: ['花費異常'] },
  { key: '觸及異常', label: '📡 觸及異常', types: ['觸及異常'] },
  { key: '點擊下滑', label: '👆 點擊下滑', types: ['點擊下滑'] },
  { key: '轉換惡化', label: '🔄 轉換惡化', types: ['轉換惡化'] },
  { key: 'ROAS下降', label: '📉 ROAS下降', types: ['ROAS下降'] },
]

const expandedGroups = ref({})
const selectedAccount = ref(null)

function toggleExpand(key) {
  expandedGroups.value[key] = !expandedGroups.value[key]
}

function selectAccount(name) {
  selectedAccount.value = name
  expandedGroups.value = {}
}

const accountOptions = computed(() =>
  [...new Set(props.anomalies.map(a => a.帳號名稱).filter(Boolean))]
)

const filteredAnomalies = computed(() =>
  selectedAccount.value
    ? props.anomalies.filter(a => a.帳號名稱 === selectedAccount.value)
    : props.anomalies
)

const hasCritical = computed(() => filteredAnomalies.value.some(a => a.severity === 'critical'))

const groups = computed(() =>
  DEFS
    .map(def => {
      const items = filteredAnomalies.value.filter(a => def.types.includes(a.type))
      return { ...def, items, hasCritical: items.some(a => a.severity === 'critical') }
    })
    .filter(g => g.items.length > 0)
)

function visibleItemsFor(g) {
  return expandedGroups.value[g.key] ? g.items : g.items.slice(0, PAGE)
}
</script>
