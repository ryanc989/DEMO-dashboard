<template>
  <div class="border border-gray-100 rounded-lg p-3 hover:border-blue-200 hover:shadow-sm transition-all">
    <!-- City header -->
    <div class="flex items-center gap-2 mb-1.5">
      <span class="w-5 h-5 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
        {{ rank }}
      </span>
      <span class="font-medium text-gray-800 text-sm truncate">{{ city }}</span>
      <span class="ml-auto text-xs text-gray-400 shrink-0">{{ formatRevenue(totalRevenue) }}</span>
    </div>

    <!-- Province share bar -->
    <div class="flex items-center gap-2 mb-2">
      <div class="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div
          class="h-full bg-blue-400 rounded-full"
          :style="{ width: `${(shareRatio * 100).toFixed(1)}%` }"
        />
      </div>
      <span class="text-xs text-gray-400 shrink-0 w-10 text-right">{{ (shareRatio * 100).toFixed(1) }}%</span>
    </div>

    <div v-if="products.length" ref="containerRef">
      <apexchart
        ref="chartRef"
        type="bar"
        :height="250"
        width="100%"
        :options="chartOptions"
        :series="series"
      />
    </div>
    <div v-else class="flex items-center justify-center text-gray-300 text-xs" style="height: 80px;">
      無資料
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';

const props = defineProps({
  rank:         { type: Number, required: true },
  city:         { type: String, required: true },
  totalRevenue: { type: Number, default: 0 },
  shareRatio:   { type: Number, default: 0 },
  products:     { type: Array,  default: () => [] },
});

const emit = defineEmits(['selectProduct']);

const chartRef     = ref(null);
const containerRef = ref(null);

function formatRevenue(val) {
  if (val >= 10000) return `${(val / 10000).toFixed(1)}萬`;
  return `${Math.round(val).toLocaleString()}`;
}

function formatCurrency(v) {
  return `NT$ ${Math.round(v || 0).toLocaleString('zh-TW')}`;
}

function esc(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function formatGrowthRate(val) {
  if (val === null || val === undefined) return 'N/A';
  if (val > 999)  return '>999%';
  if (val < -999) return '<-999%';
  const abs = Math.round(Math.abs(val));
  return val >= 0 ? `↑${abs}%` : `↓${abs}%`;
}

// 6-step emerald heat scale — near-white (trace) → deep (monopoly)
function penetrationColor(p) {
  if (p < 0.08) return '#d1fae5';
  if (p < 0.15) return '#6ee7b7';
  if (p < 0.25) return '#34d399';
  if (p < 0.40) return '#059669';
  if (p < 0.60) return '#065f46';
  return '#022c22';
}

const series = computed(() => [{
  data: props.products.map(p => Math.round(p.revenue)),
}]);

const chartOptions = computed(() => {
  const colors = props.products.map(p => penetrationColor(p.penetration));
  const categories = props.products.map(p => {
    const c = String(p.code || p.name || '');
    return c.length > 10 ? `${c.slice(0, 10)}…` : c;
  });

  return {
    chart: {
      type: 'bar',
      toolbar: { show: false },
      animations: { enabled: false },
      events: {
        dataPointSelection(_evt, _ctx, cfg) {
          const p = props.products[cfg.dataPointIndex];
          if (p) emit('selectProduct', { code: p.code, name: p.name });
        },
      },
    },
    colors,
    plotOptions: {
      bar: {
        horizontal: true,
        distributed: true,
        barHeight: '65%',
        borderRadius: 3,
        dataLabels: { position: 'top' },
      },
    },
    dataLabels: {
      enabled: true,
      formatter(_val, opts) {
        const p = props.products[opts.dataPointIndex];
        return p ? `${(p.penetration * 100).toFixed(1)}%` : '';
      },
      offsetX: 5,
      style: {
        fontSize: '11px',
        fontFamily: 'inherit',
        fontWeight: '600',
        colors: ['#374151'],
      },
    },
    xaxis: {
      categories,
      labels: { show: false },
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: {
      labels: {
        style: {
          fontSize: '13px',
          fontFamily: 'inherit',
          fontWeight: '700',
          colors: ['#374151'],
        },
        maxWidth: 85,
      },
    },
    tooltip: {
      custom({ dataPointIndex }) {
        const pt = props.products[dataPointIndex];
        if (!pt) return '';
        const momStr = formatGrowthRate(pt.mom);
        const yoyStr = formatGrowthRate(pt.yoy);
        const momColor = pt.mom === null ? '#9ca3af' : pt.mom >= 0 ? '#059669' : '#dc2626';
        const yoyColor = pt.yoy === null ? '#9ca3af' : pt.yoy >= 0 ? '#059669' : '#dc2626';
        return `<div style="padding:8px 12px;font-size:12px;line-height:1.9;">
          <div style="font-weight:600;border-bottom:1px solid #e5e7eb;padding-bottom:3px;margin-bottom:3px;">${esc(pt.name)}</div>
          <div style="color:#6b7280;">代碼：<span style="color:#1f2937;font-weight:500;">${esc(pt.code)}</span></div>
          <div style="color:#6b7280;">滲透率：<span style="color:#059669;font-weight:600;">${(pt.penetration * 100).toFixed(1)}%</span></div>
          <div style="color:#6b7280;">MoM：<span style="color:${momColor};font-weight:600;">${momStr}</span></div>
          <div style="color:#6b7280;">YoY：<span style="color:${yoyColor};font-weight:600;">${yoyStr}</span></div>
          <div style="color:#6b7280;">營收：<span style="color:#1f2937;font-weight:500;">${formatCurrency(pt.revenue)}</span></div>
          <div style="color:#6b7280;">數量：<span style="color:#1f2937;font-weight:500;">${(pt.qty || 0).toLocaleString('zh-TW')} 件</span></div>
        </div>`;
      },
    },
    legend: { show: false },
    grid: {
      padding: { right: 40, top: -10, bottom: -5 },
      xaxis: { lines: { show: false } },
      yaxis: { lines: { show: false } },
    },
    states: {
      hover:  { filter: { type: 'darken', value: 0.08 } },
      active: { filter: { type: 'darken', value: 0.15 } },
    },
  };
});

// ResizeObserver for v-show compatibility (width 0 → non-zero forces repaint)
let resizeObserver = null;
let lastWidth = 0;

onMounted(() => {
  if (!containerRef.value) return;
  resizeObserver = new ResizeObserver((entries) => {
    const width = entries[0]?.contentRect.width ?? 0;
    if (width > 0 && lastWidth === 0) {
      chartRef.value?.chart?.updateOptions({}, false, false);
    }
    lastWidth = width;
  });
  resizeObserver.observe(containerRef.value);
});

onBeforeUnmount(() => resizeObserver?.disconnect());
</script>
