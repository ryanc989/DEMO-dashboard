<template>
  <template v-if="auditReport">
    <!-- Summary KPI Cards -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
      <!-- 空窗期帳號數 -->
      <div
        class="bg-white rounded-lg shadow-md p-5 flex flex-col gap-2 transition-all select-none"
        :class="[
          auditReport.summary.accountsWithGaps > 0 ? 'cursor-pointer hover:-translate-y-1 hover:shadow-lg' : 'opacity-50 cursor-not-allowed',
          activeAuditFilter === 'GAPS' ? 'ring-2 ring-red-500' : ''
        ]"
        @click="auditReport.summary.accountsWithGaps > 0 && (activeAuditFilter = activeAuditFilter === 'GAPS' ? 'ALL' : 'GAPS')"
      >
        <div class="text-sm text-gray-500 font-medium cursor-default" title="廣告帳號在當月內有連續 2 天以上無任何廣告投放的情況，稱為「空窗期」。空窗期代表廣告曝光中斷，可能造成業績損失。">偵測到空窗期帳號數 ⓘ</div>
        <div class="text-3xl font-bold" :class="auditReport.summary.accountsWithGaps > 0 ? 'text-red-500' : 'text-green-500'">
          {{ auditReport.summary.accountsWithGaps }}
        </div>
        <div class="text-xs text-gray-400">有廣告空窗期的帳號</div>
      </div>
      <!-- 短走期活動數 -->
      <div
        class="bg-white rounded-lg shadow-md p-5 flex flex-col gap-2 transition-all select-none"
        :class="[
          auditReport.summary.totalShortDuration > 0 ? 'cursor-pointer hover:-translate-y-1 hover:shadow-lg' : 'opacity-50 cursor-not-allowed',
          activeAuditFilter === 'SHORT' ? 'ring-2 ring-yellow-500' : ''
        ]"
        @click="auditReport.summary.totalShortDuration > 0 && (activeAuditFilter = activeAuditFilter === 'SHORT' ? 'ALL' : 'SHORT')"
      >
        <div class="text-sm text-gray-500 font-medium cursor-default" title="廣告走期不足 10 天的活動。走期過短可能導致平台學習期不足，影響廣告優化效果。">短走期活動數 ⓘ</div>
        <div class="text-3xl font-bold" :class="auditReport.summary.totalShortDuration > 0 ? 'text-yellow-500' : 'text-green-500'">
          {{ auditReport.summary.totalShortDuration }}
        </div>
        <div class="text-xs text-gray-400">走期不足 10 天的廣告活動</div>
      </div>
      <!-- 本月廣告總數 -->
      <div
        class="bg-white rounded-lg shadow-md p-5 flex flex-col gap-2 transition-all select-none cursor-pointer hover:-translate-y-1 hover:shadow-lg"
        :class="activeAuditFilter === 'ALL' ? 'ring-2 ring-blue-500' : ''"
        @click="activeAuditFilter = 'ALL'"
      >
        <div class="text-sm text-gray-500 font-medium">本月廣告總數</div>
        <div class="text-3xl font-bold text-gray-700">
          {{ auditReport.summary.totalAds }}
        </div>
        <div class="text-xs text-gray-400">所有廣告活動數</div>
      </div>
    </div>

    <!-- Account Audit List -->
    <div class="space-y-4">
      <div
        v-for="acct in filteredAuditGanttData"
        :key="acct.adAccount"
        class="rounded-xl border-2 overflow-hidden bg-white shadow-sm transition-shadow"
        :class="[
          !acct.hasIssues ? 'border-gray-200 opacity-60' :
          acct.hasGaps   ? 'border-red-300 shadow-red-100/60' :
                           'border-yellow-300 shadow-yellow-100/60'
        ]"
      >
        <!-- Card Header -->
        <div
          class="flex items-center gap-3 px-5 py-4 select-none"
          :class="[
            acct.hasIssues ? 'cursor-pointer hover:bg-gray-50/70' : 'cursor-default',
            isAuditExpanded(acct.adAccount) ? 'border-b border-gray-100' : ''
          ]"
          @click="acct.hasIssues && toggleAuditExpand(acct.adAccount)"
        >
          <!-- Chevron -->
          <svg
            v-if="acct.hasIssues"
            class="w-4 h-4 text-gray-400 flex-shrink-0 transition-transform duration-200"
            :class="isAuditExpanded(acct.adAccount) ? 'rotate-90' : ''"
            fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"
          ><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
          <span v-else class="w-4 h-4 flex-shrink-0"></span>

          <span
            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold flex-shrink-0"
            :class="acct.hasIssues ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'"
          >
            {{ acct.hasIssues ? '🔴 異常' : '🟢 正常' }}
            <span v-if="acct.hasIssues" class="ml-0.5">
              ({{ (acct.hasGaps ? 1 : 0) + acct.shortDurationAds.length }} 項)
            </span>
          </span>
          <span class="font-semibold text-gray-700">{{ acct.adAccount }}</span>
          <span class="text-xs text-gray-400">{{ acct.sourcePlatform }} · {{ acct.totalAds }} 個活動</span>
          <template v-if="acct.hasIssues">
            <span v-if="acct.hasGaps" class="bg-red-100 text-red-700 text-xs px-2 py-0.5 rounded-full font-semibold">空窗警告</span>
            <span v-if="acct.shortDurationAds.length > 0" class="bg-yellow-100 text-yellow-700 text-xs px-2 py-0.5 rounded-full font-semibold">短走期 ×{{ acct.shortDurationAds.length }}</span>
          </template>
        </div>

        <!-- Card Body -->
        <div v-if="isAuditExpanded(acct.adAccount)" class="px-5 py-5 bg-gray-50/40">

          <!-- Gantt Chart -->
          <div class="mb-5">
            <div class="text-xs font-semibold text-gray-500 mb-2">廣告走期甘特圖</div>
            <!-- Day header -->
            <div class="relative h-5 mb-1">
              <div class="flex">
                <div
                  v-for="d in acct.daysInMonth"
                  :key="'hdr-'+d"
                  class="text-center text-[10px] text-gray-400 flex-1"
                >{{ d % 5 === 1 || d === acct.daysInMonth ? d : '' }}</div>
              </div>
            </div>
            <!-- Coverage background (gap = striped red) -->
            <div class="relative rounded overflow-hidden" style="height: 12px; margin-bottom: 4px;">
              <div class="flex h-full">
                <div
                  v-for="(covered, idx) in acct.coverage"
                  :key="'cov-'+idx"
                  class="flex-1 h-full border-r border-white/40"
                  :class="covered ? 'bg-green-100' : ''"
                  :style="!covered ? { backgroundImage: 'repeating-linear-gradient(45deg, #fef2f2, #fef2f2 3px, #fca5a5 3px, #fca5a5 6px)' } : {}"
                ></div>
              </div>
            </div>
            <!-- Ad bars -->
            <div
              v-for="(ad, adIdx) in acct.ads"
              :key="'bar-'+adIdx"
              class="relative mb-1"
              style="height: 24px;"
            >
              <div class="absolute inset-0 flex">
                <div v-for="d in acct.daysInMonth" :key="'grid-'+d" class="flex-1 h-full border-r border-gray-100"></div>
              </div>
              <n-tooltip trigger="hover">
                <template #trigger>
                  <div
                    class="absolute top-0 h-full rounded cursor-pointer flex items-center justify-center text-[10px] text-white font-semibold truncate px-1"
                    :class="(ad.endDay - ad.startDay + 1) < 10 ? 'bg-yellow-500' : 'bg-blue-500'"
                    :style="getBarStyle(ad.startDay, ad.endDay, acct.daysInMonth)"
                  >{{ ad.campaign }}</div>
                </template>
                <div class="text-xs">
                  <div class="font-bold">{{ ad.productName }}</div>
                  <div>活動: {{ ad.campaign }}</div>
                  <div>走期: {{ ad.startDate }} ~ {{ ad.endDate }} ({{ ad.endDay - ad.startDay + 1 }}天)</div>
                  <div>目標: {{ ad.objective }}</div>
                  <div>{{ ad.notes }}</div>
                </div>
              </n-tooltip>
            </div>
            <!-- Legend -->
            <div class="flex gap-4 mt-2 text-[10px] text-gray-400">
              <span class="flex items-center gap-1"><span class="w-3 h-2 rounded bg-green-100 inline-block"></span>有覆蓋</span>
              <span class="flex items-center gap-1"><span class="w-3 h-2 rounded inline-block" style="background-image: repeating-linear-gradient(45deg, #fef2f2, #fef2f2 3px, #fca5a5 3px, #fca5a5 6px);"></span>空窗期</span>
              <span class="flex items-center gap-1"><span class="w-3 h-2 rounded bg-blue-500 inline-block"></span>正常走期</span>
              <span class="flex items-center gap-1"><span class="w-3 h-2 rounded bg-yellow-500 inline-block"></span>短走期(&lt;10天)</span>
            </div>
          </div>

          <!-- Divider -->
          <div class="border-t border-gray-200 mb-4"></div>

          <!-- Diagnostic Items -->
          <div class="space-y-2">
            <div class="text-xs font-semibold text-gray-500 mb-2">診斷報告</div>
            <div v-for="(gap, gi) in acct.gaps" :key="'gap-'+gi" class="bg-red-50 border-l-4 border-red-500 p-3 rounded-r-md">
              <div class="flex items-start gap-2">
                <span class="text-base">⚠️</span>
                <div>
                  <div class="text-sm font-semibold text-red-800">空窗期偵測</div>
                  <div class="text-xs text-red-700 mt-0.5">{{ auditMonthLabel }}/{{ gap.from }} ~ {{ auditMonthLabel }}/{{ gap.to }}，共 <strong>{{ gap.to - gap.from + 1 }} 天</strong>無廣告覆蓋</div>
                </div>
              </div>
            </div>
            <div v-for="(sd, si) in acct.shortDurationAds" :key="'sd-'+si" class="bg-yellow-50 border-l-4 border-yellow-400 p-3 rounded-r-md">
              <div class="flex items-start gap-2">
                <span class="text-base">⚠️</span>
                <div>
                  <div class="text-sm font-semibold text-yellow-800">走期過短</div>
                  <div class="text-xs text-yellow-700 mt-0.5">活動 [{{ sd.campaign }}] 僅 <strong>{{ sd.duration }} 天</strong>，建議至少 10 天以上</div>
                </div>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div class="bg-white rounded-md border border-gray-100 p-3 flex flex-col gap-0.5">
                <div class="text-xs text-gray-400">轉換型廣告</div>
                <div class="text-xl font-bold text-gray-700">{{ acct.objectiveCounts.conversion }}</div>
              </div>
              <div class="bg-white rounded-md border border-gray-100 p-3 flex flex-col gap-0.5">
                <div class="text-xs text-gray-400">流量曝光型廣告</div>
                <div class="text-xl font-bold text-gray-700">{{ acct.objectiveCounts.trafficAwareness }}</div>
              </div>
            </div>
            <div v-if="!acct.hasIssues" class="bg-green-50 border-l-4 border-green-400 p-3 rounded-r-md flex items-center gap-2">
              <span>✅</span>
              <span class="text-sm text-green-700 font-medium">此帳號排程健康，無異常。</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </template>
</template>

<script setup>
import { ref, computed, watch } from 'vue';
import { NTooltip } from 'naive-ui';

const props = defineProps({
  marketingData: { type: Array, required: true },
  selectedMonth:  { type: String, required: true },
  campaignMeta:   { type: Object, required: true },
});

// ── Internal UI state ──────────────────────────────────────────────────────
const activeAuditFilter = ref('ALL');
const auditExpandedNames = ref([]);

function isAuditExpanded(name) {
  return auditExpandedNames.value.includes(name);
}
function toggleAuditExpand(name) {
  const idx = auditExpandedNames.value.indexOf(name);
  if (idx === -1) auditExpandedNames.value.push(name);
  else auditExpandedNames.value.splice(idx, 1);
}

// Expand all matching accounts when filter changes away from ALL; collapse on ALL
watch(activeAuditFilter, (newFilter) => {
  if (newFilter === 'ALL') {
    auditExpandedNames.value = [];
  } else {
    auditExpandedNames.value = filteredAuditGanttData.value.map(a => a.adAccount);
  }
});

// ── Pure helpers ───────────────────────────────────────────────────────────

function parseDayFromDate(dateStr) {
  if (!dateStr) return null;
  if (dateStr.includes('-')) {
    const day = parseInt(dateStr.split('-').pop(), 10);
    return isNaN(day) ? null : day;
  }
  const parts = dateStr.split('/');
  if (parts.length === 2) return parseInt(parts[1], 10) || null;
  return null;
}

function getBarStyle(start, end, totalDays) {
  const left = ((start - 1) / totalDays) * 100;
  const width = ((end - start + 1) / totalDays) * 100;
  return { left: `${left}%`, width: `${width}%` };
}

// ── Core audit computation ─────────────────────────────────────────────────

function generateAuditReport(campaigns, daysInMonth) {
  const accountMap = {};
  campaigns.forEach(ad => {
    const acct = ad.adAccount;
    if (!accountMap[acct]) accountMap[acct] = [];
    accountMap[acct].push(ad);
  });

  const accountReports = [];
  const conversionObjectives = ['CONVERSION', 'PMAX', 'KEYWORD', 'LEADS'];
  const trafficObjectives    = ['TRAFFIC', 'AWARENESS'];

  Object.entries(accountMap).forEach(([adAccount, ads]) => {
    // Gap detection
    const coverage = new Array(daysInMonth).fill(false);
    const shortDurationAds = [];

    ads.forEach(ad => {
      const start = parseDayFromDate(ad.startDate);
      const end   = parseDayFromDate(ad.endDate);
      if (start === null || end === null) return;
      for (let d = start; d <= end && d <= daysInMonth; d++) coverage[d - 1] = true;
      const duration = end - start + 1;
      if (duration < 10) shortDurationAds.push({ adAccount, campaign: ad.campaign, productName: ad.productName, startDate: ad.startDate, endDate: ad.endDate, duration });
    });

    // Find gap ranges
    const gaps = [];
    let gapStart = null;
    for (let i = 0; i < daysInMonth; i++) {
      if (!coverage[i]) {
        if (gapStart === null) gapStart = i + 1;
      } else if (gapStart !== null) {
        gaps.push({ from: gapStart, to: i });
        gapStart = null;
      }
    }
    if (gapStart !== null) gaps.push({ from: gapStart, to: daysInMonth });

    // Objective classification
    const objectiveCounts = { conversion: 0, trafficAwareness: 0 };
    ads.forEach(ad => {
      const obj = props.campaignMeta[ad.campaign]?.objective || '';
      if (conversionObjectives.includes(obj)) objectiveCounts.conversion++;
      else if (trafficObjectives.includes(obj)) objectiveCounts.trafficAwareness++;
    });

    // Platform from account prefix
    let sourcePlatform = 'UNKNOWN';
    if (adAccount.startsWith('FB_') || adAccount.startsWith('MO-'))      sourcePlatform = 'META';
    else if (adAccount.startsWith('G_') || adAccount.startsWith('GOOGLE-')) sourcePlatform = 'GOOGLE';

    accountReports.push({ adAccount, sourcePlatform, hasGaps: gaps.length > 0, gaps, gapDescription: gaps.map(g => `${g.from}~${g.to}號`).join(', '), shortDurationAds, objectiveCounts, totalAds: ads.length });
  });

  const accountsWithGaps   = accountReports.filter(r => r.hasGaps).length;
  const totalShortDuration = accountReports.reduce((s, r) => s + r.shortDurationAds.length, 0);
  return { accounts: accountReports, summary: { accountsWithGaps, totalShortDuration, totalAds: campaigns.length } };
}

// ── Derived computeds ──────────────────────────────────────────────────────

const auditDaysInMonth = computed(() => {
  const [yyyy, mm] = props.selectedMonth.split('-').map(Number);
  return new Date(yyyy, mm, 0).getDate();
});

const auditMonthLabel = computed(() =>
  String(parseInt(props.selectedMonth.split('-')[1], 10))
);

const auditReport = computed(() => {
  if (!props.marketingData.length) return null;
  return generateAuditReport(props.marketingData, auditDaysInMonth.value);
});

const auditGanttData = computed(() => {
  if (!auditReport.value) return [];
  const days = auditDaysInMonth.value;
  return auditReport.value.accounts.map(acct => {
    const ads = props.marketingData
      .filter(ad => ad.adAccount === acct.adAccount)
      .map(ad => {
        const startDay = parseDayFromDate(ad.startDate);
        const endDay   = parseDayFromDate(ad.endDate);
        return { ...ad, startDay, endDay };
      })
      .filter(ad => ad.startDay !== null && ad.endDay !== null);

    const coverage = new Array(days).fill(false);
    ads.forEach(ad => {
      for (let d = ad.startDay; d <= ad.endDay && d <= days; d++) coverage[d - 1] = true;
    });

    return { ...acct, ads, coverage, hasIssues: acct.hasGaps || acct.shortDurationAds.length > 0, daysInMonth: days };
  });
});

const filteredAuditGanttData = computed(() => {
  const data = auditGanttData.value;
  if (activeAuditFilter.value === 'GAPS')  return data.filter(a => a.hasGaps);
  if (activeAuditFilter.value === 'SHORT') return data.filter(a => a.shortDurationAds.length > 0);
  return data;
});
</script>
