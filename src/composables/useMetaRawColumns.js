import { h } from 'vue'
import { NTag, NTooltip, NDataTable } from 'naive-ui'

function colTitle(label, tip) {
  return () => h(NTooltip, { trigger: 'hover', placement: 'top' }, {
    trigger: () => h('span', { style: 'cursor:help; border-bottom: 1px dashed #9ca3af' }, label),
    default: () => tip,
  })
}

const TIPS = {
  roas:          '廣告投資報酬率 = 購買金額 ÷ 花費。≥2 良好 / ≥1 保本 / <1 虧損',
  ctr:           '點擊率 = 點擊次數 ÷ 曝光次數，反映廣告對用戶的吸引力',
  cpm:           '每千次曝光成本 = 花費 ÷ 曝光次數 × 1000',
  cpc:           '每次點擊成本 = 花費 ÷ 點擊次數',
  addToCartRate: '加購次數 ÷ 連結點擊次數，反映商品頁轉換力',
  freq:          '每位用戶平均看到廣告的次數，過高（>3）通常造成受眾疲勞',
}

// ── metric colour helpers ─────────────────────────────────────────
const ctrClass      = v => v >= 1.5 ? 'text-indigo-600 font-semibold' : v >= 0.5 ? 'text-yellow-600' : v > 0 ? 'text-red-500' : 'text-gray-400'
const cpcClass      = v => v <= 0 ? 'text-gray-400' : v <= 15  ? 'text-green-600 font-semibold' : v <= 40  ? 'text-yellow-600' : 'text-red-500'
const cpmClass      = v => v <= 0 ? 'text-gray-400' : v <= 50  ? 'text-green-600 font-semibold' : v <= 150 ? 'text-yellow-600' : 'text-red-500'
const cartRateClass = v => v >= 8  ? 'text-green-600 font-semibold' : v >= 3 ? 'text-yellow-600' : v > 0 ? 'text-red-500' : 'text-gray-400'
const freqClass     = v => v > 3   ? 'text-red-500'  : v > 2  ? 'text-yellow-600' : v > 0 ? 'text-green-600' : 'text-gray-400'

function wowBadge(current, prev, isInverted = false) {
  if (!prev || prev === 0 || current == null) return null
  const pct = (current - prev) / Math.abs(prev) * 100
  if (!isFinite(pct)) return null
  const isPositive = pct > 0
  const isGood = isInverted ? !isPositive : isPositive
  const color = isGood ? 'text-green-600' : 'text-red-500'
  const arrow = isPositive ? '▲' : '▼'
  return h('span', { class: `text-[10px] font-semibold ${color} ml-1 tabular-nums whitespace-nowrap` },
    `${arrow}${Math.abs(pct).toFixed(1)}%`)
}

export function useMetaRawColumns({ shortName, fmtNT, fmtRoas, roasTextClass, maxCampaignSpend, maxCreativeSpend }) {

  // ── shared renderers ──────────────────────────────────────────
  function spendBar(spend, maxRef, wowSpend = null) {
    const max = maxRef?.value ?? 1
    const pct = max > 0 ? Math.min((spend || 0) / max, 1) : 0
    const badge = wowBadge(spend, wowSpend, true)  // inverted: higher spend = bad
    return h('div', { class: 'flex items-center gap-2 justify-end flex-nowrap' }, [
      h('div', { class: 'w-12 h-1.5 bg-gray-100 rounded-full overflow-hidden flex-shrink-0' }, [
        h('div', { class: 'h-full bg-indigo-400 rounded-full', style: `width:${(pct * 100).toFixed(0)}%` }),
      ]),
      h('span', { class: 'font-mono tabular-nums text-xs' }, fmtNT(spend)),
      badge,
    ].filter(Boolean))
  }

  function groupHeaderCell(row) {
    return h('div', { class: 'flex items-center gap-2 py-0.5' }, [
      h('span', { class: 'font-semibold text-gray-700 text-[13px]' }, row._groupName),
      h('span', {
        class: 'text-xs text-gray-400 bg-white px-1.5 py-0.5 rounded-full border border-gray-200 leading-none',
      }, `${row._count} 筆`),
    ])
  }

  // skip empty cell for group-header rows; otherwise call fn(row)
  const empty = () => h('span')
  const cell  = (row, fn) => row._isGroupHeader ? empty() : fn(row)

  function statusTag(r) {
    return h(NTag, {
      type: r['狀態'] === 'ACTIVE' ? 'success' : 'default',
      size: 'small', round: true,
    }, () => r['狀態'] === 'ACTIVE' ? '進行中' : '已暫停')
  }

  function objectiveTag(r) {
    const o = r['目標'] || ''
    const label = o.includes('SALES') ? '轉換' : o.includes('TRAFFIC') ? '流量' : o
    const tag = h(NTag, { size: 'small', type: o.includes('SALES') ? 'info' : 'default' }, () => label)
    if (!o || label === o) return tag
    return h(NTooltip, { trigger: 'hover', placement: 'top' }, { trigger: () => tag, default: () => o })
  }

  function campaignNameCell(row, key) {
    return row._isGroupHeader
      ? groupHeaderCell(row)
      : h('div', { class: 'truncate pl-1', title: row[key] }, row[key])
  }

  // ── campaign columns (all) ────────────────────────────────────
  const campaignColumns = [
    {
      title: '廣告活動', key: '廣告活動', minWidth: 180,
      render: row => campaignNameCell(row, '廣告活動'),
    },
    { title: '狀態', key: '狀態', width: 80, align: 'center', render: row => cell(row, statusTag) },
    { title: '目標', key: '目標', width: 80, align: 'center', render: row => cell(row, objectiveTag) },
    {
      title: '花費 (NT$)', key: '花費 (NT$)', width: 185, align: 'right',
      render: row => cell(row, r => spendBar(r['花費 (NT$)'], maxCampaignSpend, r._wow?.['花費 (NT$)'])),
    },
    {
      title: colTitle('CTR (%)', TIPS.ctr), key: 'CTR (%)', width: 118, align: 'right',
      render: row => cell(row, r => {
        const v = r['CTR (%)'] || 0
        return h('span', {}, [
          h('span', { class: `font-mono tabular-nums ${ctrClass(v)}` }, `${v.toFixed(2)}%`),
          wowBadge(v, r._wow?.['CTR (%)']),
        ].filter(Boolean))
      }),
    },
    {
      title: colTitle('ROAS', TIPS.roas), key: 'ROAS', width: 108, align: 'right',
      render: row => cell(row, r => h('span', {}, [
        h('span', { class: roasTextClass(r['ROAS']) }, fmtRoas(r['ROAS'])),
        wowBadge(r['ROAS'], r._wow?.['ROAS']),
      ].filter(Boolean))),
    },
    {
      title: '購買次數', key: '購買次數', width: 115, align: 'right',
      render: row => cell(row, r => h('span', { class: 'font-mono tabular-nums' }, [
        String(r['購買次數'] || 0),
        wowBadge(r['購買次數'], r._wow?.['購買次數']),
      ].filter(Boolean))),
    },
  ]

  // ── ecommerce campaign columns ────────────────────────────────
  const ecommerceCampaignColumns = [
    {
      title: '廣告活動', key: '廣告活動', minWidth: 180,
      render: row => campaignNameCell(row, '廣告活動'),
    },
    { title: '狀態', key: '狀態', width: 80, align: 'center', render: row => cell(row, statusTag) },
    {
      title: '花費 (NT$)', key: '花費 (NT$)', width: 185, align: 'right',
      render: row => cell(row, r => spendBar(r['花費 (NT$)'], maxCampaignSpend, r._wow?.['花費 (NT$)'])),
    },
    {
      title: colTitle('ROAS', TIPS.roas), key: 'ROAS', width: 108, align: 'right',
      render: row => cell(row, r => h('span', {}, [
        h('span', { class: roasTextClass(r['ROAS']) }, fmtRoas(r['ROAS'])),
        wowBadge(r['ROAS'], r._wow?.['ROAS']),
      ].filter(Boolean))),
    },
    {
      title: '購買次數', key: '購買次數', width: 115, align: 'right',
      render: row => cell(row, r => h('span', { class: 'font-mono tabular-nums' }, [
        String(r['購買次數'] || 0),
        wowBadge(r['購買次數'], r._wow?.['購買次數']),
      ].filter(Boolean))),
    },
    {
      title: '購買金額 (NT$)', key: '購買金額 (NT$)', width: 128, align: 'right',
      render: row => cell(row, r => h('span', { class: 'font-mono tabular-nums' }, `NT$${fmtNT(r['購買金額 (NT$)'])}`)),
    },
    {
      title: '加購次數', key: '加購次數', width: 90, align: 'right',
      render: row => cell(row, r => h('span', { class: 'font-mono tabular-nums' }, r['加購次數'] || 0)),
    },
    {
      title: colTitle('CTR (%)', TIPS.ctr), key: 'CTR (%)', width: 118, align: 'right',
      render: row => cell(row, r => {
        const v = r['CTR (%)'] || 0
        return h('span', {}, [
          h('span', { class: `font-mono tabular-nums ${ctrClass(v)}` }, `${v.toFixed(2)}%`),
          wowBadge(v, r._wow?.['CTR (%)']),
        ].filter(Boolean))
      }),
    },
    {
      title: colTitle('CPM (NT$)', TIPS.cpm), key: 'CPM (NT$)', width: 122, align: 'right',
      render: row => cell(row, r => {
        const v = r['CPM (NT$)'] || 0
        return h('span', { class: `font-mono tabular-nums ${cpmClass(v)}` }, v.toFixed(0))
      }),
    },
  ]

  // ── awareness campaign columns ─────────────────────────────────
  const awarenessCampaignColumns = [
    {
      title: '廣告活動', key: '廣告活動', minWidth: 180,
      render: row => campaignNameCell(row, '廣告活動'),
    },
    { title: '狀態', key: '狀態', width: 80, align: 'center', render: row => cell(row, statusTag) },
    {
      title: '花費 (NT$)', key: '花費 (NT$)', width: 185, align: 'right',
      render: row => cell(row, r => spendBar(r['花費 (NT$)'], maxCampaignSpend, r._wow?.['花費 (NT$)'])),
    },
    {
      title: '觸及人數', key: '觸及人數', width: 118, align: 'right',
      render: row => cell(row, r => h('span', { class: 'font-mono tabular-nums' }, [
        fmtNT(r['觸及人數']),
        wowBadge(r['觸及人數'], r._wow?.['觸及人數']),
      ].filter(Boolean))),
    },
    {
      title: '曝光次數', key: '曝光次數', width: 100, align: 'right',
      render: row => cell(row, r => h('span', { class: 'font-mono tabular-nums' }, [
        fmtNT(r['曝光次數']),
        wowBadge(r['曝光次數'], r._wow?.['曝光次數']),
      ].filter(Boolean))),
    },
    {
      title: colTitle('頻率', TIPS.freq), key: '頻率', width: 75, align: 'right',
      render: row => cell(row, r => {
        const v = r['頻率'] || 0
        return h('span', { class: freqClass(v) }, v.toFixed(2))
      }),
    },
    {
      title: colTitle('CPM (NT$)', TIPS.cpm), key: 'CPM (NT$)', width: 122, align: 'right',
      render: row => cell(row, r => {
        const v = r['CPM (NT$)'] || 0
        return h('span', { class: `font-mono tabular-nums ${cpmClass(v)}` }, v.toFixed(0))
      }),
    },
    {
      title: colTitle('CTR (%)', TIPS.ctr), key: 'CTR (%)', width: 118, align: 'right',
      render: row => cell(row, r => {
        const v = r['CTR (%)'] || 0
        return h('span', {}, [
          h('span', { class: `font-mono tabular-nums ${ctrClass(v)}` }, `${v.toFixed(2)}%`),
          wowBadge(v, r._wow?.['CTR (%)']),
        ].filter(Boolean))
      }),
    },
  ]

  // ── creative columns (ecommerce) ──────────────────────────────
  const creativeColumns = [
    {
      title: '廣告名稱', key: '廣告名稱', minWidth: 120,
      render: row => campaignNameCell(row, '廣告名稱'),
    },
    {
      title: '花費 (NT$)', key: '花費 (NT$)', width: 185, align: 'right',
      render: row => cell(row, r => spendBar(r['花費 (NT$)'], maxCreativeSpend, r._wow?.['花費 (NT$)'])),
    },
    {
      title: colTitle('CTR (%)', TIPS.ctr), key: 'CTR (%)', width: 118, align: 'right',
      render: row => cell(row, r => {
        const v = r['CTR (%)'] || 0
        return h('span', {}, [
          h('span', { class: `font-mono tabular-nums ${ctrClass(v)}` }, `${v.toFixed(2)}%`),
          wowBadge(v, r._wow?.['CTR (%)']),
        ].filter(Boolean))
      }),
    },
    {
      title: colTitle('CPC (NT$)', TIPS.cpc), key: 'CPC (NT$)', width: 100, align: 'right',
      render: row => cell(row, r => {
        const v = r['CPC (NT$)'] || 0
        return h('span', { class: `font-mono tabular-nums ${cpcClass(v)}` }, v.toFixed(2))
      }),
    },
    {
      title: colTitle('加購率 (%)', TIPS.addToCartRate), key: '加購率 (%)', width: 98, align: 'right',
      render: row => cell(row, r => {
        const v = r['加購率 (%)'] || 0
        return h('span', { class: `font-mono tabular-nums ${cartRateClass(v)}` }, `${v.toFixed(1)}%`)
      }),
    },
    {
      title: colTitle('ROAS', TIPS.roas), key: 'ROAS', width: 108, align: 'right',
      render: row => cell(row, r => h('span', {}, [
        h('span', { class: roasTextClass(r['ROAS']) }, fmtRoas(r['ROAS'])),
        wowBadge(r['ROAS'], r._wow?.['ROAS']),
      ].filter(Boolean))),
    },
  ]

  // ── awareness creative columns ─────────────────────────────────
  const awarenessCreativeColumns = [
    {
      title: '廣告名稱', key: '廣告名稱', minWidth: 120,
      render: row => campaignNameCell(row, '廣告名稱'),
    },
    {
      title: '花費 (NT$)', key: '花費 (NT$)', width: 185, align: 'right',
      render: row => cell(row, r => spendBar(r['花費 (NT$)'], maxCreativeSpend, r._wow?.['花費 (NT$)'])),
    },
    {
      title: '觸及人數', key: '觸及人數', width: 118, align: 'right',
      render: row => cell(row, r => h('span', { class: 'font-mono tabular-nums' }, fmtNT(r['觸及人數']))),
    },
    {
      title: '曝光次數', key: '曝光次數', width: 100, align: 'right',
      render: row => cell(row, r => h('span', { class: 'font-mono tabular-nums' }, fmtNT(r['曝光次數']))),
    },
    {
      title: colTitle('CPM (NT$)', TIPS.cpm), key: 'CPM (NT$)', width: 122, align: 'right',
      render: row => cell(row, r => {
        const v = r['CPM (NT$)'] || 0
        return h('span', {}, [
          h('span', { class: `font-mono tabular-nums ${cpmClass(v)}` }, v.toFixed(0)),
          wowBadge(v, r._wow?.['CPM (NT$)'], true),
        ].filter(Boolean))
      }),
    },
    {
      title: '影片播放次數', key: '影片播放次數', width: 115, align: 'right',
      render: row => cell(row, r => h('span', { class: 'font-mono tabular-nums' }, fmtNT(r['影片播放次數']))),
    },
    {
      title: colTitle('CTR (%)', TIPS.ctr), key: 'CTR (%)', width: 118, align: 'right',
      render: row => cell(row, r => {
        const v = r['CTR (%)'] || 0
        return h('span', {}, [
          h('span', { class: `font-mono tabular-nums ${ctrClass(v)}` }, `${v.toFixed(2)}%`),
          wowBadge(v, r._wow?.['CTR (%)']),
        ].filter(Boolean))
      }),
    },
  ]

  // ── expand column (inline creatives) ─────────────────────────
  const expandColumn = {
    type: 'expand',
    expandable: row => !row._isGroupHeader && (row._creatives?.length ?? 0) > 0,
    renderExpand: row => {
      const cols = row.campaign_type === 'awareness' ? awarenessCreativeColumns : creativeColumns
      return h('div', { class: 'bg-emerald-50 rounded-lg p-3 my-1' }, [
        h(NDataTable, {
          columns: cols,
          data: row._creatives || [],
          size: 'small',
          bordered: false,
          pagination: false,
          style: 'background: transparent;',
        }),
      ])
    },
  }

  campaignColumns.unshift(expandColumn)
  ecommerceCampaignColumns.unshift(expandColumn)
  awarenessCampaignColumns.unshift(expandColumn)

  return {
    campaignColumns,
    ecommerceCampaignColumns,
    awarenessCampaignColumns,
    creativeColumns,
    awarenessCreativeColumns,
  }
}
