<template>
  <div class="flex flex-col gap-4">

    <!-- ROAS 比較 -->
    <div class="bg-white rounded-xl border border-gray-100 p-4 shadow-sm">
      <div class="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1">帳號 ROAS 比較</div>
      <div class="text-xs text-gray-400 mb-3">ROAS ≥ 3 綠色 ／ ≥ 1 黃色 ／ &lt; 1 紅色</div>
      <apexchart
        type="bar"
        :height="chartHeight"
        :options="roasOptions"
        :series="roasSeries"
      />
    </div>

    <!-- 花費 + CTR (2 欄) -->
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div class="bg-white rounded-xl border border-gray-100 p-4 shadow-sm">
        <div class="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-3">廣告花費 (NT$)</div>
        <apexchart
          type="bar"
          :height="chartHeight"
          :options="spendOptions"
          :series="spendSeries"
        />
      </div>
      <div class="bg-white rounded-xl border border-gray-100 p-4 shadow-sm">
        <div class="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-3">點擊率 CTR (%)</div>
        <apexchart
          type="bar"
          :height="chartHeight"
          :options="ctrOptions"
          :series="ctrSeries"
        />
      </div>
    </div>

    <!-- 轉換成效 (purchases) -->
    <div class="bg-white rounded-xl border border-gray-100 p-4 shadow-sm">
      <div class="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-3">購買次數</div>
      <apexchart
        type="bar"
        :height="chartHeight"
        :options="purchasesOptions"
        :series="purchasesSeries"
      />
    </div>

  </div>
</template>

<script setup>
import { computed } from 'vue'
import VueApexCharts from 'vue3-apexcharts'

const props = defineProps({
  accounts: { type: Array, default: () => [] },
})

function shortName(name = '') {
  return (name.split('/').pop() || name).trim().substring(0, 16)
}

const names = computed(() => props.accounts.map(a => shortName(a.name)))
const chartHeight = computed(() => Math.max(140, props.accounts.length * 42))

// Color per bar based on ROAS value
const roasColors = computed(() =>
  props.accounts.map(a => {
    const r = parseFloat(a.roas || 0)
    if (r >= 3) return '#22c55e'
    if (r >= 1) return '#eab308'
    return '#ef4444'
  })
)

const roasOptions = computed(() => ({
  chart: { type: 'bar', toolbar: { show: false }, animations: { speed: 400 } },
  plotOptions: {
    bar: { horizontal: true, borderRadius: 4, distributed: true, dataLabels: { position: 'right' } },
  },
  colors: roasColors.value,
  legend: { show: false },
  xaxis: {
    categories: names.value,
    min: 0,
    labels: { style: { fontSize: '11px' } },
  },
  yaxis: { labels: { style: { fontSize: '11px' } } },
  dataLabels: {
    enabled: true,
    formatter: v => parseFloat(v).toFixed(2),
    style: { fontSize: '11px', colors: ['#374151'] },
    offsetX: 8,
  },
  annotations: {
    xaxis: [{
      x: 1,
      borderColor: '#f59e0b',
      strokeDashArray: 4,
      label: {
        text: '損益平衡 1.0',
        style: { fontSize: '10px', color: '#92400e', background: '#fef3c7' },
      },
    }],
  },
  grid: { borderColor: '#f1f5f9', padding: { right: 40 } },
  tooltip: { y: { formatter: v => `ROAS ${parseFloat(v).toFixed(2)}` } },
}))

const roasSeries = computed(() => [{
  name: 'ROAS',
  data: props.accounts.map(a => parseFloat(parseFloat(a.roas || 0).toFixed(2))),
}])

const spendOptions = computed(() => ({
  chart: { type: 'bar', toolbar: { show: false }, animations: { speed: 400 } },
  plotOptions: { bar: { horizontal: true, borderRadius: 4, distributed: false } },
  colors: ['#6366f1'],
  legend: { show: false },
  xaxis: {
    categories: names.value,
    labels: {
      style: { fontSize: '11px' },
      formatter: v => v >= 1000 ? `${(v / 1000).toFixed(0)}K` : v,
    },
  },
  yaxis: { labels: { style: { fontSize: '11px' } } },
  dataLabels: {
    enabled: true,
    formatter: v => v >= 1000 ? `${(v / 1000).toFixed(1)}K` : v,
    style: { fontSize: '10px', colors: ['#374151'] },
    offsetX: 8,
  },
  grid: { borderColor: '#f1f5f9', padding: { right: 40 } },
  tooltip: { y: { formatter: v => `NT$ ${Math.round(v).toLocaleString('zh-TW')}` } },
}))

const spendSeries = computed(() => [{
  name: '花費',
  data: props.accounts.map(a => Math.round(a.spend || 0)),
}])

const ctrOptions = computed(() => ({
  chart: { type: 'bar', toolbar: { show: false }, animations: { speed: 400 } },
  plotOptions: { bar: { horizontal: true, borderRadius: 4, distributed: false } },
  colors: ['#0ea5e9'],
  legend: { show: false },
  xaxis: {
    categories: names.value,
    labels: {
      style: { fontSize: '11px' },
      formatter: v => `${v}%`,
    },
  },
  yaxis: { labels: { style: { fontSize: '11px' } } },
  dataLabels: {
    enabled: true,
    formatter: v => `${parseFloat(v).toFixed(2)}%`,
    style: { fontSize: '10px', colors: ['#374151'] },
    offsetX: 8,
  },
  grid: { borderColor: '#f1f5f9', padding: { right: 40 } },
  tooltip: { y: { formatter: v => `CTR ${parseFloat(v).toFixed(2)}%` } },
}))

const ctrSeries = computed(() => [{
  name: 'CTR',
  data: props.accounts.map(a => parseFloat(parseFloat(a.ctr || 0).toFixed(2))),
}])

const purchasesOptions = computed(() => ({
  chart: { type: 'bar', toolbar: { show: false }, animations: { speed: 400 } },
  plotOptions: { bar: { horizontal: true, borderRadius: 4, distributed: false } },
  colors: ['#10b981'],
  legend: { show: false },
  xaxis: {
    categories: names.value,
    labels: { style: { fontSize: '11px' } },
  },
  yaxis: { labels: { style: { fontSize: '11px' } } },
  dataLabels: {
    enabled: true,
    formatter: v => Math.round(v).toLocaleString('zh-TW'),
    style: { fontSize: '10px', colors: ['#374151'] },
    offsetX: 8,
  },
  grid: { borderColor: '#f1f5f9', padding: { right: 40 } },
  tooltip: { y: { formatter: v => `${Math.round(v).toLocaleString('zh-TW')} 次` } },
}))

const purchasesSeries = computed(() => [{
  name: '購買次數',
  data: props.accounts.map(a => Math.round(a.purchases || 0)),
}])
</script>
