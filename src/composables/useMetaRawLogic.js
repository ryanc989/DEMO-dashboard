import { ref, computed } from 'vue'
import { watch, onUnmounted } from 'vue'
import { useDataSourcesStore } from '@/stores/dataSources'
import { useMetaRawColumns } from '@/composables/useMetaRawColumns'

export function useMetaRawLogic() {
  const store = useDataSourcesStore()

  const loading        = ref(true)
  const error          = ref(null)
  const wowData        = ref(null)
  const generatedAt    = ref('')
  const timeRange      = ref('')
  const accountSummary = ref([])
  const campaigns      = ref([])
  const creatives      = ref([])

  // ── 篩選 & 受眾 refs ──────────────────────────────────────────
  const campaignTypeFilter      = ref('all')   // 'all' | 'ecommerce' | 'awareness'
  const campaignAccountFilter   = ref(null)    // null = 全部帳號
  const campaignObjectiveFilter = ref(null)    // null = 全部目標
  const audienceMetric          = ref('spend') // 'spend' | 'impressions' | 'reach'
  const selectedAccount         = ref(null)    // null = 全帳號合計
  const rawAgeGender            = ref([])
  const rawPlatform             = ref([])

  // ── campaign_type 分類（前端 fallback，供舊版快取資料補值）──────
  const ECOMMERCE_OBJS = new Set(['OUTCOME_SALES', 'CONVERSIONS', 'PRODUCT_CATALOG_SALES'])
  const AWARENESS_OBJS = new Set([
    'OUTCOME_AWARENESS', 'REACH', 'BRAND_AWARENESS', 'VIDEO_VIEWS',
    'OUTCOME_TRAFFIC', 'TRAFFIC', 'OUTCOME_ENGAGEMENT', 'POST_ENGAGEMENT',
  ])
  function classifyCampaign(obj = '') {
    if (ECOMMERCE_OBJS.has(obj)) return 'ecommerce'
    if (AWARENESS_OBJS.has(obj)) return 'awareness'
    return 'other'
  }

  // ── helpers ──────────────────────────────────────────────────
  function shortName(name = '') {
    return (name.split('/').pop() || name).trim()
  }

  function fmtNT(n) {
    return Math.round(n || 0).toLocaleString('zh-TW')
  }

  function fmtRoas(r) {
    const v = parseFloat(r || 0)
    return v > 0 ? v.toFixed(2) : '—'
  }

  function shiftDateBack7(dateStr) {
    const d = new Date(dateStr)
    d.setDate(d.getDate() - 7)
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
  }

  function roasTextClass(r) {
    const v = parseFloat(r || 0)
    if (v >= 2) return 'text-green-600 font-semibold'
    if (v >= 1) return 'text-yellow-600 font-semibold'
    if (v > 0)  return 'text-red-600 font-semibold'
    return 'text-gray-400'
  }

  function roasCardBorder(r) {
    const v = parseFloat(r || 0)
    if (v >= 2) return 'border-l-4 border-l-green-500 bg-green-50'
    if (v >= 1) return 'border-l-4 border-l-yellow-500 bg-yellow-50'
    if (v > 0)  return 'border-l-4 border-l-red-500 bg-red-50'
    return 'border-l-4 border-l-gray-300 bg-gray-50'
  }

  // ── column definitions (delegated to useMetaRawColumns) ───────
  const maxCampaignSpend = computed(() =>
    Math.max(...(campaigns.value.map(c => c['花費 (NT$)'] || 0)), 1)
  )
  const maxCreativeSpend = computed(() =>
    Math.max(...(creatives.value.map(c => c['花費 (NT$)'] || 0)), 1)
  )

  const {
    campaignColumns,
    ecommerceCampaignColumns,
    awarenessCampaignColumns,
    creativeColumns,
    awarenessCreativeColumns,
  } = useMetaRawColumns({ shortName, fmtNT, fmtRoas, roasTextClass, maxCampaignSpend, maxCreativeSpend })

  // ── 月份選擇 ──────────────────────────────────────────────────
  const selectedMonth   = ref(null)  // null = 使用 preset；'YYYY-MM' = 歷史存檔
  const availableMonths = ref([])
  const monthsLoading   = ref(false)

  // ── 預設日期區間 ──────────────────────────────────────────────
  const selectedPreset = ref('30d')  // 'yesterday'|'7d'|'14d'|'30d'|'thismonth'|'lastmonth'

  function computeDateRange(preset) {
    const now = new Date()
    const ymd = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
    const yesterday = new Date(now - 86400000)
    switch (preset) {
      case 'yesterday': { const d = ymd(yesterday); return { since: d, until: d } }
      case '7d':  return { since: ymd(new Date(now - 7 * 86400000)),  until: ymd(yesterday) }
      case '14d': return { since: ymd(new Date(now - 14 * 86400000)), until: ymd(yesterday) }
      case 'thismonth': {
        const first = new Date(now.getFullYear(), now.getMonth(), 1)
        return { since: ymd(first), until: ymd(yesterday) }
      }
      case 'lastmonth': {
        const first = new Date(now.getFullYear(), now.getMonth() - 1, 1)
        const last  = new Date(now.getFullYear(), now.getMonth(), 0)
        return { since: ymd(first), until: ymd(last) }
      }
      default: return { since: null, until: null }  // '30d' — 不傳 params，使用後端預設
    }
  }

  function selectPreset(preset) {
    selectedPreset.value = preset
    selectedMonth.value  = null
  }

  function selectMonth(month) {
    selectedMonth.value  = month
    selectedPreset.value = null
  }

  const historyOptions = computed(() =>
    availableMonths.value.map(m => ({ label: m, value: m }))
  )

  async function loadMonthIndex() {
    monthsLoading.value = true
    try {
      const idx = await store.fetchMetaHistoryIndex()
      availableMonths.value = idx.months || []
    } catch {
      availableMonths.value = []
    } finally {
      monthsLoading.value = false
    }
  }

  // ── data loading ──────────────────────────────────────────────
  async function loadData() {
    loading.value = true
    error.value   = null
    try {
      let data
      if (selectedMonth.value) {
        data = await store.fetchMetaHistory(selectedMonth.value)
      } else {
        const { since, until } = computeDateRange(selectedPreset.value)
        data = await store.fetchRealMetaRaw(since, until)
      }
      generatedAt.value    = data['產生時間'] || ''
      timeRange.value      = data['時間範圍'] || ''
      accountSummary.value = data['帳號總覽'] || []
      // 補齊 campaign_type：舊版 Cloud Function 快取沒有此欄位，從「目標」推算
      campaigns.value = (data['廣告活動明細'] || []).map(c =>
        c.campaign_type ? c : { ...c, campaign_type: classifyCampaign(c['目標'] || '') }
      )
      creatives.value      = data['素材表現'] || []
      rawAgeGender.value   = data['受眾年齡性別'] || []
      rawPlatform.value    = data['平台版位']     || []
      // 若當前篩選在新資料下無結果，自動回到「全部」
      if (campaignTypeFilter.value !== 'all') {
        const hasMatch = campaigns.value.some(c => c.campaign_type === campaignTypeFilter.value)
        if (!hasMatch) campaignTypeFilter.value = 'all'
      }
      // Fetch WoW period (7 days shifted back) — parallel, non-blocking
      if (!selectedMonth.value) {
        const preset = selectedPreset.value
        let effectiveSince, effectiveUntil
        const r = computeDateRange(preset)
        if (r.since && r.until) {
          effectiveSince = r.since
          effectiveUntil = r.until
        } else {
          // '30d' default — compute explicitly for WoW
          const now = new Date()
          const ymd = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
          effectiveSince = ymd(new Date(now - 30 * 86400000))
          effectiveUntil = ymd(new Date(now - 86400000))
        }
        const wSince = shiftDateBack7(effectiveSince)
        const wUntil = shiftDateBack7(effectiveUntil)
        store.fetchRealMetaRaw(wSince, wUntil)
          .then(d => { wowData.value = d })
          .catch(() => { wowData.value = null })
      } else {
        wowData.value = null
      }
    } catch (e) {
      error.value = e.message || '載入失敗'
    } finally {
      loading.value = false
    }
  }

  // ── 帳號總覽加總 ──────────────────────────────────────────────
  const totalSpend = computed(() =>
    accountSummary.value.reduce((sum, acc) => sum + (acc['花費 (NT$)'] || 0), 0)
  )

  // ── 各分類筆數（供按鈕顯示）────────────────────────────────────
  const campaignCounts = computed(() => ({
    all:       campaigns.value.length,
    ecommerce: campaigns.value.filter(c => c.campaign_type === 'ecommerce').length,
    awareness: campaigns.value.filter(c => c.campaign_type === 'awareness').length,
  }))

  // ── 廣告活動明細篩選器選項 ────────────────────────────────────
  const campaignAccountOptions = computed(() => {
    const names = [...new Set(campaigns.value.map(c => c['帳號']).filter(Boolean))]
    return [
      { label: '全部帳號', value: null },
      ...names.map(n => ({ label: shortName(n), value: n })),
    ]
  })

  const campaignObjectiveOptions = computed(() => {
    const objs = [...new Set(campaigns.value.map(c => c['目標']).filter(Boolean))]
    return [
      { label: '全部目標', value: null },
      ...objs.map(o => ({ label: o, value: o })),
    ]
  })

  // ── campaignTypeFilter computeds ──────────────────────────────
  const filteredCampaigns = computed(() => {
    let rows = campaignTypeFilter.value === 'all'
      ? campaigns.value
      : campaigns.value.filter(c => c.campaign_type === campaignTypeFilter.value)
    if (campaignAccountFilter.value)
      rows = rows.filter(c => c['帳號'] === campaignAccountFilter.value)
    if (campaignObjectiveFilter.value)
      rows = rows.filter(c => c['目標'] === campaignObjectiveFilter.value)
    return rows
  })

  const filteredCreatives = computed(() => {
    if (campaignTypeFilter.value === 'all') return creatives.value
    // ad-level 資料無法依 campaign 目標分類，有結果才篩，否則顯示全部
    const typed = creatives.value.filter(c => c.campaign_type === campaignTypeFilter.value)
    return typed.length > 0 ? typed : creatives.value
  })

  // ── account grouping ──────────────────────────────────────────
  function buildGrouped(rows, nameKey) {
    const groups = new Map()
    for (const row of rows) {
      const key = shortName(row['帳號'] || '未知')
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(row)
    }
    const result = []
    let idx = 0
    for (const [key, items] of groups) {
      const totalSpend = items.reduce((s, r) => s + (r['花費 (NT$)'] || 0), 0)
      result.push({
        _isGroupHeader: true,
        _rowKey: `__hdr__${key}`,
        _groupKey: key,
        _groupName: key,
        _count: items.length,
        '花費 (NT$)': totalSpend,
      })
      for (const item of items) {
        result.push({ ...item, _rowKey: `${key}__${idx++}` })
      }
    }
    return result
  }

  const creativesMap = computed(() => {
    const map = new Map()
    for (const c of filteredCreatives.value) {
      const key = c['廣告活動'] || ''
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(c)
    }
    return map
  })

  const wowCampaignMap = computed(() => {
    const map = new Map()
    for (const r of (wowData.value?.['廣告活動明細'] || [])) {
      map.set(r['廣告活動'], r)
    }
    return map
  })

  const wowCreativeMap = computed(() => {
    const map = new Map()
    for (const r of (wowData.value?.['素材表現'] || [])) {
      map.set(r['廣告名稱'], r)
    }
    return map
  })

  const wowAccountMap = computed(() => {
    const map = new Map()
    for (const r of (wowData.value?.['帳號總覽'] || [])) {
      map.set(r['帳號名稱'], r)
    }
    return map
  })

  const groupedCampaigns = computed(() => {
    const rows = buildGrouped(filteredCampaigns.value, '廣告活動')
    const cMap = creativesMap.value
    const wCamp = wowCampaignMap.value
    const wCrea = wowCreativeMap.value
    return rows.map(row => {
      if (row._isGroupHeader) return row
      const creatives = (cMap.get(row['廣告活動']) || []).map(c => ({
        ...c,
        _wow: wCrea.get(c['廣告名稱']) || null,
      }))
      return { ...row, _creatives: creatives, _wow: wCamp.get(row['廣告活動']) || null }
    })
  })

  const activeCampaignColumns = computed(() => {
    if (campaignTypeFilter.value === 'ecommerce') return ecommerceCampaignColumns
    if (campaignTypeFilter.value === 'awareness') return awarenessCampaignColumns
    return campaignColumns
  })

  const activeCreativeColumns = computed(() => {
    if (campaignTypeFilter.value === 'awareness') return awarenessCreativeColumns
    return creativeColumns
  })

  // ── 受眾洞察 computeds ─────────────────────────────────────────
  const accountOptions = computed(() => {
    const names = [...new Set(rawAgeGender.value.map(r => r['帳號']))]
    return [
      { label: '全部帳號', value: null },
      ...names.map(n => ({ label: shortName(n), value: n })),
    ]
  })

  const filteredAgeGender = computed(() =>
    selectedAccount.value
      ? rawAgeGender.value.filter(r => r['帳號'] === selectedAccount.value)
      : rawAgeGender.value
  )

  const filteredPlatform = computed(() =>
    selectedAccount.value
      ? rawPlatform.value.filter(r => r['帳號'] === selectedAccount.value)
      : rawPlatform.value
  )

  // ── 年齡性別圖表資料 ───────────────────────────────────────────
  const ageGenderChartData = computed(() => {
    const metricKey = {
      spend: '花費 (NT$)', impressions: '曝光次數', reach: '觸及人數',
    }[audienceMetric.value]

    const ageOrder = ['13-17', '18-24', '25-34', '35-44', '45-54', '55-64', '65+']
    const ages = [...new Set(filteredAgeGender.value.map(r => r['年齡']))]
      .sort((a, b) => ageOrder.indexOf(a) - ageOrder.indexOf(b))

    const genders = ['male', 'female', 'unknown']
    const genderLabel = { male: '男性', female: '女性', unknown: '未知' }

    const series = genders
      .filter(g => filteredAgeGender.value.some(r => r['性別'] === g))
      .map(g => ({
        name: genderLabel[g],
        data: ages.map(age => {
          const rows = filteredAgeGender.value.filter(r => r['年齡'] === age && r['性別'] === g)
          return rows.reduce((sum, r) => sum + (r[metricKey] || 0), 0)
        }),
      }))

    const options = {
      chart: { type: 'bar', stacked: true, toolbar: { show: false } },
      plotOptions: { bar: { horizontal: true } },
      xaxis: { categories: ages },
      colors: ['#6366f1', '#f43f5e', '#94a3b8'],
      legend: { position: 'top' },
      dataLabels: { enabled: false },
      tooltip: { y: { formatter: v => fmtNT(v) } },
    }

    return { series, options }
  })

  // ── 平台版位圖表資料 ───────────────────────────────────────────
  const platformChartData = computed(() => {
    const metricKey = {
      spend: '花費 (NT$)', impressions: '曝光次數', reach: '觸及人數',
    }[audienceMetric.value]

    const platformMap = {}
    for (const r of filteredPlatform.value) {
      const key = `${r['平台']} / ${r['版位']}`
      platformMap[key] = (platformMap[key] || 0) + (r[metricKey] || 0)
    }

    const sorted     = Object.entries(platformMap).sort((a, b) => b[1] - a[1])
    const categories = sorted.map(([k]) => k)
    const data       = sorted.map(([, v]) => v)

    const seriesName = { spend: '花費', impressions: '曝光次數', reach: '觸及人數' }[audienceMetric.value]
    const series = [{ name: seriesName, data }]

    const options = {
      chart: { type: 'bar', toolbar: { show: false } },
      plotOptions: { bar: { horizontal: true } },
      xaxis: { categories },
      colors: ['#0ea5e9'],
      dataLabels: { enabled: false },
      tooltip: { y: { formatter: v => fmtNT(v) } },
    }

    return { series, options }
  })

  const stopWatch = watch(() => store.refreshKey, loadData)
  const stopSelectionWatch = watch([selectedPreset, selectedMonth], loadData)
  onUnmounted(() => { stopWatch(); stopSelectionWatch() })

  return {
    loading, error, generatedAt, timeRange,
    accountSummary, totalSpend, campaigns, creatives,
    campaignColumns, creativeColumns,
    roasCardBorder, roasTextClass, fmtNT, fmtRoas, shortName,
    loadData,
    // 月份選擇 & 預設區間
    selectedMonth, availableMonths, monthsLoading, loadMonthIndex, historyOptions,
    selectedPreset, selectPreset, selectMonth,
    // 篩選
    campaignTypeFilter, campaignCounts, filteredCampaigns, filteredCreatives,
    campaignAccountFilter, campaignAccountOptions,
    campaignObjectiveFilter, campaignObjectiveOptions,
    groupedCampaigns,
    activeCampaignColumns, activeCreativeColumns,
    // WoW
    wowAccountMap,
    // 受眾洞察
    audienceMetric, selectedAccount, accountOptions,
    rawAgeGender, rawPlatform,
    ageGenderChartData, platformChartData,
  }
}
