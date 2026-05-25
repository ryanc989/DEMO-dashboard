import { ref, computed, watch, onUnmounted, h } from 'vue'
import { useDataSourcesStore } from '@/stores/dataSources'

const FORCE_COOLDOWN_MS  = 10 * 60 * 1000  // 10 分鐘
const FORCE_STORAGE_KEY  = 'googleAds_lastForceAt'

export function useGoogleAdsLogic() {
  const store = useDataSourcesStore()

  const loading        = ref(true)
  const error          = ref(null)
  const generatedAt    = ref('')
  const accountOverview = ref([])
  const campaignDaily  = ref([])
  const adGroupDaily   = ref([])
  const updateInfo     = ref([])

  // ── 篩選 ─────────────────────────────────────────────────────────────────────
  const selectedAccount = ref(null)    // null = 全帳號
  const selectedPreset  = ref('30d')   // 'yesterday'|'7d'|'14d'|'30d'|'thismonth'|'lastmonth'|null
  const customDateRange = ref(null)    // [timestampStart, timestampEnd] or null

  // 使用本地時間轉 yyyy-mm-dd，避免 UTC 偏移問題
  function tsToYmd(ts) {
    const d = new Date(ts)
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
  }

  function computeDateRange(preset) {
    const now = new Date()
    const ymd = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
    switch (preset) {
      case 'yesterday': return { since: ymd(yesterday), until: ymd(yesterday) }
      case '7d':  return { since: ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7)),  until: ymd(yesterday) }
      case '14d': return { since: ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 14)), until: ymd(yesterday) }
      case 'thismonth': {
        const first = new Date(now.getFullYear(), now.getMonth(), 1)
        return { since: ymd(first), until: ymd(yesterday) }
      }
      case 'lastmonth': {
        const first = new Date(now.getFullYear(), now.getMonth() - 1, 1)
        const last  = new Date(now.getFullYear(), now.getMonth(), 0)
        return { since: ymd(first), until: ymd(last) }
      }
      default: return { since: ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30)), until: ymd(yesterday) }
    }
  }

  const activeDateRange = computed(() => {
    if (customDateRange.value) {
      return { since: tsToYmd(customDateRange.value[0]), until: tsToYmd(customDateRange.value[1]) }
    }
    return computeDateRange(selectedPreset.value)
  })

  function selectPreset(preset) {
    selectedPreset.value = preset
    customDateRange.value = null
  }

  function selectCustomRange(range) {
    customDateRange.value = range
    selectedPreset.value = null
  }

  // ── helpers ──────────────────────────────────────────────────────────────────
  function fmtNT(n) {
    return Math.round(n || 0).toLocaleString('zh-TW')
  }

  function fmtRoas(r) {
    const v = parseFloat(r || 0)
    return v > 0 ? v.toFixed(2) : '—'
  }

  function roasTextClass(r) {
    const v = parseFloat(r || 0)
    if (v >= 3) return 'text-green-600 font-semibold'
    if (v >= 1) return 'text-yellow-600 font-semibold'
    if (v > 0)  return 'text-red-600 font-semibold'
    return 'text-gray-400'
  }

  function roasCardBorder(r) {
    const v = parseFloat(r || 0)
    if (v >= 3) return 'border-l-4 border-l-green-500 bg-green-50'
    if (v >= 1) return 'border-l-4 border-l-yellow-500 bg-yellow-50'
    if (v > 0)  return 'border-l-4 border-l-red-500 bg-red-50'
    return 'border-l-4 border-l-gray-300 bg-gray-50'
  }

  // ── 過濾後的廣告活動每日數據 ─────────────────────────────────────────────────
  const filteredCampaignDaily = computed(() => {
    const { since, until } = activeDateRange.value
    return campaignDaily.value.filter(r => {
      if (r.日期 < since || r.日期 > until) return false
      if (selectedAccount.value && r.帳號名稱 !== selectedAccount.value) return false
      return true
    })
  })

  const filteredAdGroupDaily = computed(() => {
    const { since, until } = activeDateRange.value
    return adGroupDaily.value.filter(r => {
      if (r.日期 < since || r.日期 > until) return false
      if (selectedAccount.value && r.帳號名稱 !== selectedAccount.value) return false
      return true
    })
  })

  // ── 廣告活動聚合（依廣告活動名稱） ─────────────────────────────────────────
  const aggregatedCampaigns = computed(() => {
    const map = {}
    for (const r of filteredCampaignDaily.value) {
      const key = `${r.帳號名稱}||${r.廣告活動名稱}`
      if (!map[key]) {
        map[key] = {
          帳號名稱: r.帳號名稱, 廣告活動名稱: r.廣告活動名稱,
          目標: r.目標, 狀態: r.狀態,
          花費: 0, 曝光: 0, 點擊: 0, 轉換次數: 0, 轉換金額: 0,
        }
      }
      const e = map[key]
      e.花費     += r.花費
      e.曝光     += r.曝光
      e.點擊     += r.點擊
      e.轉換次數 += r.轉換次數
      e.轉換金額 += r.轉換金額
    }
    return Object.values(map).map(e => ({
      ...e,
      CTR:  e.曝光     > 0 ? parseFloat((e.點擊     / e.曝光 * 100).toFixed(2)) : 0,
      CPC:  e.點擊     > 0 ? parseFloat((e.花費     / e.點擊).toFixed(2))        : 0,
      ROAS: e.花費     > 0 ? parseFloat((e.轉換金額 / e.花費).toFixed(2))        : 0,
      CPA:  e.轉換次數 > 0 ? parseFloat((e.花費     / e.轉換次數).toFixed(2))    : 0,
    })).sort((a, b) => b.花費 - a.花費)
  })

  // ── 廣告組合聚合 ─────────────────────────────────────────────────────────────
  const aggregatedAdGroups = computed(() => {
    const map = {}
    for (const r of filteredAdGroupDaily.value) {
      const key = `${r.帳號名稱}||${r.廣告活動名稱}||${r.廣告組合名稱}`
      if (!map[key]) {
        map[key] = {
          帳號名稱: r.帳號名稱, 廣告活動名稱: r.廣告活動名稱, 廣告組合名稱: r.廣告組合名稱,
          花費: 0, 曝光: 0, 點擊: 0, 轉換次數: 0, 轉換金額: 0,
        }
      }
      const e = map[key]
      e.花費     += r.花費
      e.曝光     += r.曝光
      e.點擊     += r.點擊
      e.轉換次數 += r.轉換次數
      e.轉換金額 += r.轉換金額
    }
    return Object.values(map).map(e => ({
      ...e,
      CTR:  e.曝光     > 0 ? parseFloat((e.點擊     / e.曝光 * 100).toFixed(2)) : 0,
      CPC:  e.點擊     > 0 ? parseFloat((e.花費     / e.點擊).toFixed(2))        : 0,
      ROAS: e.花費     > 0 ? parseFloat((e.轉換金額 / e.花費).toFixed(2))        : 0,
      CPA:  e.轉換次數 > 0 ? parseFloat((e.花費     / e.轉換次數).toFixed(2))    : 0,
    })).sort((a, b) => b.花費 - a.花費)
  })

  // ── 趨勢圖表：每日花費 + ROAS ────────────────────────────────────────────────
  const trendChartData = computed(() => {
    const map = {}
    for (const r of filteredCampaignDaily.value) {
      if (!map[r.日期]) map[r.日期] = { 花費: 0, 轉換金額: 0 }
      map[r.日期].花費     += r.花費
      map[r.日期].轉換金額 += r.轉換金額
    }
    const dates = Object.keys(map).sort()
    const spend  = dates.map(d => Math.round(map[d].花費))
    const roas   = dates.map(d => map[d].花費 > 0
      ? parseFloat((map[d].轉換金額 / map[d].花費).toFixed(2)) : 0)

    return {
      series: [
        { name: '花費 (NT$)', type: 'column', data: spend },
        { name: 'ROAS',       type: 'line',   data: roas  },
      ],
      options: {
        chart: { toolbar: { show: false }, animations: { enabled: false } },
        stroke: { width: [0, 3], curve: 'smooth' },
        colors: ['#6366f1', '#f59e0b'],
        xaxis: { categories: dates, tickAmount: 10, labels: { rotate: -30, style: { fontSize: '10px' } } },
        yaxis: [
          { title: { text: '花費 (NT$)' }, labels: { formatter: v => `$${Math.round(v / 1000)}K` } },
          { opposite: true, title: { text: 'ROAS' }, labels: { formatter: v => v.toFixed(1) }, min: 0 },
        ],
        legend: { position: 'top' },
        dataLabels: { enabled: false },
        tooltip: {
          y: [
            { formatter: v => `NT$${Math.round(v).toLocaleString('zh-TW')}` },
            { formatter: v => v.toFixed(2) },
          ],
        },
      },
    }
  })

  // ── 帳號篩選選項 ─────────────────────────────────────────────────────────────
  const accountOptions = computed(() => {
    const names = [...new Set(campaignDaily.value.map(r => r.帳號名稱).filter(Boolean))]
    return [
      { label: '全部帳號', value: null },
      ...names.map(n => ({ label: n, value: n })),
    ]
  })

  // ── 當前日期範圍標籤 ─────────────────────────────────────────────────────────
  const dateRangeLabel = computed(() => {
    const { since, until } = activeDateRange.value
    return `${since} ~ ${until}`
  })

  // ── table columns ─────────────────────────────────────────────────────────────
  const campaignColumns = [
    { title: '帳號',     key: '帳號名稱',     width: 100, ellipsis: true },
    { title: '廣告活動', key: '廣告活動名稱', ellipsis: true, minWidth: 160 },
    { title: '目標',     key: '目標',         width: 90,  ellipsis: true },
    { title: '花費',     key: '花費',         width: 110,
      render: row => `NT$${fmtNT(row.花費)}`,
      sorter: (a, b) => a.花費 - b.花費 },
    { title: '曝光',     key: '曝光',         width: 90,
      render: row => row.曝光.toLocaleString('zh-TW'),
      sorter: (a, b) => a.曝光 - b.曝光 },
    { title: '點擊',     key: '點擊',         width: 80,
      render: row => row.點擊.toLocaleString('zh-TW') },
    { title: 'CTR (%)',  key: 'CTR',          width: 80,
      render: row => `${row.CTR.toFixed(2)}%` },
    { title: 'CPC',      key: 'CPC',          width: 90,
      render: row => row.CPC > 0 ? `NT$${row.CPC.toFixed(0)}` : '—' },
    { title: '轉換次數', key: '轉換次數',     width: 90,
      render: row => row.轉換次數.toFixed(1) },
    { title: '轉換金額', key: '轉換金額',     width: 110,
      render: row => row.轉換金額 > 0 ? `NT$${fmtNT(row.轉換金額)}` : '—',
      sorter: (a, b) => a.轉換金額 - b.轉換金額 },
    { title: 'ROAS',     key: 'ROAS',         width: 80,
      render: row => h('span', {
        style: { color: row.ROAS >= 3 ? '#16a34a' : row.ROAS >= 1 ? '#ca8a04' : '#dc2626', fontWeight: '600' },
      }, fmtRoas(row.ROAS)),
      sorter: (a, b) => a.ROAS - b.ROAS },
    { title: 'CPA',      key: 'CPA',          width: 100,
      render: row => row.CPA > 0 ? `NT$${fmtNT(row.CPA)}` : '—' },
  ]

  const adGroupColumns = [
    { title: '帳號',     key: '帳號名稱',     width: 100, ellipsis: true },
    { title: '廣告活動', key: '廣告活動名稱', ellipsis: true, minWidth: 120 },
    { title: '廣告組合', key: '廣告組合名稱', ellipsis: true, minWidth: 120 },
    { title: '花費',     key: '花費',         width: 110,
      render: row => `NT$${fmtNT(row.花費)}`,
      sorter: (a, b) => a.花費 - b.花費 },
    { title: '曝光',     key: '曝光',         width: 90,
      render: row => row.曝光.toLocaleString('zh-TW') },
    { title: '點擊',     key: '點擊',         width: 80,
      render: row => row.點擊.toLocaleString('zh-TW') },
    { title: 'CTR (%)',  key: 'CTR',          width: 80,
      render: row => `${row.CTR.toFixed(2)}%` },
    { title: 'CPC',      key: 'CPC',          width: 90,
      render: row => row.CPC > 0 ? `NT$${row.CPC.toFixed(0)}` : '—' },
    { title: '轉換次數', key: '轉換次數',     width: 90,
      render: row => row.轉換次數.toFixed(1) },
    { title: '轉換金額', key: '轉換金額',     width: 110,
      render: row => row.轉換金額 > 0 ? `NT$${fmtNT(row.轉換金額)}` : '—' },
    { title: 'ROAS',     key: 'ROAS',         width: 80,
      render: row => h('span', {
        style: { color: row.ROAS >= 3 ? '#16a34a' : row.ROAS >= 1 ? '#ca8a04' : '#dc2626', fontWeight: '600' },
      }, fmtRoas(row.ROAS)),
      sorter: (a, b) => a.ROAS - b.ROAS },
    { title: 'CPA',      key: 'CPA',          width: 100,
      render: row => row.CPA > 0 ? `NT$${fmtNT(row.CPA)}` : '—' },
  ]

  // ── 強制刷新冷卻 ─────────────────────────────────────────────────────────────
  const lastForceAt       = ref(parseInt(localStorage.getItem(FORCE_STORAGE_KEY) || '0'))
  const cooldownRemainSec = ref(0)

  function updateCooldown() {
    const remain = Math.max(0, Math.ceil((FORCE_COOLDOWN_MS - (Date.now() - lastForceAt.value)) / 1000))
    cooldownRemainSec.value = remain
  }
  updateCooldown()
  const cooldownTimer = setInterval(updateCooldown, 1000)

  const canForceRefresh = computed(() => cooldownRemainSec.value === 0 && !loading.value)
  const cooldownLabel   = computed(() => {
    const s = cooldownRemainSec.value
    if (s <= 0) return null
    return s >= 60
      ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} 後可重新整理`
      : `${s} 秒後可重新整理`
  })

  // ── data loading ──────────────────────────────────────────────────────────────
  async function applyData(data) {
    generatedAt.value     = data['產生時間']    || ''
    accountOverview.value = data['帳號總覽']    || []
    campaignDaily.value   = data['廣告活動每日'] || []
    adGroupDaily.value    = data['廣告組合每日'] || []
    updateInfo.value      = data['更新資訊']    || []
  }

  async function loadData() {
    loading.value = true
    error.value   = null
    try {
      applyData(await store.fetchGoogleAds())
    } catch (e) {
      error.value = e.message || '載入失敗'
    } finally {
      loading.value = false
    }
  }

  async function forceRefresh() {
    if (!canForceRefresh.value) return
    lastForceAt.value = Date.now()
    localStorage.setItem(FORCE_STORAGE_KEY, String(lastForceAt.value))
    updateCooldown()
    loading.value = true
    error.value   = null
    try {
      applyData(await store.fetchGoogleAdsForce())
    } catch (e) {
      error.value = e.message || '載入失敗'
    } finally {
      loading.value = false
    }
  }

  const stopWatch = watch(() => store.refreshKey, loadData)
  onUnmounted(() => { stopWatch(); clearInterval(cooldownTimer) })

  return {
    loading, error, generatedAt,
    accountOverview, updateInfo,
    aggregatedCampaigns, aggregatedAdGroups,
    trendChartData,
    campaignColumns, adGroupColumns,
    selectedAccount, accountOptions,
    selectedPreset, customDateRange, dateRangeLabel,
    selectPreset, selectCustomRange,
    roasCardBorder, roasTextClass, fmtNT, fmtRoas,
    loadData, forceRefresh, canForceRefresh, cooldownLabel,
    campaignDailyRaw: campaignDaily,
    activeDateRange,
    filteredCampaignDaily,
  }
}
