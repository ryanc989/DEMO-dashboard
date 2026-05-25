# FD Dashboard V7 — 專案狀態文件

**更新日期：2026-04-22**
**版本：V7.6（Cloud Functions + Firebase Auth 完整對接）**

---

## 一、整體架構

```
Google Sheets（原始資料來源）
        │
        │  googleapis（Service Account）
        ▼
  Cloud Functions (asia-east1)
  functions/index.js
        │
        ├─ batchFetchSheets()          一次呼叫多 range，節省 API quota
        ├─ cleanSalesRows()            carry-forward 日期 + Products List 補齊
        ├─ cleanMarketingRows()        月份 key 注入
        ├─ syncSalesIncremental()      Hash 比對 + DataLoss 防呆
        │
        │  GZip 壓縮後寫入
        ▼
  Firebase Storage（asia-east1）
  Bucket: your-demo-cache-bucket
        │
        ├─ cache/sales.json            TTL 5 分鐘
        ├─ cache/marketing.json        TTL 5 分鐘
        ├─ cache/estimates.json        TTL 5 分鐘
        ├─ cache/meta-raw.json         TTL 5 分鐘
        ├─ cache/hist-sales-YYYY.json  永久（歷史年份，skipTtl）
        └─ cache/hist-marketing-YYYY.json 永久
        │
        │  Cloud Function HTTP + Bearer Token
        ▼
  Pinia Store: useDataSourcesStore (src/stores/dataSources.js)
  In-memory memoFetch（同頁面去重，TTL 5 分鐘）
        │
        ▼
  Pinia Store: useDashboardStore (src/stores/dashboard.js)
  全域日期範圍 + 通路篩選
        │
        ▼
  各 View 組件（SalesView / MarketView / ProductView / MarketingView / AdEfficiencyView）
```

**技術棧：**
- **前端**：Vue 3 + Vite + Naive UI + ECharts
- **狀態管理**：Pinia（`dashboard` / `dataSources` / `auth` 三個 Store）
- **後端**：Firebase Cloud Functions v2（Node.js / CommonJS）
- **資料來源**：Google Sheets API v4
- **快取層**：Firebase Storage + Cloud Function in-process lock（`pendingFetch`）
- **驗證**：Firebase Authentication（Google OAuth）+ ID Token 驗證
- **部署**：Firebase Hosting（前端）+ Cloud Functions（asia-east1）

---

## 二、模組完成狀態

| 模組 | 狀態 | 備註 |
|------|------|------|
| SalesView | ✅ 完成 | 含 YoY/MoM/通路/日期篩選，資料來自 Cloud Function |
| MarketView | ✅ 完成 | 通路業績分析，含成長率計算 |
| ProductView | ✅ 完成 | 多品比較 + KPI + 圖表聯動 |
| MarketingView | ✅ 完成 | 廣告分析 + 排程健檢 |
| AdEfficiencyView | ✅ 完成 | 廣告效率（品牌廣告排除 + 前綴模糊比對）|
| Firebase Auth | ✅ 完成 | Google OAuth + 網域白名單 + 21:00 自動登出 |
| Cloud Functions | ✅ 完成 | 6 個端點，含增量同步 + Storage 快取 |

---

## 三、Cloud Functions 端點

所有端點部署於 `asia-east1`，`invoker: 'public'`，記憶體 `512MiB`。

### 3.1 資料讀取端點（需 Bearer Token）

| 端點 | 路徑 | 說明 |
|------|------|------|
| `getSales` | `/getSales` | 返回完整銷售資料（含所有年份）|
| `getMarketing` | `/getMarketing` | 返回所有廣告月份資料 |
| `getEstimates` | `/getEstimates` | 返回目標銷量（`cleaned_monthly_estimates` 分頁）|
| `getMetaRaw` | `/getMetaRaw` | 直接呼叫 Meta Graph API v19.0，返回近 30 天帳號總覽 / 廣告活動明細 / 素材表現 / 受眾年齡性別 / 平台版位；使用 `META_ACCESS_TOKEN` secret；Storage 快取 5 分鐘（不同於其他端點從 Google Sheets 取資料）。**時間窗口**：`since = today−30d`、`until = yesterday`，在 Cloud Function 執行當下動態計算，不與前端日期選擇器連動。帳號總覽使用 `date_preset: 'last_30d'`，其餘四個資料集使用明確 `time_range: { since, until }`。|

所有讀取端點共用流程：
1. 驗證 Firebase ID Token（`requireFirCorpUser`）
2. 檢查 Storage 快取（TTL 5 分鐘）
3. 快取失效 → 觸發 `fetchFromSheets()` 並持有 `pendingFetch` lock
4. 以 GZip 壓縮返回（`sendJsonGzipped`）

支援 `?forceRefresh=1` 查詢參數跳過快取。

### 3.2 同步端點（需 `x-sync-secret` Header）

| 端點 | 路徑 | 說明 |
|------|------|------|
| `syncSheets` | `/syncSheets` | 清除所有 Storage 快取，供 GAS 呼叫 |
| `syncSales` | `/syncSales` | 增量同步當月銷售（見 3.3）|

`SYNC_SECRET` 從 Cloud Functions 環境變數讀取，不接受 query 參數（防 URL log 洩漏）。

### 3.3 增量同步邏輯（`syncSalesIncremental`）

GAS 或 Cloud Scheduler 定期呼叫 `syncSales`，流程如下：

```
1. 抓取當年度銷量分頁（格式：20xxT9銷量）
2. 計算 SHA-256 Hash
3. Hash 不變 → 204 No Content（休假日偵測）
4. 讀取 Products List，建立 productMap
5. cleanSalesRows()（含 carry-forward 日期補齊）
6. 通路校驗：遇未知通路拋出 UnknownChannelException → HTTP 422
7. 筆數校驗：本月新資料 < 舊資料 → DataLossError → HTTP 422
8. 跨年凍結：偵測到舊年度資料 → 歸檔至 archive-YYYY.json
9. 合併（其他月份保留 + 本月替換）→ 寫回 cache/sales.json
```

---

## 四、Sheets 分頁命名規則

Cloud Function 使用正則比對分頁名稱：

| 分頁類型 | 格式 | 範例 | 對應函式 |
|----------|------|------|----------|
| 年度銷量 | `20xxT9銷量` 或 `20xxＴ9銷量` | `2026T9銷量` | `getSalesSheetYear()` |
| 廣告排程 | `xx年YY月廣告編排` | `26年03月廣告編排` | `getAdSheetYear()` |
| 目標銷量 | `/cleaned_monthly_estimates/i` | `cleaned_monthly_estimates` | 直接 filter |
| 產品主檔 | `Products List` | — | 精確比對 |

> **重要**：分頁命名必須嚴格遵守上述格式，任何空格或全形字差異都會導致比對失敗（`getSalesSheetYear` 在 trim 後比對，但 `getAdSheetYear` 允許行尾空格）。

---

## 五、資料處理架構

### 5.1 銷售資料處理（`cleanSalesRows`）

```
Google Sheets 原始 rows
        │
        ├─ carry-forward 日期補齊（合併儲存格問題）
        ├─ normalizeDate()：民國年 / AD 年 / YYYY-MM-DD
        ├─ EXCLUDE_KEYWORDS 過濾
        ├─ parseCurrency()：去除 NT$、逗號
        ├─ productMap lookup（Products List 分頁）
        │   ├─ 命中 → 使用主檔的 productName / productCategory
        │   └─ 未命中 → 使用原始欄位值
        ├─ extractCity()：地址萃取縣市（前 2–6 字含「市/縣」）
        └─ normalizeChannelName()：CHANNEL_MAP 標準化
```

**重要實作細節：`carry-forward 日期`**

Google Sheets 的合併儲存格在 API 回傳時，同一合併範圍只有第一列有值，後續為空字串。`cleanSalesRows` 用 `lastDate` 變數記錄最後一個非空日期，遇空日期時沿用前一筆。這是前版 CSV 腳本不需要處理、但 Sheets API 版本必須處理的問題。

### 5.2 廣告資料處理（`cleanMarketingRows`）

直接從 Sheets rows 轉換，每筆注入 `month` 和 `source_month` 欄位（格式 `YYYY-MM`）。月份從分頁名稱（如 `26年03月廣告編排`）以正則解析：

```js
const m = name.match(/(\d+)年(\d+)月/);
let year = parseInt(m[1], 10);
if (year < 100) year += 2000;  // 兩位數年份補 2000
```

### 5.3 目標銷量（estimates）

從 `cleaned_monthly_estimates` 分頁讀取，格式為：每行一個產品，每個月份一欄（如 `1月`、`2月`）。解析流程：

1. 找出所有月份欄標題（Regex `/^(0?[1-9]|1[0-2])[月\ue6]/`）
2. 以 `productMap` 比對 `Product Name` 欄，萃取 `productCode`
3. 萃取失敗時嘗試正則從名稱開頭取出代碼
4. 輸出：`{ productCode, productName, month, targetQuantity }`

> **已知限制**：年份寫死為 `new Date().getFullYear()`，跨年時舊月份會被錯誤歸入新年度。

### 5.4 歷史快取最佳化

```
fetchFromSheets() 呼叫時：

  歷史年份（< thisYear）
  ├─ hist-sales-YYYY.json 存在 → skipTtl 讀取，不打 Sheets API
  └─ 不存在 → 抓取後寫入（永久有效，直到 syncSheets 清除）

  當年度 → 每次都從 Sheets 抓取（受 TTL 5 分鐘 Storage 快取保護）
```

---

## 六、通路標準化

`src/utils/constants.js` 與 `functions/index.js` 均維護相同的 `CHANNEL_MAP`（兩份必須保持同步）：

| 標準名稱 | 對應原始值（部分）|
|----------|-----------------|
| MOMO | MOMO, Momo購物網, Ec-Momo, momo購物, mo寄倉 |
| PCHOME | PChome 24h, Ec-Pchome, P購, PC24, PC寄倉 |
| SHOPEE | 蝦皮, Shopee, 蝦皮購物 |
| BH | BH官網, 官網, BH-Online, I-BH |
| 好好運動 | 好好運動, HOW, 好好 |
| FRIDAY | Friday, 遠東 |
| YAHOO | Y購, Yahoo |
| 東森 | 東森 |
| OTHER | 其他（fallback）|

> **注意**：文件舊版記載 `OFFICIAL_BH` 和 `OFFICIAL_HOW`，程式碼實際為 `BH` 和 `好好運動`。

過濾關鍵詞（`EXCLUDE_KEYWORDS`）：贈品、報廢、轉借出單、轉廣告費、維修派工單-消費者

---

## 七、前端 Store 設計

### 7.1 `useDashboardStore`（`src/stores/dashboard.js`）

管理 UI 全域狀態：

```js
state: {
  selectedDateRange: [timestamp_start, timestamp_end],  // n-date-picker 格式
  selectedChannel: 'ALL',
}

getters: {
  activePeriods()   // → { p1, p2, p3 } 含 start/end 日期字串
  p1DateRange()     // → { startDate, endDate, start, end }
}
```

- 日期預設值：2026-03-01 ~ 2026-03-31
- `tsToDateStr()` 使用 UTC 方法，避免時區偏移
- `isValidRange()` 防止 n-date-picker 半選狀態觸發計算

### 7.2 `useDataSourcesStore`（`src/stores/dataSources.js`）

負責所有 API 呼叫，各 View 直接使用此 Store：

```js
// In-memory memoFetch（TTL 5 分鐘，F5 後清空）
fetchRealSales()      // → getSales Cloud Function
fetchRealMarketing()  // → getMarketing Cloud Function
fetchEstimates()      // → getEstimates Cloud Function
fetchRealMetaRaw()    // → getMetaRaw Cloud Function

refreshAll()          // 清除 in-memory cache + 遞增 refreshKey
```

`refreshKey` 是響應式 ref，各 View watch 此值觸發重新載入（配合 Header 的重新整理按鈕）。

### 7.3 `useAuthStore`（`src/stores/auth.js`）

```js
// 允許登入的 email 網域
ALLOWED_DOMAINS: [
  'fir-corp.com',
  'fitnessdigital.com.tw',
  'bhasia.com.tw',
  'buroevolution.com',
  'pafers.com',
]
```

- 使用 Google OAuth Popup 登入
- 登入後每天 21:00 自動登出（`setTimeout` 計算距離 21:00 的毫秒數）
- Cloud Function 側僅驗證 `fir-corp.com` 網域（見下方已知問題）

---

## 八、廣告效率計算（AdEfficiency）

`src/utils/dataProcessor.js` 的 `computeAdEfficiency()` 是最複雜的計算模組：

### 演算法流程

```
Step 1：品牌廣告排除
  productName 欄以 BRAND_AD_KEYWORDS 比對（如 AD-品牌字、AD-BH）
  品牌廣告不計入產品均分

Step 2：廣告費均分至產品代碼
  productName 欄以逗號分隔多個 token
  每個 token 透過 extractProductCode() 萃取代碼
  廣告費 / token 數 → 均分至各代碼

Step 3：前綴模糊比對
  廣告代碼 FIT3102T → 銷售代碼 FIT3102TBK / FIT3102TWH
  規則：adCode 是 salesCode 前綴 && adCode.length >= 4
  均分至所有前綴匹配的銷售代碼

Step 4：與銷售資料 Join（目標月份）
  Union(有業績 OR 有廣告費) 為計算對象

Step 5：計算各項指標
  adRatio = adSpend / salesRevenue（無業績時 = 100%）
  roas = salesRevenue / adSpend（無廣告費時 = null）
  adLabel: danger(≥15%), warning(≥5%), good(<5%)
  roasStatus: good(≥5), warning(≥3), critical(<3), neutral(null)
```

> **注意**：這與 `calculations.js` 中的 `calculateROASList()` 是兩個不同的函式，前者是新版（AdEfficiencyView 用），後者是舊版（MarketingView 用）。兩者邏輯不一致，未來可考慮統一。

---

## 九、資料校驗防呆機制

| 機制 | 觸發條件 | 行為 | 位置 |
|------|---------|------|------|
| DataLossError | 本月新資料筆數 < 舊資料 | HTTP 422，拒絕寫入 | `syncSalesIncremental` |
| UnknownChannelException | 解析出不在 CHANNEL_MAP 的通路 | HTTP 422，拒絕寫入 | `syncSalesIncremental` |
| Hash 去重 | 本月資料 SHA-256 與快取相同 | HTTP 204，跳過寫入 | `syncSalesIncremental` |
| 最低筆數校驗 | 銷售資料 < 500 筆 | 拋出 Error，拒絕快取 | `fetchFromSheets` |
| 樣本金額校驗 | 前 20 筆中 > 10 筆 amount=0 | 拋出 Error，拒絕快取 | `fetchFromSheets` |
| In-memory lock | 多個 component 同時 fetch | 共享同一個 Promise | `useDataSourcesStore.memoFetch` |
| pendingFetch lock | Cloud Function 多請求並發 | 等待第一個抓完再讀 Storage | `getData()` in functions/index.js |

---

## 十、Auth 驗證差異（已知問題）

前端 `useAuthStore` 允許 5 個網域登入，但 Cloud Function `requireFirCorpUser` **只允許 `fir-corp.com` 網域**。這意味著 `fitnessdigital.com.tw` / `bhasia.com.tw` 等帳號可以通過前端登入，但呼叫 API 時會收到 HTTP 403。

**影響**：除非所有使用者都使用 `fir-corp.com` 帳號，否則必須同步更新 Cloud Function 的網域白名單。

---

## 十一、關鍵檔案索引

```
fd-dashboard-v7/
├── functions/
│   └── index.js                  # 所有 Cloud Functions（後端唯一入口）
├── src/
│   ├── firebase/
│   │   └── config.js             # Firebase app 初始化
│   ├── stores/
│   │   ├── dashboard.js          # 全域日期/通路 Pinia Store
│   │   ├── dataSources.js        # API 呼叫 + In-memory 快取
│   │   ├── auth.js               # Firebase Auth + 網域白名單
│   │   └── navigation.js         # 頁面導航狀態
│   ├── utils/
│   │   ├── constants.js          # CHANNEL_MAP, EXCLUDE_KEYWORDS, 閾值
│   │   ├── dataProcessor.js      # normalizeChannelName, extractProductCode,
│   │   │                         # computeAdEfficiency（廣告效率核心）
│   │   ├── calculations.js       # calculateROAS, calculateMoM, calculateTop10,
│   │   │                         # calculateROASList（MarketingView 舊版 ROAS）
│   │   ├── periodCalculations.js # computePeriods, computeChannelGrowthRates,
│   │   │                         # computeGrowthByDateButton
│   │   └── dataLoader.js         # formatSheetTabName（僅剩此一工具函式）
│   └── components/views/
│       ├── SalesView.vue
│       ├── MarketView.vue
│       ├── ProductView.vue
│       ├── MarketingView.vue
│       └── AdEfficiencyView.vue
├── docs/
│   ├── project_status_20260413.md  # 舊版文件（V7.4，CSV 架構）
│   └── project_status_20260422.md  # 本文件（V7.6，Cloud Functions 架構）
└── .firebaserc / firebase.json     # Firebase 部署設定
```

---

## 十二、重大架構決策紀錄

### D-01：從本地 CSV 腳本改為 Google Sheets → Cloud Functions

**變更前**：`scripts/convertCsvToJson.js` 手動轉換 CSV → `public/data/real-*.json` → Vite 靜態部署

**變更後**：Google Sheets 作為唯一資料來源，Cloud Functions 讀取並快取至 Storage

**原因**：
- CSV 需手動下載並執行腳本，無法即時反映最新資料
- Google Sheets 是業務人員實際維護資料的地方，去掉中間轉換環節
- Storage 快取解決 Sheets API per-minute quota 限制

### D-02：batchGet 取代逐一呼叫

**問題**：多個分頁（銷量、廣告、Products List）逐一呼叫 Sheets API 觸發每分鐘 quota 限制，在高頻刷新時報錯 429。

**解法**：`batchFetchSheets()` 一次 `batchGet` 請求抓取所有需要的分頁。

**注意**：`batchGet` 回傳的 `range` 欄位格式為 `'SheetName'!A1:Z9999`（含引號時 Sheet 名有特殊字元），以 Regex `/^'?(.+?)'?!/` 反解 sheet 名。

### D-03：歷史分頁快取（hist-*）

**問題**：每次全量同步都要抓過去年度的大量資料，浪費 quota 和時間。

**解法**：歷史年份（< thisYear）資料一旦寫入 `hist-sales-YYYY.json` / `hist-marketing-YYYY.json`，之後呼叫 `skipTtl: true` 直接讀 Storage，不再打 Sheets API。

**觸發清除**：呼叫 `syncSheets` 端點時，所有快取（含 hist-*）一律刪除。

### D-04：增量同步（syncSalesIncremental）取代全量同步

**問題**：業務每天會在 Sheets 陸續填入當月訂單，需要即時推送但不能覆蓋歷史。

**解法**：`syncSales` 端點只替換「本月」資料，保留其他月份，並用 SHA-256 Hash 防止無異動時重複寫入。

### D-05：carry-forward 日期補齊

**問題**：Google Sheets 的合併儲存格在 API 回傳時，只有第一列有日期，其餘為空字串，導致大量訂單日期遺失。

**解法**：`cleanSalesRows` 以 `lastDate` 變數記錄上一個非空日期，空日期時沿用。這個問題在 CSV 版本不存在（Excel 匯出時合併儲存格會自動填充）。

### D-06：Auth 前後端分開實作

前端允許多網域（業務彈性），後端只允許 `fir-corp.com`（安全邊界）。這是刻意設計，但目前造成不一致（見第十節）。

---

## 十三、已知問題與限制

| 問題 | 說明 | 影響 | 建議 |
|------|------|------|------|
| Auth 網域不一致 | 前端允許 5 個網域，後端只允許 fir-corp.com | 非 fir-corp.com 使用者登入後無法使用 API | 同步更新 Cloud Function 白名單，或改為 Firestore 管理授權清單 |
| estimates 年份寫死 | `new Date().getFullYear()` 導致跨年時舊月份標錯年度 | 2025 年目標數值在 2026 年讀取時會被標記為 2026-xx | 從分頁名稱或 row 欄位明確帶入年份 |
| CHANNEL_MAP 兩份 | `functions/index.js` 和 `src/utils/constants.js` 各維護一份 | 任何一邊更新忘了同步另一邊，前後端標準化結果不一致 | 抽出共用設定檔，或在 CI 加入比對檢查 |
| calculateROASList vs computeAdEfficiency | 兩個 ROAS 計算函式邏輯不同 | MarketingView 和 AdEfficiencyView 顯示不一致 | 評估是否統一，或明確記錄各自適用場景 |
| syncSheets 刪除 hist-* | 呼叫 syncSheets 時歷史快取也會被刪除 | 下次請求需重新抓取所有歷史分頁 | 可改為只刪 sales/marketing/estimates，保留 hist-* |
| SYNC_SECRET 在 `getData` 之後宣告 | `syncSheets` 函式在 `SYNC_SECRET` 宣告前就引用（hoist 至 const 無效）| 目前運作正常是因為 `exports.syncSheets` 在 runtime 呼叫時才執行，但位置容易誤導 | 將 `SYNC_SECRET` 移至檔案頂部常數區 |
