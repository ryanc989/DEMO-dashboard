<script setup>
import { computed } from 'vue'
import AnomalyAlertBar from './AnomalyAlertBar.vue'
import AccountHealthCard from './AccountHealthCard.vue'

const props = defineProps({
  anomalies:              { type: Array,   default: () => [] },
  accountHealthList:      { type: Array,   default: () => [] },
  accountsWithDelta:      { type: Array,   default: () => [] },
  dateRangeLabel:         { type: String,  default: '' },
  previousDateRangeLabel: { type: String,  default: '' },
  hasSufficientHistory:   { type: Boolean, default: false },
})

function fmtDelta(delta) {
  if (delta === null || delta === undefined) return null
  const arrow = delta >= 0 ? '↑' : '↓'
  return `${arrow}${Math.abs(delta).toFixed(0)}%`
}

function fmtNT(n) { return Math.round(n || 0).toLocaleString('zh-TW') }

const accountCards = computed(() =>
  props.accountHealthList.map(h => {
    const d = props.accountsWithDelta.find(a => a.帳號名稱 === h.帳號名稱) || {}
    const delta = d._delta || {}
    return {
      accountName: h.帳號名稱,
      overall: h.overall,
      spendText: `NT$${fmtNT(h.花費)}`,
      deltaSpendText: fmtDelta(delta.花費),
      campaignCount: h.campaignCount,
      redCount: h.redCount,
      yellowCount: h.yellowCount,
      periodLabel: props.dateRangeLabel,
      lights: {
        reach: {
          light: h.lights.reach?.light ?? 'gray',
          label: '觸及效率',
          metrics: 'CPM / CTR',
          valueText: d.CPM != null ? `NT$${Math.round(d.CPM)} / ${(d.CTR || 0).toFixed(2)}%` : '—',
          deltaText: [fmtDelta(delta.CPM) && `CPM ${fmtDelta(delta.CPM)}`, fmtDelta(delta.CTR) && `CTR ${fmtDelta(delta.CTR)}`].filter(Boolean).join(' ') || null,
          isReference: false,
        },
        click: {
          light: h.lights.click?.light ?? 'gray',
          label: '點擊品質',
          metrics: 'CPC',
          valueText: d.CPC != null ? `NT$${Math.round(d.CPC)}` : '—',
          deltaText: fmtDelta(delta.CPC) ? `CPC ${fmtDelta(delta.CPC)}` : null,
          isReference: false,
        },
        conversion: {
          light: h.lights.conversion?.light ?? 'gray',
          label: '轉換效率',
          metrics: 'CPA / 轉換次數',
          valueText: d.CPA != null ? `CPA NT$${fmtNT(d.CPA)} / ${(d.轉換次數 || 0).toFixed(1)} 次` : '—',
          deltaText: fmtDelta(delta.CPA) ? `CPA ${fmtDelta(delta.CPA)}` : null,
          isReference: false,
        },
        roas: {
          light: h.lights.roas?.light ?? 'gray',
          label: 'ROAS',
          metrics: 'ROAS',
          valueText: d.ROAS != null ? (d.ROAS > 0 ? d.ROAS.toFixed(2) : '—') : '—',
          deltaText: fmtDelta(delta.ROAS) ? `ROAS ${fmtDelta(delta.ROAS)}` : null,
          isReference: true,
        },
      },
    }
  })
)
</script>

<template>
  <div>
    <div class="flex items-center gap-2 mb-3 text-xs text-gray-500">
      <span>本期：<strong class="text-gray-700">{{ dateRangeLabel }}</strong></span>
      <span v-if="hasSufficientHistory">vs 上期：{{ previousDateRangeLabel }}</span>
    </div>

    <div
      v-if="!hasSufficientHistory"
      class="bg-blue-50 border border-blue-200 rounded-lg px-4 py-2 mb-4 text-blue-700 text-xs"
    >
      ℹ️ 選取期間較短或資料不足，無法計算上期比較，燈號以灰色顯示。
    </div>

    <!-- Metrics legend -->
    <div class="text-xs text-gray-500 bg-gray-50 border border-gray-200 rounded-lg px-4 py-2.5 mb-4 grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-1">
      <span><strong class="text-gray-600">CPM</strong> = 每千次曝光成本（越低越好）</span>
      <span><strong class="text-gray-600">CTR</strong> = 廣告點擊率（越高越好）</span>
      <span><strong class="text-gray-600">CPC</strong> = 每次點擊成本（越低越好）</span>
      <span><strong class="text-gray-600">CPA</strong> = 每次轉換成本（越低越好）</span>
      <span><strong class="text-gray-600">ROAS</strong> = 營收 ÷ 廣告花費（越高越好）</span>
      <span>🟢 健康 &nbsp;🟡 警示 &nbsp;🔴 異常，皆 vs 上期</span>
    </div>

    <div class="text-xs font-semibold uppercase tracking-widest text-gray-500 mb-2 flex items-center gap-2">
      <span class="w-1 h-4 bg-indigo-400 rounded-full inline-block"></span>帳號健康狀態
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
      <AccountHealthCard
        v-for="card in accountCards"
        :key="card.accountName"
        v-bind="card"
      />
    </div>

    <AnomalyAlertBar :anomalies="anomalies" />
  </div>
</template>
