<template>
  <div>
    <div class="mb-4 flex items-center justify-between gap-3 flex-wrap">
      <div class="flex items-center gap-3">
        <h2 class="text-lg font-semibold text-gray-700">重點產品分析</h2>
        <span class="text-xs text-gray-400 bg-gray-100 px-2 py-1 rounded">資料源：cleaned_monthly_estimates</span>
      </div>
      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
        <span class="flex items-center gap-1.5">
          <span class="inline-block w-8 h-1.5 rounded bg-green-400"></span>達成 ≥100%
        </span>
        <span class="flex items-center gap-1.5">
          <span class="inline-block w-8 h-1.5 rounded bg-yellow-400"></span>達成 80–99%
        </span>
        <span class="flex items-center gap-1.5">
          <span class="inline-block w-8 h-1.5 rounded bg-red-400"></span>達成 &lt;80%
        </span>
        <span class="text-gray-400">▲▼ MoM = 與上月相比</span>
        <span class="text-gray-400">月均周轉率 = 月均實際 ÷ 月均目標</span>
        <span class="text-gray-400">▶ 展開通路明細</span>
      </div>
    </div>

    <div v-if="loading" class="py-20 text-center text-gray-400 text-sm">載入中...</div>
    <div v-else-if="error" class="py-10 text-center text-red-500 text-sm">{{ error }}</div>

    <template v-else>
      <div class="overflow-x-auto rounded-lg border border-gray-200 shadow-sm">
        <table class="min-w-full text-xs border-collapse">
          <thead>
            <tr class="bg-gray-50">
              <th class="sticky left-0 z-10 bg-gray-50 px-4 py-3 text-left font-semibold text-gray-600 border-r border-b border-gray-200 min-w-[190px]">
                <button
                  class="flex items-center gap-1 hover:text-blue-600 transition-colors"
                  :class="sortKey === 'code' ? 'text-blue-600' : ''"
                  @click="setSort('code')"
                >
                  產品 <span class="text-[11px]">{{ sortIcon('code') }}</span>
                </button>
              </th>
              <th
                v-for="m in months"
                :key="m"
                class="px-3 py-3 text-center font-semibold border-r border-b border-gray-200 min-w-[120px] whitespace-nowrap"
                :class="m === currentMonth ? 'bg-blue-600 text-white font-bold' : 'bg-gray-50 text-gray-600'"
              >
                {{ formatMonth(m) }}
              </th>
              <th class="sticky right-0 z-10 px-3 py-2 text-center font-semibold text-blue-700 border-b border-l border-gray-200 min-w-[130px] bg-blue-50 shadow-[-2px_0_4px_rgba(0,0,0,0.06)]">
                <div class="text-xs mb-1">全期累計</div>
                <div class="flex flex-wrap justify-center gap-x-2 gap-y-0.5">
                  <button
                    v-for="s in [['cumQty','件數'],['cumAmount','金額'],['avgMonthly','月均'],['turnover','周轉']]"
                    :key="s[0]"
                    class="text-[10px] px-1 py-0.5 rounded transition-colors whitespace-nowrap"
                    :class="sortKey === s[0] ? 'bg-blue-600 text-white' : 'text-blue-500 hover:bg-blue-100'"
                    @click="setSort(s[0])"
                  >
                    {{ s[1] }}{{ sortIcon(s[0]) }}
                  </button>
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            <template v-for="row in sortedTableRows" :key="row.code">
              <!-- 產品主列 -->
              <tr class="border-b border-gray-100 hover:bg-gray-50/50">
                <td class="sticky left-0 bg-white px-2 py-2.5 border-r border-gray-200" style="z-index:1">
                  <div class="flex items-start gap-1.5">
                    <button
                      class="mt-0.5 w-4 h-4 flex-shrink-0 text-gray-400 hover:text-gray-700 transition-colors"
                      :title="expanded[row.code] ? '收合通路' : '展開通路'"
                      @click="toggle(row.code)"
                    >
                      {{ expanded[row.code] ? '▼' : '▶' }}
                    </button>
                    <div class="min-w-0">
                      <div class="font-mono font-semibold text-gray-700 leading-tight">{{ row.code }}</div>
                      <div class="text-gray-400 truncate max-w-[150px] leading-tight" :title="row.name">{{ row.name }}</div>
                    </div>
                  </div>
                </td>

                <!-- 提案 A+C+E：月份格 2 行精簡 + progress bar + 當月邊框 + 未來月份底色 -->
                <td
                  v-for="cell in row.cells"
                  :key="cell.month"
                  class="px-2 py-2 text-center border-r border-gray-100 align-top"
                  :class="[
                    cell.month === currentMonth ? 'border-l-2 border-blue-400' : '',
                    cell.month > currentMonth && cell.target !== null && cell.qty === 0 ? 'bg-gray-50/60' : ''
                  ]"
                >
                  <template v-if="cell.target !== null">
                    <div
                      class="flex flex-col items-center gap-0.5"
                      :title="`目標 ${fmt(cell.target)} | 實績 ${fmt(cell.qty)} | ${fmtAmount(cell.amount)} | 達成 ${achieveRate(cell)}`"
                    >
                      <!-- 行一：目標（灰小字） -->
                      <div class="text-gray-400 text-[10px] leading-none">目標 {{ fmt(cell.target) }}</div>
                      <!-- 行二：實績粗體 + MoM -->
                      <div class="font-bold text-gray-800 leading-tight flex items-center justify-center gap-0.5">
                        {{ fmt(cell.qty) }}
                        <span v-if="cell.momQty !== null" :class="momColor(cell.momQty)" class="font-normal text-[10px]">
                          {{ momArrow(cell.momQty) }}{{ Math.abs(cell.momQty).toFixed(1) }}%
                        </span>
                      </div>
                      <!-- 行三：達成率 + progress bar 合併 -->
                      <div class="relative mt-0.5 w-full h-4 rounded bg-gray-100 overflow-hidden">
                        <div
                          class="absolute inset-y-0 left-0 rounded transition-all"
                          :class="rateColor(cell).includes('green') ? 'bg-green-200' : rateColor(cell).includes('yellow') ? 'bg-yellow-200' : 'bg-red-200'"
                          :style="{ width: Math.min((cell.qty / cell.target) * 100, 100) + '%' }"
                        ></div>
                        <span class="absolute inset-0 flex items-center justify-center text-[10px] font-semibold z-10" :class="rateColor(cell)">
                          {{ achieveRate(cell) }}
                        </span>
                      </div>
                    </div>
                  </template>
                  <span v-else class="text-gray-200">—</span>
                </td>

                <!-- 提案 B：全期累計 td sticky -->
                <td class="sticky right-0 px-3 py-2.5 text-center bg-blue-50/40 align-top border-l border-gray-200 shadow-[-2px_0_4px_rgba(0,0,0,0.06)]">
                  <div class="font-bold text-gray-800 leading-tight">{{ fmt(row.summary.cumQty) }} 件</div>
                  <div class="text-gray-500 leading-tight">{{ fmtAmount(row.summary.cumAmount) }}</div>
                  <div class="text-gray-500 leading-tight">月均 {{ fmt(row.summary.avgMonthly) }} 件</div>
                  <div class="font-semibold leading-tight" :class="turnoverColor(row.summary.turnover)">
                    周轉 {{ row.summary.turnover != null ? row.summary.turnover.toFixed(1) + '%' : '—' }}
                  </div>
                </td>
              </tr>

              <!-- 通路子列（展開時顯示） -->
              <template v-if="expanded[row.code]">
                <!-- 電商群組 -->
                <template v-if="groupedChannels(channelRows[row.code]).ecom.length > 0">
                  <tr class="bg-blue-50/60">
                    <td :colspan="months.length + 2" class="pl-8 py-0.5 text-[11px] font-semibold text-blue-500 border-b border-blue-100">
                      電商
                    </td>
                  </tr>
                  <tr
                    v-for="ch in groupedChannels(channelRows[row.code]).ecom"
                    :key="ch.channel"
                    class="border-b border-gray-100/70 bg-slate-50/60"
                  >
                    <td class="sticky left-0 bg-slate-50 pl-8 pr-3 py-1.5 border-r border-gray-200 text-gray-600" style="z-index:1">
                      <div class="flex items-center gap-1.5">
                        <span class="inline-block w-1.5 h-1.5 rounded-full bg-blue-400 flex-shrink-0"></span>
                        <span class="font-medium whitespace-nowrap">{{ ch.channel }}</span>
                      </div>
                    </td>
                    <!-- 提案 D：通路月份格 + 迷你 bar -->
                    <td
                      v-for="(cell, i) in ch.cells"
                      :key="i"
                      class="px-2 py-1.5 text-center border-r border-gray-100 text-gray-700"
                    >
                      <div class="flex flex-col items-center gap-0.5">
                        <span class="leading-tight">{{ cell.qty > 0 ? fmt(cell.qty) : '—' }}</span>
                        <div v-if="cell.qty > 0" class="w-10 h-1 rounded-full bg-gray-100 overflow-hidden">
                          <div
                            class="h-full rounded-full bg-blue-300"
                            :style="{ width: Math.min((cell.qty / (channelMaxQty[row.code]?.[months[i]] || 1)) * 100, 100) + '%' }"
                          ></div>
                        </div>
                      </div>
                    </td>
                    <!-- 提案 B：全期累計 td sticky -->
                    <td class="sticky right-0 px-3 py-1.5 text-center bg-blue-50/20 text-gray-600 font-medium border-l border-gray-200 shadow-[-2px_0_4px_rgba(0,0,0,0.06)]">
                      <div>{{ fmt(ch.periodQty) }} 件</div>
                      <div v-if="ch.allTimeQty > ch.periodQty" class="text-[10px] text-gray-400">
                        全期 {{ fmt(ch.allTimeQty) }}
                      </div>
                    </td>
                  </tr>
                </template>

                <!-- 門市群組 -->
                <template v-if="groupedChannels(channelRows[row.code]).store.length > 0">
                  <tr class="bg-green-50/60">
                    <td :colspan="months.length + 2" class="pl-8 py-0.5 text-[11px] font-semibold text-green-600 border-b border-green-100">
                      門市
                    </td>
                  </tr>
                  <tr
                    v-for="ch in groupedChannels(channelRows[row.code]).store"
                    :key="ch.channel"
                    class="border-b border-gray-100/70 bg-slate-50/60"
                  >
                    <td class="sticky left-0 bg-slate-50 pl-8 pr-3 py-1.5 border-r border-gray-200 text-gray-600" style="z-index:1">
                      <div class="flex items-center gap-1.5">
                        <span class="inline-block w-1.5 h-1.5 rounded-full bg-green-500 flex-shrink-0"></span>
                        <span class="font-medium whitespace-nowrap">{{ ch.channel }}</span>
                      </div>
                    </td>
                    <!-- 提案 D：通路月份格 + 迷你 bar -->
                    <td
                      v-for="(cell, i) in ch.cells"
                      :key="i"
                      class="px-2 py-1.5 text-center border-r border-gray-100 text-gray-700"
                    >
                      <div class="flex flex-col items-center gap-0.5">
                        <span class="leading-tight">{{ cell.qty > 0 ? fmt(cell.qty) : '—' }}</span>
                        <div v-if="cell.qty > 0" class="w-10 h-1 rounded-full bg-gray-100 overflow-hidden">
                          <div
                            class="h-full rounded-full bg-blue-300"
                            :style="{ width: Math.min((cell.qty / (channelMaxQty[row.code]?.[months[i]] || 1)) * 100, 100) + '%' }"
                          ></div>
                        </div>
                      </div>
                    </td>
                    <!-- 提案 B：全期累計 td sticky -->
                    <td class="sticky right-0 px-3 py-1.5 text-center bg-blue-50/20 text-gray-600 font-medium border-l border-gray-200 shadow-[-2px_0_4px_rgba(0,0,0,0.06)]">
                      <div>{{ fmt(ch.periodQty) }} 件</div>
                      <div v-if="ch.allTimeQty > ch.periodQty" class="text-[10px] text-gray-400">
                        全期 {{ fmt(ch.allTimeQty) }}
                      </div>
                    </td>
                  </tr>
                </template>
              </template>
            </template>

            <!-- 合計列 -->
            <tr class="border-t-2 border-gray-300 bg-gray-50 font-semibold">
              <td class="sticky left-0 bg-gray-50 px-4 py-2.5 border-r border-gray-200 text-gray-700" style="z-index:1">
                合計
              </td>
              <!-- 提案 A+C+E：合計列月份格 + 當月邊框 + progress bar -->
              <td
                v-for="cell in summaryRow.cells"
                :key="cell.month"
                class="px-2 py-2 text-center border-r border-gray-100 align-top"
                :class="cell.month === currentMonth ? 'border-l-2 border-blue-400' : ''"
              >
                <template v-if="cell.target !== null">
                  <div
                    class="flex flex-col items-center gap-0.5"
                    :title="`目標 ${fmt(cell.target)} | 實績 ${fmt(cell.qty)} | ${fmtAmount(cell.amount)} | 達成 ${achieveRate(cell)}`"
                  >
                    <div class="text-gray-400 text-[10px] leading-none">目標 {{ fmt(cell.target) }}</div>
                    <div class="font-bold text-gray-800 leading-tight">{{ fmt(cell.qty) }}</div>
                    <!-- 合計列：達成率 + progress bar 合併 -->
                    <div class="relative mt-0.5 w-full h-4 rounded bg-gray-100 overflow-hidden">
                      <div
                        class="absolute inset-y-0 left-0 rounded bg-blue-200 transition-all"
                        :style="{ width: Math.min((cell.qty / cell.target) * 100, 100) + '%' }"
                      ></div>
                      <span class="absolute inset-0 flex items-center justify-center text-[10px] font-semibold z-10 text-blue-700">
                        {{ achieveRate(cell) }}
                      </span>
                    </div>
                  </div>
                </template>
                <span v-else class="text-gray-200">—</span>
              </td>
              <!-- 提案 B：全期累計 td sticky -->
              <td class="sticky right-0 px-3 py-2.5 text-center bg-blue-50/60 align-top border-l border-gray-200 shadow-[-2px_0_4px_rgba(0,0,0,0.06)]">
                <div class="font-bold text-gray-800 leading-tight">{{ fmt(summaryRow.summary.cumQty) }} 件</div>
                <div class="text-gray-500 leading-tight">{{ fmtAmount(summaryRow.summary.cumAmount) }}</div>
                <div class="text-gray-500 leading-tight">月均 {{ fmt(summaryRow.summary.avgMonthly) }} 件</div>
                <div class="font-semibold leading-tight" :class="turnoverColor(summaryRow.summary.turnover)">
                  周轉 {{ summaryRow.summary.turnover != null ? summaryRow.summary.turnover.toFixed(1) + '%' : '—' }}
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

    </template>
  </div>
</template>

<script setup>
import { reactive, ref, computed } from 'vue';
import { useMonthlyEstimatesLogic } from '@/composables/useMonthlyEstimatesLogic.js';
import { CHANNEL_GROUP_CONFIG } from '@/utils/constants';

const ECOM_SET = new Set(CHANNEL_GROUP_CONFIG.ecom);

function groupedChannels(channels) {
  const ecom  = channels.filter(ch =>  ECOM_SET.has(ch.channel));
  const store = channels.filter(ch => !ECOM_SET.has(ch.channel));
  return { ecom, store };
}

const { loading, error, months, tableRows, channelRows, channelMaxQty, summaryRow } = useMonthlyEstimatesLogic();

// 當月判斷
const currentMonth = new Date().toISOString().slice(0, 7);

// 排序
const sortKey = ref('code');
const sortDir = ref('asc');

function setSort(key) {
  if (sortKey.value === key) {
    sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc';
  } else {
    sortKey.value = key;
    sortDir.value = key === 'code' ? 'asc' : 'desc';
  }
}

const sortedTableRows = computed(() => {
  const rows = [...tableRows.value];
  const dir  = sortDir.value === 'asc' ? 1 : -1;
  rows.sort((a, b) => {
    if (sortKey.value === 'code') return dir * a.code.localeCompare(b.code);
    const av = a.summary[sortKey.value] ?? -Infinity;
    const bv = b.summary[sortKey.value] ?? -Infinity;
    return dir * (av - bv);
  });
  return rows;
});

function sortIcon(key) {
  if (sortKey.value !== key) return '↕';
  return sortDir.value === 'asc' ? '↑' : '↓';
}

const expanded = reactive({});
function toggle(code) { expanded[code] = !expanded[code]; }

function formatMonth(m) {
  const [y, mo] = m.split('-');
  return `${y}年${parseInt(mo)}月`;
}

function fmt(n) { return Number(n).toLocaleString(); }

function fmtAmount(n) {
  if (n >= 10_000_000) return `$${(n / 10_000_000).toFixed(1)}千萬`;
  if (n >= 1_000_000)  return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)      return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n}`;
}

function achieveRate(cell) {
  if (!cell.target) return '—';
  return ((cell.qty / cell.target) * 100).toFixed(1) + '%';
}

function rateColor(cell) {
  if (!cell.target) return '';
  const r = cell.qty / cell.target;
  if (r >= 1) return 'text-green-600';
  if (r >= 0.8) return 'text-yellow-600';
  return 'text-red-500';
}

function momArrow(v) { return v >= 0 ? '▲' : '▼'; }

function momColor(v) {
  if (v > 0) return 'text-green-500';
  if (v < 0) return 'text-red-400';
  return 'text-gray-400';
}

function turnoverColor(v) {
  if (v == null) return 'text-gray-400';
  if (v >= 100) return 'text-green-600';
  if (v >= 80)  return 'text-yellow-600';
  return 'text-red-500';
}
</script>
