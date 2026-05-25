import { ref, reactive, computed, onMounted, watch } from 'vue';
import { normalizeChannelName } from '@/utils/dataProcessor';
import { calculateTop10 } from '@/utils/calculations';
import { computeGrowthByDateButton, computePeriods } from '@/utils/periodCalculations';
import { useDashboardStore } from '@/stores/dashboard';
import { useDataSourcesStore } from '@/stores/dataSources';
import { CORE_CHANNELS, BRAND_LIST } from '@/utils/constants';

// ===== Module-level constants =====

export const CHANNEL_NORMALIZE_MAP = {
  'MOMO':         { label: 'MOMO',     variants: ['MOMO', 'Momo購物網', 'Ec-Momo', 'momo購物', 'Momo', 'mo寄倉'] },
  'PCHOME':       { label: 'PCHOME',   variants: ['PCHOME', 'PChome 24h', 'Ec-Pchome', 'P購', 'PC24', 'PChome', 'PC寄倉'] },
  'SHOPEE':       { label: '蝦皮',      variants: ['SHOPEE', '蝦皮', 'Shopee', '蝦皮購物', 'Shopee 24h'] },
  'OFFICIAL_BH':  { label: 'BH官網',   variants: ['BH官網', 'Official Web', '官網', 'BH-Online', 'Official_BH', 'I-BH'] },
  'OFFICIAL_HOW': { label: '好好運動', variants: ['好好運動', 'Official_How', 'HOW', '好好'] },
  'FRIDAY':       { label: 'FRIDAY',   variants: ['Friday', '遠東'] },
  'YAHOO':        { label: 'YAHOO',    variants: ['Y購', 'Yahoo'] },
  'DONGSEN':      { label: '東森',      variants: ['東森'] },
  'OTHER':        { label: '其他',      variants: [] },
};

export const CATEGORY_CONFIG = [
  { key: 'ecom',        label: '電商', keywords: ['P購', 'PChome', 'PC24', 'Ec-Pchome', '蝦皮', 'Shopee', '環球購物', 'Friday', '遠東', 'Momo', 'momo', 'MOMO', 'Ec-Momo', 'mo寄倉', '好好運動', 'HOW', '全國電子', 'BH官網', 'Official Web', '官網', 'BH-Online', 'I-BH', '嘖嘖', 'BLADEZ官網', '誠品', 'citiesocial', '東森', 'Y購', 'Yahoo', 'PC寄倉', '全電商', '家樂福線上', '愛料理'] },
  { key: 'store',       label: '門市', keywords: ['高雄店', '台南店', '家福經國店', '竹北店', '員林店', '北屯店', '巨城店', '環球青埔店', '頭份店'] },
  { key: 'distributor', label: '經銷', keywords: ['經銷商', '沙鹿店', '達康', '花蓮店'] },
  { key: 'commercial',  label: '商用', keywords: ['商用', '電話', '外銷'] },
  { key: 'other',       label: '其他', keywords: [] },
];

const STORE_CITY_MAP = {
  '高雄店': '高雄市', '台南店': '台南市', '北屯店': '台中市',
  '員林店': '彰化縣', '竹北店': '新竹縣', '家福經國店': '台中市',
  '巨城店': '新竹市', '環球青埔店': '桃園市', '頭份店': '苗栗縣',
};

const TAG_COLORS = [
  { bg: '#fee2e2', text: '#991b1b' }, { bg: '#ffedd5', text: '#9a3412' },
  { bg: '#fef9c3', text: '#854d0e' }, { bg: '#dcfce7', text: '#166534' },
  { bg: '#dbeafe', text: '#1e40af' }, { bg: '#f3e8ff', text: '#6b21a8' },
  { bg: '#fce7f3', text: '#9d174d' }, { bg: '#e0f2fe', text: '#075985' },
];

const HOT_PRODUCT_EXCLUDE_KEYWORDS = ['收入', '費', '服務', '運費', '搬運', '安裝', '維修', '保固', '加購', '贈品', '折扣', '優惠', '點數', '禮券', '儲值'];
const HOT_PRODUCT_MIN_UNIT_PRICE = 500;

// ===== Module-level pure helpers =====

function getCategory(rawChannel) {
  if (!rawChannel) return 'other';
  const name = rawChannel.toString().trim();
  for (const cat of CATEGORY_CONFIG) {
    if (cat.keywords.some(kw => name.includes(kw))) return cat.key;
  }
  return 'other';
}

function getCity(address) {
  if (!address) return '';
  const stripped = address.replace(/^\d+/, '');
  const m = stripped.match(/^(.+?[市縣])/);
  return m ? m[1] : stripped;
}

function buildRegionTags(data) {
  const regionRevenue = {};
  let totalRev = 0;
  data.forEach(d => {
    const city = getCity(d.address);
    if (!city) return;
    const amt = Number(d.amount) || 0;
    regionRevenue[city] = (regionRevenue[city] || 0) + amt;
    totalRev += amt;
  });
  return Object.entries(regionRevenue)
    .map(([region, revenue], idx) => {
      const share = totalRev > 0 ? parseFloat(((revenue / totalRev) * 100).toFixed(1)) : 0;
      const colorSet = TAG_COLORS[idx % TAG_COLORS.length];
      return { region, share, bgColor: colorSet.bg, textColor: colorSet.text };
    })
    .sort((a, b) => b.share - a.share);
}

function buildTopProducts(data, limit = 5) {
  const productMap = {};
  let totalRev = 0;
  data.forEach(d => {
    if (!d.productCode) return;
    if (!productMap[d.productCode]) productMap[d.productCode] = { code: d.productCode, name: d.productName, revenue: 0, qty: 0 };
    const amt = Number(d.amount) || 0;
    productMap[d.productCode].revenue += amt;
    productMap[d.productCode].qty += (Number(d.quantity) || 0);
    totalRev += amt;
  });
  return Object.values(productMap)
    .map(p => ({ ...p, share: totalRev > 0 ? parseFloat(((p.revenue / totalRev) * 100).toFixed(1)) : 0 }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, limit);
}

function buildTopProductsByQty(data, limit = 5) {
  const productMap = {};
  data.forEach(d => {
    if (!d.productCode) return;
    const name = d.productName || '';
    if (HOT_PRODUCT_EXCLUDE_KEYWORDS.some(kw => name.includes(kw))) return;
    if (!productMap[d.productCode]) productMap[d.productCode] = { code: d.productCode, name, qty: 0, revenue: 0 };
    productMap[d.productCode].qty += (Number(d.quantity) || 0);
    productMap[d.productCode].revenue += (Number(d.amount) || 0);
  });
  return Object.values(productMap)
    .filter(p => p.qty > 0 && (p.revenue / p.qty) >= HOT_PRODUCT_MIN_UNIT_PRICE)
    .sort((a, b) => b.qty - a.qty)
    .slice(0, limit);
}

function buildTopCategories(data, limit = 5) {
  const catMap = {};
  let totalRev = 0;
  data.forEach(d => {
    const cat = (d.productCategory || '').trim() || '其他';
    const amt = Number(d.amount) || 0;
    if (!catMap[cat]) catMap[cat] = { category: cat, revenue: 0, qty: 0 };
    catMap[cat].revenue += amt;
    catMap[cat].qty += (Number(d.quantity) || 0);
    totalRev += amt;
  });
  return Object.values(catMap)
    .map(c => ({ ...c, share: totalRev > 0 ? parseFloat(((c.revenue / totalRev) * 100).toFixed(1)) : 0 }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, limit);
}

function buildRegionCategoryInsights(data, topN = 3) {
  const regionData = {};
  data.forEach(d => {
    const city = getCity(d.address);
    if (!city) return;
    if (!regionData[city]) regionData[city] = { city, revenue: 0, catMap: {} };
    const amt = Number(d.amount) || 0;
    regionData[city].revenue += amt;
    const cat = (d.productCategory || '').trim() || '其他';
    regionData[city].catMap[cat] = (regionData[city].catMap[cat] || 0) + amt;
  });
  const totalRev = Object.values(regionData).reduce((s, r) => s + r.revenue, 0);
  return Object.values(regionData)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, topN)
    .map((r, i) => {
      const topCat = Object.entries(r.catMap).sort((a, b) => b[1] - a[1])[0]?.[0] || '-';
      const share = totalRev > 0 ? parseFloat(((r.revenue / totalRev) * 100).toFixed(1)) : 0;
      return { city: r.city, share, topCategory: topCat, medal: ['🥇', '🥈', '🥉'][i] || '' };
    });
}

function aggregateByGranularity(dailyMap, granularity) {
  if (granularity === 'day') return dailyMap;
  const result = {};
  Object.entries(dailyMap).forEach(([date, value]) => {
    const d = new Date(date);
    let key;
    if (granularity === 'week') {
      const day = d.getUTCDay();
      const diff = d.getUTCDate() - day + (day === 0 ? -6 : 1);
      const mon = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), diff));
      key = mon.toISOString().slice(0, 10);
    } else {
      key = date.slice(0, 7);
    }
    result[key] = (result[key] || 0) + value;
  });
  return result;
}

function buildApexTooltip({ series, dataPointIndex, w }) {
  const date = w.globals.categoryLabels?.[dataPointIndex] ?? w.globals.labels?.[dataPointIndex] ?? '';
  const total = series.reduce((s, arr) => s + (arr[dataPointIndex] || 0), 0);
  const rows = series.map((arr, i) => {
    const v = arr[dataPointIndex] || 0;
    const color = w.globals.colors[i] || '#999';
    const name = w.globals.seriesNames[i] || '';
    return `<div style="display:flex;align-items:center;gap:6px"><span style="width:10px;height:10px;border-radius:50%;background:${color};flex-shrink:0;display:inline-block"></span><span>${name}：NT$ ${v.toLocaleString('zh-TW')}</span></div>`;
  }).join('');
  return `<div style="padding:8px 12px;font-size:12px;line-height:1.8"><div style="font-weight:600;margin-bottom:2px">${date}</div>${rows}<div style="border-top:1px solid #e5e7eb;margin-top:4px;padding-top:3px;font-weight:700">合計：NT$ ${total.toLocaleString('zh-TW')}</div></div>`;
}

// ===== Exported format helpers (used in template via composable) =====

export const formatCurrency = (amount) => {
  if (!amount && amount !== 0) return 'NT$ 0';
  return `NT$ ${Math.round(amount).toLocaleString('zh-TW')}`;
};

export function momYoyClass(value) {
  if (value === null || value === undefined) return 'text-gray-400';
  if (value > 0) return 'text-green-600 font-medium';
  if (value < 0) return 'text-red-600 font-medium';
  return 'text-gray-400';
}

export function formatGrowth(value) {
  if (value === null || value === undefined) return 'N/A';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(1)}%`;
}

// ===== Composable =====

export function useSalesLogic() {
  const dashboardStore = useDashboardStore();
  const dataSourcesStore = useDataSourcesStore();

  // ----- Loading state -----
  const loading = ref(true);
  const error = ref(null);
  const rawData = ref([]);

  // ----- Noise control -----
  const excludeExport = ref(false);
  function toggleExcludeExport() { excludeExport.value = !excludeExport.value; }

  // ----- Channel config (dynamic grouping thresholds, persisted to localStorage) -----
  const _LS_KEY = 'fd_channel_config';
  const _savedCfg = (() => { try { return JSON.parse(localStorage.getItem(_LS_KEY) || 'null'); } catch { return null; } })();
  const channelConfig = reactive({
    shareThreshold:  _savedCfg?.shareThreshold  ?? 3.0,
    growthThreshold: _savedCfg?.growthThreshold ?? 50.0,
  });
  watch(channelConfig, v => {
    localStorage.setItem(_LS_KEY, JSON.stringify({ shareThreshold: v.shareThreshold, growthThreshold: v.growthThreshold }));
  }, { deep: true });
  function updateChannelConfig(key, val) { channelConfig[key] = val; }

  // ----- Date range -----
  const activeDateRange = computed(() => dashboardStore.p1DateRange);

  const activeDateBoundsLabel = computed(() => {
    const range = dashboardStore.p1DateRange;
    if (!range || !range.start || !range.end) return '';
    return `${range.start} ~ ${range.end}`;
  });

  const selectedChannel = computed(() => dashboardStore.selectedChannel);
  const selectedBrand   = computed(() => dashboardStore.selectedBrand);

  const activeDatePreset = ref('thisMonth');
  const customDateRange = ref(null);
  const customPopoverShow = ref(false);

  const customLabel = computed(() => {
    if (!customDateRange.value) return '自訂';
    const fmt = (ts) => {
      const d = new Date(ts);
      return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
    };
    return `${fmt(customDateRange.value[0])} ~ ${fmt(customDateRange.value[1])}`;
  });

  const datePills = [
    { label: '本月',    value: 'thisMonth' },
    { label: '上月',    value: 'lastMonth' },
    { label: '近 7 天', value: '7days' },
    { label: '近 30 天', value: '30days' },
    { label: '近 90 天', value: '90days' },
    { label: '今年',    value: 'thisYear' },
    { label: '自訂',    value: 'custom' },
  ];

  const dateShortcuts = (() => {
    const ts = (d) => d.getTime();
    const today = () => new Date();
    const startOf = (d) => { d.setHours(0, 0, 0, 0); return d; };
    const startOfUTC = (y, m, day = 1) => new Date(Date.UTC(y, m, day)).getTime();
    const endOfUTC = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getTime();
    return [
      { label: '本週',    get() { const d = today(); const day = d.getDay(); const mon = new Date(d); mon.setDate(d.getDate() - (day === 0 ? 6 : day - 1)); return [ts(startOf(mon)), ts(startOf(today()))]; } },
      { label: '上週',    get() { const d = today(); const day = d.getDay(); const mon = new Date(d); mon.setDate(d.getDate() - (day === 0 ? 6 : day - 1) - 7); const sun = new Date(mon); sun.setDate(mon.getDate() + 6); return [ts(startOf(mon)), ts(startOf(sun))]; } },
      { label: '近 7 天', get() { const s = today(); s.setDate(s.getDate() - 6);  return [ts(startOf(s)), ts(startOf(today()))]; } },
      { label: '近 14 天', get() { const s = today(); s.setDate(s.getDate() - 13); return [ts(startOf(s)), ts(startOf(today()))]; } },
      { label: '近 30 天', get() { const s = today(); s.setDate(s.getDate() - 29); return [ts(startOf(s)), ts(startOf(today()))]; } },
      { label: '近 90 天', get() { const s = today(); s.setDate(s.getDate() - 89); return [ts(startOf(s)), ts(startOf(today()))]; } },
      { label: '本月',    get() { const d = today(); return [startOfUTC(d.getFullYear(), d.getMonth()), new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).getTime()]; } },
      { label: '上月',    get() { const d = today(); return [startOfUTC(d.getFullYear(), d.getMonth() - 1), endOfUTC(d.getFullYear(), d.getMonth() - 1)]; } },
      { label: '今年',    get() { const d = today(); return [startOfUTC(d.getFullYear(), 0), endOfUTC(d.getFullYear(), 11)]; } },
    ];
  })();

  function applyDatePreset(value) {
    activeDatePreset.value = value;
    const today = new Date();
    const ty = today.getFullYear(), tm = today.getMonth();
    const startOf = (y, m) => new Date(Date.UTC(y, m, 1)).getTime();
    const endOf = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getTime();
    const daysAgo = (n) => { const s = new Date(today); s.setDate(s.getDate() - n); s.setHours(0, 0, 0, 0); return s.getTime(); };
    const eod = new Date(today); eod.setHours(23, 59, 59, 999);

    let range;
    if (value === 'thisMonth') {
      // MTD: from 1st of current month to today (triggers aligned P2/P3)
      const todayUTC = new Date(Date.UTC(ty, tm, today.getDate())).getTime();
      range = [startOf(ty, tm), todayUTC];
    }
    else if (value === 'lastMonth') range = [startOf(ty, tm - 1), endOf(ty, tm - 1)];
    else if (value === '7days')     range = [daysAgo(6),  eod.getTime()];
    else if (value === '30days')    range = [daysAgo(29), eod.getTime()];
    else if (value === '90days')    range = [daysAgo(89), eod.getTime()];
    else if (value === 'thisYear')  range = [startOf(ty, 0), endOf(ty, 11)];
    if (range) dashboardStore.updateDateRange(range);
  }

  function applyShortcut(shortcut) {
    customDateRange.value = shortcut.get();
    activeDatePreset.value = 'custom';
    dashboardStore.updateDateRange(customDateRange.value);
    customPopoverShow.value = false;
  }

  function onCustomDateConfirm() {
    if (customDateRange.value) {
      activeDatePreset.value = 'custom';
      dashboardStore.updateDateRange(customDateRange.value);
      customPopoverShow.value = false;
    }
  }

  const brandOptions = BRAND_LIST.map(b => ({ label: b.label, value: b.key }));

  const channelOptions = [
    { label: '全通路 (ALL)', value: 'ALL' },
    { label: 'MOMO',        value: 'MOMO' },
    { label: 'PCHOME',      value: 'PCHOME' },
    { label: 'SHOPEE',      value: 'SHOPEE' },
    { label: 'BH官網',      value: 'OFFICIAL_BH' },
    { label: '好好運動',    value: 'OFFICIAL_HOW' },
    { label: 'FRIDAY',      value: 'FRIDAY' },
    { label: 'YAHOO',       value: 'YAHOO' },
    { label: '東森',        value: 'DONGSEN' },
    { label: '門市',        value: 'store' },
    { label: '其他',        value: 'OTHER' },
  ];

  // ----- Core data -----

  function isExportRow(item) {
    return (item.channelRaw || item.channel) === '外銷';
  }

  // Internal: date + excludeExport + channel, NO brand filter.
  // Used by brandContributions to always show the full brand distribution within scope.
  const _periodChannelData = computed(() => {
    const { start, end } = activeDateRange.value;
    const mapped = rawData.value.map(item => ({
      ...item,
      normalizedChannel: normalizeChannelName(item.channelRaw || item.channel),
    }));
    let data = mapped.filter(item => item.date >= start && item.date <= end);
    if (excludeExport.value) data = data.filter(item => !isExportRow(item));
    if (selectedChannel.value !== 'ALL') {
      data = data.filter(item => item.normalizedChannel === selectedChannel.value);
    }
    return data;
  });

  const filteredData = computed(() => {
    if (selectedBrand.value === 'ALL') return _periodChannelData.value;
    return _periodChannelData.value.filter(item => (item.brand || 'OTHER') === selectedBrand.value);
  });

  function sliceByRange(rangeStart, rangeEnd) {
    let mapped = rawData.value.map(item => ({
      ...item,
      normalizedChannel: normalizeChannelName(item.channelRaw || item.channel),
    })).filter(item => item.date >= rangeStart && item.date <= rangeEnd);
    if (excludeExport.value) mapped = mapped.filter(item => !isExportRow(item));
    if (selectedChannel.value !== 'ALL') {
      mapped = mapped.filter(item => item.normalizedChannel === selectedChannel.value);
    }
    if (selectedBrand.value !== 'ALL') {
      mapped = mapped.filter(item => (item.brand || 'OTHER') === selectedBrand.value);
    }
    return mapped;
  }

  function sumKpi(data) {
    const totalRevenue  = data.reduce((s, i) => s + (Number(i.amount)   || 0), 0);
    const totalQuantity = data.reduce((s, i) => s + (Number(i.quantity) || 0), 0);
    const orderCount    = data.length;
    const avgPrice      = orderCount > 0 ? totalRevenue / orderCount : 0;
    return { totalRevenue, totalQuantity, orderCount, avgPrice };
  }

  function makeGrowthObj(current, prior) {
    if (!prior || prior === 0) return null;
    const pct = ((current - prior) / prior) * 100;
    const sign = pct >= 0 ? '+' : '';
    return { status: pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat', display: `${sign}${pct.toFixed(1)}%` };
  }

  // ----- Channel dashboard -----

  const expandedGroups = ref([]);

  function toggleGroup(groupName) {
    const idx = expandedGroups.value.indexOf(groupName);
    if (idx >= 0) expandedGroups.value.splice(idx, 1);
    else          expandedGroups.value.push(groupName);
  }

  const channelChartMetric = ref('revenue');
  const channelChartGrowth = ref('mom');

  const channelChartTitle = computed(() => {
    const focusGroup = expandedGroups.value.length === 1
      ? channelDashboardData.value.find(g => g.name === expandedGroups.value[0])
      : null;
    const metricLabel = channelChartMetric.value === 'revenue' ? '營收' : '銷量';
    const growthLabel = channelChartGrowth.value === 'mom' ? 'MoM%' : 'YoY%';
    return (focusGroup ? `${focusGroup.label} 子通路` : '各通路') + ` ─ ${metricLabel} vs ${growthLabel}`;
  });

  const channelDashboardData = computed(() => {
    if (!rawData.value.length) return [];

    const annotated = rawData.value.map(item => {
      const raw = item.channelRaw || item.channel;
      const cat = getCategory(raw);
      const normalized = normalizeChannelName(raw);
      const childKey = cat === 'ecom' ? normalized : raw.toString().trim();
      return { ...item, category: cat, childKey };
    });

    const { periods, results } = computeGrowthByDateButton(
      activeDateRange.value,
      annotated,
      { getChannelKey: (item) => `${item.category}::${item.childKey}`, isStore: () => false }
    );

    const growthMap = {};
    results.forEach(r => { growthMap[r.channelKey] = r; });

    const p1 = periods.p1;
    const qtyMap = {};
    annotated.forEach(item => {
      if (item.date >= p1.start && item.date <= p1.end) {
        const gk = `${item.category}::${item.childKey}`;
        qtyMap[gk] = (qtyMap[gk] || 0) + (item.quantity || 0);
      }
    });

    return CATEGORY_CONFIG.map(cat => {
      const childKeys = [...new Set(annotated.filter(d => d.category === cat.key).map(d => d.childKey))];
      const children = childKeys
        .map(ck => {
          const gk = `${cat.key}::${ck}`;
          const gr = growthMap[gk];
          return {
            name: ck,
            label: CHANNEL_NORMALIZE_MAP[ck]?.label || ck,
            revenue:  gr ? gr.p1_total : 0,
            quantity: qtyMap[gk] || 0,
            mom: gr ? gr.mom_total : null,
            yoy: gr ? gr.yoy_total : null,
          };
        })
        .filter(c => c.revenue > 0)
        .sort((a, b) => b.revenue - a.revenue);

      if (!children.length) return null;

      const catRevenue = children.reduce((s, c) => s + c.revenue, 0);
      const catQty     = children.reduce((s, c) => s + c.quantity, 0);
      let catP1 = 0, catP2 = 0, catP3 = 0;
      children.forEach(c => {
        const gr = growthMap[`${cat.key}::${c.name}`];
        if (gr) { catP1 += gr.p1_total; catP2 += gr.p2_total; catP3 += gr.p3_total; }
      });

      return {
        name: cat.key, label: cat.label,
        revenue: catRevenue, quantity: catQty,
        mom: catP2 > 0 ? ((catP1 - catP2) / catP2) * 100 : null,
        yoy: catP3 > 0 ? ((catP1 - catP3) / catP3) * 100 : null,
        children, _periods: periods,
      };
    }).filter(Boolean);
  });

  // ----- Brand analysis -----

  const BRAND_COLORS = ['#3b82f6', '#f97316', '#22c55e', '#a855f7', '#ef4444', '#eab308', '#06b6d4', '#ec4899'];

  // ApexCharts donut-compatible: always computed from _periodChannelData (date+channel scope,
  // no brand filter) so the chart always shows full brand distribution regardless of selectedBrand.
  const brandContributions = computed(() => {
    const brandRevenue = {};
    _periodChannelData.value.forEach(item => {
      const brand = item.brand || 'OTHER';
      brandRevenue[brand] = (brandRevenue[brand] || 0) + (Number(item.amount) || 0);
    });
    const entries = Object.entries(brandRevenue)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1]);
    if (!entries.length) return { series: [], labels: [], colors: [], total: 0 };
    const total = entries.reduce((s, [, v]) => s + v, 0);
    return {
      series: entries.map(([, v]) => Math.round(v)),
      labels: entries.map(([k]) => k),
      colors: entries.map((_, i) => BRAND_COLORS[i % BRAND_COLORS.length]),
      total,
    };
  });

  // Highest-revenue brand within the current date+channel scope (ignores selectedBrand filter).
  const topBrandInfo = computed(() => {
    const { series, labels } = brandContributions.value;
    if (!labels.length) return null;
    return { name: labels[0], amount: series[0] };
  });

  // ----- KPI -----

  const kpi = computed(() => {
    const { start, end } = activeDateRange.value;
    const { p2, p3 } = computePeriods(start, end);
    const p1 = sumKpi(filteredData.value);
    const p2s = sumKpi(sliceByRange(p2.start, p2.end));
    const p3s = sumKpi(sliceByRange(p3.start, p3.end));
    return {
      ...p1,
      revenueMom:  makeGrowthObj(p1.totalRevenue,  p2s.totalRevenue),
      quantityMom: makeGrowthObj(p1.totalQuantity, p2s.totalQuantity),
      orderMom:    makeGrowthObj(p1.orderCount,    p2s.orderCount),
      avgPriceMom: makeGrowthObj(p1.avgPrice,      p2s.avgPrice),
      revenueYoy:  makeGrowthObj(p1.totalRevenue,  p3s.totalRevenue),
      quantityYoy: makeGrowthObj(p1.totalQuantity, p3s.totalQuantity),
      orderYoy:    makeGrowthObj(p1.orderCount,    p3s.orderCount),
      avgPriceYoy: makeGrowthObj(p1.avgPrice,      p3s.avgPrice),
    };
  });

  // ----- MTD comparison period labels for KPI tooltips -----

  const periodComparisonLabels = computed(() => {
    const { p2, p3, aligned } = dashboardStore.activePeriods;
    if (!aligned) return { mom: null, yoy: null };
    const fmtMD   = (s) => { const [, m, d] = s.split('-'); return `${m}/${d}`; };
    const fmtFull = (s) => { const [y, m, d] = s.split('-'); return `${y}/${m}/${d}`; };
    return {
      mom: `對比上月同期 (${fmtMD(p2.start)}-${fmtMD(p2.end)})`,
      yoy: `對比去年同期 (${fmtFull(p3.start)}-${fmtFull(p3.end)})`,
    };
  });

  // ----- Top 10 products -----

  const top10Products = computed(() => {
    const { start, end } = activeDateRange.value;
    const { p2 } = computePeriods(start, end);
    const p2QtyMap = {};
    sliceByRange(p2.start, p2.end).forEach(item => {
      const name = item.productName || item.product;
      if (name) p2QtyMap[name] = (p2QtyMap[name] || 0) + (Number(item.quantity) || 0);
    });
    const brandByCode = {};
    filteredData.value.forEach(item => {
      if (item.productCode && item.brand) brandByCode[item.productCode] = item.brand;
    });
    return calculateTop10(filteredData.value).map(p => {
      const p2Qty = p2QtyMap[p.name] || 0;
      const mom = p2Qty > 0 ? parseFloat(((p.qty - p2Qty) / p2Qty * 100).toFixed(1)) : null;
      return { ...p, mom, brand: brandByCode[p.code] || '' };
    });
  });

  // ----- Growth / Decline Top 10 -----

  function getWowPrior(start, end) {
    function shiftDate(dateStr, days) {
      const [y, m, d] = dateStr.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      dt.setUTCDate(dt.getUTCDate() + days);
      return dt.toISOString().slice(0, 10);
    }
    return { start: shiftDate(start, -7), end: shiftDate(end, -7) };
  }

  const topProductsGrowthMetric = ref('mom'); // 'mom' | 'wow'

  const allProductsWithGrowth = computed(() => {
    const { start, end } = activeDateRange.value;
    const priorPeriod = topProductsGrowthMetric.value === 'wow'
      ? getWowPrior(start, end)
      : computePeriods(start, end).p2;

    const p1Map = {};
    filteredData.value.forEach(item => {
      const name = item.productName || item.product;
      if (!name) return;
      if (!p1Map[name]) p1Map[name] = { revenue: 0, qty: 0, channelQty: {}, code: '' };
      p1Map[name].revenue += Number(item.amount) || 0;
      p1Map[name].qty += Number(item.quantity) || 0;
      if (!p1Map[name].code && item.productCode) p1Map[name].code = item.productCode;
      const ch = (item.channelRaw || item.channel || '').toString().trim();
      if (ch) p1Map[name].channelQty[ch] = (p1Map[name].channelQty[ch] || 0) + (Number(item.quantity) || 0);
    });

    const priorQtyMap = {};
    sliceByRange(priorPeriod.start, priorPeriod.end).forEach(item => {
      const name = item.productName || item.product;
      if (name) priorQtyMap[name] = (priorQtyMap[name] || 0) + (Number(item.quantity) || 0);
    });

    const brandByCode = {};
    filteredData.value.forEach(item => {
      if (item.productCode && item.brand) brandByCode[item.productCode] = item.brand;
    });

    const totalRevenue = Object.values(p1Map).reduce((s, p) => s + p.revenue, 0);
    return Object.entries(p1Map)
      .filter(([name]) => (priorQtyMap[name] || 0) >= 5)
      .map(([name, p]) => {
        const priorQty = priorQtyMap[name];
        const rate = parseFloat(((p.qty - priorQty) / priorQty * 100).toFixed(1));
        const top3Channels = Object.entries(p.channelQty)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([ch, q]) => `${ch}*${q}`)
          .join(',');
        return {
          name, code: p.code,
          revenue: p.revenue, qty: p.qty, priorQty,
          topChannels: top3Channels,
          share: totalRevenue > 0 ? parseFloat((p.revenue / totalRevenue * 100).toFixed(1)) : 0,
          mom: rate,
          brand: brandByCode[p.code] || '',
        };
      });
  });

  const growthTop10Products = computed(() =>
    [...allProductsWithGrowth.value].sort((a, b) => b.mom - a.mom).slice(0, 10)
  );

  const declineTop10Products = computed(() =>
    [...allProductsWithGrowth.value].sort((a, b) => a.mom - b.mom).slice(0, 10)
  );

  // 佔比 >= 3% 且 衰退 <= -10%，按佔比降序（最大主力優先）
  const mainlineDeclineProducts = computed(() =>
    allProductsWithGrowth.value
      .filter(p => p.share >= 3 && p.mom <= -10)
      .sort((a, b) => b.share - a.share)
      .slice(0, 10)
  );

  // ----- Sales analysis -----

  const salesAnalysis = computed(() => {
    const k = kpi.value;
    if (!k || !k.totalRevenue || k.totalRevenue === 0) return null;

    const parseGrowth = (obj) => obj ? parseFloat(obj.display.replace('%', '').replace('+', '')) : null;
    const revYoyPct   = parseGrowth(k.revenueYoy);
    const revMomPct   = parseGrowth(k.revenueMom);
    const aspMomPct   = parseGrowth(k.avgPriceMom);
    const qtyMomPct   = parseGrowth(k.quantityMom);
    const orderMomPct = parseGrowth(k.orderMom);

    const STATUS_CFG = {
      great:   { label: '超標成長', color: '#166534', bg: '#f0fdf4', border: '#4ade80' },
      ok:      { label: '平穩持平', color: '#854d0e', bg: '#fefce8', border: '#facc15' },
      bad:     { label: '落後警示', color: '#991b1b', bg: '#fef2f2', border: '#f87171' },
      neutral: { label: '資料不足', color: '#374151', bg: '#f9fafb', border: '#d1d5db' },
    };
    const statusKey = revYoyPct === null ? 'neutral' : revYoyPct >= 10 ? 'great' : revYoyPct >= -5 ? 'ok' : 'bad';
    const status = STATUS_CFG[statusKey];

    const allChildren = channelDashboardData.value
      .filter(g => g.name !== 'distributor')
      .flatMap(g => g.children || [])
      .filter(c => c.name !== '外銷');
    const ecomGroup   = channelDashboardData.value.find(g => g.name === 'ecom');
    const storeGroup  = channelDashboardData.value.find(g => g.name === 'store');
    const totalRev    = channelDashboardData.value
      .filter(g => g.name !== 'distributor')
      .reduce((s, g) => s + g.revenue, 0) || k.totalRevenue;
    const ecomPct     = totalRev > 0 ? ((ecomGroup?.revenue || 0) / totalRev * 100).toFixed(1) : '0';
    const storePct    = totalRev > 0 ? ((storeGroup?.revenue || 0) / totalRev * 100).toFixed(1) : '0';

    const withYoy  = allChildren.filter(c => c.yoy !== null);
    const bestCh   = withYoy.length ? [...withYoy].sort((a, b) => b.yoy - a.yoy)[0] : null;
    const worstCh  = withYoy.length ? [...withYoy].sort((a, b) => a.yoy - b.yoy)[0] : null;
    const topCh    = allChildren.length ? [...allChildren].sort((a, b) => b.revenue - a.revenue)[0] : null;
    const topChPct = topCh && totalRev > 0 ? ((topCh.revenue / totalRev) * 100).toFixed(1) : '0';
    const top1Share = top10Products.value[0]?.share || 0;

    const fmt    = (v) => `NT$${Math.round(v / 10000)}萬`;
    const fmtPct = (v) => v === null ? 'N/A' : `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;

    let summaryLines = [];
    if (statusKey === 'great') {
      summaryLines = [
        `本期全通路營收 ${fmt(totalRev)}，YoY ${fmtPct(revYoyPct)}，整體表現優於去年同期。`,
        `電商佔 ${ecomPct}%，門市佔 ${storePct}%${bestCh ? `；成長最快為 ${bestCh.label}（YoY ${fmtPct(bestCh.yoy)}）` : '，通路表現均衡'}。`,
        aspMomPct !== null && aspMomPct >= 0
          ? `客單價 MoM ${fmtPct(aspMomPct)}，商品結構健康，建議鎖定核心通路持續加速。`
          : `客單價 MoM ${fmtPct(aspMomPct)}，需確認是否為促銷拉動，整體動能仍屬正向。`,
      ];
    } else if (statusKey === 'ok') {
      summaryLines = [
        `本期全通路營收 ${fmt(totalRev)}，YoY ${fmtPct(revYoyPct)}，與去年同期水準相近。`,
        `電商佔 ${ecomPct}%，門市佔 ${storePct}%${ecomGroup?.yoy > 0 && storeGroup?.yoy < 0 ? '；電商遞增但門市承壓，結構分化值得留意' : ecomGroup?.yoy < 0 && storeGroup?.yoy > 0 ? '；門市回升而電商趨緩，線上線下互補' : '，通路格局尚穩'}。`,
        `業績持平但動能不足，建議聚焦提升客單價或強化轉換率以找到突破點。`,
      ];
    } else if (statusKey === 'bad') {
      summaryLines = [
        `本期全通路營收 ${fmt(totalRev)}，YoY ${fmtPct(revYoyPct)}，落後去年同期需警戒。`,
        `${worstCh ? `主要拖累為 ${worstCh.label}（YoY ${fmtPct(worstCh.yoy)}）` : '各通路普遍承壓'}；電商佔 ${ecomPct}%，門市佔 ${storePct}%。`,
        `需緊急診斷核心通路問題，優先恢復主力通路流量與轉換，暫緩分散資源。`,
      ];
    } else {
      summaryLines = ['目前所選期間資料不足，無法產生有效分析。請調整日期範圍後重新查看。'];
    }

    const signals = [];
    if (revMomPct !== null && qtyMomPct !== null) {
      const diff = revMomPct - qtyMomPct;
      if (diff > 5)  signals.push({ icon: '💰', text: `量價齊升：營收 MoM ${fmtPct(revMomPct)} 優於數量 ${fmtPct(qtyMomPct)}，客單價正向拉升` });
      else if (diff < -5) signals.push({ icon: '⚠️', text: `以量換價：數量成長 ${fmtPct(qtyMomPct)} 遠超營收 ${fmtPct(revMomPct)}，促銷折扣壓低客單價` });
    }
    if (aspMomPct !== null && Math.abs(aspMomPct) >= 5) {
      if (aspMomPct > 0) signals.push({ icon: '📈', text: `客單價 MoM ${fmtPct(aspMomPct)}，商品結構向高單價移動或促銷減少` });
      else               signals.push({ icon: '📉', text: `客單價 MoM ${fmtPct(aspMomPct)}，可能受促銷活動或入門級商品帶動` });
    }
    if (bestCh && bestCh.yoy >= 20)    signals.push({ icon: '🚀', text: `成長引擎：${bestCh.label} YoY ${fmtPct(bestCh.yoy)}，為最強成長通路` });
    if (worstCh && worstCh.yoy <= -15) signals.push({ icon: '🔴', text: `弱勢通路：${worstCh.label} YoY ${fmtPct(worstCh.yoy)}，持續下滑需優先介入` });
    if (topCh && parseFloat(topChPct) > 35) signals.push({ icon: '⚖️', text: `${topCh.label} 佔全通路 ${topChPct}%，高集中度存在平台依賴風險` });
    if (ecomGroup && storeGroup && ecomGroup.yoy !== null && storeGroup.yoy !== null && (ecomGroup.yoy - storeGroup.yoy) > 15) {
      signals.push({ icon: '🔄', text: `線上線下分化：電商 YoY ${fmtPct(ecomGroup.yoy)} vs 門市 YoY ${fmtPct(storeGroup.yoy)}，O2O 策略需調整` });
    }
    if (orderMomPct !== null && orderMomPct < -15) signals.push({ icon: '🛒', text: `訂單數 MoM ${fmtPct(orderMomPct)}，流量或轉換率出現問題需排查` });
    if (top1Share > 25) signals.push({ icon: '📦', text: `主力商品佔比 ${top1Share}%，集中度高，注意庫存充裕與斷貨風險` });

    const revQtyDiff = (revMomPct !== null && qtyMomPct !== null) ? revMomPct - qtyMomPct : null;
    const actions = [];
    if (orderMomPct !== null && orderMomPct < -15)
      actions.push(`訂單數 MoM ${fmtPct(orderMomPct)}，優先排查廣告是否斷投、平台演算法異動或競品低價截流`);
    if (worstCh && worstCh.yoy <= -15)
      actions.push(`排查 ${worstCh.label}（YoY ${fmtPct(worstCh.yoy)}）：確認流量來源、商品排名、競品價格是否異常`);
    if (revQtyDiff !== null && revQtyDiff < -5)
      actions.push('以量換價模式損傷毛利，停止直接折扣，改以組合包或延保服務維護客單價');
    if (aspMomPct !== null && aspMomPct < -5 && !(revQtyDiff !== null && revQtyDiff < -5))
      actions.push('客單價持續下滑，以加購配件或套餐包方式提升訂單價值，避免直接降價');
    if (ecomGroup && storeGroup && ecomGroup.yoy !== null && storeGroup.yoy !== null && (ecomGroup.yoy - storeGroup.yoy) > 15)
      actions.push(`電商 YoY ${fmtPct(ecomGroup.yoy)} 遠優於門市 ${fmtPct(storeGroup.yoy)}，評估部分門市預算轉投線上廣告`);
    if (topCh && parseFloat(topChPct) > 35)
      actions.push(`${topCh.label} 佔比 ${topChPct}% 過高，積極布局第二通路以分散平台依賴風險`);
    if (bestCh && bestCh.yoy >= 20 && actions.length < 3)
      actions.push(`複製 ${bestCh.label}（YoY ${fmtPct(bestCh.yoy)}）的檔期節奏與投放策略至其他通路`);
    if (top1Share > 25 && actions.length < 3)
      actions.push(`主力商品佔 ${top1Share}%，確保庫存充足並同步培育第二主力品以降低斷貨風險`);
    if (revQtyDiff !== null && revQtyDiff > 5 && actions.length < 3)
      actions.push('量價齊升動能良好，趁勢推進高單價組合包以鞏固客單成長');
    if (actions.length < 4) {
      if (statusKey === 'great') actions.push('核查熱銷前 3 品項庫存水位，確保旺季不因斷貨流失轉換機會');
      else if (statusKey === 'ok')  actions.push('盤點下一個購物節機會（健身季、雙 11、週年慶），提前 4~6 週備好活動素材');
      else if (statusKey === 'bad') actions.push('盤點競品動態，確認是否有主力競品大幅降價或推出新品衝擊市場');
    }

    return { statusKey, status, summaryLines, signals: signals.slice(0, 6), actions: actions.slice(0, 4) };
  });

  // ----- O2O -----

  const o2oTab = ref('store');

  const o2oGrowthData = computed(() => {
    if (!rawData.value.length) return { growthMap: {}, periods: null };
    const { periods, results } = computeGrowthByDateButton(
      activeDateRange.value,
      rawData.value,
      {
        getChannelKey: (item) => {
          const raw = item.channelRaw || item.channel;
          return getCategory(raw) === 'ecom' ? normalizeChannelName(raw) : raw.toString().trim();
        },
        isStore: (item) => getCategory(item.channelRaw || item.channel) === 'store',
      }
    );
    const growthMap = {};
    results.forEach(r => { growthMap[r.channelKey] = r; });
    return { growthMap, periods };
  });

  // ----- Dynamic ecom channel grouping -----
  // Returns a Set of channel keys that should be shown independently.
  // Core channels always qualify; non-core channels qualify if share% > shareThreshold OR MoM > growthThreshold.
  const dynamicEcomChannels = computed(() => {
    const ecomConfig = CATEGORY_CONFIG.find(c => c.key === 'ecom');
    const { start, end } = activeDateRange.value;
    const { p2 } = computePeriods(start, end);

    const p1Rev = {};
    let totalEcomP1 = 0;
    const p2Rev = {};

    rawData.value.forEach(item => {
      const raw = item.channelRaw || item.channel;
      if (!ecomConfig.keywords.some(kw => raw.includes(kw))) return;
      const key = normalizeChannelName(raw);
      if (key === 'OTHER') return;
      const amt = Number(item.amount) || 0;
      if (item.date >= start && item.date <= end) {
        p1Rev[key] = (p1Rev[key] || 0) + amt;
        totalEcomP1 += amt;
      }
      if (item.date >= p2.start && item.date <= p2.end) {
        p2Rev[key] = (p2Rev[key] || 0) + amt;
      }
    });

    const qualifying = new Set(CORE_CHANNELS);
    Object.entries(p1Rev).forEach(([key, rev]) => {
      if (CORE_CHANNELS.includes(key)) return;
      const share = totalEcomP1 > 0 ? (rev / totalEcomP1) * 100 : 0;
      const p2r = p2Rev[key] || 0;
      const mom = p2r > 0 ? ((rev - p2r) / p2r) * 100 : 0;
      if (share > channelConfig.shareThreshold || mom > channelConfig.growthThreshold) {
        qualifying.add(key);
      }
    });

    return qualifying;
  });

  const storeCardData = computed(() => {
    if (!rawData.value.length) return [];
    const { start: p1Start, end: p1End } = activeDateRange.value;
    const currentData = rawData.value.filter(d => d.date >= p1Start && d.date <= p1End);
    const ecomConfig  = CATEGORY_CONFIG.find(c => c.key === 'ecom');
    const storeConfig = CATEGORY_CONFIG.find(c => c.key === 'store');

    const storeNames = [...new Set(
      currentData
        .filter(d => storeConfig.keywords.some(kw => (d.channelRaw || d.channel).includes(kw)))
        .map(d => d.channelRaw || d.channel)
    )];

    const addDays = (dateStr, days) => {
      const d = new Date(dateStr + 'T12:00:00'); d.setDate(d.getDate() + days);
      return d.toISOString().slice(0, 10);
    };
    const today = new Date().toISOString().slice(0, 10);

    return storeNames.map(storeName => {
      const city = STORE_CITY_MAP[storeName] || '';
      const storeData = currentData.filter(d => (d.channelRaw || d.channel) === storeName);
      const storeRevenue = storeData.reduce((s, d) => s + (Number(d.amount) || 0), 0);

      const ecomRegionData = currentData.filter(d => {
        const raw = d.channelRaw || d.channel;
        return ecomConfig.keywords.some(kw => raw.includes(kw)) && getCity(d.address) === city;
      });
      const ecomRegionRevenue = ecomRegionData.reduce((s, d) => s + (Number(d.amount) || 0), 0);

      const hotBase = p1End < today ? p1End : today;
      const effectiveWeekStart  = (addDays(hotBase, -6)  >= p1Start ? addDays(hotBase, -6)  : p1Start);
      const effectiveMonthStart = (addDays(hotBase, -29) >= p1Start ? addDays(hotBase, -29) : p1Start);
      const weekTopProduct  = buildTopProductsByQty(storeData.filter(d => d.date >= effectiveWeekStart  && d.date <= hotBase), 1)[0]?.name || '-';
      const monthTopProduct = buildTopProductsByQty(storeData.filter(d => d.date >= effectiveMonthStart && d.date <= hotBase), 1)[0]?.name || '-';

      const allRegionData = [...storeData, ...ecomRegionData];
      const { growthMap, periods } = o2oGrowthData.value;
      const storeGr = growthMap[storeName];

      return {
        storeName, city,
        healthTag: storeRevenue > 500000 ? '良好' : storeRevenue > 100000 ? '一般' : '待改善',
        storeRevenue, ecomRegionRevenue,
        weekTopProduct, monthTopProduct,
        topProducts: buildTopProducts(storeData, 5),
        topCategories: buildTopCategories(storeData, 5),
        regionTags: buildRegionTags(allRegionData),
        regionCategoryInsights: buildRegionCategoryInsights(allRegionData, 3),
        growth: { mom_store: storeGr?.mom_store ?? null, yoy_store: storeGr?.yoy_store ?? null, mom_ecom: null, yoy_ecom: null, periods },
      };
    }).sort((a, b) => b.storeRevenue - a.storeRevenue);
  });

  const ecomCardData = computed(() => {
    if (!rawData.value.length) return [];
    const { start: p1Start, end: p1End } = activeDateRange.value;
    const currentData = rawData.value.filter(d => d.date >= p1Start && d.date <= p1End);
    const ecomConfig  = CATEGORY_CONFIG.find(c => c.key === 'ecom');
    const qualifying  = dynamicEcomChannels.value;

    const allEcomKeys = [...new Set(
      currentData
        .filter(d => ecomConfig.keywords.some(kw => (d.channelRaw || d.channel).includes(kw)))
        .map(d => normalizeChannelName(d.channelRaw || d.channel))
        .filter(key => key !== 'OTHER')
    )];

    const qualifyingKeys = allEcomKeys.filter(k => qualifying.has(k));
    const othersKeys     = allEcomKeys.filter(k => !qualifying.has(k));

    const addDays = (dateStr, days) => {
      const d = new Date(dateStr + 'T12:00:00'); d.setDate(d.getDate() + days);
      return d.toISOString().slice(0, 10);
    };
    const today = new Date().toISOString().slice(0, 10);

    const normalCards = qualifyingKeys.map(platformKey => {
      const platformData = currentData.filter(d => normalizeChannelName(d.channelRaw || d.channel) === platformKey);
      const platformRevenue = platformData.reduce((s, d) => s + (Number(d.amount) || 0), 0);
      const platformQty     = platformData.reduce((s, d) => s + (Number(d.quantity) || 0), 0);
      const orderCount      = platformData.length;

      const hotBase = p1End < today ? p1End : today;
      const effectiveWeekStart  = (addDays(hotBase, -6)  >= p1Start ? addDays(hotBase, -6)  : p1Start);
      const effectiveMonthStart = (addDays(hotBase, -29) >= p1Start ? addDays(hotBase, -29) : p1Start);
      const weekTopProduct  = buildTopProductsByQty(platformData.filter(d => d.date >= effectiveWeekStart  && d.date <= hotBase), 1)[0]?.name || '-';
      const monthTopProduct = buildTopProductsByQty(platformData.filter(d => d.date >= effectiveMonthStart && d.date <= hotBase), 1)[0]?.name || '-';

      const { growthMap, periods } = o2oGrowthData.value;
      const ecomGr = growthMap[platformKey];

      return {
        platformKey,
        platformLabel: CHANNEL_NORMALIZE_MAP[platformKey]?.label || platformKey,
        isOthersGroup: false,
        healthTag: platformRevenue > 500000 ? '良好' : platformRevenue > 100000 ? '一般' : '待改善',
        platformRevenue, platformQty,
        avgPrice: orderCount > 0 ? Math.round(platformRevenue / orderCount) : 0,
        weekTopProduct, monthTopProduct,
        topProducts: buildTopProducts(platformData, 5),
        topCategories: buildTopCategories(platformData, 5),
        regionTags: buildRegionTags(platformData),
        regionCategoryInsights: buildRegionCategoryInsights(platformData, 3),
        growth: { mom_ecom: ecomGr?.mom_ecom ?? null, yoy_ecom: ecomGr?.yoy_ecom ?? null, periods: o2oGrowthData.value.periods },
      };
    }).sort((a, b) => b.platformRevenue - a.platformRevenue);

    if (!othersKeys.length) return normalCards;

    // Build the summarised "Others" card
    const othersData = currentData.filter(d => {
      const raw = d.channelRaw || d.channel;
      const key = normalizeChannelName(raw);
      return ecomConfig.keywords.some(kw => raw.includes(kw)) && othersKeys.includes(key);
    });
    const othersRevenue = othersData.reduce((s, d) => s + (Number(d.amount) || 0), 0);
    const othersQty     = othersData.reduce((s, d) => s + (Number(d.quantity) || 0), 0);

    const { p2 } = computePeriods(p1Start, p1End);
    const othersP2Revenue = rawData.value
      .filter(d => {
        if (d.date < p2.start || d.date > p2.end) return false;
        const raw = d.channelRaw || d.channel;
        const key = normalizeChannelName(raw);
        return ecomConfig.keywords.some(kw => raw.includes(kw)) && othersKeys.includes(key);
      })
      .reduce((s, d) => s + (Number(d.amount) || 0), 0);
    const othersMom = othersP2Revenue > 0 ? ((othersRevenue - othersP2Revenue) / othersP2Revenue) * 100 : null;

    const othersCard = {
      platformKey: 'OTHERS_GROUP',
      platformLabel: '其他通路',
      isOthersGroup: true,
      channelCount: othersKeys.length,
      channelLabels: othersKeys.map(k => CHANNEL_NORMALIZE_MAP[k]?.label || k),
      platformRevenue: othersRevenue,
      platformQty: othersQty,
      growth: { mom_ecom: othersMom, yoy_ecom: null, periods: o2oGrowthData.value.periods },
    };

    return [...normalCards, othersCard];
  });

  // ----- Group filters -----

  const ECOM_CHANNEL_COLORS = ['#3b82f6', '#f97316', '#22c55e', '#ef4444', '#eab308', '#8b5cf6', '#06b6d4', '#ec4899'];

  const ecomFilterOptions = computed(() => {
    const ecomConfig = CATEGORY_CONFIG.find(c => c.key === 'ecom');
    const { start, end } = activeDateRange.value;
    const allKeys = [...new Set(
      rawData.value
        .filter(item => {
          const raw = item.channelRaw || item.channel;
          return item.date >= start && item.date <= end && ecomConfig.keywords.some(kw => raw.includes(kw));
        })
        .map(item => normalizeChannelName(item.channelRaw || item.channel))
        .filter(k => k && k !== 'OTHER')
    )];

    const qualifying = dynamicEcomChannels.value;
    const visibleKeys = allKeys.filter(k => qualifying.has(k));
    const hasOthers   = allKeys.some(k => !qualifying.has(k));

    const opts = [{ value: 'GROUP_TOTAL', label: '群組總計', color: '#64748b' }];
    visibleKeys.forEach((key, idx) => {
      opts.push({ value: key, label: CHANNEL_NORMALIZE_MAP[key]?.label || key, color: ECOM_CHANNEL_COLORS[idx % ECOM_CHANNEL_COLORS.length] });
    });
    if (hasOthers) opts.push({ value: 'OTHERS_GROUP', label: '其他通路', color: '#94a3b8' });
    return opts;
  });

  const storeFilterOptions = computed(() => {
    const storeConfig = CATEGORY_CONFIG.find(c => c.key === 'store');
    const { start, end } = activeDateRange.value;
    const storeNames = [...new Set(
      rawData.value
        .filter(item => {
          const raw = item.channelRaw || item.channel;
          return item.date >= start && item.date <= end && storeConfig.keywords.some(kw => raw.includes(kw));
        })
        .map(item => (item.channelRaw || item.channel).toString().trim())
    )];
    const STORE_COLORS = ['#a855f7', '#f43f5e', '#f97316', '#facc15', '#4ade80', '#2dd4bf', '#60a5fa', '#fb7185'];
    const opts = [{ value: 'GROUP_TOTAL', label: '群組總計', color: '#64748b' }];
    storeNames.forEach((name, idx) => {
      opts.push({ value: name, label: name, color: STORE_COLORS[idx % STORE_COLORS.length] });
    });
    return opts;
  });

  const ecSelectedItems   = ref(['GROUP_TOTAL']);
  const storeSelectedItems = ref(['GROUP_TOTAL']);

  // Reset ecSelectedItems when the available filter options change due to threshold adjustments
  watch(ecomFilterOptions, (newOpts) => {
    const available = new Set(newOpts.map(o => o.value));
    const stillValid = ecSelectedItems.value.filter(v => available.has(v));
    if (stillValid.length === 0) ecSelectedItems.value = ['GROUP_TOTAL'];
    else if (stillValid.length !== ecSelectedItems.value.length) ecSelectedItems.value = stillValid;
  });

  function toggleEcomItem(value) {
    if (value === 'GROUP_TOTAL') { ecSelectedItems.value = ['GROUP_TOTAL']; return; }
    const idx = ecSelectedItems.value.indexOf(value);
    if (idx >= 0) {
      const next = ecSelectedItems.value.filter(v => v !== value);
      ecSelectedItems.value = next.length === 0 ? ['GROUP_TOTAL'] : next;
    } else {
      ecSelectedItems.value = ecSelectedItems.value.filter(v => v !== 'GROUP_TOTAL').concat(value);
    }
  }

  function toggleStoreItem(value) {
    if (value === 'GROUP_TOTAL') { storeSelectedItems.value = ['GROUP_TOTAL']; return; }
    const idx = storeSelectedItems.value.indexOf(value);
    if (idx >= 0) {
      const next = storeSelectedItems.value.filter(v => v !== value);
      storeSelectedItems.value = next.length === 0 ? ['GROUP_TOTAL'] : next;
    } else {
      storeSelectedItems.value = storeSelectedItems.value.filter(v => v !== 'GROUP_TOTAL').concat(value);
    }
  }

  const ecomFilteredData = computed(() => {
    const { start, end } = activeDateRange.value;
    const ecomConfig = CATEGORY_CONFIG.find(c => c.key === 'ecom');
    return rawData.value.filter(item => {
      const raw = item.channelRaw || item.channel;
      return item.date >= start && item.date <= end && ecomConfig.keywords.some(kw => raw.includes(kw));
    });
  });

  const storeFilteredData = computed(() => {
    const { start, end } = activeDateRange.value;
    const storeConfig = CATEGORY_CONFIG.find(c => c.key === 'store');
    return rawData.value.filter(item => {
      const raw = item.channelRaw || item.channel;
      return item.date >= start && item.date <= end && storeConfig.keywords.some(kw => raw.includes(kw));
    });
  });

  // ----- Trend granularity -----

  const trendGranularity      = ref('day');
  const ecomTrendGranularity  = ref('day');
  const storeTrendGranularity = ref('day');

  // ----- Chart options (computed) -----

  const lineChartOptions = computed(() => {
    const ecomConfig  = CATEGORY_CONFIG.find(c => c.key === 'ecom');
    const storeConfig = CATEGORY_CONFIG.find(c => c.key === 'store');
    const dailyEcom = {}, dailyStore = {};

    filteredData.value.forEach(item => {
      const raw = item.channelRaw || item.channel;
      const amt = Number(item.amount) || 0;
      if (ecomConfig.keywords.some(kw => raw.includes(kw)))  dailyEcom[item.date]  = (dailyEcom[item.date]  || 0) + amt;
      if (storeConfig.keywords.some(kw => raw.includes(kw))) dailyStore[item.date] = (dailyStore[item.date] || 0) + amt;
    });

    const gran = trendGranularity.value;
    const aggEcom  = aggregateByGranularity(dailyEcom,  gran);
    const aggStore = aggregateByGranularity(dailyStore, gran);
    const dates = [...new Set([...Object.keys(aggEcom), ...Object.keys(aggStore)])].sort();

    return {
      series: [
        { name: '門市', data: dates.map(d => aggStore[d] || 0) },
        { name: '電商', data: dates.map(d => aggEcom[d]  || 0) },
      ],
      chartOptions: {
        chart: { type: 'area', stacked: false, toolbar: { show: false }, animations: { enabled: false }, zoom: { enabled: false } },
        colors: ['#a855f7', '#3b82f6'],
        stroke: { curve: 'smooth', width: 2 },
        fill: { type: 'gradient', gradient: { opacityFrom: 0.45, opacityTo: 0.05, stops: [0, 90, 100] } },
        markers: { size: 4, hover: { sizeOffset: 2 } },
        xaxis: { categories: dates, labels: { rotate: gran === 'day' ? -45 : 0, style: { fontSize: '10px' } }, tickAmount: gran === 'day' && dates.length > 30 ? 15 : undefined },
        yaxis: { labels: { formatter: v => `${(v / 1000).toFixed(0)}k` } },
        legend: { position: 'top', horizontalAlign: 'right', fontSize: '12px', itemMargin: { horizontal: 8 } },
        dataLabels: { enabled: false },
        tooltip: { shared: true, intersect: false, custom: buildApexTooltip },
        grid: { padding: { bottom: 10 } },
      },
    };
  });

  const ecomLineChartOptions = computed(() => {
    const selected = ecSelectedItems.value;
    const isGroupTotal = selected.includes('GROUP_TOTAL');
    const gran = ecomTrendGranularity.value;
    const colorMap = {};
    ecomFilterOptions.value.forEach(opt => { colorMap[opt.value] = opt.color; });
    const ECOM_STACKED_COLORS = ['#f97316', '#facc15', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#ef4444'];

    let series, dates, stacked, colors;

    if (isGroupTotal) {
      const filterOpts   = ecomFilterOptions.value.filter(o => o.value !== 'GROUP_TOTAL');
      const namedKeys    = filterOpts.filter(o => o.value !== 'OTHERS_GROUP').map(o => o.value);
      const hasOthersGrp = filterOpts.some(o => o.value === 'OTHERS_GROUP');
      const qual         = dynamicEcomChannels.value;

      const dailyMaps = {};
      namedKeys.forEach(k => { dailyMaps[k] = {}; });
      if (hasOthersGrp) dailyMaps['OTHERS_GROUP'] = {};

      ecomFilteredData.value.forEach(item => {
        const key = normalizeChannelName(item.channelRaw || item.channel);
        const amt = Number(item.amount) || 0;
        if (namedKeys.includes(key)) {
          dailyMaps[key][item.date] = (dailyMaps[key][item.date] || 0) + amt;
        } else if (hasOthersGrp && !qual.has(key)) {
          dailyMaps['OTHERS_GROUP'][item.date] = (dailyMaps['OTHERS_GROUP'][item.date] || 0) + amt;
        }
      });

      const allSeriesKeys = [...namedKeys, ...(hasOthersGrp ? ['OTHERS_GROUP'] : [])];
      const aggMaps = {};
      allSeriesKeys.forEach(k => { aggMaps[k] = aggregateByGranularity(dailyMaps[k], gran); });
      const allAggDates = new Set();
      Object.values(aggMaps).forEach(m => Object.keys(m).forEach(d => allAggDates.add(d)));
      dates = [...allAggDates].sort();
      colors = [...ECOM_STACKED_COLORS.slice(0, namedKeys.length), ...(hasOthersGrp ? ['#94a3b8'] : [])];
      stacked = true;
      series = allSeriesKeys.map(key => ({
        name: key === 'OTHERS_GROUP' ? '其他通路' : (CHANNEL_NORMALIZE_MAP[key]?.label || key),
        data: dates.map(d => aggMaps[key][d] || 0),
      }));
    } else {
      const qual = dynamicEcomChannels.value;
      const aggMaps = {};
      const allDates = new Set();
      selected.forEach(platformKey => {
        const dailyRevenue = {};
        if (platformKey === 'OTHERS_GROUP') {
          ecomFilteredData.value
            .filter(item => !qual.has(normalizeChannelName(item.channelRaw || item.channel)))
            .forEach(item => { dailyRevenue[item.date] = (dailyRevenue[item.date] || 0) + (Number(item.amount) || 0); });
        } else {
          ecomFilteredData.value
            .filter(item => normalizeChannelName(item.channelRaw || item.channel) === platformKey)
            .forEach(item => { dailyRevenue[item.date] = (dailyRevenue[item.date] || 0) + (Number(item.amount) || 0); });
        }
        const agg = aggregateByGranularity(dailyRevenue, gran);
        aggMaps[platformKey] = agg;
        Object.keys(agg).forEach(d => allDates.add(d));
      });
      if (allDates.size === 0) ecomFilteredData.value.forEach(item => allDates.add(item.date));
      dates = [...allDates].sort();
      colors = selected.map(k => colorMap[k] || '#3b82f6');
      stacked = false;
      series = selected.map(platformKey => ({
        name: platformKey === 'OTHERS_GROUP' ? '其他通路' : (CHANNEL_NORMALIZE_MAP[platformKey]?.label || platformKey),
        data: dates.map(d => aggMaps[platformKey][d] || 0),
      }));
    }

    return {
      series,
      chartOptions: {
        chart: { type: 'area', stacked, toolbar: { show: false }, animations: { enabled: false }, zoom: { enabled: false } },
        colors,
        stroke: { curve: 'smooth', width: stacked ? 1.5 : 2 },
        fill: { type: 'gradient', gradient: { opacityFrom: stacked ? 0.7 : 0.45, opacityTo: stacked ? 0.3 : 0.05, stops: [0, 90, 100] } },
        markers: { size: stacked ? 3 : 4, hover: { sizeOffset: 2 } },
        xaxis: { categories: dates, labels: { rotate: gran === 'day' ? -45 : 0, style: { fontSize: '11px' } } },
        yaxis: { labels: { formatter: v => `${(v / 1000).toFixed(0)}k` } },
        legend: { position: 'top', horizontalAlign: 'right', fontSize: '11px', itemMargin: { horizontal: 6 } },
        dataLabels: { enabled: false },
        tooltip: { shared: true, intersect: false, custom: buildApexTooltip },
        grid: { padding: { bottom: 10 } },
      },
    };
  });

  const storeLineChartOptions = computed(() => {
    const selected = storeSelectedItems.value;
    const isGroupTotal = selected.includes('GROUP_TOTAL');
    const gran = storeTrendGranularity.value;
    const STORE_STACKED_COLORS = ['#a855f7', '#f43f5e', '#f97316', '#facc15', '#4ade80', '#2dd4bf', '#60a5fa', '#fb7185'];

    let series, dates, stacked, colors;

    if (isGroupTotal) {
      const storeNames = storeFilterOptions.value.filter(o => o.value !== 'GROUP_TOTAL').map(o => o.value);
      const storeDailyMap = {};
      storeNames.forEach(k => { storeDailyMap[k] = {}; });
      storeFilteredData.value.forEach(item => {
        const name = (item.channelRaw || item.channel).toString().trim();
        if (storeDailyMap[name]) storeDailyMap[name][item.date] = (storeDailyMap[name][item.date] || 0) + (Number(item.amount) || 0);
      });
      const aggMaps = {};
      storeNames.forEach(k => { aggMaps[k] = aggregateByGranularity(storeDailyMap[k], gran); });
      const allAggDates = new Set();
      Object.values(aggMaps).forEach(m => Object.keys(m).forEach(d => allAggDates.add(d)));
      dates = [...allAggDates].sort();
      colors = STORE_STACKED_COLORS.slice(0, storeNames.length);
      stacked = true;
      series = storeNames.map((name) => ({
        name,
        data: dates.map(d => aggMaps[name][d] || 0),
      }));
    } else {
      const colorMap = {};
      storeFilterOptions.value.forEach(opt => { colorMap[opt.value] = opt.color; });
      const aggMaps = {};
      const allDates = new Set();
      selected.forEach(storeName => {
        const dailyRevenue = {};
        storeFilteredData.value
          .filter(item => (item.channelRaw || item.channel).toString().trim() === storeName)
          .forEach(item => { dailyRevenue[item.date] = (dailyRevenue[item.date] || 0) + (Number(item.amount) || 0); });
        const agg = aggregateByGranularity(dailyRevenue, gran);
        aggMaps[storeName] = agg;
        Object.keys(agg).forEach(d => allDates.add(d));
      });
      dates = [...allDates].sort();
      colors = selected.map(k => colorMap[k] || '#a855f7');
      stacked = false;
      series = selected.map(storeName => ({
        name: storeName,
        data: dates.map(d => aggMaps[storeName][d] || 0),
      }));
    }

    return {
      series,
      chartOptions: {
        chart: { type: 'area', stacked, toolbar: { show: false }, animations: { enabled: false }, zoom: { enabled: false } },
        colors,
        stroke: { curve: 'smooth', width: stacked ? 1.5 : 2 },
        fill: { type: 'gradient', gradient: { opacityFrom: stacked ? 0.7 : 0.45, opacityTo: stacked ? 0.3 : 0.05, stops: [0, 90, 100] } },
        markers: { size: stacked ? 3 : 4, hover: { sizeOffset: 2 } },
        xaxis: { categories: dates, labels: { rotate: gran === 'day' ? -45 : 0, style: { fontSize: '11px' } } },
        yaxis: { labels: { formatter: v => `${(v / 1000).toFixed(0)}k` } },
        legend: { position: 'top', horizontalAlign: 'right', fontSize: '11px', itemMargin: { horizontal: 6 } },
        dataLabels: { enabled: false },
        tooltip: { shared: true, intersect: false, custom: buildApexTooltip },
        grid: { padding: { bottom: 10 } },
      },
    };
  });

  // ----- Pie / channel-monitor chart options (consumed by SalesView to call setOption) -----

  const pieChartOptions = computed(() => {
    const groupRevenue = {};
    CATEGORY_CONFIG.forEach(cat => { groupRevenue[cat.label] = 0; });
    filteredData.value.forEach(item => {
      const raw = item.channelRaw || item.channel;
      const cat = CATEGORY_CONFIG.find(c => c.keywords.some(kw => raw.includes(kw))) || CATEGORY_CONFIG[CATEGORY_CONFIG.length - 1];
      groupRevenue[cat.label] = (groupRevenue[cat.label] || 0) + (Number(item.amount) || 0);
    });
    const data = Object.entries(groupRevenue).filter(([, v]) => v > 0).map(([name, value]) => ({ name, value }));
    const total = data.reduce((s, d) => s + d.value, 0);
    const ALL_COLORS = ['#3b82f6', '#f97316', '#22c55e', '#a855f7', '#ef4444', '#eab308'];
    return {
      tooltip: { trigger: 'item', formatter: '{b}：NT$ {c}<br/>佔比 {d}%' },
      legend: { orient: 'horizontal', bottom: 0, textStyle: { fontSize: 11 }, formatter: (name) => { const item = data.find(d => d.name === name); return item && total ? `${name}  ${((item.value / total) * 100).toFixed(1)}%` : name; } },
      color: ALL_COLORS,
      series: [{ type: 'pie', radius: ['0%', '48%'], center: ['50%', '45%'], data, label: { show: true, formatter: '{b}\n{d}%', fontSize: 11, fontWeight: 'bold', position: 'outside' }, labelLine: { show: true, length: 8, length2: 10 }, minShowLabelAngle: 10 }],
    };
  });

  const ecomPieChartOptions = computed(() => {
    const qualifying = dynamicEcomChannels.value;
    const channelRevenue = {};
    ecomFilteredData.value.forEach(item => {
      const normKey = normalizeChannelName(item.channelRaw || item.channel);
      const amt = Number(item.amount) || 0;
      if (qualifying.has(normKey)) {
        const label = CHANNEL_NORMALIZE_MAP[normKey]?.label || normKey;
        channelRevenue[label] = (channelRevenue[label] || 0) + amt;
      } else {
        channelRevenue['其他通路'] = (channelRevenue['其他通路'] || 0) + amt;
      }
    });
    const data = Object.entries(channelRevenue).map(([name, value]) => ({ name, value }));
    const total = data.reduce((s, d) => s + d.value, 0);
    const ECOM_COLORS = ['#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#94a3b8'];
    return {
      tooltip: { trigger: 'item', formatter: '{b}：NT$ {c}<br/>佔比 {d}%' },
      legend: { orient: 'vertical', left: '2%', top: 'middle', textStyle: { fontSize: 11 }, formatter: (name) => { const item = data.find(d => d.name === name); return item && total ? `${name}  ${((item.value / total) * 100).toFixed(1)}%` : name; } },
      color: ECOM_COLORS,
      series: [{ type: 'pie', radius: ['0%', '52%'], center: ['62%', '50%'], data, label: { show: true, formatter: '{b}\n{d}%', fontSize: 11, fontWeight: 'bold', position: 'outside' }, labelLine: { show: true, length: 8, length2: 10 }, minShowLabelAngle: 10 }],
    };
  });

  const storePieChartOptions = computed(() => {
    const channelRevenue = {};
    storeFilteredData.value.forEach(item => {
      const key = (item.channelRaw || item.channel).toString().trim();
      channelRevenue[key] = (channelRevenue[key] || 0) + (Number(item.amount) || 0);
    });
    const data = Object.entries(channelRevenue).map(([name, value]) => ({ name, value }));
    const total = data.reduce((s, d) => s + d.value, 0);
    const STORE_COLORS = ['#f43f5e', '#f97316', '#facc15', '#4ade80', '#2dd4bf', '#60a5fa', '#a78bfa', '#fb7185'];
    return {
      tooltip: { trigger: 'item', formatter: '{b}：NT$ {c}<br/>佔比 {d}%' },
      legend: { orient: 'vertical', left: '2%', top: 'middle', textStyle: { fontSize: 11 }, formatter: (name) => { const item = data.find(d => d.name === name); return item && total ? `${name}  ${((item.value / total) * 100).toFixed(1)}%` : name; } },
      color: STORE_COLORS,
      series: [{ type: 'pie', radius: ['0%', '52%'], center: ['62%', '50%'], data, label: { show: true, formatter: '{b}\n{d}%', fontSize: 11, fontWeight: 'bold', position: 'outside' }, labelLine: { show: true, length: 8, length2: 10 }, minShowLabelAngle: 10 }],
    };
  });

  const channelMonitorChartOptions = computed(() => {
    const data = channelDashboardData.value;
    if (!data.length) return null;
    const focusGroup = expandedGroups.value.length === 1 ? data.find(g => g.name === expandedGroups.value[0]) : null;
    const items = focusGroup ? focusGroup.children : data;
    if (!items.length) return null;

    const metric = channelChartMetric.value;
    const growth = channelChartGrowth.value;
    const labels     = items.map(d => d.label);
    const metricVals = items.map(d => metric === 'revenue' ? d.revenue : d.quantity);
    const growthVals = items.map(d => growth === 'mom' ? d.mom : d.yoy);
    const BAR_COLORS = ['#3b82f6', '#60a5fa', '#818cf8', '#34d399', '#fb923c', '#a78bfa', '#f87171', '#06b6d4'];

    const validGrowth = growthVals.filter(v => v != null);
    const rawGrowthMax = validGrowth.length ? Math.max(...validGrowth) : 100;
    const rawGrowthMin = validGrowth.length ? Math.min(...validGrowth) : -100;
    const growthAxisMax = Math.min(Math.ceil(rawGrowthMax * 1.3 / 50) * 50, 200);
    const growthAxisMin = Math.max(Math.floor(rawGrowthMin * 1.3 / 50) * 50, -150);

    return {
      tooltip: {
        trigger: 'axis', axisPointer: { type: 'shadow' },
        formatter(params) {
          let r = `<b>${params[0].axisValue}</b><br/>`;
          params.forEach(p => {
            if (p.seriesType === 'bar') {
              r += `${p.marker} ${p.seriesName}：${metric === 'revenue' ? formatCurrency(p.value) : `${(p.value || 0).toLocaleString()} 件`}<br/>`;
            } else {
              r += `${p.marker} ${p.seriesName}：${p.value == null ? 'N/A' : `${p.value >= 0 ? '+' : ''}${p.value.toFixed(1)}%`}<br/>`;
            }
          });
          return r;
        },
      },
      grid: { left: '3%', right: '12%', bottom: '3%', top: '10%', containLabel: true },
      xAxis: { type: 'category', data: labels, axisLabel: { fontSize: 11, interval: 0, rotate: labels.length > 6 ? 30 : 0 } },
      yAxis: [
        { type: 'value', axisLabel: { formatter: metric === 'revenue' ? v => `${(v / 10000).toFixed(0)}萬` : v => v.toLocaleString(), fontSize: 10, color: '#9ca3af' }, splitLine: { lineStyle: { color: '#f3f4f6' } } },
        { type: 'value', name: growth === 'mom' ? 'MoM%' : 'YoY%', min: growthAxisMin, max: growthAxisMax, nameTextStyle: { fontSize: 10, color: '#9ca3af' }, axisLabel: { formatter: v => `${v >= 0 ? '+' : ''}${v.toFixed(0)}%`, fontSize: 10, color: '#9ca3af' }, splitLine: { show: false } },
      ],
      series: [
        {
          name: metric === 'revenue' ? '營收' : '銷量', type: 'bar', yAxisIndex: 0, barMaxWidth: 52,
          data: metricVals.map((v, i) => ({ value: v, itemStyle: { color: BAR_COLORS[i % BAR_COLORS.length], borderRadius: [4, 4, 0, 0] } })),
          label: { show: true, position: 'insideTop', formatter: p => metric === 'revenue' ? `${(p.value / 10000).toFixed(0)}萬` : (p.value || 0).toLocaleString(), fontSize: 10, color: '#fff' },
        },
        {
          name: growth === 'mom' ? 'MoM%' : 'YoY%', type: 'line', yAxisIndex: 1, symbol: 'circle', symbolSize: 8,
          lineStyle: { color: '#f59e0b', width: 2 },
          data: growthVals.map(v => ({ value: v, itemStyle: { color: v == null ? '#d1d5db' : v >= 0 ? '#10b981' : '#ef4444' } })),
          label: { show: true, position: 'top', formatter: p => p.value == null ? '' : `${p.value >= 0 ? '+' : ''}${p.value.toFixed(1)}%`, fontSize: 9, color: '#374151' },
        },
      ],
    };
  });

  // ----- Data loading -----

  async function loadData() {
    try {
      loading.value = true;
      error.value = null;
      const result = await dataSourcesStore.fetchRealSales();
      rawData.value = result.data;
      loading.value = false;
    } catch (err) {
      console.error('Load error:', err);
      error.value = err.message;
      loading.value = false;
    }
  }

  // ----- Watches -----

  watch(activeDateRange, () => {
    ecSelectedItems.value   = ['GROUP_TOTAL'];
    storeSelectedItems.value = ['GROUP_TOTAL'];
  });

  watch(() => dataSourcesStore.refreshKey, loadData);

  onMounted(() => { loadData(); });

  // ----- Public API -----

  return {
    // State
    loading, error, excludeExport, toggleExcludeExport,
    // Channel config (dynamic grouping)
    channelConfig, updateChannelConfig,
    // Date controls
    activeDateRange, activeDateBoundsLabel, selectedChannel, selectedBrand,
    activeDatePreset, customDateRange, customPopoverShow, customLabel,
    datePills, dateShortcuts, channelOptions, brandOptions,
    applyDatePreset, applyShortcut, onCustomDateConfirm,
    updateChannel: (val) => dashboardStore.updateChannel(val),
    updateBrand:   (val) => dashboardStore.updateBrand(val),
    // Brand analysis
    brandContributions, topBrandInfo,
    // Channel dashboard
    expandedGroups, toggleGroup,
    channelChartMetric, channelChartGrowth, channelChartTitle,
    channelDashboardData,
    // KPI & analysis
    kpi, salesAnalysis,
    top10Products, growthTop10Products, declineTop10Products, mainlineDeclineProducts,
    topProductsGrowthMetric, periodComparisonLabels,
    // O2O
    o2oTab, storeCardData, ecomCardData,
    // Group filters
    ecomFilterOptions, storeFilterOptions,
    ecSelectedItems, storeSelectedItems,
    toggleEcomItem, toggleStoreItem,
    ecomFilteredData, storeFilteredData,
    // Trend granularity
    trendGranularity, ecomTrendGranularity, storeTrendGranularity,
    // Chart options
    lineChartOptions, ecomLineChartOptions, storeLineChartOptions,
    pieChartOptions, ecomPieChartOptions, storePieChartOptions,
    channelMonitorChartOptions,
    // Format helpers
    formatCurrency, formatGrowth, momYoyClass,
    // Data loading
    loadData,
  };
}
