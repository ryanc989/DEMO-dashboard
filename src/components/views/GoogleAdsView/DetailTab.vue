<template>
  <div>
    <div class="flex gap-2 mb-4">
      <button
        v-for="sec in [{ key: 'campaigns', label: '廣告活動' }, { key: 'adgroups', label: '廣告組合' }]"
        :key="sec.key"
        class="px-3 py-1.5 text-xs rounded-md border transition"
        :class="activeSection === sec.key
          ? 'bg-indigo-600 text-white border-indigo-600'
          : 'bg-white text-gray-600 border-gray-300 hover:border-indigo-400'"
        @click="activeSection = sec.key"
      >{{ sec.label }}
        <span class="ml-1 text-[10px] opacity-70">
          {{ sec.key === 'campaigns' ? campaignHealthList.length : aggregatedAdGroups.length }} 筆
        </span>
      </button>
      <span class="ml-auto text-xs text-gray-400 self-center">每格下方小字為 vs 上期變化</span>
    </div>

    <n-data-table
      v-if="activeSection === 'campaigns'"
      :columns="campaignColumns"
      :data="campaignHealthList"
      :pagination="{ pageSize: 20 }"
      :bordered="false"
      striped
      size="small"
      style="background: white; border-radius: 8px; box-shadow: 0 1px 4px rgba(0,0,0,0.08);"
    />

    <n-data-table
      v-if="activeSection === 'adgroups'"
      :columns="adGroupColumns"
      :data="aggregatedAdGroups"
      :pagination="{ pageSize: 20 }"
      :bordered="false"
      striped
      size="small"
      style="background: white; border-radius: 8px; box-shadow: 0 1px 4px rgba(0,0,0,0.08);"
    />
  </div>
</template>

<script setup>
import { ref, h } from 'vue'
import { NDataTable, NTooltip } from 'naive-ui'

defineProps({
  campaignHealthList: { type: Array, default: () => [] },
  aggregatedAdGroups: { type: Array, default: () => [] },
})

const activeSection = ref('campaigns')

function fmtNT(n) { return Math.round(n || 0).toLocaleString('zh-TW') }
function fmtRoas(r) { return (r > 0) ? parseFloat(r).toFixed(2) : '—' }
function fmtDeltaCell(delta) {
  if (delta === null || delta === undefined) return '—'
  const arrow = delta >= 0 ? '↑' : '↓'
  return `${arrow}${Math.abs(delta).toFixed(0)}%`
}

function healthTooltip(overall) {
  return {
    green:  '健康：所有指標正常',
    yellow: '警示：有指標超出正常範圍',
    red:    '異常：有指標嚴重惡化',
    gray:   '資料不足，無法判定',
  }[overall] ?? '資料不足'
}

const lightColor = { green: '#16a34a', yellow: '#ca8a04', red: '#dc2626', gray: '#9ca3af' }

const campaignColumns = [
  {
    title: '健康',
    key: 'health',
    width: 52,
    render: row => h(NTooltip, { content: healthTooltip(row.health?.overall ?? 'gray'), placement: 'top' }, {
      trigger: () => h('span', {
        style: {
          display: 'inline-block',
          width: '10px', height: '10px',
          borderRadius: '50%',
          backgroundColor: lightColor[row.health?.overall ?? 'gray'],
          cursor: 'help',
        },
      }),
    }),
  },
  { title: '帳號', key: '帳號名稱', width: 90, ellipsis: true },
  { title: '廣告活動', key: '廣告活動名稱', ellipsis: true, minWidth: 140 },
  {
    title: '花費',
    key: '花費',
    width: 110,
    render: row => {
      const delta = fmtDeltaCell(row._delta?.花費)
      return h('div', {}, [
        h('div', { style: { fontFamily: 'monospace', fontWeight: '600' } }, `NT$${fmtNT(row.花費)}`),
        h('div', { style: { fontSize: '11px', color: '#6b7280' } }, delta),
      ])
    },
    sorter: (a, b) => a.花費 - b.花費,
  },
  {
    title: 'CPA',
    key: 'CPA',
    width: 110,
    render: row => {
      const val = row.CPA > 0 ? `NT$${fmtNT(row.CPA)}` : '—'
      const delta = fmtDeltaCell(row._delta?.CPA)
      return h('div', {}, [
        h('div', {}, val),
        h('div', { style: { fontSize: '11px', color: '#6b7280' } }, delta),
      ])
    },
    sorter: (a, b) => a.CPA - b.CPA,
  },
  {
    title: 'ROAS',
    key: 'ROAS',
    width: 90,
    render: row => {
      const color = row.ROAS >= 3 ? '#16a34a' : row.ROAS >= 1 ? '#ca8a04' : row.ROAS > 0 ? '#dc2626' : '#9ca3af'
      const delta = fmtDeltaCell(row._delta?.ROAS)
      return h(NTooltip, { content: 'ROAS 顏色說明：≥3 健康 (🟢)  ·  1–3 警示 (🟡)  ·  <1 虧損 (🔴)', placement: 'top' }, {
        trigger: () => h('div', { style: { cursor: 'help' } }, [
          h('span', { style: { color, fontWeight: '600' } }, fmtRoas(row.ROAS)),
          h('div', { style: { fontSize: '11px', color: '#6b7280' } }, delta),
        ]),
      })
    },
    sorter: (a, b) => a.ROAS - b.ROAS,
  },
  {
    title: '轉換次數',
    key: '轉換次數',
    width: 90,
    render: row => h('span', {}, row.轉換次數.toFixed(1)),
  },
]

const adGroupColumns = [
  { title: '帳號', key: '帳號名稱', width: 90, ellipsis: true },
  { title: '廣告活動', key: '廣告活動名稱', ellipsis: true, minWidth: 120 },
  { title: '廣告組合', key: '廣告組合名稱', ellipsis: true, minWidth: 120 },
  {
    title: '花費',
    key: '花費',
    width: 110,
    render: row => `NT$${fmtNT(row.花費)}`,
    sorter: (a, b) => a.花費 - b.花費,
  },
  {
    title: 'CPA',
    key: 'CPA',
    width: 100,
    render: row => row.CPA > 0 ? `NT$${fmtNT(row.CPA)}` : '—',
    sorter: (a, b) => a.CPA - b.CPA,
  },
  {
    title: 'ROAS',
    key: 'ROAS',
    width: 80,
    render: row => h('span', {
      style: { color: row.ROAS >= 3 ? '#16a34a' : row.ROAS >= 1 ? '#ca8a04' : '#dc2626', fontWeight: '600' },
    }, fmtRoas(row.ROAS)),
    sorter: (a, b) => a.ROAS - b.ROAS,
  },
  {
    title: '轉換次數',
    key: '轉換次數',
    width: 90,
    render: row => row.轉換次數.toFixed(1),
  },
]
</script>
