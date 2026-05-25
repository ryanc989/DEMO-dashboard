<template>
  <div class="bg-white rounded-lg shadow-md p-4">
    <!-- Header row: tabs + right-side controls -->
    <div class="flex items-center justify-between mb-4">
      <div class="flex gap-1">
        <button
          v-for="tab in TABS"
          :key="tab.value"
          @click="activeTab = tab.value"
          :title="tab.tooltip"
          :class="[
            'px-3 py-1 rounded-full text-sm font-medium border transition-all',
            activeTab === tab.value
              ? tab.value === 'mainline'
                ? 'bg-red-600 text-white border-red-600 shadow-sm'
                : 'bg-blue-600 text-white border-blue-600 shadow-sm'
              : 'bg-white text-gray-600 border-gray-300 hover:border-blue-400 hover:text-blue-600',
          ]"
        >{{ tab.label }}</button>
      </div>

      <!-- MoM / WoW toggle — only for non-top tabs -->
      <div v-if="activeTab !== 'top'" class="flex gap-1">
        <button
          v-for="m in METRICS"
          :key="m.value"
          @click="$emit('update:metric', m.value)"
          :class="[
            'px-2.5 py-1 rounded text-xs font-medium border transition-all',
            metric === m.value
              ? 'bg-gray-700 text-white border-gray-700'
              : 'bg-white text-gray-500 border-gray-300 hover:border-gray-500 hover:text-gray-700',
          ]"
        >{{ m.label }}</button>
      </div>
      <span v-else class="text-xs text-gray-400">
        點擊產品列 → 在產品分析中開啟（可累加最多 4 個）
      </span>
    </div>

    <!-- 主力衰退：空狀態提示 -->
    <div
      v-if="activeTab === 'mainline' && activeRows.length === 0"
      class="py-8 text-center text-sm text-gray-400"
    >
      目前無主力品項（佔比 ≥ 3%）出現明顯衰退（{{ metricTag }} ≤ −10%）
    </div>

    <NDataTable
      v-else
      :columns="tableColumns"
      :data="activeRows"
      :pagination="false"
      :row-props="rowProps"
    />
  </div>
</template>

<script setup>
import { h, ref, computed } from 'vue';
import { NDataTable } from 'naive-ui';

const props = defineProps({
  rows:             { type: Array, required: true },
  growthRows:       { type: Array, default: () => [] },
  declineRows:      { type: Array, default: () => [] },
  mainlineRows:     { type: Array, default: () => [] },
  metric:           { type: String, default: 'mom' }, // 'mom' | 'wow'
});

const emit = defineEmits(['row-click', 'update:metric']);

const TABS = [
  { value: 'top',      label: '銷量 Top 10',  tooltip: '本期銷售數量前 10 名產品，依營收高低排序' },
  { value: 'growth',   label: '成長 Top 10',  tooltip: '本期 vs 對照期（MoM/WoW）數量成長率前 10 名；對照期數量 ≥ 5 才列入，排除微量雜訊' },
  { value: 'decline',  label: '衰退 Top 10',  tooltip: '本期 vs 對照期（MoM/WoW）數量衰退率前 10 名；對照期數量 ≥ 5 才列入，排除微量雜訊' },
  { value: 'mainline', label: '主力衰退',      tooltip: '本期營收佔比 ≥ 3% 的主力品，且 MoM/WoW 數量衰退 ≥ 10%；佔比越高代表影響越大，需優先關注' },
];

const METRICS = [
  { value: 'mom', label: 'MoM' },
  { value: 'wow', label: 'WoW' },
];

const activeTab = ref('top');

const activeRows = computed(() => {
  if (activeTab.value === 'growth')   return props.growthRows;
  if (activeTab.value === 'decline')  return props.declineRows;
  if (activeTab.value === 'mainline') return props.mainlineRows;
  return props.rows;
});

function formatCurrency(amount) {
  if (!amount && amount !== 0) return 'NT$ 0';
  return `NT$ ${Math.round(amount).toLocaleString('zh-TW')}`;
}

function renderRate(row) {
  if (row.mom === null || row.mom === undefined)
    return h('span', { style: 'color:#9ca3af' }, 'N/A');
  const sign  = row.mom > 0 ? '+' : '';
  const color = row.mom > 0 ? '#16a34a' : row.mom < 0 ? '#dc2626' : '#6b7280';
  return h('span', { style: `color:${color};font-weight:600` }, `${sign}${row.mom}%`);
}

function renderChannels(row) {
  if (!row.topChannels) return '-';
  const parts  = row.topChannels.split(',');
  const alphas = [0.8, 0.45, 0.2];
  return h('span', {}, parts.map((part, i) =>
    h('span', {
      style: `display:inline-block;margin-right:4px;padding:1px 6px;border-radius:4px;font-size:12px;` +
             `background:rgba(59,130,246,${alphas[i] ?? 0.15});` +
             `color:${(alphas[i] ?? 0.15) >= 0.5 ? '#1e3a8a' : '#1d4ed8'};white-space:nowrap;`,
    }, part)
  ));
}

function renderBrand(row) {
  return row.brand
    ? h('span', {
        style: 'display:inline-block;padding:1px 8px;border-radius:999px;font-size:12px;' +
               'background:rgba(168,85,247,0.12);color:#6d28d9;font-weight:500;',
      }, row.brand)
    : h('span', { style: 'color:#9ca3af' }, '-');
}

const metricTag = computed(() => props.metric === 'wow' ? 'WoW' : 'MoM');

const rateColTitle = computed(() => {
  if (activeTab.value === 'mainline') return `衰退率 (${metricTag.value})`;
  return `${activeTab.value === 'decline' ? '衰退率' : '成長率'} (${metricTag.value})`;
});

const colName     = { title: '產品名稱', key: 'name', width: 300 };
const colRevenue  = { title: '營收',   key: 'revenue', render: (row) => formatCurrency(row.revenue) };
const colChannels = { title: '通路',   key: 'topChannels', render: renderChannels };
const colBrand    = { title: '品牌',   key: 'brand', render: renderBrand };
const colQty      = { title: '數量',   key: 'qty' };
const colShare    = { title: '佔比',   key: 'share', render: (row) => `${row.share}%` };
const colMom      = {
  title: 'MoM (數量)', key: 'mom',
  render: (row) => {
    if (row.mom === null || row.mom === undefined)
      return h('span', { style: 'color:#9ca3af' }, 'N/A');
    const sign  = row.mom > 0 ? '+' : '';
    const color = row.mom > 0 ? '#16a34a' : row.mom < 0 ? '#dc2626' : '#6b7280';
    return h('span', { style: `color:${color};font-weight:500` }, `${sign}${row.mom}%`);
  },
};

const colQtyCompare = computed(() => ({
  title: `數量對照 (${metricTag.value})`,
  key: 'priorQty',
  render: (row) => {
    const delta = row.qty - (row.priorQty ?? 0);
    const sign  = delta > 0 ? '+' : '';
    const color = delta > 0 ? '#16a34a' : delta < 0 ? '#dc2626' : '#6b7280';
    return h('span', { style: 'display:inline-flex;flex-direction:column;line-height:1.3' }, [
      h('span', {}, `${row.priorQty ?? 0} → ${row.qty}`),
      h('span', { style: `font-size:11px;color:${color};font-weight:600` }, `${sign}${delta}`),
    ]);
  },
}));

// 主力衰退：佔比欄加紅色強調
const colShareAlert = {
  title: '佔比',
  key: 'share',
  render: (row) => h('span', { style: 'color:#dc2626;font-weight:600' }, `${row.share}%`),
};

const tableColumns = computed(() => {
  if (activeTab.value === 'top') {
    return [colName, colRevenue, colChannels, colBrand, colQty, colMom, colShare];
  }
  const rateCol = {
    title: rateColTitle.value,
    key: 'mom',
    width: 130,
    render: renderRate,
  };
  if (activeTab.value === 'mainline') {
    // 佔比置前，更直觀看到「這個品多重要」
    return [colName, colShareAlert, rateCol, colQtyCompare.value, colQty, colRevenue, colChannels, colBrand];
  }
  return [colName, rateCol, colQtyCompare.value, colQty, colRevenue, colChannels, colBrand, colShare];
});

function rowProps(row) {
  const data  = activeRows.value;
  const idx   = data.indexOf(row);
  const alpha = parseFloat((0.18 - idx * 0.014).toFixed(3));
  const isMainline = activeTab.value === 'mainline';
  return {
    style: `background-color: rgba(${isMainline ? '239,68,68' : '59,130,246'},${alpha}); cursor: pointer;`,
    onClick: () => emit('row-click', row.name),
    title: '點擊在產品分析中開啟（可累加最多 4 個）',
  };
}
</script>
