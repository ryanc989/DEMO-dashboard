import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { google } from 'googleapis';

// ─── 路徑設定 ────────────────────────────────────────────────────────────────
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT, 'public', 'data');

// ─── 動態載入常數 (保留原本架構) ─────────────────────────────────────────────
const { CHANNEL_MAP, EXCLUDE_KEYWORDS } = await import(
  pathToFileURL(path.join(ROOT, 'src/utils/constants.js')).href
);

// ─── 品牌標準化 ──────────────────────────────────────────────────────────────
const BRAND_MAP = {
  BH:      ['BH', 'B.H.', 'Body Health', 'bodyhealth', 'BodyHealth', 'BH品牌'],
  JOINFIT: ['JOINFIT', 'Join Fit', 'join fit', 'Joinfit'],
  TRX:     ['TRX', 'trx', 'TRX Training'],
  OTHER:   ['其他', 'OTHER', '無品牌', '未知'],
};

function normalizeBrandName(rawName) {
  if (!rawName) return 'OTHER';
  const upper = rawName.toString().toUpperCase().replace(/\s/g, '');
  for (const [std, variants] of Object.entries(BRAND_MAP)) {
    for (const v of variants) {
      const vu = v.toUpperCase().replace(/\s/g, '');
      if (upper === vu || upper.includes(vu) || vu.includes(upper)) return std;
    }
  }
  return rawName.toString().trim() || 'OTHER';
}

// ─── Google Sheets API 初始化 ────────────────────────────────────────────────
// CI：從 env var GOOGLE_CREDENTIALS_JSON 讀取；Dev：fallback 到本地 google-credentials.json
const authOptions = { scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'] };
if (process.env.GOOGLE_CREDENTIALS_JSON) {
  authOptions.credentials = JSON.parse(process.env.GOOGLE_CREDENTIALS_JSON);
} else {
  authOptions.keyFile = path.join(ROOT, 'google-credentials.json');
}
const auth = new google.auth.GoogleAuth(authOptions);
const sheets = google.sheets({ version: 'v4', auth });

// ==========================================
// 核心清洗邏輯 (直接從你的舊腳本搬過來的！)
// ==========================================

function normalizeChannelName(rawName) {
  if (!rawName) return 'OTHER';
  const upperName = rawName.toString().toUpperCase().replace(/\s/g, '');
  for (const [standardName, variants] of Object.entries(CHANNEL_MAP)) {
    for (const variant of variants) {
      const variantUpper = variant.toUpperCase().replace(/\s/g, '');
      if (upperName.includes(variantUpper) || variantUpper.includes(upperName)) {
        return standardName;
      }
    }
  }
  return 'OTHER';
}

function normalizeDate(raw) {
  if (!raw) return '';
  const s = raw.toString().trim();
  const adMatch = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (adMatch) {
    const [, y, m, d] = adMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const rocMatch = s.match(/^(\d{2,3})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (rocMatch) {
    const year = parseInt(rocMatch[1], 10) + 1911;
    const m = rocMatch[2].padStart(2, '0');
    const d = rocMatch[3].padStart(2, '0');
    return `${year}-${m}-${d}`;
  }
  return s;
}

const parseCurrency = (raw) => {
  const cleaned = (raw || '0').replace(/NT\$|,|\s/g, '');
  const val = parseFloat(cleaned);
  return isNaN(val) ? 0 : val;
};

// ==========================================
// API 抓取工具
// ==========================================

async function getMatchingSheetNames(spreadsheetId, regexPattern) {
  try {
    const response = await sheets.spreadsheets.get({ spreadsheetId });
    const allSheets = response.data.sheets.map(s => s.properties.title);
    return allSheets.filter(title => regexPattern.test(title));
  } catch (error) {
    console.error('❌ 取得頁籤列表失敗:', error.message);
    return [];
  }
}

async function fetchSheetData(spreadsheetId, range) {
  try {
    const response = await sheets.spreadsheets.values.get({ spreadsheetId, range });
    const rows = response.data.values;
    if (!rows || rows.length === 0) return [];

    const headers = rows[0].map(h => h.replace(/^\uFEFF/, '').trim()); // 處理 Excel BOM
    return rows.slice(1).map(row => {
      let rowData = {};
      headers.forEach((header, index) => {
        rowData[header] = row[index] ? row[index].trim() : '';
      });
      return rowData;
    });
  } catch (error) {
    console.error(`❌ 讀取 ${range} 失敗:`, error.message);
    return [];
  }
}

// ==========================================
// 主程式執行區
// ==========================================
async function run() {
  // 🌟 優先讀 env var SPREADSHEET_ID（CI 注入），fallback 為 dev 預設值
  const THE_SHEET_ID = process.env.SPREADSHEET_ID || 'SPREADSHEET_ID_REQUIRED';

  console.log('🚀 開始從單一 Google Sheet 同步所有資料...');
  if (!fsSync.existsSync(OUTPUT_DIR)) {
    fsSync.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  // 先抓取這份檔案裡「所有」的頁籤名稱，方便檢查
  const response = await sheets.spreadsheets.get({ spreadsheetId: THE_SHEET_ID });
  const allActualSheetNames = response.data.sheets.map(s => s.properties.title);
  console.log(`📋 目前檔案內的頁籤清單: [${allActualSheetNames.join(', ')}]`);

  // --------------------------------------------------
  // 1. 自動抓取【廣告資料】
  // 修正：允許名稱前後有空格，並支援 25年、26年等格式
  // --------------------------------------------------
  const adRegex = /^\s*2\d年\d{2}月廣告編排\s*$/;
  const adSheetNames = allActualSheetNames.filter(title => adRegex.test(title));
  
  console.log(`\n🔎 匹配到的廣告頁籤: ${adSheetNames.length > 0 ? adSheetNames.join(', ') : '❌ 沒找到'}`);

  let allMarketingData = [];
  for (const sheetName of adSheetNames) {
    console.log(`📥 正在處理廣告: ${sheetName.trim()} ...`);
    const rawData = await fetchSheetData(THE_SHEET_ID, sheetName);
    
    // 解析月份
    const yearMatches = sheetName.match(/(\d+)年(\d+)月/);
    let year = parseInt(yearMatches[1], 10);
    if (year < 100) year += 2000;
    const monthKey = `${year}-${yearMatches[2].padStart(2, '0')}`;

    const cleaned = rawData.map(row => ({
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
    })).filter(item => item.productName);
    
    allMarketingData.push(...cleaned);
  }

  // --------------------------------------------------
  // 2. 讀取【Products List】建立品牌對照表
  // --------------------------------------------------
  const productMap = new Map();
  if (allActualSheetNames.includes('Products List')) {
    console.log('\n📥 正在讀取 Products List（品牌對照）...');
    const productRows = await fetchSheetData(THE_SHEET_ID, 'Products List');
    for (const row of productRows) {
      const code = (row['產品代碼'] || '').toString().trim().toUpperCase();
      const brand = normalizeBrandName((row['品牌'] || '').toString().trim());
      if (code) productMap.set(code, brand);
    }
    console.log(`   ✔ productMap 建立完成，共 ${productMap.size} 筆產品`);
  }

  // --------------------------------------------------
  // 3. 自動抓取【銷售資料】
  // 修正：
  //   - 使用 .trim() 去除前後空格後再比對，相容全型空格 (U+3000)
  //   - Regex 改為不錨定，只需包含關鍵格式即可（避免隱藏字元錨定失敗）
  //   - 同時相容半型 T (U+0054) 與全型 Ｔ (U+FF34)
  //   - 當沒匹配到分頁時輸出所有頁籤名稱以供診斷
  // --------------------------------------------------
  const salesRegex = /20\d{2}[TＴ]9銷量/;
  const salesSheetNames = allActualSheetNames.filter(title => salesRegex.test(title.trim()));

  console.log(`\n🔎 匹配到的銷售頁籤: ${salesSheetNames.length > 0 ? salesSheetNames.join(', ') : '❌ 沒找到'}`);
  if (salesSheetNames.length === 0) {
    console.log(`   ℹ️  全部頁籤名稱如下（供診斷）:`);
    allActualSheetNames.forEach(n => {
      const codes = Array.from(n).map(c => `U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4,'0')}`).join(' ');
      console.log(`      "${n}" → [${codes}]`);
    });
  }

  let allSalesData = [];
  for (const sheetName of salesSheetNames) {
    console.log(`📥 正在處理銷售: ${sheetName.trim()} ...`);
    const rawData = await fetchSheetData(THE_SHEET_ID, sheetName);

    // 診斷：列出實際取得的欄位名稱（僅第一次）
    if (rawData.length > 0 && allSalesData.length === 0) {
      console.log(`   📋 銷售欄位名稱: [${Object.keys(rawData[0]).join(', ')}]`);
    }

    // 日期 carry-forward：合併儲存格時後續行日期為空，沿用前一筆
    let lastDate = '';
    const cleaned = rawData.map(row => {
      const rawDate = row['單據日期'] || '';
      if (rawDate) lastDate = rawDate;

      // 相容「銷售通路」（無「名稱」二字）與「銷售通路名稱」兩種欄位名
      const channelRaw = row['銷售通路名稱'] || row['銷售通路'] || '';
      const productName = row['產品名稱'] || '';
      const shouldExclude = EXCLUDE_KEYWORDS.some((kw) => productName.includes(kw));
      const amount = parseCurrency(row['表身含稅金額']);

      if (shouldExclude || !amount) return null;

      const productCode = (row['產品代碼'] || '').toString().trim().toUpperCase();
      // 品牌：Products List 若有非 OTHER 值優先，否則讀銷售行「品牌資料名稱」/「品牌」欄
      const pmBrand = productMap.get(productCode);
      const rowBrandRaw = (row['品牌資料名稱'] || row['品牌'] || '').toString().trim();
      const rawBrand = (pmBrand && pmBrand !== 'OTHER') ? pmBrand : normalizeBrandName(rowBrandRaw);

      return {
        date:            normalizeDate(lastDate),
        channel:         normalizeChannelName(channelRaw),
        channelRaw,
        brand:           rawBrand,
        productCategory: row['產品類別'] || '',
        productCode,
        productName,
        quantity:        parseInt(row['交易數量'] || '0', 10),
        amount,
        address:         row['送貨地址'] || '',
      };
    }).filter(item => item !== null);

    console.log(`   ✔ ${sheetName.trim()}: 原始 ${rawData.length} 筆 → 清洗後 ${cleaned.length} 筆`);
    allSalesData.push(...cleaned);
  }

  // 寫入檔案
  if (allMarketingData.length > 0) {
    await fs.writeFile(path.join(OUTPUT_DIR, 'real-marketing.json'), JSON.stringify({ lastUpdate: new Date().toISOString(), count: allMarketingData.length, data: allMarketingData }, null, 2));
    console.log(`\n✅ 廣告資料更新完成 (${allMarketingData.length} 筆)`);
  }
  if (allSalesData.length > 0) {
    await fs.writeFile(path.join(OUTPUT_DIR, 'real-sales.json'), JSON.stringify({ lastUpdate: new Date().toISOString(), count: allSalesData.length, data: allSalesData }, null, 2));
    console.log(`✅ 銷售資料更新完成 (${allSalesData.length} 筆，涵蓋 ${salesSheetNames.length} 個年份分頁)`);
  } else {
    console.log(`\n⚠️  銷售資料：清洗後為 0 筆，real-sales.json 未更新`);
  }
}
run();