<template>
  <div>

    <!-- 載入中 -->
    <div v-if="isLoading" class="flex flex-col items-center gap-3 py-12 text-gray-400">
      <div class="w-6 h-6 border-2 border-gray-200 border-t-blue-500 rounded-full animate-spin" />
      <span class="text-sm">連接廣告分析資料中...</span>
    </div>

    <!-- 錯誤 -->
    <div v-else-if="error" class="bg-red-50 rounded-xl px-4 py-8 text-center">
      <span class="text-3xl block mb-2">⚠️</span>
      <p class="text-sm text-red-600">{{ error }}</p>
    </div>

    <!-- 尚無任何資料 -->
    <div v-else-if="!hasAnalysis && !accounts.length" class="flex flex-col items-center gap-2 py-12 text-gray-400">
      <span class="text-3xl">📭</span>
      <p class="text-sm font-medium">尚未有分析資料</p>
      <p class="text-xs text-gray-400">請在 Cowork 執行「請分析廣告」以產生報告</p>
    </div>

    <!-- 主要內容 -->
    <template v-else>

      <!-- Section header -->
      <div class="flex items-center justify-between mb-5 flex-wrap gap-2">
        <div class="flex items-center gap-2">
          <span class="w-1 h-5 bg-indigo-500 rounded-full inline-block"></span>
          <h2 class="text-sm font-semibold text-indigo-500 uppercase tracking-widest">廣告 AI 分析報告</h2>
        </div>
        <div class="flex items-center gap-2">
          <span v-if="timeRange" class="bg-blue-100 text-blue-700 text-xs font-semibold px-3 py-0.5 rounded-full">
            {{ timeRange }}
          </span>
          <span v-if="generatedAt" class="text-xs text-gray-400">更新：{{ generatedAt }}</span>
        </div>
      </div>

      <!-- 帳號 ROAS 總覽 (KPI cards) -->
      <section v-if="accounts.length" class="mb-4">
        <div class="flex items-center gap-2 mb-3">
          <span class="w-1 h-5 bg-gray-300 rounded-full inline-block"></span>
          <h3 class="text-sm font-semibold text-gray-400 uppercase tracking-widest">帳號 ROAS 總覽</h3>
        </div>
        <div class="accounts-grid">
          <div
            v-for="acc in accounts"
            :key="acc.name"
            class="rounded-xl p-3 text-center border-l-4"
            :class="roasCardClass(acc.roas)"
          >
            <div class="text-xs text-gray-500 mb-1 truncate">{{ shortName(acc.name) }}</div>
            <div class="text-2xl font-bold text-gray-800">{{ formatRoas(acc.roas) }}</div>
            <div class="text-xs text-gray-400 mb-0.5">ROAS</div>
            <div class="text-xs text-gray-500">NT$ {{ formatNum(acc.spend) }}</div>
          </div>
        </div>
      </section>

      <!-- 帳號數據視覺化 -->
      <section v-if="accounts.length" class="mb-5">
        <div class="flex items-center gap-2 mb-3">
          <span class="w-1 h-5 bg-indigo-300 rounded-full inline-block"></span>
          <h3 class="text-sm font-semibold text-gray-400 uppercase tracking-widest">數據視覺化</h3>
        </div>
        <AdsAccountCharts :accounts="accounts" />
      </section>

      <!-- 健康警報 -->
      <section v-if="activeAlerts.length || pausedAlerts.length" class="mb-5">
        <div class="flex items-center gap-2 mb-3">
          <span class="w-1 h-5 bg-yellow-400 rounded-full inline-block"></span>
          <h3 class="text-sm font-semibold text-yellow-600 uppercase tracking-widest">健康警報</h3>
        </div>

        <div class="flex flex-col gap-1.5">
          <div
            v-for="alert in activeAlerts"
            :key="alert.campaign"
            class="flex items-start gap-2.5 px-3 py-2.5 rounded-lg border-l-4"
            :class="alertRowClass(alert.status)"
          >
            <span class="text-base flex-shrink-0 mt-0.5">{{ alert.status }}</span>
            <div class="flex-1 min-w-0">
              <div class="text-xs font-semibold text-gray-800">{{ alert.campaign }}</div>
              <div class="text-xs text-gray-500 my-0.5">{{ shortName(alert.account) }}</div>
              <div class="text-xs text-gray-600">{{ alert.issue }}</div>
            </div>
            <span class="text-xs text-gray-500 whitespace-nowrap flex-shrink-0 mt-0.5">
              NT$ {{ formatNum(alert.spend) }}
            </span>
          </div>
        </div>

        <details v-if="pausedAlerts.length" class="mt-2">
          <summary class="text-xs text-gray-400 cursor-pointer py-1.5 list-none select-none hover:text-gray-600">
            ⏸ 已暫停活動（{{ pausedAlerts.length }} 個）不計入問題
          </summary>
          <div class="flex flex-col gap-1 mt-1.5">
            <div
              v-for="alert in pausedAlerts"
              :key="alert.campaign"
              class="flex items-start gap-2.5 px-3 py-2 rounded-lg bg-gray-50 border-l-4 border-gray-300 opacity-60"
            >
              <span class="text-base flex-shrink-0">⏸</span>
              <div>
                <div class="text-xs font-semibold text-gray-700">{{ alert.campaign }}</div>
                <div class="text-xs text-gray-400">已暫停 / 已結束</div>
              </div>
            </div>
          </div>
        </details>
      </section>

      <!-- AI 分析文字 -->
      <section v-if="hasAnalysis" class="bg-gradient-to-br from-indigo-50 to-purple-50 border border-indigo-200 rounded-xl p-5">
        <div class="text-xs font-bold text-indigo-500 tracking-widest mb-3">🤖 CLAUDE AI 診斷報告</div>
        <div class="text-sm leading-relaxed text-gray-800 whitespace-pre-wrap">{{ analysisText }}</div>
      </section>

      <div v-else class="flex flex-col items-center gap-2 py-8 bg-gray-50 rounded-xl text-gray-400 mt-4">
        <span class="text-2xl">🤖</span>
        <p class="text-xs">資料已同步，AI 分析尚未產生。</p>
        <p class="text-xs">在 Cowork 對話中輸入「請分析廣告」即可。</p>
      </div>

    </template>
  </div>
</template>

<script setup>
import { useAdsAnalysis } from '@/composables/useAdsAnalysis'
import AdsAccountCharts from './AdsAccountCharts.vue'

const {
  analysisText, generatedAt, timeRange,
  accounts, activeAlerts, pausedAlerts,
  hasAnalysis, isLoading, error,
} = useAdsAnalysis()

function shortName(name = '') {
  return (name.split('/').pop() || name).trim().substring(0, 14)
}
function formatNum(n) {
  return Math.round(n || 0).toLocaleString('zh-TW')
}
function formatRoas(r) {
  return parseFloat(r || 0).toFixed(2)
}
function roasCardClass(roas) {
  const r = parseFloat(roas || 0)
  if (r >= 3) return 'bg-green-50 border-green-500'
  if (r >= 1) return 'bg-yellow-50 border-yellow-500'
  return 'bg-red-50 border-red-500'
}
function alertRowClass(status) {
  if (status === '🔴') return 'bg-red-50 border-red-400'
  if (status === '🟡') return 'bg-yellow-50 border-yellow-400'
  return 'bg-green-50 border-green-400'
}
</script>

<style scoped>
/* auto-fill grid 無法用純 Tailwind 任意值表達，保留最小 style */
.accounts-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 10px;
}
</style>
