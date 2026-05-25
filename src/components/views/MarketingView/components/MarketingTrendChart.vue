<template>
  <div>

    <!-- 圖表分析 -->
    <section>
      <div class="flex items-center gap-2 mb-3">
        <span class="w-1 h-5 bg-emerald-500 rounded-full inline-block"></span>
        <h2 class="text-sm font-semibold text-emerald-500 uppercase tracking-widest">圖表分析</h2>
      </div>
      <div class="bg-white rounded-lg shadow-md p-4">
        <h3 class="text-lg font-semibold mb-4 flex items-center gap-1">
          廣告費
          <span
            class="text-xs text-gray-400 font-normal cursor-default"
            title="各廣告帳號當月實際花費加總，顏色代表投放通路，圖例顯示各通路佔總花費比例"
          >ⓘ</span>
        </h3>
        <div ref="topContainerRef">
          <apexchart
            ref="topChartRef"
            type="bar"
            :height="topChartHeight"
            width="100%"
            :options="topChartOptions"
            :series="topChartSeries"
          />
        </div>
      </div>
    </section>

    <!-- 廣告類型戰略分析 -->
    <section class="mb-6">
      <div class="flex items-center gap-2 mb-3">
        <span class="w-1 h-5 bg-orange-500 rounded-full inline-block"></span>
        <h2 class="text-sm font-semibold text-orange-500 uppercase tracking-widest">廣告類型戰略分析</h2>
      </div>
      <div class="bg-white rounded-lg shadow-md p-4 mb-4">
        <div ref="strategyContainerRef">
          <apexchart
            ref="strategyChartRef"
            type="bar"
            height="320"
            width="100%"
            :options="strategyChartOptions"
            :series="strategyChartSeries"
          />
        </div>
      </div>
      <div class="bg-white rounded-lg shadow-md p-4">
        <n-data-table
          :columns="strategyTableColumns"
          :data="strategyDistributionTableData"
          :bordered="false"
          size="small"
          :row-key="(row) => row.isTotal ? '__total__' : row.isParent ? row.adAccount : `${row.adAccount}||${row.adType}`"
          default-expand-all
          :row-class-name="(row) => row.isTotal ? 'strategy-total-row' : ''"
        />
      </div>
    </section>

  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, h } from 'vue';
import { NDataTable } from 'naive-ui';
import { computeAdStrategyDistribution } from '@/utils/dataProcessor';

const props = defineProps({
  filteredData: { type: Array, required: true },
  activeTab: { type: String, default: 'overview' },
});

// ── Constants ─────────────────────────────────────────────────────────────────

const CHANNEL_NAME_MAP = {
  MOMO: 'momo購物', SHOPEE: '蝦皮', PCHOME: 'PChome',
  OFFICIAL_BH: 'BH官網', OFFICIAL_HOW: 'HOW官網',
  BH: 'BH', '好好運動': '好好運動', OTHER: '其他', ALL: '全通路',
};
const CHANNEL_COLOR_MAP = {
  MOMO: '#e53e3e', SHOPEE: '#f97316', PCHOME: '#3b82f6',
  OFFICIAL_BH: '#10b981', OFFICIAL_HOW: '#8b5cf6',
  BH: '#14b8a6', '好好運動': '#a855f7', OTHER: '#94a3b8', ALL: '#6b7280',
};
const TYPE_COLOR_MAP = {
  CONVERSION: '#7c3aed', TRAFFIC: '#047857', PMAX: '#b45309',
  KEYWORD: '#0369a1', AWARENESS: '#64748b', LEADS: '#0f766e',
};
const TYPE_LABEL_MAP = {
  CONVERSION: '轉換', TRAFFIC: '流量', PMAX: 'PMAX',
  KEYWORD: '關鍵字', AWARENESS: '曝光', LEADS: '名單',
};

// ── Top spend chart ───────────────────────────────────────────────────────────

const spendByAccount = computed(() => {
  const map = {};
  props.filteredData.forEach(item => {
    const key = item.adAccount || '未知';
    map[key] = (map[key] || 0) + (item.actualSpend || 0);
  });
  return map;
});

const channelByAccount = computed(() => {
  const map = {};
  props.filteredData.forEach(item => {
    const key = item.adAccount || '未知';
    if (!map[key]) map[key] = item.targetChannel || 'ALL';
  });
  return map;
});

// Descending so highest spender appears at the top of the horizontal bar chart
const sortedAccounts = computed(() =>
  Object.entries(spendByAccount.value)
    .sort((a, b) => b[1] - a[1])
    .map(([acct]) => acct)
);

const topChartHeight = computed(() =>
  Math.max(200, sortedAccounts.value.length * 36 + 80)
);

const totalSpend = computed(() =>
  Object.values(spendByAccount.value).reduce((s, v) => s + v, 0)
);

const channelSpendTotals = computed(() => {
  const totals = {};
  Object.entries(spendByAccount.value).forEach(([acct, spend]) => {
    const ch = channelByAccount.value[acct] || 'ALL';
    totals[ch] = (totals[ch] || 0) + spend;
  });
  return totals;
});

// Sorted channel entries for the custom legend (highest spend first)
const customLegendEntries = computed(() =>
  Object.entries(channelSpendTotals.value).sort((a, b) => b[1] - a[1])
);

const topChartSeries = computed(() => [{
  name: '廣告費',
  data: sortedAccounts.value.map(acct => spendByAccount.value[acct]),
}]);

const topChartOptions = computed(() => ({
  chart: {
    type: 'bar',
    toolbar: { show: false },
    animations: { enabled: false },
  },
  plotOptions: {
    bar: {
      horizontal: true,
      distributed: true,
      dataLabels: { position: 'top' },
      barHeight: '70%',
    },
  },
  // distributed: true assigns each bar a color from this array by index
  colors: sortedAccounts.value.map(acct =>
    CHANNEL_COLOR_MAP[channelByAccount.value[acct]] || '#94a3b8'
  ),
  dataLabels: {
    enabled: true,
    formatter: (val) => `NT$ ${Math.round(val).toLocaleString('zh-TW')}`,
    offsetX: 5,
    style: { fontSize: '11px', colors: ['#374151'] },
    background: { enabled: false },
  },
  legend: {
    show: true,
    customLegendItems: customLegendEntries.value.map(([ch, spend]) => {
      const pct = totalSpend.value > 0 ? ((spend / totalSpend.value) * 100).toFixed(1) : '0.0';
      return `${CHANNEL_NAME_MAP[ch] || ch}（${pct}%）`;
    }),
    markers: {
      fillColors: customLegendEntries.value.map(([ch]) => CHANNEL_COLOR_MAP[ch] || '#94a3b8'),
    },
    fontSize: '12px',
    position: 'bottom',
    horizontalAlign: 'center',
  },
  // xaxis.categories = the category labels shown on the left (account names)
  xaxis: {
    categories: sortedAccounts.value,
    labels: {
      formatter: (v) => `${(v / 1000).toFixed(0)}k`,
      style: { fontSize: '11px' },
    },
  },
  yaxis: {
    labels: { style: { fontSize: '11px' } },
  },
  tooltip: {
    custom: ({ dataPointIndex }) => {
      const acct = sortedAccounts.value[dataPointIndex];
      const ch = channelByAccount.value[acct] || 'ALL';
      const spend = spendByAccount.value[acct] || 0;
      return `<div style="padding:8px;font-size:13px;line-height:1.6">
        <b>${acct}</b><br/>
        通路：${CHANNEL_NAME_MAP[ch] || ch}<br/>
        廣告費：NT$ ${spend.toLocaleString('zh-TW')}
      </div>`;
    },
  },
  grid: { padding: { right: 120 } },
}));

// ── Strategy distribution chart ───────────────────────────────────────────────

const strategyDistribution = computed(() =>
  computeAdStrategyDistribution(props.filteredData)
);

const strategyAccounts = computed(() =>
  [...new Set(strategyDistribution.value.map(r => r.adAccount))]
);

const strategyTypes = computed(() =>
  [...new Set(strategyDistribution.value.map(r => r.adType))]
);

const strategyChartSeries = computed(() =>
  strategyTypes.value.map(type => ({
    name: TYPE_LABEL_MAP[type] || type,
    data: strategyAccounts.value.map(acct => {
      const row = strategyDistribution.value.find(r => r.adAccount === acct && r.adType === type);
      return row ? row.spend : 0;
    }),
  }))
);

const strategyChartOptions = computed(() => ({
  chart: {
    type: 'bar',
    stacked: true,
    toolbar: { show: false },
    animations: { enabled: false },
  },
  plotOptions: {
    bar: { horizontal: false, columnWidth: '60%' },
  },
  colors: strategyTypes.value.map(t => TYPE_COLOR_MAP[t] || '#94a3b8'),
  xaxis: {
    categories: strategyAccounts.value,
    labels: { rotate: -15, style: { fontSize: '11px' } },
  },
  yaxis: {
    labels: { formatter: (v) => `${(v / 1000).toFixed(0)}k` },
  },
  legend: { position: 'bottom', horizontalAlign: 'center', fontSize: '12px' },
  tooltip: {
    shared: true,
    intersect: false,
    y: {
      formatter: (val) => val > 0 ? `NT$ ${Math.round(val).toLocaleString('zh-TW')}` : '',
    },
  },
  dataLabels: {
    enabled: true,
    formatter: (val) => val > 0 ? `NT$ ${Math.round(val / 1000)}k` : '',
    style: { fontSize: '10px' },
    background: { enabled: false },
  },
  grid: { padding: { bottom: 20 } },
}));

// ── Strategy distribution table ───────────────────────────────────────────────

const strategyDistributionTableData = computed(() => {
  const rows = strategyDistribution.value;
  if (!rows.length) return [];

  const accountMap = {};
  rows.forEach(r => {
    if (!accountMap[r.adAccount]) {
      accountMap[r.adAccount] = { adAccount: r.adAccount, isParent: true, count: 0, spend: 0, children: [] };
    }
    accountMap[r.adAccount].count += r.count;
    accountMap[r.adAccount].spend += r.spend;
    accountMap[r.adAccount].children.push({ ...r, isChild: true });
  });

  const parents = Object.values(accountMap).sort((a, b) => b.spend - a.spend);
  const totalCount = parents.reduce((s, r) => s + r.count, 0);
  const totalSpendTable = parents.reduce((s, r) => s + r.spend, 0);

  return [
    ...parents,
    { adAccount: '合計', isTotal: true, count: totalCount, spend: totalSpendTable },
  ];
});

const formatCurrency = (amount) => {
  if (!amount && amount !== 0) return 'NT$ 0';
  return `NT$ ${Math.round(amount).toLocaleString('zh-TW')}`;
};

const strategyTableColumns = [
  {
    title: '廣告帳號 / 類型',
    key: 'label',
    render: (row) => {
      if (row.isTotal) return h('span', { class: 'font-bold' }, '合計');
      if (row.isParent) return h('span', { class: 'font-semibold text-gray-800' }, row.adAccount);
      return h('span', { class: 'text-gray-500 text-xs' }, row.adTypeLabel || row.adType);
    },
  },
  {
    title: '活動數',
    key: 'count',
    align: 'right',
    width: 80,
    render: (row) => h('span', { class: row.isTotal ? 'font-bold' : '' }, String(row.count ?? '')),
  },
  {
    title: '實際花費',
    key: 'spend',
    align: 'right',
    width: 160,
    render: (row) => h('span', { class: row.isTotal ? 'font-bold text-blue-600' : '' }, formatCurrency(row.spend)),
  },
  {
    title: '帳號佔比',
    key: 'proportion',
    align: 'right',
    width: 90,
    render: (row) => {
      if (row.isTotal || row.isParent) return '';
      return `${(row.proportion * 100).toFixed(1)}%`;
    },
  },
];

// ── v-show / resize compatibility ─────────────────────────────────────────────
// When the parent tab is hidden (display:none), the container width is 0.
// ResizeObserver fires on 0→nonzero transition and forces a chart redraw.

const topChartRef = ref(null);
const topContainerRef = ref(null);
const strategyChartRef = ref(null);
const strategyContainerRef = ref(null);

let topResizeObserver = null;
let strategyResizeObserver = null;
let topLastWidth = 0;
let strategyLastWidth = 0;

onMounted(() => {
  if (topContainerRef.value) {
    topResizeObserver = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0;
      if (width > 0 && topLastWidth === 0) {
        topChartRef.value?.chart?.updateOptions({}, false, false);
      }
      topLastWidth = width;
    });
    topResizeObserver.observe(topContainerRef.value);
  }
  if (strategyContainerRef.value) {
    strategyResizeObserver = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0;
      if (width > 0 && strategyLastWidth === 0) {
        strategyChartRef.value?.chart?.updateOptions({}, false, false);
      }
      strategyLastWidth = width;
    });
    strategyResizeObserver.observe(strategyContainerRef.value);
  }
});

onBeforeUnmount(() => {
  topResizeObserver?.disconnect();
  strategyResizeObserver?.disconnect();
});
</script>
