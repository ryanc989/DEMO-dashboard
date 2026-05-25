<template>
  <section class="mb-6">
    <!-- Section Header -->
    <div class="flex items-center gap-2 mb-3">
      <span class="w-1 h-5 bg-amber-500 rounded-full inline-block"></span>
      <h2 class="text-sm font-semibold text-amber-600 uppercase tracking-widest">廣告效率</h2>
    </div>

    <!-- 切換按鈕（僅影響圖表顯示範圍） -->
    <div class="flex items-center gap-3 mb-4">
      <div class="flex gap-1 bg-gray-100 rounded-lg p-0.5">
        <button
          v-for="btn in viewButtons"
          :key="btn.key"
          class="px-3 py-1.5 text-sm rounded-md transition-colors"
          :class="activeView === btn.key
            ? 'bg-white text-amber-700 font-semibold shadow-sm'
            : 'text-gray-500 hover:text-gray-700'"
          @click="activeView = btn.key"
        >
          {{ btn.label }}
        </button>
      </div>
      <span class="text-xs text-gray-400">圖表範圍</span>
      <span class="text-xs text-gray-300">|</span>
      <span class="text-xs text-gray-400">本月投廣共 <strong class="text-amber-700">{{ adRows.length }}</strong> 個品項</span>
    </div>

    <!-- 空資料提示 -->
    <div v-if="rows.length === 0" class="bg-white rounded-lg shadow-sm p-8 text-center text-gray-400 text-sm">
      本月無可計算廣告效率的資料（需同時有行銷資料與銷售資料）
    </div>

    <template v-else>
      <!-- Insight Cards -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
        <!-- 黃金單品 -->
        <div class="bg-white rounded-lg shadow-sm border border-amber-100 p-4">
          <div class="flex items-center gap-2 mb-2">
            <span class="text-lg">🏆</span>
            <span class="text-sm font-bold text-amber-700 cursor-default" title="業績排名前 10，且廣告費佔比低於 5% 的品項。&#10;代表「不靠廣告也賣得好」的明星商品，可考慮維持低廣告投入。">黃金單品 (Hero) ⓘ</span>
          </div>
          <div class="text-xs text-gray-500 mb-2">業績 Top 10 且廣告佔比 &lt; 5%</div>
          <div v-if="heroProducts.length === 0" class="text-xs text-gray-400">（無符合條件的品項）</div>
          <div
            v-for="p in heroProducts.slice(0, 3)"
            :key="p.productCode"
            class="flex justify-between items-center text-xs py-1 border-b border-gray-50 last:border-0"
          >
            <span class="text-gray-700 truncate flex-1 mr-2" :title="p.productName">{{ p.productName }}</span>
            <span class="text-green-600 font-semibold whitespace-nowrap">{{ formatAdRatio(p.adRatio) }}</span>
          </div>
        </div>

        <!-- 效率警示 -->
        <div class="bg-white rounded-lg shadow-sm border border-orange-100 p-4">
          <div class="flex items-center gap-2 mb-2">
            <span class="text-lg">⚡</span>
            <span class="text-sm font-bold text-orange-700 cursor-default" title="廣告費佔比超過 15% 的品項。&#10;廣告費佔業績比例偏高，需檢視是否值得繼續投放，或調整素材提高轉換率。">效率警示 (Alert) ⓘ</span>
          </div>
          <div class="text-xs text-gray-500 mb-2">廣告佔比 &gt; 15%</div>
          <div v-if="alertProducts.length === 0" class="text-xs text-green-600 font-medium">（本月無高佔比廣告）</div>
          <div
            v-for="p in alertProducts.slice(0, 3)"
            :key="p.productCode"
            class="flex justify-between items-center text-xs py-1 border-b border-gray-50 last:border-0"
          >
            <span class="text-gray-700 truncate flex-1 mr-2" :title="p.productName">{{ p.productName }}</span>
            <span class="text-red-600 font-semibold whitespace-nowrap">{{ formatAdRatio(p.adRatio) }}</span>
          </div>
        </div>

        <!-- 錢坑單品 -->
        <div class="bg-white rounded-lg shadow-sm border border-red-100 p-4">
          <div class="flex items-center gap-2 mb-2">
            <span class="text-lg">🕳️</span>
            <span class="text-sm font-bold text-red-700 cursor-default" title="業績排名後 10，且廣告費佔比超過 10% 的品項。&#10;代表「廣告費花很多但賣不好」的品項，建議優先考慮停止或大幅縮減廣告。">錢坑單品 (Drainer) ⓘ</span>
          </div>
          <div class="text-xs text-gray-500 mb-2">業績 Bottom 10 且廣告佔比 &gt; 10%</div>
          <div v-if="drainerProducts.length === 0" class="text-xs text-gray-400">（無符合條件的品項）</div>
          <div
            v-for="p in drainerProducts.slice(0, 3)"
            :key="p.productCode"
            class="flex justify-between items-center text-xs py-1 border-b border-gray-50 last:border-0"
          >
            <span class="text-gray-700 truncate flex-1 mr-2" :title="p.productName">{{ p.productName }}</span>
            <span class="text-red-600 font-semibold whitespace-nowrap">{{ formatAdRatio(p.adRatio) }}</span>
          </div>
        </div>
      </div>

      <!-- 雙軸圖表 -->
      <div class="bg-white rounded-lg shadow-sm p-4 mb-5">
        <h4 class="text-sm font-semibold text-gray-600 mb-3 cursor-default" title="藍色柱：該品項當月銷售業績&#10;黃色柱：廣告費&#10;折線：廣告佔比（廣告費÷業績），紅色菱形點代表超過 15% 警戒線">業績 vs 廣告費 / 廣告佔比 ⓘ</h4>
        <div ref="chartContainerRef">
          <apexchart
            ref="chartRef"
            type="bar"
            height="340"
            width="100%"
            :options="chartOptions"
            :series="chartSeries"
          />
        </div>
      </div>

      <!-- 詳細數據清單：列出所有本月有廣告費的品項 -->
      <div class="bg-white rounded-lg shadow-sm p-4">
        <div class="flex items-center justify-between mb-3">
          <h4 class="text-sm font-semibold text-gray-600">單品廣告效率詳細</h4>
          <span class="text-xs text-gray-400">共 {{ adRows.length }} 個品項（含所有本月投廣產品）</span>
        </div>
        <n-data-table
          :columns="tableColumns"
          :data="adRows"
          :pagination="{ pageSize: 20 }"
          :row-key="row => row.productCode"
          size="small"
          scroll-x="780"
        />
      </div>
    </template>
  </section>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, h } from 'vue';
import { NDataTable, NProgress } from 'naive-ui';
import { extractProductCode } from '@/utils/dataProcessor';

// Props
const props = defineProps({
  /** computeAdEfficiency() 回傳的完整列表（已按業績降序排列） */
  rows: {
    type: Array,
    default: () => [],
  },
  /** { productCode: targetQuantity } 當月目標銷量 Map */
  estimatesMap: {
    type: Object,
    default: () => ({}),
  },
});

// ── 視圖切換 ─────────────────────────────────────────────────────────────────

const viewButtons = [
  { key: 'top10',    label: 'Top 10 業績' },
  { key: 'top20',    label: 'Top 20 業績' },
  { key: 'bottom10', label: 'Bottom 10 業績' },
];

const activeView = ref('top10');

/** 所有本月有廣告費的產品（用於詳細清單） */
const adRows = computed(() =>
  props.rows.filter(p => p.adSpend > 0)
);

/** 圖表顯示範圍（受切換按鈕控制）— 基準為業績 rows，方便比較高低業績 */
const displayedData = computed(() => {
  const data = props.rows;
  if (activeView.value === 'top10')    return data.slice(0, 10);
  if (activeView.value === 'top20')    return data.slice(0, 20);
  if (activeView.value === 'bottom10') return [...data].slice(-10).reverse();
  return data.slice(0, 10);
});

// ── Insight 卡片計算 ──────────────────────────────────────────────────────────

const top10Codes = computed(() =>
  new Set(props.rows.slice(0, 10).map(p => p.productCode))
);

const bottom10Codes = computed(() => {
  const all = props.rows;
  return new Set(all.slice(Math.max(0, all.length - 10)).map(p => p.productCode));
});

/** 黃金單品：Top 10 且廣告佔比 < 5% */
const heroProducts = computed(() =>
  props.rows.filter(p => top10Codes.value.has(p.productCode) && p.adRatio < 0.05)
);

/** 效率警示：廣告佔比 > 15% */
const alertProducts = computed(() =>
  [...props.rows].filter(p => p.adRatio > 0.15)
    .sort((a, b) => b.adRatio - a.adRatio)
);

/** 錢坑單品：Bottom 10 且廣告佔比 > 10% */
const drainerProducts = computed(() =>
  props.rows.filter(p => bottom10Codes.value.has(p.productCode) && p.adRatio > 0.10)
);

// ── 格式化工具 ────────────────────────────────────────────────────────────────

const formatCurrency = (v) => {
  if (!v && v !== 0) return 'NT$ 0';
  return `NT$ ${Math.round(v).toLocaleString('zh-TW')}`;
};

const formatAdRatio = (v) => {
  if (v === null || v === undefined) return '—';
  return `${(v * 100).toFixed(1)}%`;
};

// ── 雙軸圖表 (ApexCharts mixed bar + line) ────────────────────────────────────

// Pre-computes all arrays from displayedData in one pass to keep series & options aligned
const chartBase = computed(() => {
  const data = displayedData.value;
  const labels   = data.map(p => { const n = p.productName || p.productCode; return n.length > 12 ? n.slice(0, 12) + '…' : n; });
  const revenues = data.map(p => Math.round(p.salesRevenue));
  const adSpends = data.map(p => Math.round(p.adSpend));
  const ratios   = data.map(p => parseFloat((p.adRatio * 100).toFixed(1)));
  return { labels, revenues, adSpends, ratios };
});

const chartSeries = computed(() => [
  { name: '總業績',   type: 'bar',  data: chartBase.value.revenues },
  { name: '廣告費',   type: 'bar',  data: chartBase.value.adSpends },
  { name: '廣告佔比%', type: 'line', data: chartBase.value.ratios },
]);

const chartOptions = computed(() => {
  const { labels, ratios } = chartBase.value;
  return {
    chart: { type: 'bar', toolbar: { show: false }, animations: { enabled: false } },
    colors: ['#3b82f6', '#f59e0b', '#f59e0b'],
    stroke: { width: [0, 0, 2], curve: 'straight' },
    fill:   { opacity: [1, 1, 0] },
    plotOptions: {
      bar: { columnWidth: '60%', borderRadius: 3, borderRadiusApplication: 'end' },
    },
    // Data labels only on the line series (index 2) showing the % value
    dataLabels: {
      enabled: true,
      enabledOnSeries: [2],
      formatter: (val) => `${val}%`,
      style: { fontSize: '9px', colors: ['#78716c'] },
      background: { enabled: false },
      offsetY: -6,
    },
    // Per-point marker: red (larger) when ad ratio > 15%, amber otherwise
    markers: {
      size: 5,
      discrete: ratios.map((r, i) => ({
        seriesIndex: 2,
        dataPointIndex: i,
        size: r > 15 ? 8 : 5,
        fillColor:   r > 15 ? '#ef4444' : '#f59e0b',
        strokeColor: r > 15 ? '#ef4444' : '#f59e0b',
      })),
    },
    legend: { show: true, position: 'top', horizontalAlign: 'right', fontSize: '11px' },
    xaxis: {
      categories: labels,
      labels: { rotate: -35, style: { fontSize: '10px' } },
    },
    yaxis: [
      {
        seriesName: '總業績',
        labels: { formatter: (v) => `${(v / 1000).toFixed(0)}k`, style: { fontSize: '10px' } },
        title: { text: '金額 (NT$)', style: { fontSize: '10px', fontWeight: 400 } },
      },
      {
        seriesName: '廣告費',
        show: false, // shares the left axis scale with 總業績
      },
      {
        seriesName: '廣告佔比%',
        opposite: true,
        labels: { formatter: (v) => `${v}%`, style: { fontSize: '10px' } },
        title: { text: '佔比 %', style: { fontSize: '10px', fontWeight: 400 } },
      },
    ],
    tooltip: {
      shared: true,
      intersect: false,
      y: {
        formatter: (val, { seriesIndex }) =>
          seriesIndex === 2 ? `${val}%` : `NT$ ${(val || 0).toLocaleString('zh-TW')}`,
      },
    },
    grid: { padding: { bottom: 20 } },
  };
});

// v-show compatibility: ResizeObserver detects width 0→nonzero when tab becomes visible
const chartRef = ref(null);
const chartContainerRef = ref(null);
let _resizeObserver = null;
let _lastWidth = 0;

onMounted(() => {
  if (!chartContainerRef.value) return;
  _resizeObserver = new ResizeObserver((entries) => {
    const width = entries[0]?.contentRect.width ?? 0;
    if (width > 0 && _lastWidth === 0) {
      chartRef.value?.chart?.updateOptions({}, false, false);
    }
    _lastWidth = width;
  });
  _resizeObserver.observe(chartContainerRef.value);
});

onBeforeUnmount(() => {
  _resizeObserver?.disconnect();
});

/** 供父層側邊欄切換後呼叫 resize */
function resizeChart() {
  chartRef.value?.chart?.updateOptions({}, false, false);
}

defineExpose({ resizeChart });

// ── 表格欄位 ──────────────────────────────────────────────────────────────────

const tableColumns = computed(() => [
  {
    title: '產品名稱',
    key: 'productName',
    width: 260,
    ellipsis: { tooltip: true },
    render: row => h('span', { class: 'text-xs text-gray-800', title: row.productName }, row.productName),
  },
  {
    title: '總業績',
    key: 'salesRevenue',
    width: 130,
    sorter: (a, b) => a.salesRevenue - b.salesRevenue,
    render: row => h('span', { class: 'text-xs font-semibold text-gray-700' }, formatCurrency(row.salesRevenue)),
  },
  {
    title: '廣告費',
    key: 'adSpend',
    width: 120,
    sorter: (a, b) => a.adSpend - b.adSpend,
    render: row => h('span', { class: 'text-xs text-gray-600' }, formatCurrency(row.adSpend)),
  },
  {
    title: () => h('span', { title: '廣告費 ÷ 銷售業績。數值越低代表廣告效率越高。\n優 < 5%｜預警 5–15%｜危險 > 15%', style: 'cursor:default;border-bottom:1px dashed #9ca3af;' }, '廣告佔比 % ⓘ'),
    key: 'adRatio',
    width: 110,
    sorter: (a, b) => a.adRatio - b.adRatio,
    render: row => {
      const pct = row.adRatio * 100;
      const cls = row.adLabel === 'danger'
        ? 'bg-red-100 text-red-700 border-red-200'
        : row.adLabel === 'warning'
          ? 'bg-orange-100 text-orange-700 border-orange-200'
          : 'bg-green-100 text-green-700 border-green-200';
      const label = row.adLabel === 'danger' ? '危險'
        : row.adLabel === 'warning' ? '預警' : '優';
      return h('div', { class: 'flex items-center gap-1.5' }, [
        h('span', { class: `text-xs font-bold ${pct > 15 ? 'text-red-600' : pct >= 5 ? 'text-orange-600' : 'text-green-700'}` },
          `${pct.toFixed(1)}%`),
        h('span', { class: `text-[10px] px-1.5 py-0.5 rounded-full border font-medium ${cls}` }, label),
      ]);
    },
  },
  {
    title: () => h('span', { title: 'Return on Ad Spend（廣告投資報酬率）\n計算：銷售業績 ÷ 廣告費\n綠色 > 15｜黃色 5–15｜紅色 < 5', style: 'cursor:default;border-bottom:1px dashed #9ca3af;' }, 'ROAS ⓘ'),
    key: 'roas',
    width: 90,
    sorter: (a, b) => (a.roas ?? -1) - (b.roas ?? -1),
    render: row => {
      if (row.roas === null) return h('span', { class: 'text-xs text-gray-400' }, 'N/A');
      const color = row.roasStatus === 'good' ? '#16a34a'
        : row.roasStatus === 'warning' ? '#d97706' : '#dc2626';
      return h('span', { style: `color:${color};font-size:12px;font-weight:700;` },
        row.roas.toFixed(2));
    },
  },
  {
    title: () => h('span', { title: '實際銷售數量 ÷ 廣告編排表中設定的目標數量\n綠色 ≥ 100%｜黃色 ≥ 50%｜灰色 < 50%\n未設定目標者顯示「未設定」', style: 'cursor:default;border-bottom:1px dashed #9ca3af;' }, '銷量達成 (實際/目標) ⓘ'),
    key: 'salesProgress',
    width: 180,
    sorter: (a, b) => {
      const tA = props.estimatesMap[extractProductCode(a.productCode) || a.productCode];
      const tB = props.estimatesMap[extractProductCode(b.productCode) || b.productCode];
      const pA = tA > 0 ? (a.actualQuantity || 0) / tA : -1;
      const pB = tB > 0 ? (b.actualQuantity || 0) / tB : -1;
      return pA - pB;
    },
    render: row => {
      const shortCode = extractProductCode(row.productCode) || row.productCode;
      const target = props.estimatesMap[shortCode];
      const actual = row.actualQuantity || 0;

      if (!target || target <= 0) {
        return h('span', { class: 'text-xs text-gray-400' }, '未設定');
      }

      const displayPct = parseFloat(((actual / target) * 100).toFixed(1));
      const barPct = Math.min(displayPct, 100);

      // 顏色邏輯
      let color;
      if (displayPct >= 100) {
        color = '#10b981'; // 綠色 Success
      } else if (displayPct >= 50) {
        color = '#f59e0b'; // 黃色 Warning
      } else {
        color = '#9ca3af'; // 灰色 Critical (低於50%)
      }

      return h('div', { style: 'display:flex;flex-direction:column;gap:2px;' }, [
        h('div', { style: 'display:flex;justify-content:space-between;align-items:center;' }, [
          h('span', { style: 'font-size:11px;color:#374151;font-weight:600;' },
            `${actual} / ${target}`),
          h('span', {
            style: `font-size:10px;font-weight:700;color:${color};`
          }, `${displayPct}%`),
        ]),
        h(NProgress, {
          type: 'line',
          percentage: barPct,
          color,
          railColor: '#e5e7eb',
          height: 6,
          showIndicator: false,
        }),
      ]);
    },
  },
]);
</script>
