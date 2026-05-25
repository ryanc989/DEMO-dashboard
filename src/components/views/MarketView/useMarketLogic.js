import { ref, computed, watch } from 'vue';
import { CHANNEL_MAP } from '@/utils/constants';
import { normalizeCityName } from '@/utils/dataProcessor';
import { useDataSourcesStore } from '@/stores/dataSources';
import { computePeriods } from '@/utils/periodCalculations';
import { calculateMoM } from '@/utils/calculations';

export const REGION_MAP = {
  '台北市': '北部', '新北市': '北部', '基隆市': '北部', '桃園市': '北部',
  '新竹市': '北部', '新竹縣': '北部', '宜蘭縣': '北部',
  '苗栗縣': '中部', '台中市': '中部', '彰化縣': '中部', '南投縣': '中部', '雲林縣': '中部',
  '嘉義市': '南部', '嘉義縣': '南部', '台南市': '南部', '高雄市': '南部', '屏東縣': '南部',
  '台東縣': '東部離島', '花蓮縣': '東部離島', '澎湖縣': '東部離島', '金門縣': '東部離島', '連江縣': '東部離島',
};

const REGION_ORDER = ['北部', '中部', '南部', '東部離島'];

export function useMarketLogic() {
  // ── State ─────────────────────────────────────────────────────────────────────
  const salesData = ref([]);
  const loading = ref(true);
  const error = ref(null);
  const dateRange = ref('thisMonth');
  const customDateRange = ref(null);
  const selectedCity = ref(null);
  const activeMatrixRegion = ref('北部');

  // ── Date Bounds ───────────────────────────────────────────────────────────────
  function getDateBounds(mode) {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = today.getMonth();
    const fmt = (d) => d.toISOString().slice(0, 10);

    if (mode === 'thisMonth') return { start: fmt(new Date(yyyy, mm, 1)),     end: fmt(new Date(yyyy, mm + 1, 0)) };
    if (mode === 'lastMonth') return { start: fmt(new Date(yyyy, mm - 1, 1)), end: fmt(new Date(yyyy, mm, 0)) };
    if (mode === '7days')  { const s = new Date(today); s.setDate(s.getDate() - 6);  return { start: fmt(s), end: fmt(today) }; }
    if (mode === '30days') { const s = new Date(today); s.setDate(s.getDate() - 29); return { start: fmt(s), end: fmt(today) }; }
    if (mode === '90days') { const s = new Date(today); s.setDate(s.getDate() - 89); return { start: fmt(s), end: fmt(today) }; }
    if (mode === 'thisYear') return { start: `${yyyy}-01-01`, end: `${yyyy}-12-31` };
    if (mode === 'custom' && customDateRange.value) {
      const [ts1, ts2] = customDateRange.value;
      return { start: fmt(new Date(ts1)), end: fmt(new Date(ts2)) };
    }
    return { start: '2000-01-01', end: '2099-12-31' };
  }

  function getPrevBounds(mode) {
    const { start, end } = getDateBounds(mode);
    const s = new Date(start), e = new Date(end);
    const diff = e - s;
    const prevEnd = new Date(s.getTime() - 24 * 60 * 60 * 1000);
    const prevStart = new Date(prevEnd.getTime() - diff);
    return { start: prevStart.toISOString().slice(0, 10), end: prevEnd.toISOString().slice(0, 10) };
  }

  // ── Display Computeds ─────────────────────────────────────────────────────────
  const customLabel = computed(() => {
    if (!customDateRange.value) return '自訂';
    const fmt = (ts) => {
      const d = new Date(ts);
      return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
    };
    return `${fmt(customDateRange.value[0])} ~ ${fmt(customDateRange.value[1])}`;
  });

  const activeDateBoundsLabel = computed(() => {
    const { start, end } = getDateBounds(dateRange.value);
    return `${start} ~ ${end}`;
  });

  // ── Non-local Channel Identifiers ─────────────────────────────────────────────
  const NON_LOCAL_RAWS = ['達康', '報廢', '電話', '外銷', '贈品', '商用', '轉維修費'];
  const isConsignment   = (item) => (item.channelRaw || '').includes('寄倉');
  const isNonLocalOther = (item) => NON_LOCAL_RAWS.some(kw => (item.channelRaw || '').includes(kw));

  // ── Data Loading ──────────────────────────────────────────────────────────────
  async function loadData() {
    try {
      loading.value = true;
      error.value   = null;
      const result  = await useDataSourcesStore().fetchRealSales();
      salesData.value = result.data;
      autoSelectTopProduct();
    } catch (err) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  }

  // ── Filtered Data ─────────────────────────────────────────────────────────────
  const filteredData = computed(() => {
    const { start, end } = getDateBounds(dateRange.value);
    return salesData.value.filter(item => item.date >= start && item.date <= end);
  });

  // P2 (MoM) and P3 (YoY) periods derived from the current selection.
  const periods = computed(() => {
    const { start, end } = getDateBounds(dateRange.value);
    return computePeriods(start, end);
  });

  const p2FilteredData = computed(() => {
    const { start, end } = periods.value.p2;
    return salesData.value.filter(item => item.date >= start && item.date <= end);
  });

  const p3FilteredData = computed(() => {
    const { start, end } = periods.value.p3;
    return salesData.value.filter(item => item.date >= start && item.date <= end);
  });

  // Build { city → { productCode → revenue } } from any item array.
  function buildCityProductRevMap(items) {
    const map = {};
    items.forEach(item => {
      const city = normalizeCityName(item.address);
      const code = item.productCode || '';
      if (!city || !code) return;
      if (!map[city]) map[city] = {};
      map[city][code] = (map[city][code] || 0) + item.amount;
    });
    return map;
  }

  // ── City Aggregations ─────────────────────────────────────────────────────────
  const cityData = computed(() => {
    const map = {};
    filteredData.value.forEach(item => {
      const city = normalizeCityName(item.address);
      if (!city) return;
      if (!map[city]) map[city] = { revenue: 0, qty: 0, orders: 0 };
      map[city].revenue += item.amount;
      map[city].qty     += item.quantity;
      map[city].orders  += 1;
    });
    return Object.entries(map)
      .map(([city, d]) => ({ city, ...d }))
      .sort((a, b) => b.revenue - a.revenue);
  });

  const consignmentData = computed(() => {
    let revenue = 0, qty = 0, orders = 0;
    const breakdown = {};
    filteredData.value.forEach(item => {
      if ((item.address || '').trim()) return;
      if (!isConsignment(item)) return;
      const raw = (item.channelRaw || '').trim();
      revenue += item.amount; qty += item.quantity; orders += 1;
      breakdown[raw] = (breakdown[raw] || 0) + item.amount;
    });
    return { revenue, qty, orders, breakdown };
  });

  const nonLocalOtherData = computed(() => {
    let revenue = 0, qty = 0, orders = 0;
    const breakdown = {};
    filteredData.value.forEach(item => {
      if ((item.address || '').trim()) return;
      if (isConsignment(item)) return;
      if (!isNonLocalOther(item)) return;
      const raw = (item.channelRaw || '').trim();
      revenue += item.amount; qty += item.quantity; orders += 1;
      breakdown[raw] = (breakdown[raw] || 0) + item.amount;
    });
    return { revenue, qty, orders, breakdown };
  });

  // ── City × Channel Aggregation (for penetration chart) ────────────────────────
  const cityChannelData = computed(() => {
    const data = {};
    filteredData.value.forEach(item => {
      const city = normalizeCityName(item.address);
      if (!city) return;
      const ch = item.channel || 'OTHER';
      if (!data[city]) data[city] = {};
      data[city][ch] = (data[city][ch] || 0) + item.amount;
    });
    return data;
  });

  const channelKeys = computed(() => Object.keys(CHANNEL_MAP).filter(k => k !== 'OTHER'));

  // ── Selected-city KPIs ────────────────────────────────────────────────────────
  const selectedCityItems = computed(() => {
    if (!selectedCity.value) {
      return filteredData.value.filter(item => (item.address || '').trim());
    }
    return filteredData.value.filter(item => normalizeCityName(item.address) === selectedCity.value);
  });

  const selectedCityPrevItems = computed(() => {
    const { start, end } = getPrevBounds(dateRange.value);
    if (!selectedCity.value) {
      return salesData.value.filter(item =>
        (item.address || '').trim() && item.date >= start && item.date <= end
      );
    }
    return salesData.value.filter(item =>
      normalizeCityName(item.address) === selectedCity.value &&
      item.date >= start && item.date <= end
    );
  });

  const cityKpi = computed(() => {
    const items    = selectedCityItems.value;
    const revenue  = items.reduce((s, r) => s + r.amount,   0);
    const qty      = items.reduce((s, r) => s + r.quantity,  0);
    const avgPrice = qty > 0 ? revenue / qty : 0;

    const prev        = selectedCityPrevItems.value;
    const prevRevenue = prev.reduce((s, r) => s + r.amount, 0);
    const mom         = prevRevenue > 0 ? (revenue - prevRevenue) / prevRevenue : null;

    return { revenue, qty, avgPrice, mom };
  });

  const cityTop5Revenue = computed(() => {
    const map = {};
    selectedCityItems.value.forEach(item => {
      const code = item.productCode || '';
      if (!code) return;
      if (!map[code]) map[code] = { code, name: item.productName || code, revenue: 0, qty: 0 };
      map[code].revenue += item.amount;
      map[code].qty     += item.quantity;
    });
    return Object.values(map).sort((a, b) => b.revenue - a.revenue).slice(0, 5);
  });

  const cityTop5Qty = computed(() => {
    const map = {};
    selectedCityItems.value.forEach(item => {
      const code = item.productCode || '';
      if (!code) return;
      if (!map[code]) map[code] = { code, name: item.productName || code, revenue: 0, qty: 0 };
      map[code].revenue += item.amount;
      map[code].qty     += item.quantity;
    });
    return Object.values(map).sort((a, b) => b.qty - a.qty).slice(0, 5);
  });

  // City rankings filtered to the currently-active region tab in the DNA matrix.
  const filteredCityRankData = computed(() =>
    cityData.value.filter(c => REGION_MAP[c.city] === activeMatrixRegion.value)
  );

  // ── All Cities Top Products (City DNA) ───────────────────────────────────────
  const allCitiesTopProducts = computed(() => {
    // P1: build city → product map
    const cityProductMap = {};
    filteredData.value.forEach(item => {
      const city = normalizeCityName(item.address);
      if (!city) return;
      const code = item.productCode || '';
      if (!code) return;
      if (!cityProductMap[city]) cityProductMap[city] = {};
      if (!cityProductMap[city][code]) cityProductMap[city][code] = { code, name: item.productName || code, revenue: 0, qty: 0 };
      cityProductMap[city][code].revenue += item.amount;
      cityProductMap[city][code].qty     += item.quantity;
    });

    // P2 / P3 city×product revenue maps for growth rate calculation
    const p2Map = buildCityProductRevMap(p2FilteredData.value);
    const p3Map = buildCityProductRevMap(p3FilteredData.value);

    const result = {};
    cityData.value.forEach(({ city, revenue: cityRevenue }) => {
      if (!cityProductMap[city]) { result[city] = []; return; }
      result[city] = Object.values(cityProductMap[city])
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5)
        .map(p => {
          const p2Rev = p2Map[city]?.[p.code] || 0;
          const p3Rev = p3Map[city]?.[p.code] || 0;
          return {
            ...p,
            penetration: cityRevenue > 0 ? p.revenue / cityRevenue : 0,
            mom: p2Rev > 0 ? calculateMoM(p.revenue, p2Rev).value : null,
            yoy: p3Rev > 0 ? calculateMoM(p.revenue, p3Rev).value : null,
          };
        });
    });
    return result;
  });

  // ── Product Penetration ───────────────────────────────────────────────────────
  const selectedProductId = ref(null);

  const productList = computed(() => {
    const map = {};
    filteredData.value.forEach(item => {
      const code = item.productCode || '';
      if (!code) return;
      if (!map[code]) map[code] = item.productName || code;
    });
    return Object.entries(map)
      .map(([code, name]) => ({ code, label: `${code} ${name}` }))
      .sort((a, b) => a.code.localeCompare(b.code));
  });

  // Pre-compute in a single O(n) pass:
  //   productCityRevenueMap: productCode → { city → revenue }
  //   categoryCityRevenueMap: category → { city → revenue }
  //   categoryProductsMap: category → { code → name } (for grouped selector)
  const _derivedMaps = computed(() => {
    const product = {};
    const category = {};
    const catProducts = {};
    filteredData.value.forEach(item => {
      const city = normalizeCityName(item.address);
      const code = item.productCode || '';
      const cat  = item.productCategory || '其他';
      const name = item.productName || code;
      if (code) {
        if (!catProducts[cat]) catProducts[cat] = {};
        catProducts[cat][code] = name;
      }
      if (!city || !code) return;
      if (!product[code]) product[code] = {};
      product[code][city] = (product[code][city] || 0) + item.amount;
      if (!category[cat]) category[cat] = {};
      category[cat][city] = (category[cat][city] || 0) + item.amount;
    });
    return { product, category, catProducts };
  });

  const productCityRevenueMap  = computed(() => _derivedMaps.value.product);
  const categoryCityRevenueMap = computed(() => _derivedMaps.value.category);

  // Grouped options for n-select: each category is a group header;
  // first child is the category-aggregate entry (value = 'cat:<name>'),
  // remaining children are individual SKUs sorted alphabetically.
  const groupedProductOptions = computed(() => {
    const { catProducts } = _derivedMaps.value;
    return Object.entries(catProducts)
      .sort((a, b) => a[0].localeCompare(b[0], 'zh-TW'))
      .map(([cat, products]) => ({
        type:     'group',
        label:    cat,
        key:      `group_${cat}`,
        children: [
          { value: `cat:${cat}`, label: `📊 ${cat}（品類整體）` },
          ...Object.entries(products)
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([code, name]) => ({ value: code, label: `${code} ${name}`.trim() })),
        ],
      }));
  });

  // Quick-access buttons: filtered, tiered, and sorted category list.
  const CAT_TIER1 = ['跑步機', '飛輪車', '划船機', '臥式健身車', '踏步機/階梯機', '橢圓機', '重量訓練機'];
  const CAT_TIER2 = ['重訓小器材', '重訓配件', '重訓椅/羅馬椅', '按摩椅', '律動儀', '按摩小物', '商用飛輪車', '商用橢圓機'];
  const CAT_BLACKLIST_KW = ['零件', '贈品'];

  const categoryQuickOptions = computed(() => {
    const tierOf = (cat) => {
      if (CAT_TIER1.includes(cat)) return 0;
      if (CAT_TIER2.includes(cat)) return 1;
      return 2;
    };
    return Object.keys(_derivedMaps.value.catProducts)
      .filter(cat => !CAT_BLACKLIST_KW.some(kw => cat.includes(kw)))
      .sort((a, b) => {
        const diff = tierOf(a) - tierOf(b);
        return diff !== 0 ? diff : a.localeCompare(b, 'zh-TW');
      })
      .map(cat => ({
        value:       `cat:${cat}`,
        shortLabel:  cat,
        isStrategic: CAT_TIER1.includes(cat),
      }));
  });

  // Penetration data: supports both individual SKU and 'cat:<name>' aggregate.
  const cityPenetrationData = computed(() => {
    const sel = selectedProductId.value;
    if (!sel) return [];
    const cityRevMap = sel.startsWith('cat:')
      ? (categoryCityRevenueMap.value[sel.slice(4)] || {})
      : (productCityRevenueMap.value[sel] || {});
    return cityData.value
      .map(({ city, revenue: cityRevenue }) => {
        const productRevenue = cityRevMap[city] || 0;
        const penetration    = cityRevenue > 0 ? productRevenue / cityRevenue : 0;
        return { city, penetration, productRevenue, cityRevenue };
      })
      .filter(d => d.cityRevenue > 0)
      .sort((a, b) => b.penetration - a.penetration);
  });

  // National penetration (Σ product revenue across all cities ÷ Σ city revenue),
  // expressed as a percentage. Used as the reference line on the regional chart
  // so reviewers can quickly tell which regions over- or under-index vs. baseline.
  const totalNationalPenetration = computed(() => {
    let prod = 0, city = 0;
    cityPenetrationData.value.forEach(d => {
      prod += d.productRevenue;
      city += d.cityRevenue;
    });
    return city > 0 ? parseFloat(((prod / city) * 100).toFixed(2)) : 0;
  });

  // Aggregate city-level penetration into four regions for drill-down overview.
  const regionalPenetrationData = computed(() => {
    const regions = {};
    cityPenetrationData.value.forEach(d => {
      const region = REGION_MAP[d.city] || '其他';
      if (!regions[region]) regions[region] = { productRevenue: 0, cityRevenue: 0 };
      regions[region].productRevenue += d.productRevenue;
      regions[region].cityRevenue    += d.cityRevenue;
    });
    return REGION_ORDER
      .filter(r => regions[r])
      .map(r => ({
        city:           r,
        penetration:    regions[r].cityRevenue > 0 ? regions[r].productRevenue / regions[r].cityRevenue : 0,
        productRevenue: regions[r].productRevenue,
        cityRevenue:    regions[r].cityRevenue,
      }));
  });

  // Display name for the current selection (used by the chart title).
  const selectedProductName = computed(() => {
    const sel = selectedProductId.value;
    if (!sel) return '';
    if (sel.startsWith('cat:')) return sel.slice(4);
    return productList.value.find(p => p.code === sel)?.label ?? sel;
  });

  // ── Region Master-Detail ──────────────────────────────────────────────────────
  const selectedRegion = ref(null);

  // Auto-select highest-penetration region whenever regional data updates.
  watch(regionalPenetrationData, (data) => {
    if (!data.length) { selectedRegion.value = null; return; }
    selectedRegion.value = [...data].sort((a, b) => b.penetration - a.penetration)[0].city;
  });

  const cityDetailPenetrationData = computed(() => {
    if (!selectedRegion.value) return [];
    return cityPenetrationData.value
      .filter(d => (REGION_MAP[d.city] || '其他') === selectedRegion.value)
      .sort((a, b) => b.penetration - a.penetration);
  });

  // ── County Trend (third-level drill-down) ────────────────────────────────────
  const selectedTrendCity = ref(null);

  // Reset trend city when the user changes region or product — stale drill-down
  // would show data for a city that may not even be in the new region/product.
  watch([selectedRegion, selectedProductId], () => {
    selectedTrendCity.value = null;
  });

  const countyTrendData = computed(() => {
    const cityKey = selectedTrendCity.value;
    const sel     = selectedProductId.value;
    if (!cityKey || !sel) return { categories: [], series: [] };

    const { start: p1Start, end: p1End } = getDateBounds(dateRange.value);
    const { start: p3Start }             = periods.value.p3;

    // Generate N consecutive date strings from a start date.
    function dateSeq(start, days) {
      const result = [];
      const d = new Date(start);
      for (let i = 0; i < days; i++) {
        result.push(new Date(d).toISOString().slice(0, 10));
        d.setDate(d.getDate() + 1);
      }
      return result;
    }

    const p1Days  = Math.round((new Date(p1End) - new Date(p1Start)) / 86400000) + 1;
    const p1Dates = dateSeq(p1Start, p1Days);
    const p3Dates = dateSeq(p3Start, p1Days);

    // Build { date → { productRev, cityRev } } for a given item array.
    function buildDailyMap(items, dateSet) {
      const map = {};
      items.forEach(item => {
        if (!dateSet.has(item.date)) return;
        if (normalizeCityName(item.address) !== cityKey) return;
        const d = item.date;
        if (!map[d]) map[d] = { productRev: 0, cityRev: 0 };
        map[d].cityRev += item.amount;
        const matches = sel.startsWith('cat:')
          ? (item.productCategory || '其他') === sel.slice(4)
          : (item.productCode || '') === sel;
        if (matches) map[d].productRev += item.amount;
      });
      return map;
    }

    const p1Set = new Set(p1Dates);
    const p3Set = new Set(p3Dates);
    const p1Map = buildDailyMap(filteredData.value, p1Set);
    const p3Map = buildDailyMap(p3FilteredData.value, p3Set);

    // Guard against division-by-zero; return 0 (not null) so the line stays continuous.
    const toPenetration = (map, dates) =>
      dates.map(d => {
        const e = map[d];
        if (!e || e.cityRev === 0) return 0;
        return parseFloat((e.productRev / e.cityRev * 100).toFixed(2));
      });

    // Weekly aggregation: sum revenue across 7-day chunks, then compute penetration.
    // Avoids cluttered daily noise for ranges > 30 days.
    function toWeekly(map, dates) {
      const weeks = [];
      for (let i = 0; i < dates.length; i += 7) {
        const chunk = dates.slice(i, i + 7);
        let productRev = 0, cityRev = 0;
        chunk.forEach(d => {
          const e = map[d];
          if (e) { productRev += e.productRev; cityRev += e.cityRev; }
        });
        weeks.push({
          label:       `${chunk[0].slice(5, 7)}/${chunk[0].slice(8, 10)}`,
          penetration: cityRev > 0 ? parseFloat((productRev / cityRev * 100).toFixed(2)) : 0,
        });
      }
      return weeks;
    }

    if (p1Days > 30) {
      const p1Weeks = toWeekly(p1Map, p1Dates);
      const p3Weeks = toWeekly(p3Map, p3Dates);
      return {
        granularity: 'weekly',
        categories:  p1Weeks.map(w => w.label),
        series: [
          { name: '今年', data: p1Weeks.map(w => w.penetration) },
          { name: '去年', data: p3Weeks.map(w => w.penetration) },
        ],
      };
    }

    return {
      granularity: 'daily',
      categories:  p1Dates.map(d => `${d.slice(5, 7)}/${d.slice(8, 10)}`),
      series: [
        { name: '今年', data: toPenetration(p1Map, p1Dates) },
        { name: '去年', data: toPenetration(p3Map, p3Dates) },
      ],
    };
  });

  // Auto-select the top-selling product (by qty) when no product is chosen yet.
  // Only fires on initial load; user-driven clears (null) are respected until
  // the next explicit loadData call.
  function autoSelectTopProduct() {
    if (selectedProductId.value !== null) return;
    const qtyMap = {};
    filteredData.value.forEach(item => {
      const code = item.productCode || '';
      if (!code) return;
      qtyMap[code] = (qtyMap[code] || 0) + item.quantity;
    });
    const entries = Object.entries(qtyMap);
    if (!entries.length) return;
    selectedProductId.value = entries.sort((a, b) => b[1] - a[1])[0][0];
  }

  // ── Auto-reload on global refresh ─────────────────────────────────────────────
  watch(() => useDataSourcesStore().refreshKey, loadData);

  return {
    // Mutable state (refs — can be mutated by the consumer)
    salesData,
    loading,
    error,
    dateRange,
    customDateRange,
    selectedCity,
    selectedProductId,
    activeMatrixRegion,
    // Display computeds
    customLabel,
    activeDateBoundsLabel,
    // Data computeds
    cityData,
    filteredCityRankData,
    consignmentData,
    nonLocalOtherData,
    cityChannelData,
    channelKeys,
    cityKpi,
    cityTop5Revenue,
    cityTop5Qty,
    selectedCityItems,
    allCitiesTopProducts,
    productList,
    groupedProductOptions,
    categoryQuickOptions,
    selectedProductName,
    cityPenetrationData,
    totalNationalPenetration,
    regionalPenetrationData,
    selectedRegion,
    cityDetailPenetrationData,
    selectedTrendCity,
    countyTrendData,
    // Actions
    loadData,
  };
}
