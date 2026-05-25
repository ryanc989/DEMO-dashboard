<script setup>
import { ref, computed } from 'vue'

const props = defineProps({
  campaignHealthList: { type: Array, default: () => [] },
  anomalies:          { type: Array, default: () => [] },
})

function fmtNT(n) { return Math.round(n || 0).toLocaleString('zh-TW') }
const ACCOUNT_ABBR = {
  'www.i-bh.com.tw':    'i-BH',
  'shop.howhowfit.com': '好好運動',
}
function abbr(name) {
  if (!name) return ''
  const match = Object.entries(ACCOUNT_ABBR).find(([k]) => name.includes(k))
  return match ? match[1] : name.slice(0, 4)
}
function fmtDelta(d) {
  if (d === null || d === undefined) return ''
  return (d >= 0 ? '↑' : '↓') + Math.abs(d).toFixed(0) + '%'
}

const healthColor = { green: '#22c55e', yellow: '#f59e0b', red: '#ef4444', gray: '#9ca3af' }

const top10 = computed(() =>
  [...props.campaignHealthList]
    .sort((a, b) => b.花費 - a.花費)
    .slice(0, 10)
)

const barChartOptions = computed(() => ({
  chart: { type: 'bar', toolbar: { show: false }, animations: { enabled: false } },
  plotOptions: { bar: { horizontal: true, borderRadius: 4, dataLabels: { position: 'right' } } },
  colors: top10.value.map(c => healthColor[c.health.overall] ?? '#9ca3af'),
  xaxis: {
    categories: top10.value.map(c =>
      c.廣告活動名稱.length > 18 ? c.廣告活動名稱.slice(0, 18) + '…' : c.廣告活動名稱
    ),
    labels: { formatter: v => `$${Math.round(v / 1000)}K` },
  },
  dataLabels: {
    enabled: true,
    formatter: v => `NT$${Math.round(v).toLocaleString('zh-TW')}`,
    style: { fontSize: '11px', colors: ['#374151'] },
    offsetX: 4,
  },
  legend: { show: false },
  tooltip: {
    y: { formatter: v => `NT$${Math.round(v).toLocaleString('zh-TW')}` },
  },
}))

const barSeries = computed(() => [{
  name: '花費',
  data: top10.value.map(c => Math.round(c.花費)),
}])

const anomalyColumns = computed(() => [
  { key: 'spend',      title: '💸 花費異常',         items: props.anomalies.filter(a => a.type === '花費異常') },
  { key: 'click',      title: '📉 點擊 / 觸及下滑', items: props.anomalies.filter(a => ['點擊下滑', '觸及異常'].includes(a.type)) },
  { key: 'conversion', title: '⚠️ 轉換 / ROAS 惡化', items: props.anomalies.filter(a => ['轉換惡化', 'ROAS下降'].includes(a.type)) },
])

const expandedColumns = ref({})
function toggleColumn(key) {
  expandedColumns.value[key] = !expandedColumns.value[key]
}
function visibleItems(col) {
  return expandedColumns.value[col.key] ? col.items : col.items.slice(0, 5)
}
</script>

<template>
  <div>
    <!-- Bar Chart -->
    <div class="bg-white rounded-xl shadow-sm p-4 mb-6">
      <div class="flex items-center gap-2 mb-3">
        <span class="w-1 h-5 bg-violet-400 rounded-full"></span>
        <h2 class="text-sm font-semibold text-gray-600 uppercase tracking-widest">花費 Top10 · 顏色 = 健康燈號</h2>
        <span class="ml-auto text-xs text-gray-400">🟢 健康 🟡 警示 🔴 異常</span>
      </div>
      <div v-if="top10.length === 0" class="py-8 text-center text-gray-400 text-sm">無資料</div>
      <apexchart v-else type="bar" height="320" :options="barChartOptions" :series="barSeries" />
    </div>

    <!-- 三欄警示 -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div v-for="col in anomalyColumns" :key="col.title" class="bg-white rounded-xl shadow-sm p-4">
        <div class="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-widest">{{ col.title }}</div>
        <div v-if="col.items.length === 0" class="text-xs text-gray-400 py-4 text-center">✅ 無異常</div>
        <ul v-else class="space-y-2">
          <li v-for="(a, i) in visibleItems(col)" :key="i" class="flex items-start gap-2 text-xs">
            <span
              class="mt-0.5 w-2 h-2 rounded-full flex-shrink-0"
              :class="a.severity === 'critical' ? 'bg-red-500' : 'bg-amber-400'"
            ></span>
            <div class="min-w-0">
              <div class="flex items-center gap-1 mb-0.5">
                <span class="flex-shrink-0 px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 text-[10px] leading-none font-medium">{{ abbr(a['帳號名稱']) }}</span>
                <span class="font-medium text-gray-700 truncate">{{ a['廣告活動名稱'] }}</span>
              </div>
              <div class="text-gray-500">{{ a.message }}</div>
            </div>
          </li>
          <li v-if="col.items.length > 5">
            <button
              class="text-xs text-blue-600 hover:text-blue-800 underline pl-4"
              @click="toggleColumn(col.key)"
            >
              {{ expandedColumns[col.key] ? '收起' : `+${col.items.length - 5} 個` }}
            </button>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>
