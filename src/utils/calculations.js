/**
 * FD Dashboard V7.0 - KPI 計算工具
 */

import { ROAS_THRESHOLDS, MOM_THRESHOLDS, CHANNEL_MAP } from './constants.js';
import { extractProductCode, normalizeChannelName } from './dataProcessor.js';

/**
 * 計算 MoM（Month over Month）成長率
 *
 * @param {number} currentValue - 本月數值
 * @param {number} previousValue - 上月數值
 * @returns {Object} { value: 成長率, status: 'up'|'down'|'neutral', display: 顯示文字 }
 *
 * @example
 * calculateMoM(120000, 100000)  // { value: 20, status: 'up', display: '+20.0%' }
 * calculateMoM(80000, 100000)   // { value: -20, status: 'down', display: '-20.0%' }
 * calculateMoM(100000, 0)       // { value: 0, status: 'neutral', display: 'N/A' }
 */
export function calculateMoM(currentValue, previousValue) {
  // 處理邊界情況
  if (!previousValue || previousValue === 0) {
    return {
      value: 0,
      status: 'neutral',
      display: 'N/A'
    };
  }

  // 計算成長率
  const mom = ((currentValue - previousValue) / previousValue) * 100;

  // 判斷狀態
  let status = 'neutral';
  if (mom > MOM_THRESHOLDS.UP) status = 'up';
  else if (mom < MOM_THRESHOLDS.DOWN) status = 'down';

  // 格式化顯示文字
  const display = mom > 0
    ? `+${mom.toFixed(1)}%`
    : `${mom.toFixed(1)}%`;

  return {
    value: parseFloat(mom.toFixed(1)),
    status,
    display
  };
}

/**
 * 計算 ROAS（Return on Ad Spend）廣告投資報酬率
 *
 * @param {number} adSpend - 廣告花費
 * @param {number} salesRevenue - 銷售額
 * @returns {Object} { roas: ROAS值, status: 'good'|'warning'|'critical', display: 顯示文字 }
 *
 * @example
 * calculateROAS(10000, 60000)  // { roas: 6, status: 'good', display: '6.00' }
 * calculateROAS(10000, 40000)  // { roas: 4, status: 'warning', display: '4.00' }
 * calculateROAS(10000, 20000)  // { roas: 2, status: 'critical', display: '2.00' }
 */
export function calculateROAS(adSpend, salesRevenue) {
  // 處理邊界情況
  if (!adSpend || adSpend === 0) {
    return {
      roas: 0,
      status: 'neutral',
      display: 'N/A'
    };
  }

  // 計算 ROAS
  const roas = salesRevenue / adSpend;

  // 判斷狀態（根據企劃書的規則）
  let status = 'critical';  // 預設紅色
  if (roas >= ROAS_THRESHOLDS.GOOD) status = 'good';          // >= 5: 綠色
  else if (roas >= ROAS_THRESHOLDS.WARNING) status = 'warning'; // >= 3: 黃色

  return {
    roas: parseFloat(roas.toFixed(2)),
    status,
    display: roas.toFixed(2)
  };
}

/**
 * 計算 Top 10 產品（按營收排序）
 *
 * @param {Array} salesData - 銷售資料陣列
 * @param {string} groupBy - 分組依據（'all', 'ecom', 'store' 等）
 * @returns {Array} Top 10 產品清單
 *
 * @example
 * const top10 = calculateTop10(salesData, 'all')
 * // [
 * //   { name: 'H919CZ 跑步機', revenue: 500000, qty: 50, share: 10.5 },
 * //   { name: 'FIT3102B 飛輪車', revenue: 300000, qty: 30, share: 6.2 },
 * //   ...
 * // ]
 */
export function calculateTop10(salesData, groupBy = 'all') {
  // 1. 依產品名稱聚合資料
  const productMap = {};

  salesData.forEach(item => {
    // 如果有 groupBy 篩選，先過濾
    if (groupBy !== 'all' && item.group !== groupBy) {
      return;
    }

    const productName = item.productName || item.product;
    const channel = (item.channelRaw || item.channel || '').toString().trim();

    if (!productMap[productName]) {
      productMap[productName] = {
        name: productName,
        revenue: 0,
        qty: 0,
        channelQty: {}
      };
    }

    productMap[productName].revenue += item.amount || 0;
    productMap[productName].qty += item.quantity || 0;

    if (channel) {
      productMap[productName].channelQty[channel] =
        (productMap[productName].channelQty[channel] || 0) + (item.quantity || 0);
    }
  });

  // 2. 計算總營收（用於算佔比）
  const totalRevenue = Object.values(productMap)
    .reduce((sum, p) => sum + p.revenue, 0);

  // 3. 轉成陣列並排序
  const productList = Object.values(productMap)
    .map(p => {
      // 取銷量前 3 通路，格式：員林店*5,momo*4,高雄店*2
      const top3Channels = Object.entries(p.channelQty)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([ch, q]) => `${ch}*${q}`)
        .join(',');

      return {
        name: p.name,
        revenue: p.revenue,
        qty: p.qty,
        topChannels: top3Channels,
        share: totalRevenue > 0
          ? parseFloat(((p.revenue / totalRevenue) * 100).toFixed(1))
          : 0
      };
    })
    .sort((a, b) => b.revenue - a.revenue) // 營收高到低
    .slice(0, 10); // 取前 10 名

  return productList;
}

/**
 * 匹配廣告和銷售資料，計算 ROAS（方案 A：平均分攤）
 * 企劃書：模組 2 - 廣告分析
 *
 * @param {Array} marketingData - 廣告資料陣列
 * @param {Array} salesData - 銷售資料陣列
 * @param {string} month - 月份（格式：'2026-03'）
 * @returns {Array} 增強後的廣告資料（含 salesRevenue 和 roas）
 */
export function calculateROASList(marketingData, salesData, month) {
  return marketingData.map(ad => {
    // 1. 提取產品代碼（如果還沒有的話）
    const productCode = ad.productCode || extractProductCode(ad.productName);

    // 2. 找相同月份 + 相同產品（+ 通路）的銷售記錄
    const targetChannel = ad.targetChannel || 'ALL';

    const matchedSales = salesData.filter(sale => {
      // 日期格式：'2026-03-15' → 取前 7 個字元 '2026-03'
      const saleMonth = sale.date.substring(0, 7);
      const saleCode = sale.productCode || extractProductCode(sale.productName);

      if (saleCode !== productCode || saleMonth !== month) return false;

      // 通路歸因：ALL 抓全部，特定通路只抓該通路的銷售額
      if (targetChannel === 'ALL') return true;

      const saleChannel = normalizeChannelName(sale.channel);
      return saleChannel === targetChannel;
    });

    // 3. 計算該產品當月總銷售額
    const salesRevenue = matchedSales.reduce((sum, sale) =>
      sum + (sale.amount || 0), 0
    );

    // 4. 計算 ROAS
    const roasResult = calculateROAS(ad.actualSpend, salesRevenue);

    return {
      ...ad,
      productCode,        // 確保有產品代碼
      targetChannel,      // 導流通路
      salesRevenue,       // 銷售額
      matchedCount: matchedSales.length,  // 匹配的筆數（用於 debug）
      ...roasResult       // roas, status, display
    };
  });
}

/**
 * 生成系統建議（用於 MarketingView 的 Target Strategy 表格）
 *
 * @param {Object} ad - 廣告資料（含 roas, status, notes 等）
 * @returns {string} 建議文字
 */
export function generateRecommendation(ad) {
  const { status, notes } = ad;

  // 規則 1：ROAS < 3（Critical）
  if (status === 'critical') {
    return '🔴 建議停投或重新調整文案';
  }

  // 規則 2：ROAS ≥ 5（Good）
  if (status === 'good') {
    return '🟢 表現優秀，建議加大預算';
  }

  // 規則 3：文案有更新
  if (notes && (notes.includes('新文案') || notes.includes('文案更新'))) {
    return '🟡 文案已更新，觀察一週後評估';
  }

  // 預設：持續監控
  return '⚪ 持續監控';
}
