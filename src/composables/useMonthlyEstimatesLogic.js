import { ref, computed, onMounted, watch } from 'vue';
import { normalizeChannelName } from '@/utils/dataProcessor';
import { useDataSourcesStore } from '@/stores/dataSources';

// 支援連字符的產品碼擷取（e.g. "BH-001 跑步機" → "BH-001"）
// 共用的 extractProductCode 只匹配 [A-Z][A-Z0-9]+ 遇 "-" 即停止，
// 導致門市銷售紀錄（productCode 為空時 fallback extractProductCode）
// 擷取結果為 "BH" 而非 "BH-001"，無法對應 estimates。
function extractCode(name) {
  if (!name) return '';
  const m = name.match(/[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*/);
  return m ? m[0].toUpperCase() : '';
}

function prevMonth(m) {
  const [y, mo] = m.split('-').map(Number);
  if (mo === 1) return `${y - 1}-12`;
  return `${y}-${String(mo - 1).padStart(2, '0')}`;
}

export function useMonthlyEstimatesLogic() {
  const loading = ref(true);
  const error = ref(null);
  const estimatesData = ref([]);
  const salesData = ref([]);

  async function loadData() {
    try {
      loading.value = true;
      error.value = null;
      const store = useDataSourcesStore();
      const [estResult, salesResult] = await Promise.all([
        store.fetchEstimates(),
        store.fetchRealSales(),
      ]);
      estimatesData.value = estResult.data ?? [];
      salesData.value = salesResult.data ?? [];
    } catch (err) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  }

  // productCode -> month -> { qty, amount }
  const actualMap = computed(() => {
    const map = {};
    salesData.value.forEach(item => {
      const code = item.productCode || extractCode(item.productName);
      if (!code) return;
      const month = item.date?.slice(0, 7);
      if (!month) return;
      if (!map[code]) map[code] = {};
      if (!map[code][month]) map[code][month] = { qty: 0, amount: 0 };
      map[code][month].qty    += Number(item.quantity) || 0;
      map[code][month].amount += Number(item.amount)   || 0;
    });
    return map;
  });

  // productCode -> channel -> month -> { qty, amount }
  const channelActualMap = computed(() => {
    const map = {};
    salesData.value.forEach(item => {
      const code = item.productCode || extractCode(item.productName);
      if (!code) return;
      const month = item.date?.slice(0, 7);
      if (!month) return;
      const raw = (item.channelRaw || item.channel || '').trim() || '其他';
      const normalized = normalizeChannelName(raw);
      const ch = normalized === 'OTHER' ? raw : normalized;
      if (!map[code]) map[code] = {};
      if (!map[code][ch]) map[code][ch] = {};
      if (!map[code][ch][month]) map[code][ch][month] = { qty: 0, amount: 0 };
      map[code][ch][month].qty    += Number(item.quantity) || 0;
      map[code][ch][month].amount += Number(item.amount)   || 0;
    });
    return map;
  });

  // productCode -> month -> targetQuantity
  const targetMap = computed(() => {
    const map = {};
    estimatesData.value.forEach(e => {
      if (!map[e.productCode]) map[e.productCode] = {};
      map[e.productCode][e.month] = e.targetQuantity;
    });
    return map;
  });

  const months = computed(() => {
    const set = new Set(estimatesData.value.map(e => e.month));
    return [...set].sort();
  });

  const products = computed(() => {
    const map = {};
    estimatesData.value.forEach(e => {
      if (!map[e.productCode]) map[e.productCode] = e.productName;
    });
    return Object.entries(map)
      .map(([code, name]) => ({ code, name }))
      .sort((a, b) => a.code.localeCompare(b.code));
  });

  const tableRows = computed(() =>
    products.value.map(p => {
      let cumQty = 0, cumTarget = 0, cumAmount = 0, activeMonths = 0, targetMonths = 0;

      const cells = months.value.map(m => {
        const target = targetMap.value[p.code]?.[m] ?? null;
        const act    = actualMap.value[p.code]?.[m]  ?? { qty: 0, amount: 0 };
        const prev   = actualMap.value[p.code]?.[prevMonth(m)];
        const momQty = (prev && prev.qty > 0) ? ((act.qty - prev.qty) / prev.qty) * 100 : null;

        if (target != null && target > 0) { cumTarget += target; targetMonths++; }
        cumQty    += act.qty;
        cumAmount += act.amount;
        if (act.qty > 0) activeMonths++;

        return { month: m, target, qty: act.qty, amount: act.amount, momQty };
      });

      const avgMonthly = activeMonths > 0 ? Math.round(cumQty / activeMonths) : 0;
      const turnover   = (activeMonths > 0 && targetMonths > 0 && cumTarget > 0)
        ? ((cumQty / activeMonths) / (cumTarget / targetMonths)) * 100
        : null;

      return {
        code: p.code, name: p.name, cells,
        summary: { cumQty, cumAmount, avgMonthly, turnover },
      };
    })
  );

  // productCode -> [{ channel, cells: [{qty,amount}], periodQty, allTimeQty }] sorted by allTimeQty desc
  const channelRows = computed(() => {
    const result = {};
    products.value.forEach(p => {
      const chs = channelActualMap.value[p.code] ?? {};
      result[p.code] = Object.entries(chs)
        .map(([ch, monthData]) => {
          const cells      = months.value.map(m => monthData[m] ?? { qty: 0, amount: 0 });
          const periodQty  = cells.reduce((s, c) => s + c.qty, 0);
          // 用全部月份銷量判斷是否顯示，避免實體通路因 estimates 月份無資料而被隱藏
          const allTimeQty = Object.values(monthData).reduce((s, v) => s + v.qty, 0);
          return { channel: ch, cells, periodQty, allTimeQty };
        })
        .filter(r => r.allTimeQty > 0)
        .sort((a, b) => b.allTimeQty - a.allTimeQty);
    });
    return result;
  });

  const summaryRow = computed(() => {
    let totalCumQty = 0, totalCumTarget = 0, totalCumAmount = 0, totalActiveMonths = 0, totalTargetMonths = 0;

    const cells = months.value.map(m => {
      let totalTarget = 0, hasTarget = false, totalQty = 0, totalAmount = 0;
      products.value.forEach(p => {
        const t = targetMap.value[p.code]?.[m];
        if (t != null && t > 0) { totalTarget += t; hasTarget = true; }
        const a = actualMap.value[p.code]?.[m] ?? { qty: 0, amount: 0 };
        totalQty    += a.qty;
        totalAmount += a.amount;
      });
      if (hasTarget) { totalCumTarget += totalTarget; totalTargetMonths++; }
      if (totalQty > 0) totalActiveMonths++;
      totalCumQty    += totalQty;
      totalCumAmount += totalAmount;
      return { month: m, target: hasTarget ? totalTarget : null, qty: totalQty, amount: totalAmount, momQty: null };
    });

    const avgMonthly = months.value.length > 0 ? Math.round(totalCumQty / months.value.length) : 0;
    const turnover   = (totalActiveMonths > 0 && totalTargetMonths > 0 && totalCumTarget > 0)
      ? ((totalCumQty / totalActiveMonths) / (totalCumTarget / totalTargetMonths)) * 100
      : null;

    return { cells, summary: { cumQty: totalCumQty, cumAmount: totalCumAmount, avgMonthly, turnover } };
  });

  // productCode -> month -> 該月所有通路中最大 qty（用於 bar 比例）
  const channelMaxQty = computed(() => {
    const result = {};
    Object.entries(channelActualMap.value).forEach(([code, chs]) => {
      result[code] = {};
      Object.entries(chs).forEach(([ch, monthData]) => {
        Object.entries(monthData).forEach(([m, { qty }]) => {
          if (!result[code][m]) result[code][m] = 0;
          if (qty > result[code][m]) result[code][m] = qty;
        });
      });
    });
    return result;
  });

  watch(() => useDataSourcesStore().refreshKey, loadData);
  onMounted(loadData);

  return { loading, error, months, products, tableRows, channelRows, channelMaxQty, summaryRow, loadData };
}
