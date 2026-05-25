/**
 * FD Dashboard V7.0 - CSV to JSON Data Adapter
 *
 * 用途：將原始 CSV 資料（銷售、廣告）轉換為 Dashboard 所需的 JSON 格式
 *
 * 使用方式：
 *   node scripts/convertCsvToJson.js --sales <路徑> --marketing <路徑>
 *
 * 範例：
 *   node scripts/convertCsvToJson.js \
 *     --sales "data/2026T9銷量.csv" \
 *     --marketing "data/26年03月廣告編排.csv"
 *
 * 輸出：
 *   public/data/real-sales.json
 *   public/data/real-marketing.json
 */

import fs from 'fs';
import path from 'path';
import { createReadStream } from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import csv from 'csv-parser';

// ─── 路徑設定 ────────────────────────────────────────────────────────────────

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT, 'public', 'data');

// ─── 引入專案內的通路標準化工具 ──────────────────────────────────────────────

// 因為 src/utils/constants.js 使用 ES module export，直接以 Node 原生 import 讀入
const { CHANNEL_MAP, EXCLUDE_KEYWORDS } = await import(
  pathToFileURL(path.join(ROOT, 'src/utils/constants.js')).href
);

/**
 * 與 src/utils/dataProcessor.js 邏輯完全一致的通路標準化函式
 * （避免在 Node 腳本中引入整個 Vue 應用相依鏈）
 *
 * @param {string} rawName
 * @returns {string}
 */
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

// ─── 廣告檔名 → 標準月份 key ──────────────────────────────────────────────────

/**
 * 從廣告 CSV 的檔名中解析出標準月份字串。
 *
 * 支援格式：
 *   "26年03月廣告編排"  → "2026-03"
 *   "2026年3月廣告"     → "2026-03"
 *   "202603廣告"        → "2026-03"
 *
 * @param {string} filename  不含副檔名的檔名字串
 * @returns {string}  "YYYY-MM" 格式，解析失敗時回傳 "UNKNOWN"
 */
function parseMonthFromFilename(filename) {
  // 格式 1：YY年MM月 或 YYYY年MM月（如「26年03月」「2026年3月」）
  const chineseMatch = filename.match(/(\d{2,4})年(\d{1,2})月/);
  if (chineseMatch) {
    let year = parseInt(chineseMatch[1], 10);
    if (year < 100) year += 2000; // 26 → 2026
    const month = String(parseInt(chineseMatch[2], 10)).padStart(2, '0');
    return `${year}-${month}`;
  }

  // 格式 2：純數字 YYYYMM（如「202603」）
  const numericMatch = filename.match(/(\d{4})(\d{2})/);
  if (numericMatch) {
    return `${numericMatch[1]}-${numericMatch[2]}`;
  }

  console.warn(`[WARN] 無法從檔名「${filename}」解析月份，回傳 UNKNOWN`);
  return 'UNKNOWN';
}

// ─── 日期格式標準化 ────────────────────────────────────────────────────────────

/**
 * 將各種常見日期字串統一轉為 "YYYY-MM-DD"。
 * 支援：
 *   - "2026/03/15"
 *   - "2026-03-15"
 *   - "115/03/15"（民國年）
 *
 * @param {string} raw
 * @returns {string}
 */
function normalizeDate(raw) {
  if (!raw) return '';
  const s = raw.toString().trim();

  // 西元 YYYY/MM/DD 或 YYYY-MM-DD
  const adMatch = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (adMatch) {
    const [, y, m, d] = adMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // 民國 YYY/MM/DD（年份 < 200 視為民國）
  const rocMatch = s.match(/^(\d{2,3})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (rocMatch) {
    const year = parseInt(rocMatch[1], 10) + 1911;
    const m = rocMatch[2].padStart(2, '0');
    const d = rocMatch[3].padStart(2, '0');
    return `${year}-${m}-${d}`;
  }

  return s; // 原樣回傳
}

// ─── CSV 讀取工具 ──────────────────────────────────────────────────────────────

/**
 * 以串流方式讀取 CSV，回傳 Promise<Array<Object>>。
 * csv-parser 自動使用第一列為欄位名稱。
 *
 * @param {string} filePath
 * @returns {Promise<Array<Object>>}
 */
function readCsv(filePath) {
  return new Promise((resolve, reject) => {
    const rows = [];
    createReadStream(filePath, { encoding: 'utf8' })
      .pipe(
        csv({
          // 去除欄位名稱前後的 BOM 與空白（Excel 輸出常見問題）
          mapHeaders: ({ header }) => header.replace(/^\uFEFF/, '').trim(),
          mapValues: ({ value }) => (value ? value.trim() : value),
        })
      )
      .on('data', (row) => rows.push(row))
      .on('end', () => resolve(rows))
      .on('error', reject);
  });
}

// ─── 銷售資料處理 ──────────────────────────────────────────────────────────────

/**
 * 欄位對照（CSV → JSON）：
 *   單據日期          → date
 *   銷售通路名稱       → channel（經 normalizeChannelName 標準化）
 *   產品類別          → productCategory
 *   產品代碼          → productCode
 *   產品名稱          → productName
 *   交易數量          → quantity
 *   表身含稅金額       → amount
 *   送貨地址          → address
 *
 * 過濾規則：
 *   - 跳過含 EXCLUDE_KEYWORDS 的產品名稱
 *   - 跳過 amount 為 0 或 NaN 的列
 *
 * @param {string} filePath
 * @returns {Promise<Array<Object>>}
 */
async function processSalesCsv(filePath) {
  console.log(`[銷售] 讀取：${filePath}`);
  const raw = await readCsv(filePath);
  console.log(`[銷售] 原始列數：${raw.length}`);

  const result = [];
  let skipped = 0;

  for (const row of raw) {
    const productName = row['產品名稱'] || '';

    // 過濾贈品、報廢等不納入統計的列
    const shouldExclude = EXCLUDE_KEYWORDS.some((kw) => productName.includes(kw));
    if (shouldExclude) {
      skipped++;
      continue;
    }

    const amount = parseFloat((row['表身含稅金額'] || '0').replace(/,/g, ''));
    if (!amount || isNaN(amount)) {
      skipped++;
      continue;
    }

    result.push({
      date:            normalizeDate(row['單據日期']),
      channel:         normalizeChannelName(row['銷售通路名稱']),
      channelRaw:      row['銷售通路名稱'] || '',
      productCategory: row['產品類別'] || '',
      productCode:     row['產品代碼'] || '',
      productName,
      quantity:        parseInt(row['交易數量'] || '0', 10),
      amount,
      address:         row['送貨地址'] || '',
    });
  }

  console.log(`[銷售] 有效列數：${result.length}，跳過：${skipped}`);
  return result;
}

// ─── 廣告資料處理 ──────────────────────────────────────────────────────────────

/**
 * 欄位對照（CSV → JSON）：
 *   商品      → productName
 *   目的地    → targetChannel（normalizeChannelName 標準化）
 *   廣告目標  → objective
 *   廣告帳號  → adAccount
 *   開始      → startDate
 *   結束      → endDate
 *   天數      → days
 *   總預算    → totalBudget
 *
 * @param {string} filePath
 * @returns {Promise<Object>}  格式：{ month, data: [...] }
 */
async function processMarketingCsv(filePath) {
  console.log(`[廣告] 讀取：${filePath}`);
  const raw = await readCsv(filePath);
  console.log(`[廣告] 原始列數：${raw.length}`);

  // 從檔名中解析所屬月份
  const basename = path.basename(filePath, path.extname(filePath));
  const month = parseMonthFromFilename(basename);
  console.log(`[廣告] 解析月份：${month}`);

  const data = [];
  let skipped = 0;

  for (const row of raw) {
    const productName = row['商品'] || '';
    if (!productName) {
      skipped++;
      continue;
    }

    // 清除 NT$、逗號後再轉數字（如 "NT$14,000" → 14000）
    const parseCurrency = (raw) => {
      const cleaned = (raw || '0').replace(/NT\$|,|\s/g, '');
      const val = parseFloat(cleaned);
      return isNaN(val) ? 0 : val;
    };

    const totalBudget  = parseCurrency(row['總預算']);
    const actualSpend  = parseCurrency(row['實際花費']);

    data.push({
      productName,
      targetChannel:    normalizeChannelName(row['目的地']),
      targetChannelRaw: row['目的地'] || '',
      objective:        (row['廣告目標'] || '').toUpperCase(),
      adAccount:        row['廣告帳號'] || '',
      startDate:        normalizeDate(row['開始']),
      endDate:          normalizeDate(row['結束']),
      days:             parseInt(row['天數'] || '0', 10),
      totalBudget,
      actualSpend,
    });
  }

  console.log(`[廣告] 有效列數：${data.length}，跳過：${skipped}`);
  return { month, data };
}

// ─── CLI 引數解析 ──────────────────────────────────────────────────────────────

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--sales' && argv[i + 1]) {
      args.sales = argv[++i];
    } else if (argv[i] === '--marketing' && argv[i + 1]) {
      args.marketing = argv[++i];
    }
  }
  return args;
}

// ─── 主程式 ────────────────────────────────────────────────────────────────────

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (!args.sales && !args.marketing) {
    console.error(
      '請至少提供一個輸入檔案：\n' +
      '  --sales    <銷售 CSV 路徑>\n' +
      '  --marketing <廣告 CSV 路徑>'
    );
    process.exit(1);
  }

  // 確保輸出目錄存在
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  // ── 處理銷售資料 ────────────────────────────────────────────────────────────
  if (args.sales) {
    const salesPath = path.resolve(args.sales);
    if (!fs.existsSync(salesPath)) {
      console.error(`[ERROR] 找不到銷售 CSV：${salesPath}`);
      process.exit(1);
    }

    const salesData = await processSalesCsv(salesPath);
    const salesOutput = {
      lastUpdate: new Date().toISOString(),
      source: path.basename(salesPath),
      count: salesData.length,
      data: salesData,
    };

    const salesOutPath = path.join(OUTPUT_DIR, 'real-sales.json');
    fs.writeFileSync(salesOutPath, JSON.stringify(salesOutput, null, 2), 'utf8');
    console.log(`[銷售] 已輸出 → ${salesOutPath}`);
  }

  // ── 處理廣告資料 ────────────────────────────────────────────────────────────
  if (args.marketing) {
    const mktPath = path.resolve(args.marketing);
    if (!fs.existsSync(mktPath)) {
      console.error(`[ERROR] 找不到廣告 CSV：${mktPath}`);
      process.exit(1);
    }

    const { month, data } = await processMarketingCsv(mktPath);
    const mktOutput = {
      lastUpdate: new Date().toISOString(),
      source: path.basename(mktPath),
      month,
      count: data.length,
      data,
    };

    const mktOutPath = path.join(OUTPUT_DIR, 'real-marketing.json');
    fs.writeFileSync(mktOutPath, JSON.stringify(mktOutput, null, 2), 'utf8');
    console.log(`[廣告] 已輸出 → ${mktOutPath}`);
  }

  console.log('\n✓ 轉換完成');
}

main().catch((err) => {
  console.error('[FATAL]', err);
  process.exit(1);
});
