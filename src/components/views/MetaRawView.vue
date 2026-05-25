<template>
  <div class="p-6 max-w-7xl mx-auto">
    <h1 class="text-2xl font-bold text-gray-800 mb-6 flex items-center gap-2">
      Meta 廣告數據
      <span class="text-xs font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 border border-amber-300 tracking-wide">BETA</span>
    </h1>

    <n-tabs v-model:value="activeTab" type="line" size="large" class="mb-4">

      <!-- ① 廣告數據 -->
      <n-tab-pane name="raw" tab="📊 廣告數據" display-directive="show">

        <!-- Info bar - always visible so buttons are accessible during load -->
        <div class="flex items-center gap-4 mb-5 text-sm text-gray-500 flex-wrap">
          <!-- 預設區間按鈕 -->
          <div class="flex gap-1.5 flex-wrap items-center">
            <button
              v-for="p in presets"
              :key="p.value"
              @click="selectPreset(p.value)"
              :disabled="loading"
              :class="[
                'px-3 py-1 text-xs rounded-full border transition',
                selectedPreset === p.value && !selectedMonth
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : loading
                  ? 'bg-gray-50 text-gray-400 border-gray-200 cursor-not-allowed'
                  : 'bg-white text-gray-600 border-gray-300 hover:border-indigo-400'
              ]"
            >{{ p.label }}</button>
            <!-- 歷史存檔月份（有存檔才顯示）-->
            <n-tooltip v-if="availableMonths.length" trigger="hover" placement="bottom">
              <template #trigger>
                <n-select
                  :value="selectedMonth"
                  @update:value="selectMonth"
                  :options="historyOptions"
                  size="small"
                  style="width: 130px"
                  placeholder="歷史月份"
                  :loading="monthsLoading"
                  :disabled="loading"
                  clearable
                />
              </template>
              顯示已封存的歷史月份資料；月份資料為當月結束後自動封存的快照
            </n-tooltip>
          </div>
          <template v-if="timeRange">
            <span>時間範圍：<strong class="text-gray-700">{{ timeRange }}</strong></span>
            <n-tooltip trigger="hover" placement="bottom">
              <template #trigger>
                <span class="cursor-help" style="border-bottom: 1px dashed #9ca3af">產生時間：{{ generatedAt }}</span>
              </template>
              Meta API 同步資料的時間，並非即時數據；前端另有 5 分鐘快取
            </n-tooltip>
          </template>
          <div v-if="loading" class="flex items-center gap-1.5 text-xs text-indigo-500 ml-auto">
            <svg class="animate-spin w-3.5 h-3.5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
            </svg>
            <span>載入中，請稍候...</span>
          </div>
          <button
            v-else
            class="ml-auto px-3 py-1.5 text-xs bg-blue-50 text-blue-600 border border-blue-200 rounded-md hover:bg-blue-100 transition"
            @click="loadData"
          >
            重新整理
          </button>
        </div>

        <!-- Initial loading (no data yet) -->
        <div v-if="loading && !accountSummary.length && !campaigns.length" class="flex flex-col items-center justify-center py-20 text-gray-400 gap-2">
          <div class="flex items-center gap-3">
            <svg class="animate-spin w-6 h-6" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
            </svg>
            <span>載入 Meta 廣告資料中...</span>
          </div>
          <p class="text-xs text-gray-400">首次載入特定日期範圍需 30–90 秒，請稍候</p>
        </div>

        <!-- Error -->
        <div v-else-if="error" class="bg-red-50 border border-red-200 rounded-lg p-5 text-red-600">
          <p class="font-semibold mb-1">載入失敗</p>
          <p class="text-sm">{{ error }}</p>
          <button class="mt-3 text-sm underline" @click="loadData">重試</button>
        </div>

        <!-- Empty state (資料尚未同步) -->
        <div
          v-else-if="!loading && !accountSummary.length && !campaigns.length"
          class="flex flex-col items-center gap-3 py-16 text-gray-400"
        >
          <span class="text-4xl">📭</span>
          <p class="text-sm font-medium">尚無廣告分析數據</p>
          <p class="text-xs text-gray-400">點擊重新整理以從 Meta API 載入最新數據</p>
        </div>

        <!-- Content — visible even while refreshing; dims during reload -->
        <template v-else>
          <div :class="{ 'opacity-40 pointer-events-none': loading }">

            <!-- 分類篩選 -->
            <div class="flex gap-2 mb-5">
              <n-tooltip
                v-for="opt in campaignFilterOptions"
                :key="opt.value"
                trigger="hover"
                placement="bottom"
                :disabled="!opt.tip"
              >
                <template #trigger>
                  <button
                    @click="campaignTypeFilter = opt.value"
                    :class="[
                      'px-3 py-1.5 text-xs rounded-full border transition',
                      campaignTypeFilter === opt.value
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-gray-600 border-gray-300 hover:border-indigo-400'
                    ]"
                  >{{ opt.label }} <span :class="campaignTypeFilter === opt.value ? 'opacity-80' : 'opacity-50'">({{ campaignCounts[opt.value] ?? 0 }})</span></button>
                </template>
                {{ opt.tip }}
              </n-tooltip>
            </div>

            <!-- 帳號總覽 -->
            <section class="mb-7">
              <div class="flex items-center gap-2 mb-3">
                <span class="w-1 h-5 bg-indigo-500 rounded-full inline-block"></span>
                <h2 class="text-sm font-semibold text-indigo-500 uppercase tracking-widest">帳號總覽</h2>
                <span class="ml-auto text-sm text-gray-500">
                  總花費 <strong class="font-mono text-indigo-700 text-base">NT${{ fmtNT(totalSpend) }}</strong>
                </span>
              </div>
              <div class="grid grid-cols-2 md:grid-cols-3 gap-3">
                <div
                  v-for="acc in accountSummary"
                  :key="acc['帳號 ID']"
                  class="rounded-xl p-3"
                  :class="roasCardBorder(acc['ROAS'])"
                >
                  <div class="text-xs text-gray-500 mb-2 truncate font-medium">
                    {{ shortName(acc['帳號名稱']) }}
                  </div>
                  <div class="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                    <div>
                      <div class="text-gray-400">花費</div>
                      <div class="flex items-center gap-1 font-mono font-semibold text-gray-800 text-sm">
                        NT${{ fmtNT(acc['花費 (NT$)']) }}
                        <template v-if="wowAccountMap.get(acc['帳號名稱'])">
                          <span :class="['text-[10px] font-semibold', wowClass(wowPct(acc['花費 (NT$)'], wowAccountMap.get(acc['帳號名稱'])?.['花費 (NT$)']), true)]">
                            {{ wowPct(acc['花費 (NT$)'], wowAccountMap.get(acc['帳號名稱'])?.['花費 (NT$)']) > 0 ? '▲' : '▼' }}{{ Math.abs(wowPct(acc['花費 (NT$)'], wowAccountMap.get(acc['帳號名稱'])?.['花費 (NT$)'])).toFixed(1) }}%
                          </span>
                        </template>
                      </div>
                    </div>
                    <div>
                      <n-tooltip trigger="hover" placement="top">
                        <template #trigger>
                          <div class="text-gray-400 cursor-help" style="border-bottom: 1px dashed #9ca3af; display: inline-block">ROAS</div>
                        </template>
                        <div>廣告投資報酬率 = 購買金額 ÷ 花費</div>
                        <div class="mt-1 text-xs opacity-75">綠 ≥2 良好 ／ 黃 1–2 保本 ／ 紅 &lt;1 虧損</div>
                      </n-tooltip>
                      <div class="flex items-center gap-1 font-semibold text-sm" :class="roasTextClass(acc['ROAS'])">
                        {{ fmtRoas(acc['ROAS']) }}
                        <template v-if="wowAccountMap.get(acc['帳號名稱'])">
                          <span :class="['text-[10px] font-semibold', wowClass(wowPct(acc['ROAS'], wowAccountMap.get(acc['帳號名稱'])?.['ROAS']))]">
                            {{ wowPct(acc['ROAS'], wowAccountMap.get(acc['帳號名稱'])?.['ROAS']) > 0 ? '▲' : '▼' }}{{ Math.abs(wowPct(acc['ROAS'], wowAccountMap.get(acc['帳號名稱'])?.['ROAS'])).toFixed(1) }}%
                          </span>
                        </template>
                      </div>
                    </div>
                    <div>
                      <div class="text-gray-400">CTR</div>
                      <div class="flex items-center gap-1 font-mono text-gray-700">
                        {{ (acc['CTR (%)'] || 0).toFixed(2) }}%
                        <template v-if="wowAccountMap.get(acc['帳號名稱'])">
                          <span :class="['text-[10px] font-semibold', wowClass(wowPct(acc['CTR (%)'], wowAccountMap.get(acc['帳號名稱'])?.['CTR (%)']))]">
                            {{ wowPct(acc['CTR (%)'], wowAccountMap.get(acc['帳號名稱'])?.['CTR (%)']) > 0 ? '▲' : '▼' }}{{ Math.abs(wowPct(acc['CTR (%)'], wowAccountMap.get(acc['帳號名稱'])?.['CTR (%)'])).toFixed(1) }}%
                          </span>
                        </template>
                      </div>
                    </div>
                    <div>
                      <div class="text-gray-400">購買金額</div>
                      <div class="font-mono text-gray-700">NT${{ fmtNT(acc['購買金額 (NT$)']) }}</div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <!-- 廣告活動明細 -->
            <section class="mb-7">
              <div class="flex items-center gap-2 mb-3">
                <span class="w-1 h-5 bg-blue-400 rounded-full inline-block"></span>
                <h2 class="text-sm font-semibold text-blue-500 uppercase tracking-widest">廣告活動明細</h2>
                <span class="ml-auto text-xs text-gray-400">共 {{ filteredCampaigns.length }} 筆</span>
              </div>
              <div class="flex gap-3 mb-3 flex-wrap">
                <n-select v-model:value="campaignAccountFilter" :options="campaignAccountOptions" size="small" style="width:180px" placeholder="廣告帳號" />
                <n-select v-model:value="campaignObjectiveFilter" :options="campaignObjectiveOptions" size="small" style="width:210px" placeholder="廣告目標" />
              </div>
              <n-data-table
                :columns="activeCampaignColumns"
                :data="groupedCampaigns"
                :pagination="false"
                :bordered="false"
                :row-key="row => row._rowKey"
                :row-props="row => row._isGroupHeader
                  ? { style: 'background:#eef2ff !important; border-top:1.5px solid #c7d2fe; cursor:default;' }
                  : {}"
                striped
                size="small"
                style="background: white; border-radius: 8px; box-shadow: 0 1px 4px rgba(0,0,0,0.08);"
              />
            </section>

          </div>
        </template>
      </n-tab-pane>

      <!-- ② AI 分析（僅 ryan.chao@fir-corp.com 可見）-->
      <n-tab-pane v-if="canViewAiAnalysis" name="analysis" tab="🤖 AI 分析" display-directive="show">
        <AdsAiAnalysis />
      </n-tab-pane>

      <!-- ③ 受眾洞察 -->
      <n-tab-pane name="audience" tab="👥 受眾洞察" display-directive="show">
        <!-- Loading (initial, no data yet) -->
        <div v-if="loading && !rawAgeGender?.length && !rawPlatform?.length" class="flex items-center justify-center py-20 text-gray-400 gap-3">
          <svg class="animate-spin w-6 h-6" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
          </svg>
          <span>載入中...</span>
        </div>
        <div
          v-else-if="!loading && !rawAgeGender?.length && !rawPlatform?.length"
          class="flex flex-col items-center gap-3 py-16 text-gray-400"
        >
          <span class="text-4xl">📭</span>
          <p class="text-sm">尚無受眾洞察資料</p>
        </div>
        <template v-else>
          <div :class="{ 'opacity-40 pointer-events-none': loading }">
          <!-- 控制列 -->
          <div class="flex items-center gap-4 mb-6 flex-wrap">
            <span class="text-sm text-gray-500">帳號篩選</span>
            <n-select
              v-model:value="selectedAccount"
              :options="accountOptions"
              size="small"
              style="width: 200px"
              placeholder="全部帳號"
            />
            <span class="text-sm text-gray-500 ml-4">指標</span>
            <div class="flex gap-2">
              <n-tooltip
                v-for="m in audienceMetricOptions"
                :key="m.value"
                trigger="hover"
                placement="bottom"
              >
                <template #trigger>
                  <button
                    @click="audienceMetric = m.value"
                    :class="[
                      'px-3 py-1 text-xs rounded-full border transition',
                      audienceMetric === m.value ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-300 hover:border-blue-400'
                    ]"
                  >{{ m.label }}</button>
                </template>
                {{ m.tip }}
              </n-tooltip>
            </div>
          </div>

          <!-- 年齡性別 -->
          <section class="mb-8">
            <div class="flex items-center gap-2 mb-3">
              <span class="w-1 h-5 bg-violet-500 rounded-full"></span>
              <h2 class="text-sm font-semibold text-violet-600 uppercase tracking-widest">年齡 × 性別</h2>
            </div>
            <AudienceAgeGenderChart
              :series="ageGenderChartData.series"
              :chart-options="ageGenderChartData.options"
            />
          </section>

          <!-- 平台版位 -->
          <section>
            <div class="flex items-center gap-2 mb-3">
              <span class="w-1 h-5 bg-sky-500 rounded-full"></span>
              <h2 class="text-sm font-semibold text-sky-600 uppercase tracking-widest">平台 × 版位</h2>
            </div>
            <PlatformBreakdownChart
              :series="platformChartData.series"
              :chart-options="platformChartData.options"
            />
          </section>
          </div>
        </template>
      </n-tab-pane>

    </n-tabs>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { NTabs, NTabPane, NDataTable, NSelect, NTooltip } from 'naive-ui'
import { useMetaRawLogic } from '@/composables/useMetaRawLogic'
import { useAuthStore } from '@/stores/auth'
import AdsAiAnalysis from '@/components/views/MarketingView/components/AdsAiAnalysis.vue'
import AudienceAgeGenderChart from './MetaRawView/AudienceAgeGenderChart.vue'
import PlatformBreakdownChart from './MetaRawView/PlatformBreakdownChart.vue'

const activeTab = ref('raw')
const authStore = useAuthStore()
const canViewAiAnalysis = computed(() =>
  authStore.user?.email === 'ryan.chao@fir-corp.com'
)

const presets = [
  { label: '昨天',     value: 'yesterday' },
  { label: '最近7天',  value: '7d'        },
  { label: '最近14天', value: '14d'       },
  { label: '最近30天', value: '30d'       },
  { label: '本月',     value: 'thismonth' },
  { label: '上個月',   value: 'lastmonth' },
]

const campaignFilterOptions = [
  { label: '全部',     value: 'all',       tip: null },
  { label: '⚡ 電商類', value: 'ecommerce', tip: '包含 Meta 目標：OUTCOME_SALES / CONVERSIONS / PRODUCT_CATALOG_SALES' },
  { label: '📢 曝光類', value: 'awareness', tip: '包含 Meta 目標：REACH / BRAND_AWARENESS / VIDEO_VIEWS / TRAFFIC 等' },
]

const audienceMetricOptions = [
  { label: '花費',   value: 'spend',       tip: '該時段在此受眾群體上的廣告花費總額' },
  { label: '曝光次數', value: 'impressions', tip: '廣告被展示的總次數（同一人多次計入）' },
  { label: '觸及人數', value: 'reach',       tip: '實際看過廣告的不重複用戶數' },
]

const {
  loading, error, generatedAt, timeRange,
  accountSummary, totalSpend, campaigns,
  roasCardBorder, roasTextClass, fmtNT, fmtRoas, shortName,
  loadData,
  selectedMonth, availableMonths, monthsLoading, loadMonthIndex, historyOptions,
  selectedPreset, selectPreset, selectMonth,
  campaignTypeFilter, campaignCounts,
  filteredCampaigns,
  campaignAccountFilter, campaignAccountOptions,
  campaignObjectiveFilter, campaignObjectiveOptions,
  groupedCampaigns,
  activeCampaignColumns,
  audienceMetric,
  selectedAccount,
  accountOptions,
  ageGenderChartData,
  platformChartData,
  rawAgeGender,
  rawPlatform,
  wowAccountMap,
} = useMetaRawLogic()

function wowPct(current, prev) {
  if (!prev || prev === 0 || current == null) return null
  return ((current - prev) / Math.abs(prev) * 100)
}
function wowClass(pct, isInverted = false) {
  if (pct == null) return ''
  const isGood = isInverted ? pct < 0 : pct > 0
  return isGood ? 'text-green-600' : 'text-red-500'
}

onMounted(async () => {
  await loadMonthIndex()
  await loadData()
})
</script>
