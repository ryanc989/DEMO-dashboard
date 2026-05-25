<script setup>
import { computed } from 'vue'

const props = defineProps({
  campaignDailyFiltered: { type: Array, default: () => [] },
  accountOptions:        { type: Array, default: () => [] },
  selectedAccount:       { type: [String, null], default: null },
})

const emit = defineEmits(['update:selectedAccount'])

const dailySummary = computed(() => {
  const map = {}
  for (const r of props.campaignDailyFiltered) {
    if (!map[r.日期]) map[r.日期] = { 花費: 0, 轉換金額: 0, 曝光: 0, 點擊: 0, 轉換次數: 0 }
    const e = map[r.日期]
    e.花費     += r.花費
    e.轉換金額 += r.轉換金額
    e.曝光     += r.曝光
    e.點擊     += r.點擊
    e.轉換次數 += r.轉換次數
  }
  return Object.entries(map)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([日期, e]) => ({
      日期,
      花費:     Math.round(e.花費),
      轉換金額: Math.round(e.轉換金額),
      CTR:      e.曝光     > 0 ? parseFloat((e.點擊     / e.曝光 * 100).toFixed(2)) : 0,
      CPC:      e.點擊     > 0 ? parseFloat((e.花費     / e.點擊).toFixed(0))        : 0,
      轉換次數: parseFloat(e.轉換次數.toFixed(1)),
      CPA:      e.轉換次數 > 0 ? parseFloat((e.花費     / e.轉換次數).toFixed(0))    : 0,
    }))
})

function ma7(arr, key) {
  return arr.map((_, i) => {
    const window = arr.slice(Math.max(0, i - 6), i + 1)
    const sum = window.reduce((s, d) => s + d[key], 0)
    return parseFloat((sum / window.length).toFixed(2))
  })
}

const xaxis = computed(() => ({
  categories: dailySummary.value.map(d => d.日期),
  tickAmount: 8,
  labels: { rotate: -30, style: { fontSize: '10px' } },
}))

const chart1 = computed(() => ({
  series: [
    { name: '花費',     type: 'column', data: dailySummary.value.map(d => d.花費) },
    { name: '轉換金額', type: 'line',   data: dailySummary.value.map(d => d.轉換金額) },
    { name: '花費 MA7', type: 'line',   data: ma7(dailySummary.value, '花費') },
  ],
  options: {
    chart: { toolbar: { show: false }, animations: { enabled: false } },
    stroke: { width: [0, 2, 2], curve: 'smooth', dashArray: [0, 0, 5] },
    colors: ['#6366f1', '#10b981', '#a5b4fc'],
    xaxis: xaxis.value,
    yaxis: [
      { labels: { formatter: v => `$${Math.round(v / 1000)}K` } },
      { opposite: true, labels: { formatter: v => `$${Math.round(v / 1000)}K` } },
    ],
    legend: { position: 'top', fontSize: '11px' },
    dataLabels: { enabled: false },
    tooltip: { y: { formatter: v => `NT$${Math.round(v).toLocaleString('zh-TW')}` } },
  },
}))

const chart2 = computed(() => ({
  series: [
    { name: 'CTR (%)', type: 'line',   data: dailySummary.value.map(d => d.CTR) },
    { name: 'CPC MA7', type: 'line',   data: ma7(dailySummary.value, 'CPC') },
    { name: 'CPC',     type: 'column', data: dailySummary.value.map(d => d.CPC) },
  ],
  options: {
    chart: { toolbar: { show: false }, animations: { enabled: false } },
    stroke: { width: [2, 2, 0], curve: 'smooth', dashArray: [0, 5, 0] },
    colors: ['#3b82f6', '#93c5fd', '#bfdbfe'],
    xaxis: xaxis.value,
    yaxis: [
      { labels: { formatter: v => `${v.toFixed(2)}%` }, title: { text: 'CTR' } },
      { opposite: true, labels: { formatter: v => `$${Math.round(v)}` }, title: { text: 'CPC' } },
    ],
    legend: { position: 'top', fontSize: '11px' },
    dataLabels: { enabled: false },
  },
}))

const chart3 = computed(() => ({
  series: [
    { name: '轉換次數', type: 'column', data: dailySummary.value.map(d => d.轉換次數) },
    { name: 'MA7',      type: 'line',   data: ma7(dailySummary.value, '轉換次數') },
  ],
  options: {
    chart: { toolbar: { show: false }, animations: { enabled: false } },
    stroke: { width: [0, 2], curve: 'smooth', dashArray: [0, 5] },
    colors: ['#f59e0b', '#fcd34d'],
    xaxis: xaxis.value,
    yaxis: [{ labels: { formatter: v => Math.round(v) } }],
    legend: { position: 'top', fontSize: '11px' },
    dataLabels: { enabled: false },
    tooltip: { y: { formatter: v => Math.round(v) } },
  },
}))

const chart4 = computed(() => ({
  series: [
    { name: 'CPA',     type: 'column', data: dailySummary.value.map(d => d.CPA) },
    { name: 'CPA MA7', type: 'line',   data: ma7(dailySummary.value, 'CPA') },
  ],
  options: {
    chart: { toolbar: { show: false }, animations: { enabled: false } },
    stroke: { width: [0, 2], curve: 'smooth', dashArray: [0, 5] },
    colors: ['#ec4899', '#fbcfe8'],
    xaxis: xaxis.value,
    yaxis: [{ labels: { formatter: v => `$${Math.round(v)}` } }],
    legend: { position: 'top', fontSize: '11px' },
    dataLabels: { enabled: false },
    tooltip: { y: { formatter: v => `NT$${Math.round(v).toLocaleString('zh-TW')}` } },
  },
}))
</script>

<template>
  <div>
    <div v-if="accountOptions.length > 2" class="mb-4 flex items-center gap-2">
      <span class="text-xs text-gray-500">帳號篩選：</span>
      <button
        v-for="opt in accountOptions"
        :key="String(opt.value)"
        class="px-3 py-1 text-xs rounded-full border transition"
        :class="selectedAccount === opt.value
          ? 'bg-indigo-600 text-white border-indigo-600'
          : 'bg-white text-gray-600 border-gray-300 hover:border-indigo-400'"
        @click="emit('update:selectedAccount', opt.value)"
      >{{ opt.label }}</button>
    </div>

    <div v-if="dailySummary.length === 0" class="py-16 text-center text-gray-400">
      <p class="text-4xl mb-2">📭</p>
      <p class="text-sm">此期間無趨勢數據</p>
    </div>

    <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div class="bg-white rounded-xl shadow-sm p-4">
        <div class="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-widest">花費 vs 轉換金額</div>
        <apexchart type="line" height="220" :options="chart1.options" :series="chart1.series" />
      </div>
      <div class="bg-white rounded-xl shadow-sm p-4">
        <div class="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-widest">點擊品質 CTR / CPC</div>
        <apexchart type="line" height="220" :options="chart2.options" :series="chart2.series" />
      </div>
      <div class="bg-white rounded-xl shadow-sm p-4">
        <div class="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-widest">每日轉換次數</div>
        <apexchart type="line" height="220" :options="chart3.options" :series="chart3.series" />
      </div>
      <div class="bg-white rounded-xl shadow-sm p-4">
        <div class="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-widest">每日 CPA（轉換成本）</div>
        <apexchart type="line" height="220" :options="chart4.options" :series="chart4.series" />
      </div>
    </div>
  </div>
</template>
