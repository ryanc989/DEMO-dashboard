/**
 * FD Dashboard V7.0 - 資料處理工具
 * 來源：code.gs (line 38-77)
 */

import { CHANNEL_MAP, CHANNEL_GROUP_CONFIG, EXCLUDE_KEYWORDS } from './constants.js';

/**
 * 標準化通路名稱
 * 來源：code.gs normalizeChannelName (line 38-48)
 *
 * @param {string} rawName - 原始通路名稱（如「Momo購物網」）
 * @returns {string} 標準化名稱（如「MOMO」）
 *
 * @example
 * normalizeChannelName('Momo購物網') // 'MOMO'
 * normalizeChannelName('蝦皮購物')   // 'SHOPEE'
 * normalizeChannelName('未知通路')   // 'OTHER'
 */
export function normalizeChannelName(rawName) {
  if (!rawName) return "OTHER";

  // 轉大寫 + 移除空白（與 GAS 邏輯一致）
  const upperName = rawName.toString().toUpperCase().replace(/\s/g, '');

  // 遍歷 CHANNEL_MAP，找出匹配的標準名稱
  for (const [standardName, variants] of Object.entries(CHANNEL_MAP)) {
    for (const variant of variants) {
      const variantUpper = variant.toUpperCase().replace(/\s/g, '');
      // 雙向比對（GAS 的邏輯）
      if (upperName.includes(variantUpper) || variantUpper.includes(upperName)) {
        return standardName;
      }
    }
  }

  return "OTHER";
}

/**
 * 標準化縣市名稱，統一繁體異體字（臺→台）
 * @param {string|null|undefined} city
 * @returns {string} 標準化後的縣市名稱，空值回傳空字串
 */
export function normalizeCityName(city) {
  if (!city) return '';
  return city.replace(/臺/g, '台').trim();
}

/**
 * 判斷通路群組（電商/門市/經銷商/商用/其他）
 * 來源：code.gs getChannelGroup (line 50-70)
 *
 * @param {string} channelName - 通路名稱
 * @returns {string} 通路群組（'ecom', 'store', 'distributor', 'commercial', 'other'）
 *
 * @example
 * getChannelGroup('蝦皮購物')  // 'ecom'
 * getChannelGroup('高雄店')    // 'store'
 * getChannelGroup('經銷商')    // 'distributor'
 */
export function getChannelGroup(channelName) {
  if (!channelName) return 'other';

  const name = channelName.toString().trim().toUpperCase();

  // 依序檢查各群組
  for (const [group, keywords] of Object.entries(CHANNEL_GROUP_CONFIG)) {
    if (keywords.some(keyword => name.includes(keyword.toUpperCase()))) {
      return group;
    }
  }

  return 'other';
}

/**
 * 解析預算字串（處理 $1,000 這種格式）
 * 來源：code.gs parseBudget (line 72-77)
 *
 * @param {string|number} val - 預算值
 * @returns {number} 數字
 *
 * @example
 * parseBudget('$1,000')  // 1000
 * parseBudget('1,234.56') // 1234.56
 * parseBudget(500)        // 500
 */
export function parseBudget(val) {
  if (!val && val !== 0) return 0;
  if (typeof val === 'number') return val;

  // 移除 $ 和逗號
  return parseFloat(val.toString().replace(/[$,]/g, '')) || 0;
}

/**
 * 從產品名稱提取產品代碼
 * 規則：提取第一個「大寫英文字母開頭 + 字母數字組合」
 *
 * @param {string} productName - 產品名稱
 * @returns {string} 產品代碼（全部轉大寫）
 *
 * @example
 * extractProductCode('H919CZ 跑步機')           // 'H919CZ'
 * extractProductCode('FIT3102B 飛輪車')         // 'FIT3102B'
 * extractProductCode('G33 按摩椅')               // 'G33'
 * extractProductCode('無代碼產品')               // ''
 */
export function extractProductCode(productName) {
  if (!productName) return '';

  // 正則：大寫字母開頭 + 至少一個後續字元（字母或數字）
  // 單一大寫字母（如 "L"、"G"、"M"）不是有效產品代碼，直接排除
  const match = productName.match(/[A-Z][A-Z0-9]+/);

  return match ? match[0].toUpperCase() : '';
}

/**
 * 檢查是否應該排除該筆資料
 *
 * @param {string} productName - 產品名稱
 * @returns {boolean} true = 應該排除, false = 保留
 *
 * @example
 * shouldExclude('贈品 - 贈送毛巾')  // true
 * shouldExclude('H919CZ 跑步機')    // false
 */
export function shouldExclude(productName) {
  if (!productName) return true;
  return EXCLUDE_KEYWORDS.some(keyword => productName.includes(keyword));
}

/**
 * 格式化金額（加上 NT$ 和千分位）
 *
 * @param {number} amount - 金額
 * @returns {string} 格式化後的字串
 *
 * @example
 * formatCurrency(1234567)  // 'NT$ 1,234,567'
 * formatCurrency(0)         // 'NT$ 0'
 */
export function formatCurrency(amount) {
  if (!amount && amount !== 0) return 'NT$ 0';
  return `NT$ ${Math.round(amount).toLocaleString('zh-TW')}`;
}

/**
 * 格式化百分比
 *
 * @param {number} value - 數值（如 0.123 代表 12.3%）
 * @param {number} decimals - 小數位數（預設 1）
 * @returns {string} 格式化後的字串
 *
 * @example
 * formatPercent(0.123)      // '12.3%'
 * formatPercent(0.05, 2)    // '5.00%'
 */
export function formatPercent(value, decimals = 1) {
  if (!value && value !== 0) return '0%';
  return `${(value * 100).toFixed(decimals)}%`;
}

// ── 廣告效率模組 ─────────────────────────────────────────────────────────────

/**
 * 品牌廣告關鍵字清單（歸類為 BRAND_AD，不計入單品均分）
 * 對應 C 欄（productCodes）或活動名稱 (campaign/adAccount) 的前綴判斷
 */
const BRAND_AD_KEYWORDS = [
  'AD-檔期活動', 'AD-品牌字', 'AD-競品字', 'AD-關鍵字',
  'AD-分類頁', 'AD-BH', 'AD-PHILIPS', 'AD-BLADEZ',
  'AD-berest', 'AD-SPORTOP', 'AD-LIFESMART', 'AD-SNODE',
  'AD-UREVO', 'AD-BH商用', 'AD-門市據點',
];

/**
 * 判斷廣告是否為品牌廣告（General Pool）
 * 判斷依據：productName（商品欄）以 AD- 開頭，且符合品牌廣告關鍵字
 * @param {string} productName - 商品欄位值
 * @returns {boolean}
 */
function isBrandAd(productName) {
  if (!productName) return false;
  const name = productName.toString().trim();
  return BRAND_AD_KEYWORDS.some(kw => name === kw || name.startsWith(kw));
}

/**
 * 廣告效率計算核心函式
 *
 * 演算法：
 * 1. 讀取行銷資料的 productCodes 欄（逗號分隔），均分廣告花費
 * 2. 排除品牌廣告（BRAND_AD）
 * 3. 將均分後廣告費與全通路銷售資料按產品代碼 Join
 * 4. 計算廣告佔比（adSpend / salesRevenue）與 ROAS
 *
 * @param {Array} marketingRows - 行銷資料（正規化後，需有 campaign/adAccount, actualSpend, productCodes, month）
 * @param {Array} salesRows - 全通路銷售資料（需有 productCode, productName, amount, date）
 * @param {string} month - 目標月份，格式 'YYYY-MM'
 * @returns {Array} 各產品廣告效率資料
 *   每筆：{ productCode, productName, salesRevenue, adSpend, adRatio, roas, roasStatus, adLabel }
 */
export function computeAdEfficiency(marketingRows, salesRows, month) {
  // Step 1：對每筆行銷資料均分廣告費至各產品代碼
  const adSpendByCode = {};

  marketingRows.forEach(ad => {
    // C 欄「商品」欄位 (productName)：以逗號分隔的產品代碼 / 名稱
    const raw = (ad.productName || ad.productCodes || ad.productCode || '').toString().trim();

    // 品牌廣告排除：以 productName 判斷（如「AD-品牌字」、「AD-BH」）
    if (isBrandAd(raw)) return;

    // 廣告費：V 欄「實際花費」(actualSpend)
    const spend = Number(ad.actualSpend) || 0;
    if (spend <= 0) return;
    if (!raw) return;

    // 每個 token 可能是完整產品名稱（如「H919CZ 跑步機」）或純代碼，統一萃取代碼
    const tokens = raw.split(',').map(s => s.trim()).filter(Boolean);
    if (tokens.length === 0) return;

    const codes = tokens.map(t => {
      const extracted = extractProductCode(t);
      return extracted || t; // 萃取失敗時保留原值
    }).filter(Boolean);

    if (codes.length === 0) return;

    const perCode = spend / codes.length;
    codes.forEach(code => {
      adSpendByCode[code] = (adSpendByCode[code] || 0) + perCode;
    });
  });

  // Step 2：彙整目標月份全通路銷售資料，按 productCode 加總業績與銷量
  const salesByCode = {};
  const qtyByCode = {};
  const nameByCode = {};

  salesRows.forEach(sale => {
    const saleMonth = (sale.date || '').substring(0, 7);
    if (saleMonth !== month) return;

    const code = (sale.productCode || '').toString().trim();
    if (!code) return;

    salesByCode[code] = (salesByCode[code] || 0) + (Number(sale.amount) || 0);
    qtyByCode[code] = (qtyByCode[code] || 0) + (Number(sale.quantity) || 0);
    if (!nameByCode[code]) {
      nameByCode[code] = sale.productName || sale.product || code;
    }
  });

  // Step 2.5：前綴模糊比對 — 將廣告代碼映射至銷售代碼
  // 例：廣告寫 FIT3102T，銷售有 FIT3102TBK / FIT3102TWH → 均視為同產品
  // 規則：若廣告代碼是銷售代碼的前綴（且長度 >= 4），歸併至最短匹配的銷售代碼
  const salesCodes = Object.keys(salesByCode);
  const resolvedAdSpend = {};

  Object.entries(adSpendByCode).forEach(([adCode, spend]) => {
    // 先嘗試精確匹配
    if (salesByCode[adCode] !== undefined) {
      resolvedAdSpend[adCode] = (resolvedAdSpend[adCode] || 0) + spend;
      return;
    }
    // 前綴匹配：找出所有以 adCode 為前綴的銷售代碼
    const adCodeUpper = adCode.toUpperCase();
    const matches = salesCodes.filter(sc =>
      sc.toUpperCase().startsWith(adCodeUpper) && adCodeUpper.length >= 4
    );
    if (matches.length > 0) {
      // 均分到所有匹配的銷售代碼
      const perMatch = spend / matches.length;
      matches.forEach(sc => {
        resolvedAdSpend[sc] = (resolvedAdSpend[sc] || 0) + perMatch;
      });
    } else {
      // 無匹配，保留原代碼（會顯示為「有廣告無業績」）
      resolvedAdSpend[adCode] = (resolvedAdSpend[adCode] || 0) + spend;
    }
  });

  // Step 3：聯集（Union）— 以「有業績 OR 有廣告費」的產品為對象
  const allCodes = new Set([
    ...Object.keys(salesByCode),
    ...Object.keys(resolvedAdSpend),
  ]);

  const result = [];

  allCodes.forEach(code => {
    const salesRevenue = salesByCode[code] || 0;
    const adSpend = resolvedAdSpend[code] || 0;

    // 廣告佔比：有業績時 = adSpend / salesRevenue；無業績但有廣告費 = 100%
    let adRatio;
    if (salesRevenue > 0) {
      adRatio = adSpend / salesRevenue;
    } else if (adSpend > 0) {
      adRatio = 1; // 100%，標記危險
    } else {
      adRatio = 0;
    }

    // ROAS
    const roas = adSpend > 0 ? salesRevenue / adSpend : null;

    // 狀態標籤
    let adLabel;
    if (adRatio >= 0.15) adLabel = 'danger';
    else if (adRatio >= 0.05) adLabel = 'warning';
    else adLabel = 'good';

    // ROAS 狀態（供 UI 使用）
    let roasStatus = 'neutral';
    if (roas !== null) {
      if (roas >= 5) roasStatus = 'good';
      else if (roas >= 3) roasStatus = 'warning';
      else roasStatus = 'critical';
    }

    result.push({
      productCode: code,
      productName: nameByCode[code] || code,
      salesRevenue,
      actualQuantity: qtyByCode[code] || 0,
      adSpend,
      adRatio,
      roas,
      roasStatus,
      adLabel,
    });
  });

  // 依業績降序排列
  result.sort((a, b) => b.salesRevenue - a.salesRevenue);

  return result;
}

/**
 * 廣告類型戰略分布分析
 * 遍歷 marketingRows，依 adAccount 與 adObjective 彙總廣告活動數與花費
 *
 * @param {Array} marketingRows - 正規化後的行銷資料（需有 adAccount, adObjective, actualSpend）
 * @returns {Array} 每列：{ adAccount, adType, adTypeLabel, count, spend, proportion }
 */
export function computeAdStrategyDistribution(marketingRows) {
  if (!marketingRows || marketingRows.length === 0) return [];

  // 依 adAccount + adObjective 彙總
  const buckets = {};
  const accountTotals = {};

  marketingRows.forEach(row => {
    const account = row.adAccount || '未知';
    const objType = row.adObjective || 'CONVERSION';
    const spend = Number(row.actualSpend) || 0;
    const key = `${account}||${objType}`;

    if (!buckets[key]) buckets[key] = { adAccount: account, adType: objType, count: 0, spend: 0 };
    buckets[key].count += 1;
    buckets[key].spend += spend;

    accountTotals[account] = (accountTotals[account] || 0) + spend;
  });

  const OBJECTIVE_LABELS = {
    CONVERSION: '轉換', TRAFFIC: '流量', PMAX: 'PMAX',
    KEYWORD: '關鍵字', AWARENESS: '曝光', LEADS: '名單',
  };

  return Object.values(buckets).map(b => ({
    adAccount: b.adAccount,
    adType: b.adType,
    adTypeLabel: OBJECTIVE_LABELS[b.adType] || b.adType,
    count: b.count,
    spend: b.spend,
    proportion: accountTotals[b.adAccount] > 0
      ? (b.spend / accountTotals[b.adAccount]) * 100
      : 0,
  }));
}
