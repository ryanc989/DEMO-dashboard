const { onRequest } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { google } = require('googleapis');
const admin = require('firebase-admin');
const zlib = require('zlib');
const https = require('https');
const crypto = require('crypto');
const { parseAddress } = require('./twAddressParser');

admin.initializeApp();

const SPREADSHEET_ID = 'SPREADSHEET_ID_REQUIRED';
const BUCKET_NAME = 'your-demo-cache-bucket'; // asia-east1，距離近
const PUBLIC_URL_BASE = `https://storage.googleapis.com/${BUCKET_NAME}`;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 分鐘

// ─── 常數 ────────────────────────────────────────────────────────────────────
const EXCLUDE_KEYWORDS = ['贈品', '報廢', '轉借出單', '轉廣告費', '維修派工單-消費者'];

const CHANNEL_MAP = {
  MOMO:     ['MOMO', 'Momo購物網', 'Ec-Momo', 'momo購物', 'Momo', 'mo寄倉'],
  PCHOME:   ['PCHOME', 'PChome 24h', 'Ec-Pchome', 'P購', 'PC24', 'PChome', 'PC寄倉'],
  SHOPEE:   ['SHOPEE', '蝦皮', 'Shopee', '蝦皮購物'],
  BH:       ['BH官網', '官網', 'BH-Online', 'BH', 'I-BH'],
  好好運動: ['好好運動', 'HOW', '好好'],
  FRIDAY:   ['Friday', '遠東'],
  YAHOO:    ['Y購', 'Yahoo'],
  東森:     ['東森'],
  OTHER:    ['其他'],
};

// 品牌標準化對照表：key 為標準品牌代碼，value 為原始資料中所有可能的變體
// 優先從 Products List 的「品牌」欄位取得，此表作為 fallback 或補充標準化
const BRAND_MAP = {
  BH:      ['BH', 'B.H.', 'Body Health', 'bodyhealth', 'BodyHealth', 'BH品牌'],
  JOINFIT: ['JOINFIT', 'Join Fit', 'join fit', 'Joinfit'],
  TRX:     ['TRX', 'trx', 'TRX Training'],
  OTHER:   ['其他', 'OTHER', '無品牌', '未知'],
};

// ─── 工具函式 ─────────────────────────────────────────────────────────────────
function normalizeChannelName(rawName) {
  if (!rawName) return 'OTHER';
  const upper = rawName.toString().toUpperCase().replace(/\s/g, '');
  for (const [std, variants] of Object.entries(CHANNEL_MAP)) {
    for (const v of variants) {
      const vu = v.toUpperCase().replace(/\s/g, '');
      if (upper.includes(vu) || vu.includes(upper)) return std;
    }
  }
  return 'OTHER';
}

function normalizeBrandName(rawName) {
  if (!rawName) return 'OTHER';
  const upper = rawName.toString().toUpperCase().replace(/\s/g, '');
  for (const [std, variants] of Object.entries(BRAND_MAP)) {
    for (const v of variants) {
      const vu = v.toUpperCase().replace(/\s/g, '');
      if (upper === vu || upper.includes(vu) || vu.includes(upper)) return std;
    }
  }
  // 未命中 BRAND_MAP 則保留原始值（大寫去空白），保留業務彈性
  return rawName.toString().trim() || 'OTHER';
}

function normalizeDate(raw) {
  if (!raw) return '';
  const s = raw.toString().trim();
  const ad = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (ad) return `${ad[1]}-${ad[2].padStart(2,'0')}-${ad[3].padStart(2,'0')}`;
  const roc = s.match(/^(\d{2,3})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (roc) return `${parseInt(roc[1])+1911}-${roc[2].padStart(2,'0')}-${roc[3].padStart(2,'0')}`;
  return s;
}

function parseCurrency(raw) {
  const cleaned = (raw || '0').replace(/NT\$|,|\s/g, '');
  const val = parseFloat(cleaned);
  return isNaN(val) ? 0 : val;
}

// 從地址萃取縣市（前端只需要這個粒度）
function extractCity(address) {
  if (!address) return '';
  const stripped = address.replace(/^[""\s]+/, '').replace(/^\d+/, '');
  const m = stripped.match(/^(.{2,6}?[市縣])/);
  // 超過 6 字不可能是縣市名，排除備註文字誤匹配
  const city = (m && m[1].length <= 6) ? m[1] : '';
  // 統一繁體異體字：臺→台，避免「台中市」與「臺中市」被視為不同縣市
  return city.replace(/臺/g, '台');
}

// ─── Sheets API ───────────────────────────────────────────────────────────────
function getSheetsClient() {
  const auth = new google.auth.GoogleAuth({
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
  });
  return google.sheets({ version: 'v4', auth });
}

function rowsToObjects(rows) {
  if (!rows || rows.length === 0) return [];
  const headers = rows[0].map(h => h.replace(/^\uFEFF/, '').trim());
  return rows.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, i) => { obj[h] = row[i] ? row[i].trim() : ''; });
    return obj;
  });
}

async function fetchSheetData(sheets, sheetName) {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: sheetName,
  });
  return rowsToObjects(res.data.values);
}

// 一次抓多個 range，回傳 Map<sheetName, objects[]>。大幅減少 Sheets API 呼叫次數。
async function batchFetchSheets(sheets, sheetNames) {
  if (sheetNames.length === 0) return new Map();
  const res = await sheets.spreadsheets.values.batchGet({
    spreadsheetId: SPREADSHEET_ID,
    ranges: sheetNames,
  });
  const map = new Map();
  const valueRanges = res.data.valueRanges || [];
  // batchGet 回傳順序不保證與 ranges 請求一致，改用 range 欄位反查 sheetName
  for (const vr of valueRanges) {
    // range 格式：'SheetName!A1:Z9999' 或 ''SheetName''!A1:Z9999（含引號時 sheet 名有特殊字元）
    const rawRange = vr.range || '';
    const titleMatch = rawRange.match(/^'?(.+?)'?!/);
    const title = titleMatch ? titleMatch[1] : rawRange;
    // 找回對應的原始 sheetName（trim 處理空白差異）
    const matched = sheetNames.find(n => n.trim() === title.trim()) || title;
    map.set(matched, rowsToObjects(vr.values));
  }
  return map;
}

// ─── Storage 快取 ─────────────────────────────────────────────────────────────
async function readFromStorage(filename, { skipTtl = false, ttlMs = CACHE_TTL_MS } = {}) {
  try {
    const bucket = admin.storage().bucket(BUCKET_NAME);
    const file = bucket.file(`cache/${filename}`);
    const [metadata] = await file.getMetadata();
    if (!skipTtl) {
      const updatedAt = new Date(metadata.updated).getTime();
      if (Date.now() - updatedAt > ttlMs) return null; // 過期
    }
    // download() 會根據 contentEncoding 自動 gunzip
    const [contents] = await file.download();
    return JSON.parse(contents.toString());
  } catch (err) {
    return null;
  }
}

async function writeToStorage(filename, data) {
  try {
    const bucket = admin.storage().bucket(BUCKET_NAME);
    const file = bucket.file(`cache/${filename}`);
    const json = JSON.stringify(data);
    // 為了讓瀏覽器自動解壓，存成 .json + Content-Encoding: gzip
    const gzipped = zlib.gzipSync(json);
    await file.save(gzipped, {
      contentType: 'application/json',
      metadata: {
        contentEncoding: 'gzip',
        // no-store：避免 GAS 清快取後瀏覽器/CDN 仍拿到舊 JSON。Sheets 讀取免費，犧牲一點延遲換正確性
        cacheControl: 'no-store, max-age=0',
      },
    });
  } catch (err) {
    console.warn(`Storage write failed (${filename}):`, err.message);
  }
}

async function deleteFromStorage(filename) {
  try {
    const bucket = admin.storage().bucket(BUCKET_NAME);
    await bucket.file(`cache/${filename}`).delete();
  } catch (_) {}
}

// ─── 解析分頁名稱中的年份 ─────────────────────────────────────────────────────
function getSalesSheetYear(sheetName) {
  const m = sheetName.trim().match(/^(20\d{2})[TＴ]9銷量$/);
  return m ? parseInt(m[1], 10) : null;
}

function getAdSheetYear(sheetName) {
  const m = sheetName.trim().match(/^(\d{2})年\d{2}月廣告編排\s*$/);
  if (!m) return null;
  const y = parseInt(m[1], 10);
  return y < 100 ? y + 2000 : y;
}

// ─── 從原始 rows 轉換銷售物件（需要 productMap）──────────────────────────────
function cleanSalesRows(raw, productMap) {
  // Sheets 合併儲存格：同一天的訂單只有第一筆有日期，後面空白
  // 用 carry-forward 補齊：遇到空日期沿用前一筆的日期
  let lastDate = '';
  return raw.map(row => {
    const rawDate = row['單據日期'] || '';
    if (rawDate) lastDate = rawDate;
    const date = normalizeDate(lastDate);

    const channelRaw = row['銷售通路名稱'] || row['銷售通路'] || '';
    const rawProductName = row['產品名稱'] || '';
    if (EXCLUDE_KEYWORDS.some(kw => rawProductName.includes(kw))) return null;
    const amount = parseCurrency(row['表身含稅金額']);
    if (!amount) return null;
    const productCode = (row['產品代碼'] || '').toString().trim().toUpperCase();
    const masterEntry = productCode ? productMap.get(productCode) : null;

    // 地址標準化：以 twAddressParser 解析原始送貨地址
    // 非配送訂單（自取、門市）送貨地址為空，standardCity/District 保留空字串供前端過濾
    // 有地址但解析失敗（亂碼/純備註）→ standardCity 標記為 '未知'
    const rawAddress = row['送貨地址'] || '';
    const { standardCity, standardDistrict } = parseAddress(rawAddress);
    const resolvedCity     = rawAddress ? (standardCity     || '未知') : '';
    const resolvedDistrict = rawAddress ? (standardDistrict || '')     : '';

    // 品牌：Products List 若有非 OTHER 值優先，否則讀銷售行「品牌資料名稱」/「品牌」欄
    const pmBrand = masterEntry?.brand;
    const rowBrandRaw = (row['品牌資料名稱'] || row['品牌'] || '');
    const brand = (pmBrand && pmBrand !== 'OTHER')
      ? pmBrand
      : normalizeBrandName(rowBrandRaw);

    // Schema of each sales row returned by getSales:
    //   date             {string}  "YYYY-MM-DD"
    //   channel          {string}  標準通路代碼，e.g. "MOMO"
    //   channelRaw       {string}  原始通路名稱
    //   brand            {string}  標準品牌代碼，e.g. "BH"；無資料→"OTHER"
    //   productCategory  {string}  產品類別
    //   productCode      {string}  產品代碼（大寫）
    //   productName      {string}  產品名稱
    //   quantity         {number}  交易數量
    //   amount           {number}  含稅金額（NTD）
    //   address          {string}  縣市（舊版相容，僅縣市名，臺→台 正規化）
    //   standardCity     {string}  標準縣市（字典+正則）；無地址→''；解析失敗→'未知'
    //   standardDistrict {string}  標準鄉鎮市區；無地址/解析失敗→''
    return {
      date,
      channel:          normalizeChannelName(channelRaw),
      channelRaw,
      brand,
      productCategory:  masterEntry ? masterEntry.category : (row['產品類別'] || ''),
      productCode,
      productName:      masterEntry ? masterEntry.name : rawProductName,
      quantity:         parseInt(row['交易數量'] || '0', 10),
      amount,
      address:          extractCity(rawAddress),   // 保留舊欄位供除錯比對
      standardCity:     resolvedCity,
      standardDistrict: resolvedDistrict,
    };
  }).filter(Boolean);
}

// ─── 從原始 rows 轉換廣告物件 ────────────────────────────────────────────────
function cleanMarketingRows(raw, monthKey) {
  return raw.map(row => ({
    productName:      row['商品'] || '',
    targetChannel:    normalizeChannelName(row['目的地']),
    targetChannelRaw: row['目的地'] || '',
    objective:        (row['廣告目標'] || '').toUpperCase(),
    adAccount:        row['廣告帳號'] || '',
    startDate:        normalizeDate(row['開始']),
    endDate:          normalizeDate(row['結束']),
    days:             parseInt(row['天數'] || '0', 10),
    totalBudget:      parseCurrency(row['總預算']),
    actualSpend:      parseCurrency(row['實際花費']),
    month:            monthKey,
    source_month:     monthKey,
  })).filter(r => r.productName);
}

// ─── 自訂錯誤類型 ─────────────────────────────────────────────────────────────
class DataLossError extends Error {
  constructor(msg) { super(msg); this.name = 'DataLossError'; }
}
class UnknownChannelException extends Error {
  constructor(msg) { super(msg); this.name = 'UnknownChannelException'; }
}

// ─── 已知通路集合（供校驗使用）────────────────────────────────────────────────
const KNOWN_CHANNELS = new Set(Object.keys(CHANNEL_MAP));
KNOWN_CHANNELS.add('OTHER'); // normalizeChannelName 的 fallback 值

// ─── 增量同步：僅抓本月銷售分頁，合併並驗證後寫回 Storage ──────────────────────
async function syncSalesIncremental() {
  const now = new Date();
  const thisYear = now.getFullYear();
  const thisMonth = String(now.getMonth() + 1).padStart(2, '0');
  const currentMonthPrefix = `${thisYear}-${thisMonth}`; // e.g. "2026-04"

  // ── 1. 找出本年度銷量分頁（格式：20xxT9銷量）────────────────────────────────
  const sheets = getSheetsClient();

  const metaRes = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
  const allSheets = metaRes.data.sheets.map(s => s.properties.title);

  // 從現有分頁中找本年度的銷量分頁（e.g. "2026T9銷量"）
  const currentSheetName = allSheets.find(t => {
    const yr = getSalesSheetYear(t);
    return yr === thisYear;
  });
  if (!currentSheetName) {
    throw new Error(`Sheet not found: ${thisYear}T9銷量 (or similar) — available: ${allSheets.join(', ')}`);
  }

  // ── 2. 抓本月分頁原始資料 ─────────────────────────────────────────────────
  const raw = await fetchSheetData(sheets, currentSheetName);

  // ── 3. 計算新資料的 Hash（休假日偵測）─────────────────────────────────────
  const newHash = crypto.createHash('sha256')
    .update(JSON.stringify(raw))
    .digest('hex');

  // ── 4. 讀取現有快取 ───────────────────────────────────────────────────────
  const existing = await readFromStorage('sales.json', { skipTtl: true });
  const baseRows = existing ? (existing.data || []) : [];
  const existingHash = existing ? (existing.month_hash || null) : null;

  // ── 5. 休假日偵測：Hash 相同 → 無異動，204 ──────────────────────────────
  if (existingHash && existingHash === newHash) {
    console.log(`[syncSalesIncremental] Hash unchanged (${newHash.slice(0, 8)}…), skipping write.`);
    return { status: 204, message: 'No changes detected (holiday/no-op)' };
  }

  // ── 6. 讀取 Products List 以便 cleanSalesRows ──────────────────────────
  const productMap = new Map();
  if (allSheets.includes('Products List')) {
    const productRows = await fetchSheetData(sheets, 'Products List');
    for (const row of productRows) {
      const code = (row['產品代碼'] || '').toString().trim().toUpperCase();
      const name = (row['產品名稱'] || '').toString().trim();
      const category = (row['產品類別名稱'] || '').toString().trim();
      const brand = normalizeBrandName((row['品牌'] || '').toString().trim());
      if (code) productMap.set(code, { name, category, brand });
    }
  }

  // ── 7. 解析本月新資料 ─────────────────────────────────────────────────────
  const newMonthRows = cleanSalesRows(raw, productMap);

  // ── 8. 標籤校驗：拒絕未知通路 ────────────────────────────────────────────
  for (const row of newMonthRows) {
    if (!KNOWN_CHANNELS.has(row.channel)) {
      throw new UnknownChannelException(
        `Unknown channel "${row.channel}" (raw: "${row.channelRaw}") not in CHANNEL_MAP. Write blocked.`
      );
    }
  }

  // ── 9. 筆數校驗：拒絕本月筆數減少 ───────────────────────────────────────
  const oldMonthRows = baseRows.filter(r => (r.date || '').startsWith(currentMonthPrefix));
  if (newMonthRows.length < oldMonthRows.length) {
    throw new DataLossError(
      `DataLossError: new month count (${newMonthRows.length}) < existing (${oldMonthRows.length}). Write blocked.`
    );
  }

  // ── 10. 跨年凍結：若偵測到年份不連續，歸檔舊年度 ──────────────────────────
  if (baseRows.length > 0) {
    const oldYears = [...new Set(baseRows.map(r => (r.date || '').slice(0, 4)).filter(Boolean))];
    for (const yr of oldYears) {
      if (parseInt(yr, 10) < thisYear) {
        const archiveName = `archive-${yr}.json`;
        const alreadyArchived = await readFromStorage(archiveName, { skipTtl: true });
        if (!alreadyArchived) {
          const yearRows = baseRows.filter(r => (r.date || '').startsWith(yr));
          if (yearRows.length > 0) {
            await writeToStorage(archiveName, {
              archived_at: new Date().toISOString(),
              year: yr,
              count: yearRows.length,
              data: yearRows,
            });
            console.log(`[syncSalesIncremental] Archived ${yearRows.length} rows for year ${yr} → cache/${archiveName}`);
          }
        }
      }
    }
  }

  // ── 11. 合併：移除基準中「本月」舊筆數，注入新資料 ──────────────────────
  const otherRows = baseRows.filter(r => !(r.date || '').startsWith(currentMonthPrefix));
  const merged = [...otherRows, ...newMonthRows];

  // ── 12. 寫回 Storage ──────────────────────────────────────────────────────
  const payload = {
    lastUpdate: new Date().toISOString(),
    last_updated: new Date().toISOString(),
    month_hash: newHash,
    count: merged.length,
    data: merged,
  };
  await writeToStorage('sales.json', payload);

  console.log(`[syncSalesIncremental] Merged: ${otherRows.length} other + ${newMonthRows.length} current month = ${merged.length} total.`);
  return { status: 200, merged: merged.length, newMonthRows: newMonthRows.length, oldMonthRows: oldMonthRows.length };
}

// ─── 從 Sheets 抓資料（含歷史分頁快取最佳化）────────────────────────────────
async function fetchFromSheets() {
  const thisYear = new Date().getFullYear();
  const sheets = getSheetsClient();
  const metaRes = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
  const allSheets = metaRes.data.sheets.map(s => s.properties.title);

  console.log('[fetchFromSheets] allSheets:', JSON.stringify(allSheets));

  const allAdSheets     = allSheets.filter(t => /^\s*2\d年\d{2}月廣告編排\s*$/.test(t));
  const allSalesSheets  = allSheets.filter(t => /^20\d{2}[TＴ]9銷量$/.test(t.trim()));
  const estimatesSheets = allSheets.filter(t => /cleaned_monthly_estimates/i.test(t));
  const productsSheet   = allSheets.includes('Products List') ? ['Products List'] : [];

  console.log('[fetchFromSheets] salesSheets:', JSON.stringify(allSalesSheets), 'adSheets:', JSON.stringify(allAdSheets));

  // 歷史快取：過去年份的分頁視為靜態資料，若 Storage 已有則跳過 Sheets API
  // hist-sales-YYYY.json / hist-marketing-YYYY.json 永不過期（skipTtl）
  const histSalesCache     = new Map(); // year → rows[]
  const histMarketingCache = new Map(); // year → rows[]

  const salesSheetsThatNeedFetch = [];
  const adSheetsThatNeedFetch    = [];

  for (const name of allSalesSheets) {
    const yr = getSalesSheetYear(name);
    if (yr && yr < thisYear) {
      const cached = await readFromStorage(`hist-sales-${yr}.json`, { skipTtl: true });
      if (cached) {
        // 快取升級偵測：若舊快取缺少 brand 欄位，強制重新從 Sheets 抓取以補齊品牌資料
        const sample = Array.isArray(cached) ? cached[0] : null;
        if (sample && sample.brand !== undefined) {
          histSalesCache.set(yr, cached);
          continue;
        }
        console.log(`[fetchFromSheets] hist-sales-${yr}.json 缺少 brand 欄位，強制重新抓取`);
      }
    }
    salesSheetsThatNeedFetch.push(name);
  }

  for (const name of allAdSheets) {
    const yr = getAdSheetYear(name);
    if (yr && yr < thisYear) {
      if (!histMarketingCache.has(yr)) {
        const cached = await readFromStorage(`hist-marketing-${yr}.json`, { skipTtl: true });
        if (cached) histMarketingCache.set(yr, cached);
      }
      if (histMarketingCache.has(yr)) continue;
    }
    adSheetsThatNeedFetch.push(name);
  }

  // batchGet 只抓需要的分頁
  const allRanges = [...productsSheet, ...adSheetsThatNeedFetch, ...salesSheetsThatNeedFetch, ...estimatesSheets];
  const sheetDataMap = allRanges.length > 0
    ? await batchFetchSheets(sheets, allRanges)
    : new Map();

  // ── Products List ─────────────────────────────────────────────────────────
  const productMap = new Map();
  if (productsSheet.length) {
    const productRows = sheetDataMap.get('Products List') || [];
    for (const row of productRows) {
      const code = (row['產品代碼'] || '').toString().trim().toUpperCase();
      const name = (row['產品名稱'] || '').toString().trim();
      const category = (row['產品類別名稱'] || '').toString().trim();
      const brand = normalizeBrandName((row['品牌'] || '').toString().trim());
      if (code) productMap.set(code, { name, category, brand });
    }
  }

  // ── 廣告資料合併 ──────────────────────────────────────────────────────────
  let marketing = [];

  // 歷史快取（已是 cleaned 格式，直接合併）
  for (const rows of histMarketingCache.values()) {
    marketing.push(...rows);
  }

  // 新抓的分頁（需要轉換，並按年份分群寫入歷史快取）
  const newMarketingByYear = new Map();
  for (const name of adSheetsThatNeedFetch) {
    const raw = sheetDataMap.get(name) || [];
    const m = name.match(/(\d+)年(\d+)月/);
    if (!m) continue;
    let year = parseInt(m[1], 10);
    if (year < 100) year += 2000;
    const monthKey = `${year}-${m[2].padStart(2,'0')}`;
    const cleaned = cleanMarketingRows(raw, monthKey);
    marketing.push(...cleaned);

    if (year < thisYear) {
      if (!newMarketingByYear.has(year)) newMarketingByYear.set(year, []);
      newMarketingByYear.get(year).push(...cleaned);
    }
  }

  // 把新抓的歷史年份廣告資料寫入快取（永久有效直到 syncSheets 清除）
  await Promise.all(
    [...newMarketingByYear.entries()].map(([yr, rows]) =>
      writeToStorage(`hist-marketing-${yr}.json`, rows)
    )
  );

  // ── 銷售資料合併 ──────────────────────────────────────────────────────────
  let sales = [];

  // 歷史快取（已是 cleaned 格式）
  for (const rows of histSalesCache.values()) {
    sales.push(...rows);
  }

  // 新抓的分頁（需要轉換，並按年份寫入歷史快取）
  const newSalesByYear = new Map();
  for (const name of salesSheetsThatNeedFetch) {
    const raw = sheetDataMap.get(name) || [];
    const cleaned = cleanSalesRows(raw, productMap);
    sales.push(...cleaned);

    const yr = getSalesSheetYear(name);
    if (yr && yr < thisYear) {
      newSalesByYear.set(yr, cleaned);
    }
  }

  await Promise.all(
    [...newSalesByYear.entries()].map(([yr, rows]) =>
      writeToStorage(`hist-sales-${yr}.json`, rows)
    )
  );

  // ── 目標銷量 (cleaned_monthly_estimates) ─────────────────────────────────
  let estimates = [];
  for (const name of estimatesSheets) {
    const raw = sheetDataMap.get(name) || [];
    if (raw.length === 0) continue;
    const headers = Object.keys(raw[0]);
    const monthHeaders = headers.filter(h => /^(0?[1-9]|1[0-2])[月\ue6]/.test(h));

    for (const row of raw) {
      const rawName = (row['Product Name'] || row['產品名稱'] || row['productName'] || '').toString().trim();
      if (!rawName) continue;

      let productCode = '';
      let productName = rawName;
      for (const [code, entry] of productMap) {
        if (entry.name === rawName) { productCode = code; productName = entry.name; break; }
      }
      if (!productCode) {
        const codeMatch = rawName.match(/^([A-Z0-9][-A-Z0-9]*)/i);
        productCode = codeMatch ? codeMatch[1].toUpperCase() : '';
        const fallbackEntry = productCode ? productMap.get(productCode) : null;
        if (fallbackEntry) productName = fallbackEntry.name;
      }
      if (!productCode) continue;

      for (const hdr of monthHeaders) {
        const mMatch = hdr.match(/^(0?[1-9]|1[0-2])/);
        if (!mMatch) continue;
        const mm = mMatch[1].padStart(2, '0');
        const year = new Date().getFullYear();
        const month = `${year}-${mm}`;
        const targetQuantity = parseInt((row[hdr] || '0').toString().replace(/,/g, ''), 10) || 0;
        if (targetQuantity <= 0) continue;
        estimates.push({ productCode, productName, month, targetQuantity });
      }
    }
  }

  const mar26 = sales.filter(r => r.date && r.date.startsWith('2026-03'));
  const apr26 = sales.filter(r => r.date && r.date.startsWith('2026-04'));
  const totalMar26 = mar26.reduce((s, r) => s + r.amount, 0);
  const totalApr26 = apr26.reduce((s, r) => s + r.amount, 0);
  console.log(`[fetchFromSheets] sales=${sales.length}, 2026-03 rows=${mar26.length} total=${Math.round(totalMar26)}, 2026-04 rows=${apr26.length} total=${Math.round(totalApr26)}, marketing=${marketing.length}`);
  if (sales.length > 0) {
    const s = sales[0];
    console.log('[fetchFromSheets] sample[0]:', JSON.stringify({ date: s.date, amount: s.amount, channel: s.channel, productCode: s.productCode }));
  }

  // ── 資料驗證：防止壞資料寫入 Storage ────────────────────────────────────────
  const SALES_MIN_COUNT = 500;
  if (sales.length < SALES_MIN_COUNT) {
    throw new Error(
      `Sales data validation failed: got ${sales.length} rows (min ${SALES_MIN_COUNT}). ` +
      `Possible batchGet sheet mismatch or empty sheet. Refusing to cache bad data.`
    );
  }
  const sample = sales.slice(0, 20);
  const validAmountCount = sample.filter(r => r.amount > 0).length;
  if (validAmountCount < 10) {
    throw new Error(
      `Sales schema validation failed: only ${validAmountCount}/20 sampled rows have amount > 0. ` +
      `Check that 表身含稅金額 column exists and batchGet sheet mapping is correct.`
    );
  }

  return {
    sales:     { lastUpdate: new Date().toISOString(), count: sales.length,     data: sales },
    marketing: { lastUpdate: new Date().toISOString(), count: marketing.length, data: marketing },
    estimates: { lastUpdate: new Date().toISOString(), count: estimates.length,  data: estimates },
  };
}

// ─── 主要資料取得邏輯（Storage 快取 + pendingFetch lock）────────────────────
let pendingFetch = null; // 避免同時多個請求打爆 Sheets API

async function getData(key, { forceRefresh = false } = {}) {
  if (!forceRefresh) {
    const cached = await readFromStorage(`${key}.json`);
    if (cached) return cached;
  }

  // 已有人在抓，等他完成再從 Storage 讀
  if (pendingFetch) {
    await pendingFetch;
    const cached = await readFromStorage(`${key}.json`);
    if (cached) return cached;
  }

  // 自己去抓 Sheets，並讓其他人等
  pendingFetch = (async () => {
    const fresh = await fetchFromSheets();
    await Promise.all([
      writeToStorage('sales.json', fresh.sales),
      writeToStorage('marketing.json', fresh.marketing),
      writeToStorage('estimates.json', fresh.estimates),
    ]);
    return fresh;
  })().finally(() => { pendingFetch = null; });

  const fresh = await pendingFetch;
  return fresh[key];
}

// ─── Auth 驗證 ────────────────────────────────────────────────────────────────
/**
 * 驗證 Firebase ID Token，並確認 email 網域為 fir-corp.com 且已通過驗證。
 * 驗證通過時回傳 decoded token；失敗時直接回傳 HTTP 401/403 並回傳 null。
 */
async function requireFirCorpUser(req, res) {
  const authHeader = req.headers.authorization || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!idToken) {
    res.status(401).json({ error: 'Unauthorized' });
    return null;
  }
  try {
    const decoded = await admin.auth().verifyIdToken(idToken);
    const email = decoded.email || '';
    const domain = email.split('@')[1]?.toLowerCase();
    if (domain !== 'fir-corp.com' || !decoded.email_verified) {
      res.status(403).json({ error: 'Forbidden' });
      return null;
    }
    return decoded;
  } catch {
    res.status(401).json({ error: 'Invalid token' });
    return null;
  }
}

// ─── CORS ─────────────────────────────────────────────────────────────────────
const ALLOWED_ORIGINS = new Set([
  'https://your-demo-project.web.app',
]);

function isAllowedOrigin(origin) {
  return ALLOWED_ORIGINS.has(origin) || /^http:\/\/localhost:\d+$/.test(origin);
}

function getCorsHeaders(req) {
  const origin = req.headers.origin || '';
  const allowedOrigin = isAllowedOrigin(origin) ? origin : 'https://your-demo-project.web.app';
  return {
    'Access-Control-Allow-Origin':  allowedOrigin,
    'Access-Control-Allow-Methods': 'GET,OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization,Content-Type',
  };
}

// ─── HTTP Endpoints ───────────────────────────────────────────────────────────
function sendJsonGzipped(req, res, data) {
  const json = JSON.stringify(data);
  const acceptsGzip = (req.headers['accept-encoding'] || '').includes('gzip');
  res.set('Content-Type', 'application/json');
  res.set('Cache-Control', 'no-store, max-age=0'); // 避免 CDN/瀏覽器保留舊資料
  if (acceptsGzip) {
    res.set('Content-Encoding', 'gzip');
    res.end(zlib.gzipSync(json));
  } else {
    res.end(json);
  }
}

function parseForceRefresh(req) {
  return req.query.forceRefresh === '1' || req.query.forceRefresh === 'true';
}

exports.getEstimates = onRequest({ region: 'asia-east1', invoker: 'public', memory: '512MiB' }, async (req, res) => {
  Object.entries(getCorsHeaders(req)).forEach(([k, v]) => res.set(k, v));
  if (req.method === 'OPTIONS') return res.status(204).send('');
  const user = await requireFirCorpUser(req, res);
  if (!user) return;
  try {
    const data = await getData('estimates', { forceRefresh: parseForceRefresh(req) });
    sendJsonGzipped(req, res, data);
  } catch (err) {
    console.error('getEstimates error:', err);
    res.status(500).json({ error: err.message });
  }
});


exports.getSales = onRequest({ region: 'asia-east1', invoker: 'public', memory: '512MiB' }, async (req, res) => {
  Object.entries(getCorsHeaders(req)).forEach(([k, v]) => res.set(k, v));
  if (req.method === 'OPTIONS') return res.status(204).send('');
  const user = await requireFirCorpUser(req, res);
  if (!user) return;
  try {
    const data = await getData('sales', { forceRefresh: parseForceRefresh(req) });
    sendJsonGzipped(req, res, data);
  } catch (err) {
    console.error('getSales error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 增量同步端點（供 GAS / Cloud Scheduler 呼叫，需要 x-sync-secret）
exports.syncSales = onRequest({ region: 'asia-east1', invoker: 'public', memory: '512MiB' }, async (req, res) => {
  if (req.method === 'OPTIONS') return res.status(204).send('');
  const incoming = req.headers['x-sync-secret'] || '';
  if (!SYNC_SECRET || incoming !== SYNC_SECRET) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const result = await syncSalesIncremental();
    if (result.status === 204) {
      return res.status(204).send('');
    }
    return res.json({ ok: true, ...result });
  } catch (err) {
    const statusCode = (err.name === 'DataLossError' || err.name === 'UnknownChannelException') ? 422 : 500;
    console.error(`[syncSales] ${err.name}: ${err.message}`);
    return res.status(statusCode).json({ error: err.name, message: err.message });
  }
});

exports.getMarketing = onRequest({ region: 'asia-east1', invoker: 'public', memory: '512MiB' }, async (req, res) => {
  Object.entries(getCorsHeaders(req)).forEach(([k, v]) => res.set(k, v));
  if (req.method === 'OPTIONS') return res.status(204).send('');
  const user = await requireFirCorpUser(req, res);
  if (!user) return;
  try {
    const data = await getData('marketing', { forceRefresh: parseForceRefresh(req) });
    sendJsonGzipped(req, res, data);
  } catch (err) {
    console.error('getMarketing error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── Meta API ─────────────────────────────────────────────────────────────────
const META_API_VER = 'v19.0';

function metaGet(path, params) {
  return new Promise((resolve, reject) => {
    const qs = new URLSearchParams(params).toString();
    const url = `https://graph.facebook.com/${META_API_VER}/${path}?${qs}`;
    https.get(url, (res) => {
      let body = '';
      res.on('data', c => body += c);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          if (parsed.error) reject(new Error(parsed.error.message));
          else resolve(parsed);
        } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

async function metaGetAll(path, params) {
  let url = null;
  const results = [];
  let data = await metaGet(path, params);
  results.push(...(data.data || []));
  while (data.paging?.next) {
    data = await new Promise((resolve, reject) => {
      https.get(data.paging.next, (res) => {
        let body = '';
        res.on('data', c => body += c);
        res.on('end', () => { try { resolve(JSON.parse(body)); } catch (e) { reject(e); } });
      }).on('error', reject);
    });
    results.push(...(data.data || []));
  }
  return results;
}

function getAction(list, type) {
  const item = (list || []).find(a => a.action_type === type);
  return item ? parseFloat(item.value || 0) : 0;
}

const ECOMMERCE_OBJECTIVES = new Set([
  'OUTCOME_SALES', 'CONVERSIONS', 'PRODUCT_CATALOG_SALES'
]);
const AWARENESS_OBJECTIVES = new Set([
  'OUTCOME_AWARENESS', 'REACH', 'BRAND_AWARENESS', 'VIDEO_VIEWS',
  'OUTCOME_TRAFFIC', 'TRAFFIC', 'OUTCOME_ENGAGEMENT', 'POST_ENGAGEMENT'
]);

function classifyCampaign(objective = '') {
  if (ECOMMERCE_OBJECTIVES.has(objective)) return 'ecommerce';
  if (AWARENESS_OBJECTIVES.has(objective)) return 'awareness';
  return 'other';
}

async function fetchMetaDashboardData(token, since, until) {
  const now = new Date();
  const timeRange = JSON.stringify({ since, until });

  const accs = await metaGetAll('me/adaccounts', {
    access_token: token, fields: 'id,name', limit: 200,
  });

  // 所有帳號並行，每個帳號內的 6 支呼叫也並行
  const accountResults = await Promise.all(accs.map(async ({ id, name }) => {
    const [accRows, campMeta, camps, ads, ageGenderRows_raw, platformRows_raw] = await Promise.all([
      metaGetAll(`${id}/insights`, {
        access_token: token, time_range: timeRange, level: 'account',
        fields: 'spend,impressions,clicks,actions,action_values',
      }),
      metaGetAll(`${id}/campaigns`, {
        access_token: token, fields: 'id,objective,effective_status', limit: 200,
      }),
      metaGetAll(`${id}/insights`, {
        access_token: token, time_range: timeRange, level: 'campaign', limit: 200,
        fields: 'campaign_id,campaign_name,spend,impressions,clicks,ctr,reach,frequency,actions,action_values',
      }),
      metaGetAll(`${id}/insights`, {
        access_token: token, time_range: timeRange, level: 'ad', limit: 200,
        fields: 'ad_name,campaign_name,spend,impressions,clicks,ctr,cpc,reach,video_play_actions,actions,action_values',
      }),
      metaGetAll(`${id}/insights`, {
        access_token: token, time_range: timeRange, level: 'account',
        breakdowns: 'age,gender',
        fields: 'spend,impressions,reach,clicks,actions,action_values',
      }),
      metaGetAll(`${id}/insights`, {
        access_token: token, time_range: timeRange, level: 'account',
        breakdowns: 'publisher_platform,platform_position',
        fields: 'spend,impressions,reach,clicks,ctr',
      }),
    ]);

    // 帳號總覽
    let spend = 0, impr = 0, clicks = 0, purVal = 0;
    for (const r of accRows) {
      spend  += parseFloat(r.spend || 0);
      impr   += parseInt(r.impressions || 0);
      clicks += parseInt(r.clicks || 0);
      purVal += getAction(r.action_values, 'purchase');
    }

    // campaign metadata map（campMeta 與 camps 已並行取得，在此合併）
    const metaMap = {};
    for (const c of campMeta) metaMap[c.id] = c;

    // 廣告活動明細
    let ecommerceSpend = 0, awarenessSpend = 0;
    const campaignRows = [];
    for (const r of camps) {
      const s = parseFloat(r.spend || 0);
      const pv = getAction(r.action_values, 'purchase');
      const m = metaMap[r.campaign_id] || {};
      const campaignType = classifyCampaign(m.objective);
      if (campaignType === 'ecommerce') ecommerceSpend += s;
      if (campaignType === 'awareness') awarenessSpend += s;
      campaignRows.push({
        '帳號':           name,
        '廣告活動':       r.campaign_name || '',
        '狀態':           m.effective_status || '',
        '目標':           m.objective || '',
        'campaign_type':  campaignType,
        '花費 (NT$)':     Math.round(s),
        'CTR (%)':        parseFloat(parseFloat(r.ctr || 0).toFixed(2)),
        'ROAS':           s > 0 ? parseFloat((pv / s).toFixed(2)) : 0,
        '購買次數':       Math.round(getAction(r.actions, 'purchase')),
        '購買金額 (NT$)': Math.round(pv),
        '加購次數':       Math.round(getAction(r.actions, 'add_to_cart')),
        '結帳次數':       Math.round(getAction(r.actions, 'initiate_checkout')),
        '瀏覽商品次數':   Math.round(getAction(r.actions, 'view_content')),
        '觸及人數':       parseInt(r.reach || 0),
        '曝光次數':       parseInt(r.impressions || 0),
        '頻率':           parseFloat(parseFloat(r.frequency || 0).toFixed(2)),
        'CPM (NT$)':      parseInt(r.impressions || 0) > 0 ? parseFloat((s / parseInt(r.impressions) * 1000).toFixed(2)) : 0,
      });
    }

    const summaryRow = spend > 0 ? {
      '帳號 ID':        id,
      '帳號名稱':       name,
      '花費 (NT$)':     Math.round(spend),
      'ROAS':           parseFloat((purVal / spend).toFixed(2)),
      'CTR (%)':        impr > 0 ? parseFloat((clicks / impr * 100).toFixed(2)) : 0,
      '曝光次數':       impr,
      '觸及人數':       0,
      '頻率':           0,
      '電商花費 (NT$)': Math.round(ecommerceSpend),
      '曝光花費 (NT$)': Math.round(awarenessSpend),
    } : null;

    // 素材表現
    const adRows = [];
    for (const r of ads) {
      const s = parseFloat(r.spend || 0);
      const cl = parseInt(r.clicks || 0);
      const pv = getAction(r.action_values, 'purchase');
      const cart = getAction(r.actions, 'add_to_cart');
      const adImpr = parseInt(r.impressions || 0);
      adRows.push({
        '廣告名稱':     r.ad_name || '',
        '廣告活動':     r.campaign_name || '',
        '帳號':         name,
        '花費 (NT$)':   Math.round(s),
        'CTR (%)':      parseFloat(parseFloat(r.ctr || 0).toFixed(2)),
        'CPC (NT$)':    parseFloat(parseFloat(r.cpc || 0).toFixed(2)),
        '加購率 (%)':   cl > 0 ? parseFloat((cart / cl * 100).toFixed(2)) : 0,
        'ROAS':         s > 0 ? parseFloat((pv / s).toFixed(2)) : 0,
        '觸及人數':     parseInt(r.reach || 0),
        '曝光次數':     adImpr,
        'CPM (NT$)':    adImpr > 0 ? parseFloat((s / adImpr * 1000).toFixed(2)) : 0,
        '影片播放次數': parseInt((r.video_play_actions?.[0]?.value) || 0),
        'campaign_type': 'other',
      });
    }

    // 年齡性別
    const ageGenderData = [];
    for (const r of ageGenderRows_raw) {
      const s = parseFloat(r.spend || 0);
      if (s <= 0) continue;
      ageGenderData.push({
        '帳號':           name,
        '年齡':           r.age || 'unknown',
        '性別':           r.gender || 'unknown',
        '花費 (NT$)':     Math.round(s),
        '曝光次數':       parseInt(r.impressions || 0),
        '觸及人數':       parseInt(r.reach || 0),
        '點擊次數':       parseInt(r.clicks || 0),
        '購買次數':       Math.round(getAction(r.actions, 'purchase')),
        '購買金額 (NT$)': Math.round(getAction(r.action_values, 'purchase')),
      });
    }

    // 平台版位
    const platformData = [];
    for (const r of platformRows_raw) {
      const s = parseFloat(r.spend || 0);
      const imprP = parseInt(r.impressions || 0);
      if (s <= 0) continue;
      platformData.push({
        '帳號':        name,
        '平台':        r.publisher_platform || '',
        '版位':        r.platform_position || '',
        '花費 (NT$)':  Math.round(s),
        '曝光次數':    imprP,
        '觸及人數':    parseInt(r.reach || 0),
        'CTR (%)':     parseFloat(parseFloat(r.ctr || 0).toFixed(2)),
        'CPM (NT$)':   imprP > 0 ? parseFloat((s / imprP * 1000).toFixed(2)) : 0,
      });
    }

    return { summaryRow, campaignRows, adRows, ageGenderData, platformData };
  }));

  // 合併所有帳號結果
  const summaryRows   = accountResults.map(r => r.summaryRow).filter(Boolean);
  const campaignRows  = accountResults.flatMap(r => r.campaignRows);
  const adRows        = accountResults.flatMap(r => r.adRows);
  const ageGenderData = accountResults.flatMap(r => r.ageGenderData);
  const platformData  = accountResults.flatMap(r => r.platformData);

  return {
    '產生時間':     now.toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' }),
    '時間範圍':     `${since} ~ ${until}`,
    '帳號總覽':     summaryRows,
    '廣告活動明細': campaignRows.sort((a, b) => b['花費 (NT$)'] - a['花費 (NT$)']),
    '素材表現':     adRows.sort((a, b) => b['花費 (NT$)'] - a['花費 (NT$)']),
    '受眾年齡性別': ageGenderData,
    '平台版位':     platformData,
  };
}

exports.getMetaRaw = onRequest(
  { region: 'asia-east1', invoker: 'public', memory: '512MiB', timeoutSeconds: 120, secrets: ['META_ACCESS_TOKEN'] },
  async (req, res) => {
    Object.entries(getCorsHeaders(req)).forEach(([k, v]) => res.set(k, v));
    if (req.method === 'OPTIONS') return res.status(204).send('');
    const user = await requireFirCorpUser(req, res);
    if (!user) return;
    try {
      const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
      const qSince = req.query.since;
      const qUntil = req.query.until;
      if ((qSince && !DATE_RE.test(qSince)) || (qUntil && !DATE_RE.test(qUntil))) {
        return res.status(400).json({ error: 'Invalid date format. Expected YYYY-MM-DD.' });
      }
      const now = new Date();
      const isDefault = !qSince && !qUntil;
      const since = qSince || new Date(now - 30 * 86400000).toISOString().slice(0, 10);
      const until = qUntil || new Date(now - 86400000).toISOString().slice(0, 10);
      const cacheFile = isDefault ? 'meta-raw.json' : `meta-raw-${since}-${until}.json`;
      // refreshMetaRaw 每日 08:00 更新，資料一天只變一次，用 24 小時 TTL 確保全天讀快取
      const ttlMs = isDefault ? 24 * 60 * 60 * 1000 : 60 * 60 * 1000;
      const cached = await readFromStorage(cacheFile, { ttlMs });
      if (cached) return sendJsonGzipped(req, res, cached);

      const token = process.env.META_ACCESS_TOKEN;
      if (!token) return res.status(500).json({ error: 'META_ACCESS_TOKEN not configured' });
      const payload = await fetchMetaDashboardData(token, since, until);
      await writeToStorage(cacheFile, payload);
      sendJsonGzipped(req, res, payload);
    } catch (err) {
      console.error('getMetaRaw error:', err);
      res.status(500).json({ error: err.message });
    }
  }
);

// ─── Meta 月份歷史存檔 ────────────────────────────────────────────────────────

function lastDayOfMonth(year, month) {
  // month 為 1-based；new Date(year, month, 0) 等於該月最後一天
  return new Date(year, month, 0).toISOString().slice(0, 10);
}

async function updateHistoryIndex(month) {
  // month: 'YYYY-MM'
  const existing = await readFromStorage('meta-history-index.json', { skipTtl: true }) || { months: [] };
  if (!existing.months.includes(month)) {
    existing.months.push(month);
    existing.months.sort().reverse(); // 降序，最新在前
    await writeToStorage('meta-history-index.json', existing);
  }
}

exports.getMetaHistoryIndex = onRequest(
  { region: 'asia-east1', invoker: 'public' },
  async (req, res) => {
    Object.entries(getCorsHeaders(req)).forEach(([k, v]) => res.set(k, v));
    if (req.method === 'OPTIONS') return res.status(204).send('');
    const user = await requireFirCorpUser(req, res);
    if (!user) return;
    try {
      const data = await readFromStorage('meta-history-index.json', { skipTtl: true });
      res.json(data || { months: [] });
    } catch (err) {
      console.error('getMetaHistoryIndex error:', err);
      res.status(500).json({ error: err.message });
    }
  }
);

exports.getMetaHistory = onRequest(
  { region: 'asia-east1', invoker: 'public', memory: '256MiB' },
  async (req, res) => {
    Object.entries(getCorsHeaders(req)).forEach(([k, v]) => res.set(k, v));
    if (req.method === 'OPTIONS') return res.status(204).send('');
    const user = await requireFirCorpUser(req, res);
    if (!user) return;
    const { month } = req.query;
    if (!month || !/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ error: 'Invalid month format. Expected YYYY-MM.' });
    }
    try {
      const data = await readFromStorage(`hist-meta-${month}.json`, { skipTtl: true });
      if (!data) return res.status(404).json({ error: `No history found for ${month}` });
      sendJsonGzipped(req, res, data);
    } catch (err) {
      console.error('getMetaHistory error:', err);
      res.status(500).json({ error: err.message });
    }
  }
);

exports.backfillMetaMonth = onRequest(
  { region: 'asia-east1', invoker: 'public', memory: '512MiB', timeoutSeconds: 540, secrets: ['META_ACCESS_TOKEN'] },
  async (req, res) => {
    Object.entries(getCorsHeaders(req)).forEach(([k, v]) => res.set(k, v));
    if (req.method === 'OPTIONS') return res.status(204).send('');

    const incoming = req.headers['x-sync-secret'] || '';
    const SYNC_SECRET = process.env.SYNC_SECRET || '';
    if (!SYNC_SECRET || incoming !== SYNC_SECRET) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const monthsParam = req.query.months || '';
    const months = monthsParam.split(',').map(m => m.trim()).filter(m => /^\d{4}-\d{2}$/.test(m));
    if (months.length === 0) {
      return res.status(400).json({ error: 'No valid months provided. Expected comma-separated YYYY-MM values.' });
    }

    const token = process.env.META_ACCESS_TOKEN;
    if (!token) return res.status(500).json({ error: 'META_ACCESS_TOKEN not configured' });

    const processed = [];
    const skipped = [];

    for (const month of months) {
      const [year, mon] = month.split('-').map(Number);
      const since = `${month}-01`;
      const until = lastDayOfMonth(year, mon);
      const filename = `hist-meta-${month}.json`;

      const existing = await readFromStorage(filename, { skipTtl: true });
      if (existing) {
        skipped.push(month);
        continue;
      }

      try {
        const payload = await fetchMetaDashboardData(token, since, until);
        await writeToStorage(filename, payload);
        await updateHistoryIndex(month);
        processed.push(month);
      } catch (err) {
        console.error(`backfillMetaMonth error for ${month}:`, err);
        return res.status(500).json({ error: `Failed on ${month}: ${err.message}`, processed, skipped });
      }
    }

    res.json({ ok: true, processed, skipped });
  }
);

exports.archiveMetaMonthly = onSchedule(
  { schedule: '5 0 1 * *', timeZone: 'Asia/Taipei', region: 'asia-east1', memory: '512MiB', timeoutSeconds: 300, secrets: ['META_ACCESS_TOKEN'] },
  async () => {
    const token = process.env.META_ACCESS_TOKEN;
    if (!token) {
      console.error('archiveMetaMonthly: META_ACCESS_TOKEN not configured');
      return;
    }

    // setDate(0) 跳至上月最後一天
    const d = new Date();
    d.setDate(0);
    const year = d.getFullYear();
    const month = d.getMonth() + 1;
    const monthStr = `${year}-${String(month).padStart(2, '0')}`;
    const since = `${monthStr}-01`;
    const until = lastDayOfMonth(year, month);
    const filename = `hist-meta-${monthStr}.json`;

    const existing = await readFromStorage(filename, { skipTtl: true });
    if (existing) {
      console.log(`archiveMetaMonthly: ${monthStr} already archived, skipping.`);
      return;
    }

    try {
      const payload = await fetchMetaDashboardData(token, since, until);
      await writeToStorage(filename, payload);
      await updateHistoryIndex(monthStr);
      console.log(`archiveMetaMonthly: ${monthStr} archived successfully.`);
    } catch (err) {
      console.error(`archiveMetaMonthly error for ${monthStr}:`, err);
    }
  }
);

// ─── 每日自動刷新 Meta 廣告資料（台北時間 08:00）────────────────────────────────
exports.refreshMetaRaw = onSchedule(
  { schedule: '0 8 * * *', timeZone: 'Asia/Taipei', region: 'asia-east1', memory: '512MiB', timeoutSeconds: 120, secrets: ['META_ACCESS_TOKEN'] },
  async () => {
    const token = process.env.META_ACCESS_TOKEN;
    if (!token) {
      console.error('refreshMetaRaw: META_ACCESS_TOKEN not configured');
      return;
    }
    const now = new Date();
    const since = new Date(now - 30 * 86400000).toISOString().slice(0, 10);
    const until = new Date(now - 86400000).toISOString().slice(0, 10);
    try {
      const payload = await fetchMetaDashboardData(token, since, until);
      await writeToStorage('meta-raw.json', payload);
      console.log(`refreshMetaRaw: success. Range: ${since} ~ ${until}`);
    } catch (err) {
      console.error('refreshMetaRaw error:', err);
    }
  }
);

// Apps Script 呼叫這個來清除快取，強制下次請求重新抓 Sheets
// invoker: 'public' + Secret header 驗證（GAS 無法傳 OIDC token，改用 shared secret）
const SYNC_SECRET = process.env.SYNC_SECRET || '';

exports.syncSheets = onRequest({ region: 'asia-east1', invoker: 'public' }, async (req, res) => {
  if (req.method === 'OPTIONS') return res.status(204).send('');

  // 僅接受 header 傳入的 secret，不接受 query 參數（避免 URL log 洩漏）
  const incoming = req.headers['x-sync-secret'] || '';
  if (!SYNC_SECRET || incoming !== SYNC_SECRET) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  // 列出所有快取檔案（含 hist-* 歷史快取），一律刪除
  const bucket = admin.storage().bucket(BUCKET_NAME);
  const [allFiles] = await bucket.getFiles({ prefix: 'cache/' });
  await Promise.all(allFiles.map(f => f.delete().catch(() => {})));

  // debugSheet=sheetName 參數：直接回傳該分頁前 5 列 + 2026-03 統計
  const debugSheet = req.query.debugSheet;
  if (debugSheet) {
    const sheets = getSheetsClient();
    const res2 = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: debugSheet,
    });
    const rows = res2.data.values || [];
    const header = rows[0] || [];
    const dateIdx = header.findIndex(h => h.includes('單據日期'));
    const amtIdx  = header.findIndex(h => h.includes('表身含稅金額'));
    // 統計各種日期值的前 20 種（含空值），找出真實格式
    const dateSamples = {};
    let nonEmptyDates = 0;
    for (let i = 1; i < rows.length; i++) {
      const d = rows[i][dateIdx] || '';
      if (d) nonEmptyDates++;
      if (Object.keys(dateSamples).length < 20) dateSamples[d] = (dateSamples[d] || 0) + 1;
    }
    return res.json({
      ok: true,
      sheet: debugSheet,
      totalRows: rows.length - 1,
      nonEmptyDates,
      header,
      sample: rows.slice(1, 6),
      dateIdx, amtIdx,
      dateSamples,
    });
  }

  res.json({ ok: true, message: `Storage cache cleared (${allFiles.length} files), next request will re-fetch from Sheets.` });
});

// ─── Google Ads 數據 ───────────────────────────────────────────────────────────
const GOOGLE_ADS_SHEET_ID = '19ogbrHI5N2O_wuUL0otJLkDqjwzhp7-VJgR3C-DDHGY';
const GOOGLE_ADS_CACHE_FILE = 'google-ads.json';
const GOOGLE_ADS_TTL_MS = 6 * 60 * 60 * 1000; // 6 小時（每日 08:00 更新一次）

function pNum(v) {
  const s = (v == null ? '' : v).toString().replace(/,/g, '');
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

async function fetchGoogleAdsData() {
  const sheets = getSheetsClient();
  const sheetNames = ['廣告活動_每日', '廣告組合_每日', '帳號總覽_30天', '更新資訊'];
  const batchRes = await sheets.spreadsheets.values.batchGet({
    spreadsheetId: GOOGLE_ADS_SHEET_ID,
    ranges: sheetNames,
  });

  const valueRanges = batchRes.data.valueRanges || [];
  const dataMap = {};
  for (let i = 0; i < sheetNames.length; i++) {
    const vr = valueRanges[i];
    if (!vr || !vr.values || vr.values.length === 0) { dataMap[sheetNames[i]] = []; continue; }
    const rows = vr.values;
    const headers = rows[0].map(h => h.toString().trim());
    dataMap[sheetNames[i]] = rows.slice(1).map(row => {
      const obj = {};
      headers.forEach((h, j) => { obj[h] = row[j] !== undefined ? row[j].toString().trim() : ''; });
      return obj;
    });
  }

  const campaignDaily = (dataMap['廣告活動_每日'] || [])
    .map(r => ({
      日期:         r['日期'] || '',
      帳號ID:       r['帳號 ID'] || '',
      帳號名稱:     r['帳號名稱'] || '',
      廣告活動名稱: r['廣告活動名稱'] || '',
      狀態:         r['狀態'] || '',
      目標:         r['目標'] || '',
      花費:         pNum(r['花費 (NT$)']),
      曝光:         Math.round(pNum(r['曝光'])),
      點擊:         Math.round(pNum(r['點擊'])),
      CTR:          pNum(r['CTR (%)']),
      CPC:          pNum(r['CPC (NT$)']),
      CPM:          pNum(r['CPM (NT$)']),
      轉換次數:     pNum(r['轉換次數']),
      轉換金額:     pNum(r['轉換金額 (NT$)']),
      ROAS:         pNum(r['ROAS']),
      CPA:          pNum(r['CPA (NT$)']),
    }))
    .filter(r => r.日期 !== '');

  const adGroupDaily = (dataMap['廣告組合_每日'] || [])
    .map(r => ({
      日期:         r['日期'] || '',
      帳號ID:       r['帳號 ID'] || '',
      帳號名稱:     r['帳號名稱'] || '',
      廣告活動名稱: r['廣告活動名稱'] || '',
      廣告組合名稱: r['廣告組合名稱'] || '',
      花費:         pNum(r['花費 (NT$)']),
      曝光:         Math.round(pNum(r['曝光'])),
      點擊:         Math.round(pNum(r['點擊'])),
      CTR:          pNum(r['CTR (%)']),
      CPC:          pNum(r['CPC (NT$)']),
      轉換次數:     pNum(r['轉換次數']),
      轉換金額:     pNum(r['轉換金額 (NT$)']),
      ROAS:         pNum(r['ROAS']),
      CPA:          pNum(r['CPA (NT$)']),
    }))
    .filter(r => r.日期 !== '');

  const accountOverview = (dataMap['帳號總覽_30天'] || []).map(r => ({
    更新時間: r['更新時間'] || '',
    帳號名稱: r['帳號名稱'] || '',
    帳號ID:   r['帳號 ID'] || '',
    花費:     pNum(r['花費 (NT$)']),
    曝光:     Math.round(pNum(r['曝光'])),
    點擊:     Math.round(pNum(r['點擊'])),
    CTR:      pNum(r['CTR (%)']),
    CPC:      pNum(r['CPC (NT$)']),
    CPM:      pNum(r['CPM (NT$)']),
    轉換次數: pNum(r['轉換次數']),
    轉換金額: pNum(r['轉換金額 (NT$)']),
    ROAS:     pNum(r['ROAS']),
    CPA:      pNum(r['CPA (NT$)']),
  }));

  const updateInfo = (dataMap['更新資訊'] || []).map(r => ({
    帳號名稱: r['帳號名稱'] || '',
    帳號ID:   r['帳號 ID'] || '',
    最後更新: r['最後更新'] || '',
    資料期間: r['資料期間'] || '',
    狀態:     r['狀態'] || '',
  }));

  return {
    產生時間:   new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' }),
    帳號總覽:   accountOverview,
    廣告活動每日: campaignDaily,
    廣告組合每日: adGroupDaily,
    更新資訊:   updateInfo,
  };
}

exports.getGoogleAds = onRequest(
  { region: 'asia-east1', invoker: 'public', memory: '256MiB', timeoutSeconds: 60 },
  async (req, res) => {
    Object.entries(getCorsHeaders(req)).forEach(([k, v]) => res.set(k, v));
    if (req.method === 'OPTIONS') return res.status(204).send('');
    const user = await requireFirCorpUser(req, res);
    if (!user) return;
    try {
      const forceRefresh = parseForceRefresh(req);
      if (!forceRefresh) {
        const cached = await readFromStorage(GOOGLE_ADS_CACHE_FILE, { ttlMs: GOOGLE_ADS_TTL_MS });
        if (cached) return sendJsonGzipped(req, res, cached);
      }
      const payload = await fetchGoogleAdsData();
      await writeToStorage(GOOGLE_ADS_CACHE_FILE, payload);
      sendJsonGzipped(req, res, payload);
    } catch (err) {
      console.error('getGoogleAds error:', err);
      res.status(500).json({ error: err.message });
    }
  }
);
