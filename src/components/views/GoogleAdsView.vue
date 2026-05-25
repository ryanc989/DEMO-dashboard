<template>
  <div class="p-6 max-w-7xl mx-auto">
    <h1 class="text-2xl font-bold text-gray-800 mb-6 flex items-center gap-2">
      Google 廣告數據
      <span class="text-xs font-semibold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 border border-blue-300 tracking-wide">BETA</span>
    </h1>

    <n-tabs v-model:value="activeTab" type="line" size="large" class="mb-4">

      <!-- ① 健康摘要 -->
      <n-tab-pane name="health" tab="🔍 健康摘要" display-directive="show">
        <LoadingSpinner v-if="loading" label="載入 Google 廣告數據中..." />
        <ErrorBlock v-else-if="error" :message="error" @retry="loadData" />
        <template v-else>
          <InfoBar
            :generated-at="generatedAt"
            :date-range-label="dateRangeLabel"
            :selected-preset="selectedPreset"
            :custom-date-range="customDateRange"
            :presets="presets"
            :can-refresh="canForceRefresh"
            :cooldown-label="cooldownLabel"
            @select-preset="selectPreset($event)"
            @select-custom-range="selectCustomRange($event)"
            @refresh="forceRefresh"
          />
          <HealthTab
            :anomalies="anomalies"
            :account-health-list="accountHealthList"
            :accounts-with-delta="accountsWithDelta"
            :date-range-label="dateRangeLabel"
            :previous-date-range-label="previousDateRangeLabel"
            :has-sufficient-history="hasSufficientHistory"
          />
        </template>
      </n-tab-pane>

      <!-- ② 問題診斷 -->
      <n-tab-pane name="diagnosis" tab="🔎 問題診斷" display-directive="show">
        <LoadingSpinner v-if="loading" label="載入中..." />
        <template v-else-if="!error">
          <InfoBar
            :generated-at="generatedAt"
            :date-range-label="dateRangeLabel"
            :selected-preset="selectedPreset"
            :custom-date-range="customDateRange"
            :presets="presets"
            :can-refresh="canForceRefresh"
            :cooldown-label="cooldownLabel"
            @select-preset="selectPreset($event)"
            @select-custom-range="selectCustomRange($event)"
            @refresh="forceRefresh"
          />
          <DiagnosisTab
            :campaign-health-list="campaignHealthList"
            :anomalies="anomalies"
          />
        </template>
      </n-tab-pane>

      <!-- ③ 趨勢分析 -->
      <n-tab-pane name="trends" tab="📈 趨勢分析" display-directive="show">
        <LoadingSpinner v-if="loading" label="載入中..." />
        <template v-else-if="!error">
          <InfoBar
            :generated-at="generatedAt"
            :date-range-label="dateRangeLabel"
            :selected-preset="selectedPreset"
            :custom-date-range="customDateRange"
            :presets="presets"
            :account-options="accountOptions"
            :selected-account="selectedAccount"
            :can-refresh="canForceRefresh"
            :cooldown-label="cooldownLabel"
            @select-preset="selectPreset($event)"
            @select-custom-range="selectCustomRange($event)"
            @select-account="setAccount($event)"
            @refresh="forceRefresh"
          />
          <TrendTab
            :campaign-daily-filtered="filteredCampaignDaily"
            :account-options="accountOptions"
            :selected-account="selectedAccount"
            @update:selected-account="setAccount($event)"
          />
        </template>
      </n-tab-pane>

      <!-- ④ 全表明細 -->
      <n-tab-pane name="detail" tab="📋 全表明細" display-directive="show">
        <LoadingSpinner v-if="loading" label="載入中..." />
        <template v-else-if="!error">
          <InfoBar
            :generated-at="generatedAt"
            :date-range-label="dateRangeLabel"
            :selected-preset="selectedPreset"
            :custom-date-range="customDateRange"
            :presets="presets"
            :can-refresh="canForceRefresh"
            :cooldown-label="cooldownLabel"
            @select-preset="selectPreset($event)"
            @select-custom-range="selectCustomRange($event)"
            @refresh="forceRefresh"
          />
          <DetailTab
            :campaign-health-list="campaignHealthList"
            :aggregated-ad-groups="aggregatedAdGroups"
          />
        </template>
      </n-tab-pane>

    </n-tabs>
  </div>
</template>

<script setup>
import { ref, computed, h, onMounted } from 'vue'
import { NTabs, NTabPane, NDatePicker, NSelect, NTooltip } from 'naive-ui'
import { useGoogleAdsLogic } from '@/composables/useGoogleAdsLogic'
import { useGoogleAdsComparison } from '@/composables/useGoogleAdsComparison'
import { useGoogleAdsHealth } from '@/composables/useGoogleAdsHealth'
import HealthTab from './GoogleAdsView/HealthTab.vue'
import DiagnosisTab from './GoogleAdsView/DiagnosisTab.vue'
import TrendTab from './GoogleAdsView/TrendTab.vue'
import DetailTab from './GoogleAdsView/DetailTab.vue'

const activeTab = ref('health')

const presets = [
  { label: '昨天',     value: 'yesterday' },
  { label: '最近7天',  value: '7d'        },
  { label: '最近14天', value: '14d'       },
  { label: '最近30天', value: '30d'       },
  { label: '本月',     value: 'thismonth' },
  { label: '上個月',   value: 'lastmonth' },
]

const {
  loading, error, generatedAt,
  aggregatedAdGroups,
  campaignDailyRaw, activeDateRange, filteredCampaignDaily,
  selectedAccount, accountOptions,
  selectedPreset, customDateRange, dateRangeLabel,
  selectPreset, selectCustomRange,
  loadData, forceRefresh, canForceRefresh, cooldownLabel,
} = useGoogleAdsLogic()

const {
  campaignsWithDelta, accountsWithDelta, previousDateRange, hasSufficientHistory,
} = useGoogleAdsComparison(campaignDailyRaw, activeDateRange)

const { campaignHealthList, accountHealthList, anomalies } = useGoogleAdsHealth(campaignsWithDelta)

const previousDateRangeLabel = computed(() => {
  const { since, until } = previousDateRange.value
  return `${since} ~ ${until}`
})

function setAccount(val) { selectedAccount.value = val }

onMounted(loadData)

// ── 共用子元件 ──────────────────────────────────────────────────────────────
const LoadingSpinner = {
  props: ['label'],
  setup(props) {
    return () => h('div', { class: 'flex items-center justify-center py-20 text-gray-400 gap-3' }, [
      h('svg', { class: 'animate-spin w-6 h-6', xmlns: 'http://www.w3.org/2000/svg', fill: 'none', viewBox: '0 0 24 24' }, [
        h('circle', { class: 'opacity-25', cx: '12', cy: '12', r: '10', stroke: 'currentColor', 'stroke-width': '4' }),
        h('path', { class: 'opacity-75', fill: 'currentColor', d: 'M4 12a8 8 0 018-8v8z' }),
      ]),
      h('span', {}, props.label),
    ])
  },
}

const ErrorBlock = {
  props: ['message'],
  emits: ['retry'],
  setup(props, { emit }) {
    return () => h('div', { class: 'bg-red-50 border border-red-200 rounded-lg p-5 text-red-600' }, [
      h('p', { class: 'font-semibold mb-1' }, '載入失敗'),
      h('p', { class: 'text-sm' }, props.message),
      h('button', { class: 'mt-3 text-sm underline', onClick: () => emit('retry') }, '重試'),
    ])
  },
}

const InfoBar = {
  props: ['generatedAt', 'dateRangeLabel', 'selectedPreset', 'customDateRange', 'presets', 'accountOptions', 'selectedAccount', 'canRefresh', 'cooldownLabel'],
  emits: ['select-preset', 'select-custom-range', 'select-account', 'refresh'],
  setup(props, { emit }) {
    return () => {
      const btnCls = (p) => ['px-3 py-1 text-xs rounded-full border transition',
        props.selectedPreset === p.value && !props.customDateRange
          ? 'bg-blue-600 text-white border-blue-600'
          : 'bg-white text-gray-600 border-gray-300 hover:border-blue-400',
      ].join(' ')
      return h('div', { class: 'flex items-center gap-3 mb-5 text-sm text-gray-500 flex-wrap' }, [
        h('div', { class: 'flex gap-1.5 flex-wrap items-center' },
          props.presets.map(p => h('button', { key: p.value, class: btnCls(p), onClick: () => emit('select-preset', p.value) }, p.label))
        ),
        h(NDatePicker, {
          value: props.customDateRange,
          'onUpdate:value': (v) => emit('select-custom-range', v),
          type: 'daterange', clearable: true, size: 'small', style: 'width: 230px',
        }),
        props.accountOptions?.length > 1 ? h(NSelect, {
          value: props.selectedAccount,
          'onUpdate:value': (v) => emit('select-account', v),
          options: props.accountOptions, size: 'small', style: 'width: 140px', placeholder: '全部帳號',
        }) : null,
        h('span', {}, ['日期：', h('strong', { class: 'text-gray-700' }, props.dateRangeLabel)]),
        props.generatedAt ? h('span', { class: 'text-xs text-gray-400' }, `產生：${props.generatedAt}`) : null,
        (() => {
          const btn = h('button', {
            disabled: !props.canRefresh,
            class: ['px-3 py-1.5 text-xs border rounded-md transition',
              props.canRefresh
                ? 'bg-blue-50 text-blue-600 border-blue-200 hover:bg-blue-100 cursor-pointer'
                : 'bg-gray-50 text-gray-400 border-gray-200 cursor-not-allowed',
            ].join(' '),
            onClick: () => props.canRefresh && emit('refresh'),
          }, props.cooldownLabel || '重新整理')
          return !props.canRefresh
            ? h(NTooltip, { content: '資料已快取，請稍後再重新整理', placement: 'bottom-end' }, {
                trigger: () => h('div', { class: 'ml-auto inline-flex cursor-not-allowed' }, [btn]),
              })
            : h('div', { class: 'ml-auto inline-flex' }, [btn])
        })(),
      ])
    }
  },
}
</script>
