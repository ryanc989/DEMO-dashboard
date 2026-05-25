import { ref, computed, watch, onMounted } from 'vue';
import { extractProductCode, getChannelGroup } from '@/utils/dataProcessor';
import { useDataSourcesStore } from '@/stores/dataSources';
import { useNavigationStore } from '@/stores/navigation';

export function useProductLogic() {
  // ── 主題色票 ──
  const themeColors = ['#3b82f6', '#14b8a6', '#f97316', '#8b5cf6'];

  // ── 狀態 ──
  const loading = ref(true);
  const error   = ref(null);
  const salesData = ref([]);

  const dateRange         = ref('thisMonth');
  const customDateRange   = ref(null);
  const customPopoverShow = ref(false);
  const selectedChannels  = ref(['ecom', 'store', 'distributor', 'commercial']);
  const selectedProducts  = ref([null, null, null, null]);

  // ── 日期範圍計算 ──
  function getDateBounds(mode) {
    const today = new Date();
    const yyyy  = today.getFullYear();
    const mm    = today.getMonth();
    const fmt   = (d) => d.toISOString().slice(0, 10);

    if (mode === 'thisMonth') return { start: fmt(new Date(yyyy, mm, 1)),     end: fmt(new Date(yyyy, mm + 1, 0)) };
    if (mode === 'lastMonth') return { start: fmt(new Date(yyyy, mm - 1, 1)), end: fmt(new Date(yyyy, mm, 0)) };
    if (mode === '7days')  { const s = new Date(today); s.setDate(s.getDate() - 6);  return { start: fmt(s), end: fmt(today) }; }
    if (mode === '30days') { const s = new Date(today); s.setDate(s.getDate() - 29); return { start: fmt(s), end: fmt(today) }; }
    if (mode === '90days') { const s = new Date(today); s.setDate(s.getDate() - 89); return { start: fmt(s), end: fmt(today) }; }
    if (mode === 'thisYear') return { start: `${yyyy}-01-01`, end: fmt(new Date(yyyy, 11, 31)) };
    if (mode === 'custom' && customDateRange.value) {
      const [ts1, ts2] = customDateRange.value;
      return { start: fmt(new Date(ts1)), end: fmt(new Date(ts2)) };
    }
    return { start: '2000-01-01', end: '2099-12-31' };
  }

  const activeDateBoundsLabel = computed(() => {
    const { start, end } = getDateBounds(dateRange.value);
    return `${start} ~ ${end}`;
  });

  // ── 資料載入 ──
  async function loadData() {
    try {
      loading.value = true;
      error.value   = null;
      const result  = await useDataSourcesStore().fetchRealSales();
      salesData.value = result.data;
    } catch (err) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  }

  // ── 產品清單 ──
  const productList = computed(() => {
    const map = {};
    salesData.value.forEach(item => {
      const code = item.productCode || extractProductCode(item.productName);
      if (code && !map[code]) map[code] = { code, name: item.productName };
    });
    return Object.values(map).sort((a, b) => a.code.localeCompare(b.code));
  });

  const allOptions = computed(() =>
    productList.value.map(p => ({
      label: `${p.code} - ${p.name}`,
      value: p.code,
      name:  p.name,
      code:  p.code,
    }))
  );

  // ── 近 30 天熱銷 TOP10 ──
  const HOT_EXCLUDE = ['收入', '費', '服務', '運費', '搬運', '安裝', '維修', '保固', '加購', '贈品', '折扣', '優惠'];
  const top10HotProducts = computed(() => {
    const d = new Date(); d.setDate(d.getDate() - 29);
    const start = d.toISOString().slice(0, 10);
    const map = {};
    salesData.value.forEach(item => {
      if (!item.productCode) return;
      if (HOT_EXCLUDE.some(kw => (item.productName || '').includes(kw))) return;
      if (item.date < start) return;
      if (!map[item.productCode]) map[item.productCode] = { code: item.productCode, name: item.productName, qty: 0, revenue: 0 };
      map[item.productCode].qty     += (Number(item.quantity) || 0);
      map[item.productCode].revenue += (Number(item.amount)   || 0);
    });
    return Object.values(map)
      .filter(p => p.qty > 0 && p.revenue / p.qty >= 500)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);
  });

  // ── ProductSelector 事件處理 ──
  function addHotProduct(code) {
    const emptyIdx = selectedProducts.value.findIndex(v => v === null);
    selectedProducts.value[emptyIdx !== -1 ? emptyIdx : 3] = code;
  }

  function handleProductSelect(index, value) {
    selectedProducts.value[index] = value ?? null;
  }

  // ── 跨 View 導航 ──
  const navStore = useNavigationStore();

  function applyPendingProducts() {
    const pending = navStore.pendingProducts;
    if (!pending.length || !productList.value.length) return;
    pending.forEach((productName) => {
      const matched = productList.value.find(p => p.name === productName);
      const code    = matched ? matched.code : extractProductCode(productName);
      if (!code) return;
      if (selectedProducts.value.includes(code)) return;
      const emptyIdx = selectedProducts.value.findIndex(v => v === null);
      if (emptyIdx === -1) return;
      selectedProducts.value[emptyIdx] = code;
    });
    navStore.clearProducts();
  }

  watch(() => navStore.pendingProducts, applyPendingProducts, { deep: true });
  watch(productList, (list) => { if (list.length && navStore.pendingProducts.length) applyPendingProducts(); });

  // ── 有效產品列表 ──
  const activeProducts = computed(() => selectedProducts.value.filter(v => v !== null));

  // ── 資料輔助函式 ──
  function getProductName(code) {
    return productList.value.find(p => p.code === code)?.name ?? code;
  }

  function getFilteredData(productCode) {
    const { start, end } = getDateBounds(dateRange.value);
    return salesData.value.filter(item => {
      const code = item.productCode || extractProductCode(item.productName);
      if (code !== productCode) return false;
      if (item.date < start || item.date > end) return false;
      return selectedChannels.value.includes(getChannelGroup(item.channelRaw || item.channel));
    });
  }

  function getPrevPeriodData(productCode) {
    const { start, end } = getDateBounds(dateRange.value);
    const startDate = new Date(start);
    const diff      = new Date(end) - startDate;
    const prevEnd   = new Date(startDate.getTime() - 1);
    const prevStart = new Date(prevEnd.getTime() - diff);
    const ps = prevStart.toISOString().slice(0, 10);
    const pe = prevEnd.toISOString().slice(0, 10);
    return salesData.value.filter(item => {
      const code = item.productCode || extractProductCode(item.productName);
      if (code !== productCode) return false;
      if (item.date < ps || item.date > pe) return false;
      return selectedChannels.value.includes(getChannelGroup(item.channelRaw || item.channel));
    });
  }

  // ── ComparisonOverview prop ──
  const comparisonProducts = computed(() =>
    activeProducts.value.map(code => ({
      code,
      name: getProductName(code),
      data: getFilteredData(code),
    }))
  );

  watch(() => useDataSourcesStore().refreshKey, loadData);
  onMounted(loadData);

  return {
    themeColors,
    loading, error,
    dateRange, customDateRange, customPopoverShow, selectedChannels, selectedProducts,
    activeDateBoundsLabel,
    allOptions, top10HotProducts,
    activeProducts, comparisonProducts,
    loadData,
    addHotProduct, handleProductSelect,
    getProductName, getFilteredData, getPrevPeriodData,
  };
}
