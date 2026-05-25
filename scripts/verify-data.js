import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { google } from 'googleapis';

// ─── 路徑設定 ────────────────────────────────────────────────────────────────
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const LOCAL_FILE = path.join(ROOT, 'public', 'data', 'real-sales.json');
const SPREADSHEET_ID = process.env.SPREADSHEET_ID || 'SPREADSHEET_ID_REQUIRED';
const salesRegex = /20\d{2}[TＴ]9銷量/;

// ─── 動態載入常數 ────────────────────────────────────────────────────────────
const { CHANNEL_MAP, EXCLUDE_KEYWORDS } = await import(
  pathToFileURL(path.join(ROOT, 'src/utils/constants.js')).href
);

// ─── Google Sheets Auth ──────────────────────────────────────────────────────
const authOptions = { scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'] };
if (process.env.GOOGLE_CREDENTIALS_JSON) {
  authOptions.credentials = JSON.parse(process.env.GOOGLE_CREDENTIALS_JSON);
} else {
  authOptions.keyFile = path.join(ROOT, 'google-credentials.json');
}
const auth = new google.auth.GoogleAuth(authOptions);
const sheets = google.sheets({ version: 'v4', auth });

// ─── 工具函數（內聯，避免副作用）────────────────────────────────────────────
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

function parseCurrency(raw) {
  const cleaned = (raw || '0').replace(/NT\$|,|\s/g, '');
  const val = parseFloat(cleaned);
  return isNaN(val) ? 0 : val;
}

async function fetchSheetData(spreadsheetId, sheetName) {
  const response = await sheets.spreadsheets.values.get({ spreadsheetId, range: sheetName });
  const rows = response.data.values;
  if (!rows || rows.length === 0) return [];
  const headers = rows[0].map(h => h.replace(/^﻿/, '').trim());
  return rows.slice(1).map(row => {
    const rowData = {};
    headers.forEach((header, i) => { rowData[header] = row[i] ? row[i].trim() : ''; });
    return rowData;
  });
}

// ─── 逐日小計 ────────────────────────────────────────────────────────────────
function buildDailyMap(records) {
  const map = {};
  for (const r of records) {
    const d = r.date;
    if (!d) continue;
    if (!map[d]) map[d] = { count: 0, totalAmount: 0 };
    map[d].count++;
    map[d].totalAmount += r.amount;
  }
  return map;
}

// ─── 數字格式化 ──────────────────────────────────────────────────────────────
function fmt(n) { return n.toLocaleString('zh-TW'); }
function pad(s, w) { return String(s).padEnd(w); }
function padL(s, w) { return String(s).padStart(w); }

// ─── CLI 參數解析 ────────────────────────────────────────────────────────────
// --window N    只稽核最近 N 天（預設：全部日期）
// --tolerance N 允許總筆數差距不超過 N%，超過才阻擋（預設：0，任何差距都報告）
const args = process.argv.slice(2);
const windowArg = args.indexOf('--window');
const toleranceArg = args.indexOf('--tolerance');
const WINDOW_DAYS = windowArg !== -1 ? parseInt(args[windowArg + 1], 10) : null;
const TOLERANCE_PCT = toleranceArg !== -1 ? parseFloat(args[toleranceArg + 1]) : 0;

const windowCutoff = WINDOW_DAYS
  ? new Date(Date.now() - WINDOW_DAYS * 86400_000).toISOString().slice(0, 10)
  : null;

// ─── 主流程 ──────────────────────────────────────────────────────────────────
// 1. 讀本地 JSON
const localRaw = JSON.parse(await fs.readFile(LOCAL_FILE, 'utf8'));
const localLastUpdate = localRaw.lastUpdate || '(unknown)';
const localRecords = (localRaw.data || []);
const localDailyMap = buildDailyMap(localRecords);

// 2. 從 Sheets 拉新鮮資料
const metaResp = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
const allSheetNames = metaResp.data.sheets.map(s => s.properties.title);
const salesSheetNames = allSheetNames.filter(t => salesRegex.test(t.trim()));

console.log('🔍 驗證 real-sales.json vs Google Sheets');
console.log(`   本地快取：${localLastUpdate}，${localRecords.length} 筆`);
console.log(`   Sheets 頁籤：${salesSheetNames.join(', ') || '(找不到)'}`);
console.log('');

const freshRecords = [];
for (const sheetName of salesSheetNames) {
  const rawData = await fetchSheetData(SPREADSHEET_ID, sheetName);
  for (const row of rawData) {
    const channelRaw = row['銷售通路名稱'] || row['銷售通路'] || '';
    const productName = row['產品名稱'] || '';
    const shouldExclude = EXCLUDE_KEYWORDS.some(kw => productName.includes(kw));
    const amount = parseCurrency(row['表身含稅金額']);
    if (shouldExclude || !amount) continue;
    freshRecords.push({
      date: normalizeDate(row['單據日期']),
      channel: normalizeChannelName(channelRaw),
      amount,
    });
  }
}

const freshDailyMap = buildDailyMap(freshRecords);

// 3. 逐日比對
const allDates = [...new Set([...Object.keys(localDailyMap), ...Object.keys(freshDailyMap)])]
  .sort()
  .filter(d => !windowCutoff || d >= windowCutoff);

if (windowCutoff) {
  console.log(`   稽核範圍：${windowCutoff} 起（最近 ${WINDOW_DAYS} 天）`);
  if (TOLERANCE_PCT > 0) console.log(`   容忍門檻：總筆數差距 ≤ ${TOLERANCE_PCT}%`);
  console.log('');
}

const diffRows = [];
let okCount = 0;
let staleCount = 0;
let missingCount = 0;

for (const date of allDates) {
  const local = localDailyMap[date] || { count: 0, totalAmount: 0 };
  const fresh = freshDailyMap[date] || { count: 0, totalAmount: 0 };

  let status;
  if (fresh.count > local.count && local.count === 0) {
    status = 'FRESH_ONLY';
    missingCount++;
  } else if (fresh.count > local.count) {
    status = 'STALE';
    staleCount++;
  } else if (!freshDailyMap[date] && localDailyMap[date]) {
    status = 'LOCAL_ONLY';
    okCount++;
  } else {
    status = 'OK';
    okCount++;
  }

  if (status !== 'OK' && status !== 'LOCAL_ONLY') {
    diffRows.push({ date, local, fresh, status });
  }
}

// 4. 輸出
if (diffRows.length > 0) {
  console.log('📊 逐日比對（只顯示有落差的日期）：');
  const header = `   ${pad('日期', 12)}${padL('本地筆數', 10)}${padL('Sheets筆數', 12)}${padL('本地金額', 16)}${padL('Sheets金額', 16)}  狀態`;
  console.log(header);
  for (const { date, local, fresh, status } of diffRows) {
    const icon = status === 'FRESH_ONLY' ? '❌ 缺日' : '⚠ STALE';
    const line = `   ${pad(date, 12)}${padL(local.count, 10)}${padL(fresh.count, 12)}${padL(fmt(local.totalAmount), 16)}${padL(fmt(fresh.totalAmount), 16)}  ${icon}`;
    console.log(line);
  }
  console.log('');
}

// 全域筆數（不受 window 限制）
const localTotal = localRecords.length;
const freshTotal = freshRecords.length;
const totalDiff = freshTotal - localTotal;
const totalPct = localTotal > 0 ? ((totalDiff / localTotal) * 100).toFixed(1) : '∞';

console.log('📈 摘要：');
console.log(`   ✅ 一致日期：${okCount} 天`);
console.log(`   ⚠  落後日期：${staleCount} 天（本地筆數少於 Sheets）`);
console.log(`   ❌ 缺失日期：${missingCount} 天（本地完全沒有）`);
console.log('');
console.log(`   資料新鮮度：Sheets ${fmt(freshTotal)} 筆 vs 本地 ${fmt(localTotal)} 筆，差距 ${fmt(totalDiff)} 筆（${totalPct}%）`);
console.log('');

// 判斷是否應阻擋：
//   1. 有任何缺失/落後日期（在 window 範圍內）
//   2. 且總筆數差距超過 tolerance
const windowHasDiff = staleCount > 0 || missingCount > 0;
const overTolerance = parseFloat(totalPct) > TOLERANCE_PCT;
const shouldBlock = windowHasDiff && overTolerance;

if (shouldBlock) {
  console.log('→ 執行以下指令同步：');
  console.log('   npm run update-data && npm run upload-data');
} else if (windowHasDiff) {
  console.log(`→ 差距在容忍門檻（${TOLERANCE_PCT}%）以內，繼續執行。`);
} else {
  console.log('→ 本地資料與 Sheets 一致，無需同步。');
}

process.exit(shouldBlock ? 1 : 0);
