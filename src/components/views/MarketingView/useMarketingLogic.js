import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
import { calculateROAS, generateRecommendation } from '@/utils/calculations';
import { computeAdEfficiency } from '@/utils/dataProcessor';
import { useDataSourcesStore } from '@/stores/dataSources';

export function useMarketingLogic() {
  // ── State ────────────────────────────────────────────────────────────────────
  const loading = ref(true);
  const error = ref(null);
  const marketingData = ref([]);
  const salesData = ref([]);
  const estimatesData = ref([]);
  const targetRevenue = ref(0);
  const campaignMeta = ref({});
  const selectedMonth = ref('');
  const selectedPlatform = ref('all');
  const activeTab = ref('overview');
  const adEfficiencyRef = ref(null);
  const allMonthsInJson = ref([]);

  // ── Options ──────────────────────────────────────────────────────────────────
  const platformOptions = [
    { label: '全部', value: 'all' },
    { label: 'META', value: 'META' },
    { label: 'GOOGLE', value: 'GOOGLE' },
  ];

  const monthOptions = computed(() =>
    allMonthsInJson.value.map(m => {
      const [yyyy, mm] = m.split('-');
      const yy = String(parseInt(yyyy, 10) - 2000).padStart(2, '0');
      return { label: `${yy}年${mm}月廣告編排`, value: m };
    }).reverse()
  );

  // ── Normalisation helpers ────────────────────────────────────────────────────
  function normalizeObjective(raw) {
    if (!raw) return 'CONVERSION';
    const s = raw.toUpperCase();
    if (s.includes('最高成效') || s.includes('PMAX') || s.includes('PERFORMANCE_MAX')) return 'PMAX';
    if (s.includes('關鍵字') || s.includes('KEYWORD') || s.includes('SEARCH')) return 'KEYWORD';
    if (s.includes('流量')) return 'TRAFFIC';
    if (s.includes('轉換')) return 'CONVERSION';
    if (s.includes('名單') || s.includes('LEAD')) return 'LEADS';
    if (s.includes('曝光') || s.includes('品牌') || s.includes('知名度')) return 'AWARENESS';
    return 'CONVERSION';
  }

  function normalizePlatformFromAccount(adAccount) {
    if (!adAccount) return 'META';
    if (adAccount.startsWith('G_') || adAccount.startsWith('GOOGLE')) return 'GOOGLE';
    return 'META';
  }

  function calcDays(startDate, endDate) {
    if (!startDate || !endDate) return 0;
    const parse = (s) => {
      if (!s) return null;
      const parts = s.split(/[-\/]/);
      if (parts.length === 3) return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      if (parts.length === 2) return new Date(2000, Number(parts[0]) - 1, Number(parts[1]));
      return null;
    };
    const s = parse(startDate);
    const e = parse(endDate);
    if (!s || !e) return 0;
    const diff = Math.round((e - s) / 86400000) + 1;
    return diff > 0 ? diff : 0;
  }

  function normalizeRealAd(ad, idx) {
    const objective = normalizeObjective(ad.objective);
    const platform = normalizePlatformFromAccount(ad.adAccount);
    const campaign = ad.adAccount || `AD_${idx}`;
    return {
      ...ad,
      campaign,
      platform,
      adObjective: objective,
      actualSpend: Number(ad.actualSpend) || 0,
      totalBudget: Number(ad.totalBudget) || 0,
      productCode: ad.productCode || '',
      targetChannel: ad.targetChannel || 'ALL',
      days: calcDays(ad.startDate, ad.endDate),
    };
  }

  // ── Data loading ─────────────────────────────────────────────────────────────
  async function loadData() {
    try {
      loading.value = true;
      error.value = null;

      const ds = useDataSourcesStore();
      const [adData, salesResult, estimatesResult] = await Promise.all([
        ds.fetchRealMarketing(),
        ds.fetchRealSales(),
        ds.fetchEstimates().catch(() => ({ data: [] })),
      ]);

      const months = [...new Set((adData.data || []).map(item => item.month).filter(Boolean))].sort();
      allMonthsInJson.value = months;

      if (!selectedMonth.value && months.length > 0) {
        selectedMonth.value = months[months.length - 1];
      }

      marketingData.value = (adData.data || [])
        .filter(item => item.month === selectedMonth.value)
        .map(normalizeRealAd);

      salesData.value = salesResult.data || [];
      estimatesData.value = estimatesResult.data || [];
      targetRevenue.value = adData.targetRevenue || 0;

      const meta = {};
      marketingData.value.forEach(ad => {
        if (ad.campaign && !meta[ad.campaign]) {
          meta[ad.campaign] = {
            objective: ad.adObjective,
            source_platform: ad.platform,
            target_channel: ad.targetChannel,
          };
        }
      });
      campaignMeta.value = meta;

      loading.value = false;
    } catch (err) {
      error.value = err.message;
      loading.value = false;
    }
  }

  // ── Computed ─────────────────────────────────────────────────────────────────
  const adEfficiencyRows = computed(() => {
    if (!marketingData.value.length || !salesData.value.length) return [];
    return computeAdEfficiency(marketingData.value, salesData.value, selectedMonth.value);
  });

  const estimatesMap = computed(() => {
    const map = {};
    estimatesData.value.forEach(e => {
      if (e.month === selectedMonth.value) map[e.productCode] = e.targetQuantity;
    });
    return map;
  });

  const enrichedData = computed(() => {
    const activeMonthKey = selectedMonth.value;
    return marketingData.value.map(ad => {
      const targetChannel = ad.targetChannel || 'ALL';
      const matchedSales = salesData.value.filter(sale => {
        const saleMonth = sale.date ? sale.date.substring(0, 7) : '';
        if (saleMonth !== activeMonthKey) return false;
        if (targetChannel === 'ALL') return true;
        return sale.channel === targetChannel;
      });
      const salesRevenue = matchedSales.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
      const actualQty = matchedSales.reduce((sum, s) => sum + (Number(s.quantity) || 0), 0);
      const roasResult = calculateROAS(ad.actualSpend, salesRevenue);
      return {
        ...ad,
        targetChannel,
        salesRevenue,
        actualQty,
        roas: roasResult.roas,
        roasStatus: roasResult.status,
        recommendation: generateRecommendation({ ...ad, status: roasResult.status }),
      };
    });
  });

  const filteredData = computed(() =>
    enrichedData.value.filter(item =>
      selectedPlatform.value === 'all' || item.platform === selectedPlatform.value
    )
  );

  const kpi = computed(() => {
    const data = filteredData.value;
    const totalBudget = data.reduce((sum, item) => sum + (item.totalBudget || 0), 0);
    const totalSpend = data.reduce((sum, item) => sum + item.actualSpend, 0);

    const activeChannels = selectedPlatform.value !== 'all'
      ? new Set(data.map(item => item.targetChannel))
      : null;
    const totalRevenue = salesData.value
      .filter(sale => {
        if (!sale.date || sale.date.substring(0, 7) !== selectedMonth.value) return false;
        if (activeChannels) return activeChannels.has(sale.channel);
        return true;
      })
      .reduce((sum, sale) => sum + (Number(sale.amount) || 0), 0);

    const overallROAS = totalSpend > 0 ? parseFloat((totalRevenue / totalSpend).toFixed(2)) : 0;
    const budgetUsageRate = totalBudget > 0 ? parseFloat((totalSpend / totalBudget * 100).toFixed(1)) : 0;

    const now = new Date();
    const daysElapsed = now.getDate();
    const totalDays = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const monthProgress = parseFloat(((daysElapsed / totalDays) * 100).toFixed(1));

    const target = targetRevenue.value;
    const revenueProgress = target > 0 ? parseFloat((totalRevenue / target * 100).toFixed(1)) : 0;

    return { totalBudget, totalSpend, budgetUsageRate, totalRevenue, overallROAS, daysElapsed, totalDays, monthProgress, targetRevenue: target, revenueProgress };
  });

  // ── Lifecycle & watches ───────────────────────────────────────────────────────
  function handleResize() {
    adEfficiencyRef.value?.resizeChart();
  }

  watch(selectedMonth, loadData);
  watch(() => useDataSourcesStore().refreshKey, loadData);

  onMounted(() => {
    loadData();
    window.addEventListener('resize', handleResize);
  });

  onBeforeUnmount(() => {
    window.removeEventListener('resize', handleResize);
  });

  return {
    loading,
    error,
    marketingData,
    salesData,
    campaignMeta,
    selectedMonth,
    selectedPlatform,
    activeTab,
    adEfficiencyRef,
    platformOptions,
    monthOptions,
    adEfficiencyRows,
    estimatesMap,
    filteredData,
    kpi,
    loadData,
  };
}
