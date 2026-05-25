# Architecture

## 整體資料流

```
Google Sheets（原始資料唯一來源）
    │
    │  googleapis v4 batchGet API（Service Account ADC）
    ▼
Cloud Functions (asia-east1)  ←  functions/index.js
    │
    ├─ fetchFromSheets()          全量同步：batchGet 一次抓所有分頁
    │   ├─ cleanSalesRows()       carry-forward 日期 + Products List 補名稱與類別
    │   ├─ cleanMarketingRows()   注入 month / source_month
    │   └─ 歷史快取最佳化          hist-sales-YYYY.json 永久有效，跳過 Sheets API
    │
    ├─ syncSalesIncremental()     增量同步：只替換本月資料
    │   ├─ SHA-256 Hash 比對      無異動 → 204 No Content（休假日防護）
    │   ├─ DataLossError          本月筆數減少 → HTTP 422，拒絕寫入
    │   ├─ UnknownChannelException 出現未知通路 → HTTP 422，拒絕寫入
    │   └─ 跨年歸檔               偵測到前一年度資料 → archive-YYYY.json
    │
    │  gzip 壓縮後寫入
    ▼
Firebase Storage（asia-east1）
Bucket: your-demo-cache-bucket
    │
    ├─ cache/sales.json           TTL 5 分鐘
    ├─ cache/marketing.json       TTL 5 分鐘
    ├─ cache/estimates.json       TTL 5 分鐘
    ├─ cache/meta-raw.json        TTL 5 分鐘
    ├─ cache/hist-sales-YYYY.json 永久（歷史年份，skipTtl）
    └─ cache/hist-marketing-YYYY.json  永久
    │
    │  HTTP + Firebase ID Token（Bearer）
    ▼
Pinia Store: useDataSourcesStore (src/stores/dataSources.js)
    │  memoFetch — in-memory TTL 5 分鐘，同頁面去重
    │  refreshAll() → 清除快取 + 遞增 refreshKey
    ▼
Pinia Store: useDashboardStore (src/stores/dashboard.js)
    │  全域日期範圍（selectedDateRange）+ 通路篩選（selectedChannel）
    │  getters: activePeriods() / p1DateRange()
    ▼
View 母組件（src/components/views/）
    │  注入 use[View]Logic.js Composable（封裝業務邏輯 + computed 狀態 + ECharts options）
    │  Props → 子組件；子組件 Emits → 母組件
    ▼
子組件群（src/components/views/[ViewName]/components/）
    一個 UI 視覺區域 = 一個組件，純渲染責任，不直接存取 Store
```

---

## 目錄結構

```
fd-dashboard-v7/
├── functions/               # Firebase Cloud Functions (CJS, Node.js 22)
│   └── index.js             #   getSales / getMarketing / getEstimates /
│                            #   getMetaRaw / syncSheets / syncSales
├── src/
│   ├── firebase/
│   │   └── config.js        # Firebase SDK 初始化（讀取 VITE_* env）
│   ├── router/
│   │   └── index.js         # /login + / 兩條路由，Auth Guard
│   ├── stores/
│   │   ├── auth.js          # Google Popup 登入 / 登出 / 網域白名單 / 21:00 自動登出
│   │   ├── dataSources.js   # Cloud Function 呼叫 + in-memory memoFetch
│   │   ├── dashboard.js     # 全域篩選狀態（日期範圍 + 通路）
│   │   └── navigation.js    # 頁面導航狀態
│   ├── utils/
│   │   ├── constants.js     # CHANNEL_MAP / CHANNEL_GROUP_CONFIG / ROAS_THRESHOLDS / EXCLUDE_KEYWORDS
│   │   ├── calculations.js  # calculateMoM / calculateROAS / calculateTop10 / calculateROASList
│   │   ├── dataProcessor.js # normalizeChannelName / extractProductCode / computeAdEfficiency
│   │   ├── dataLoader.js    # formatSheetTabName（月份 → 分頁名，工具函式）
│   │   └── periodCalculations.js  # computePeriods / computeChannelGrowthRates / computeGrowthByDateButton
│   ├── components/
│   │   ├── common/          # KPICard / Header / Sidebar / LoadingSpinner / ErrorMessage
│   │   ├── charts/          # BarChart / LineChart / PieChart（ECharts 封裝）
│   │   └── views/
│   │       ├── SalesView.vue                          # 母組件（協調資料流）
│   │       ├── SalesView/
│   │       │   └── components/
│   │       │       ├── SalesKpiGroup.vue              # KPI 卡片群
│   │       │       ├── SalesTrendChart.vue            # 銷售趨勢折線圖
│   │       │       ├── TopProductTable.vue            # Top10 產品表格
│   │       │       └── O2OMonitorPanel.vue            # O2O 通路監控面板
│   │       ├── MarketingView/
│   │       │   ├── index.vue                          # 母組件
│   │       │   ├── useMarketingLogic.js               # Composable：業務邏輯 + ECharts options
│   │       │   └── components/
│   │       │       ├── MarketingKpiGroup.vue          # 廣告 KPI 卡片群
│   │       │       ├── MarketingTrendChart.vue        # 廣告趨勢折線圖
│   │       │       ├── AdScheduleHealth.vue           # 廣告排程健檢
│   │       │       └── AdDetailTable.vue              # 多層級廣告明細表格
│   │       ├── MarketView.vue                         # 母組件
│   │       ├── MarketView/
│   │       │   ├── useMarketLogic.js                  # Composable
│   │       │   └── components/
│   │       │       ├── MarketRankingCard.vue          # 縣市銷售排行卡片
│   │       │       ├── ChannelPenetrationChart.vue    # 通路滲透率圖（ApexCharts）
│   │       │       ├── CityDetailCard.vue             # 縣市深入分析卡（KPI + Top5 產品）
│   │       │       ├── CityProductRankGrid.vue        # 縣市產品基因矩陣（4 欄網格外框）
│   │       │       ├── CityTreemap.vue                # 單縣市 Top5 橫向長條圖（ApexCharts）
│   │       │       ├── MarketPenetrationSection.vue   # 產品滲透分析容器（選擇器 + 圖表）
│   │       │       └── MarketPenetrationChart.vue     # 縣市滲透率橫向長條圖（ApexCharts）
│   │       ├── ProductView.vue                        # 母組件
│   │       ├── ProductView/
│   │       │   ├── useProductLogic.js                 # Composable
│   │       │   └── components/
│   │       │       ├── ProductSelector.vue            # 產品選擇器（最多 4 品）
│   │       │       ├── ProductFilterBar.vue           # 日期 + 通路篩選列
│   │       │       ├── ComparisonOverview.vue         # 多產品並排比較概覽
│   │       │       └── ProductAnalysisCard.vue        # 單產品深度分析卡片
│   │       ├── AdEfficiencyView.vue                   # 單檔元件
│   │       └── MetaRawView.vue                        # 單檔元件
│   ├── views/
│   │   ├── LoginView.vue    # Google 登入頁面
│   │   └── DashboardView.vue# Shell：Sidebar + Header + <router-view>
│   ├── App.vue
│   └── main.js
├── firebase.json            # Hosting + Functions + Storage rules 設定
├── storage.rules            # Storage 讀寫規則
└── vite.config.js
```

---

## Cloud Functions 模組職責

**Runtime：Node.js 22**（2026-04-20 從 Node.js 20 升級）

### 資料讀取端點（需 Firebase ID Token）

| Function | invoker | 說明 |
|----------|---------|------|
| `getSales` | `public` | 返回完整銷售資料（含所有年份），優先讀 Storage 快取；過期則觸發 `fetchFromSheets()` |
| `getMarketing` | `public` | 返回所有廣告月份資料，同上邏輯 |
| `getEstimates` | `public` | 返回目標銷量（`cleaned_monthly_estimates` 分頁）|
| `getMetaRaw` | `public` | 返回 Meta 廣告帳戶 30 天 campaign 數據（`act_686459457188429`）|

所有讀取端點共用流程：
1. `requireFirCorpUser()` — 驗證 Firebase ID Token，過濾 `@fir-corp.com` + `email_verified`
2. 檢查 Storage 快取（TTL 5 分鐘）；支援 `?forceRefresh=1` 跳過
3. 快取失效 → 持有 `pendingFetch` lock，觸發 `fetchFromSheets()`
4. `sendJsonGzipped()` — 按 `Accept-Encoding` 決定是否 gzip 壓縮回應

### 同步端點（需 `x-sync-secret` Header）

| Function | invoker | 說明 |
|----------|---------|------|
| `syncSheets` | `public` | 清除所有 Storage 快取（含 hist-*），供 GAS 呼叫；含 `?debugSheet=` 診斷參數 |
| `syncSales` | `public` | 增量同步當月銷售，Hash 比對 + DataLoss 防呆 + 跨年歸檔 |

`SYNC_SECRET` 從環境變數讀取，secret 僅接受 `x-sync-secret` **Header** 傳入，不接受 URL query 參數（防 Cloud Run access log 洩漏）。

---

## 資料處理核心邏輯

### Sheets 分頁命名規則

Cloud Function 使用正則比對分頁名稱：

| 分頁類型 | 格式 | 對應函式 |
|----------|------|---------|
| 年度銷量 | `20xxT9銷量` 或 `20xxＴ9銷量`（允許全形 T）| `getSalesSheetYear()` |
| 廣告排程 | `xx年YY月廣告編排`（允許行尾空格）| `getAdSheetYear()` |
| 目標銷量 | `/cleaned_monthly_estimates/i` | 直接 filter |
| 產品主檔 | `Products List` | 精確比對 |

### carry-forward 日期補齊

Google Sheets 合併儲存格在 API 回傳時，同一合併範圍只有第一列有日期，其餘為空字串。`cleanSalesRows()` 以 `lastDate` 變數記錄最後一個非空日期，空日期時沿用前一筆，確保每筆訂單都有正確日期。

### batchGet 優化

`batchFetchSheets()` 一次 `batchGet` 請求抓取所有需要的分頁，大幅節省 Sheets API per-minute quota。

回傳的 `range` 欄位格式為 `'SheetName'!A1:Z9999`，以 Regex `/^'?(.+?)'?!/` 反解 sheet 名，處理含特殊字元的分頁名稱（引號包裹）。

### 歷史快取最佳化

```
對每個歷史年份分頁（year < thisYear）：
  cache/hist-sales-YYYY.json 存在？
    ├─ 是 → skipTtl 直接讀取，完全跳過 Sheets API
    └─ 否 → 從 Sheets 抓取後寫入（永久有效，直到 syncSheets 清除）
```

歷史資料視為靜態（過去年度不再異動），因此永久快取是安全的。

### 增量同步防呆機制

`syncSalesIncremental()` 的完整校驗鏈（任一環節失敗即終止，不寫入）：

| 校驗 | 觸發條件 | 行為 |
|------|---------|------|
| Hash 去重 | SHA-256 與現有快取相同 | HTTP 204，無操作 |
| UnknownChannelException | 解析出不在 CHANNEL_MAP 的通路名稱 | HTTP 422，拒絕寫入 |
| DataLossError | 本月新資料筆數 < 舊資料筆數 | HTTP 422，拒絕寫入 |
| 最低筆數校驗（fetchFromSheets） | 全量銷售 < 500 筆 | 拋出 Error，拒絕快取 |
| 樣本金額校驗（fetchFromSheets） | 前 20 筆中 > 10 筆 `amount = 0` | 拋出 Error，拒絕快取 |

### 地址標準化與區域解析（twAddressParser.js）

**資料流**：

```
Google Sheets（原始地址字串）
    │  cleanSalesRows()
    ▼
twAddressParser.parseAddress(rawAddress)
    ├─ normalize()         臺→台、去引號去前後空白
    ├─ Priority A          郵遞區號 → zipMap 查字典（一對多時 includes 二次比對）
    ├─ Priority B          cityList includes 掃描（由長至短，防短前綴誤命中）
    └─ Priority C          正則 fallback（/[市縣]/ + /[市區鄉鎮]/）
    │
    ▼ { standardCity, standardDistrict }
    │  注入至每筆銷售資料列
    ▼
Firebase Storage 快取（含 standardCity / standardDistrict 欄位）
    ▼
前端 composable（直接消費，不需即時解析）
```

**地理資訊單一真值來源**：`functions/taiwan_districts.json`（由 `taiwan_districts.xml`——2026 年中華郵政官方 XML——轉換生成），為全系統唯一的行政區資料參考。如需更新行政區（如新設區或改名），修改 XML 並重新生成 JSON，解析邏輯無需變動。

**異體字標準化**：`normalize()` 統一將「臺」轉為「台」，消除「台北 / 臺北」分裂問題。所有縣市名比對與 Map 聚合均基於標準化後的字串。

---

## 前端 Store 設計

### useDashboardStore（`src/stores/dashboard.js`）

管理 UI 全域篩選狀態：

```js
state: {
  selectedDateRange: [timestamp_start, timestamp_end],  // n-date-picker 格式（毫秒時間戳）
  selectedChannel: 'ALL',
}

getters: {
  activePeriods()   // → { p1, p2, p3 } 含 start/end 日期字串（UTC 安全）
  p1DateRange()     // → { startDate, endDate, start, end }
}
```

- `tsToDateStr()` 使用 UTC 方法，避免時區偏移問題
- `isValidRange()` 防止 n-date-picker 半選狀態觸發計算
- 預設日期：2026-03-01 ~ 2026-03-31

### useDataSourcesStore（`src/stores/dataSources.js`）

負責所有 Cloud Function API 呼叫：

```js
fetchRealSales()      // → GET /getSales（+ Bearer token）
fetchRealMarketing()  // → GET /getMarketing
fetchEstimates()      // → GET /getEstimates
fetchRealMetaRaw()    // → GET /getMetaRaw

refreshAll()          // 清除 in-memory cache + 遞增 refreshKey
```

`memoFetch` 去重機制：同一 key 在 TTL（5 分鐘）內只發一次請求，避免多個 component 同時打同一 API。`refreshKey` 是響應式 `ref`，各 View `watch` 此值觸發重新載入（配合 Header 重新整理按鈕）。

### useAuthStore（`src/stores/auth.js`）

```js
ALLOWED_DOMAINS: [
  'fir-corp.com',         // 後端唯一接受的網域
  'fitnessdigital.com.tw',
  'bhasia.com.tw',
  'buroevolution.com',
  'pafers.com',
]
```

- Google OAuth Popup 登入（相容 VSCode Extension / Electron）
- 每天 21:00 自動登出（`setTimeout` 計算距離 21:00 的毫秒數）
- **注意**：前端允許 5 個網域，但 Cloud Function `requireFirCorpUser()` 只接受 `@fir-corp.com`。其他網域帳號可登入前端，但 API 呼叫會收到 HTTP 403。

---

## View 組件架構（重構後）

各主要 View 採用三層架構，遵循「一視覺區域 = 一組件」原則：

```
View 母組件（.vue）
    │  引用 use[View]Logic.js Composable
    ├─ Composable   ← 業務邏輯、資料聚合、computed refs、ECharts options
    └─ components/  ← 子組件群（純 UI 渲染，接受 Props，以 Emits 回傳事件）
```

母組件唯一職責是協調 Composable ↔ 子組件之間的資料傳遞；所有計算與狀態均在 Composable 中完成。

### SalesView（`SalesView.vue` + `SalesView/components/`）

> 業務邏輯封裝於 `src/composables/useSalesLogic.js`（含 `CHANNEL_NORMALIZE_MAP`、`CATEGORY_CONFIG`、期間計算）。

| 子組件 | 職責 |
|--------|------|
| `SalesKpiGroup.vue` | 頂部 KPI 卡片群（總銷售額、MoM、YoY 等）|
| `SalesTrendChart.vue` | 銷售趨勢折線圖（ECharts，多通路對比）|
| `TopProductTable.vue` | Top10 產品銷售排行表格 |
| `O2OMonitorPanel.vue` | O2O 通路監控面板（電商 + 實體店卡片）|

### MarketingView（`MarketingView/index.vue` + `MarketingView/components/`）

Composable：`useMarketingLogic.js`

| 子組件 | 職責 |
|--------|------|
| `MarketingKpiGroup.vue` | 廣告 KPI 卡片群（總投放額、ROAS、曝光量等）|
| `MarketingTrendChart.vue` | 廣告花費趨勢折線圖 |
| `AdScheduleHealth.vue` | 廣告排程健檢（異常偵測）|
| `AdDetailTable.vue` | 多層級廣告明細展開表格 |

### MarketView（`MarketView.vue` + `MarketView/components/`）

Composable：`useMarketLogic.js`

| 子組件 | 職責 |
|--------|------|
| `MarketRankingCard.vue` | 縣市銷售排行卡片（ECharts，尚未遷移）|
| `ChannelPenetrationChart.vue` | 通路滲透率圖（ApexCharts）|
| `CityDetailCard.vue` | 縣市深入分析卡，顯示選中縣市的 KPI 數字與 Top 5 產品 |
| `CityProductRankGrid.vue` | 縣市產品基因矩陣外框，4 欄 grid 迭代渲染 `CityTreemap` |
| `CityTreemap.vue` | 單縣市 Top 5 產品橫向長條圖（ApexCharts，distributed + emerald 熱力色）|
| `MarketPenetrationSection.vue` | 產品滲透分析容器，包含產品選擇器與 `MarketPenetrationChart`，暴露 `scrollToSelf()` 給父層 |
| `MarketPenetrationChart.vue` | 縣市滲透率橫向長條圖（ApexCharts）|

#### 事件橋：基因矩陣 → 滲透明細聯動

```
CityProductRankGrid
    └─ CityTreemap（點擊長條 → emit selectProduct { code, name }）
         ↓
MarketView（onGridSelectProduct）
    ├─ selectedProductId.value = code   ← useMarketLogic 響應式 ref
    └─ penetrationRef.scrollToSelf()   ← MarketPenetrationSection 平滑捲動至視圖

useMarketLogic.cityPenetrationData（computed）
    ← 依 selectedProductId 重算各縣市對此品的收益佔比
         ↓
MarketPenetrationChart（透過 Props 接收，ApexCharts 自動重繪）
```

### ProductView（`ProductView.vue` + `ProductView/components/`）

Composable：`useProductLogic.js`

| 子組件 | 職責 |
|--------|------|
| `ProductSelector.vue` | 產品選擇器（最多選 4 品）|
| `ProductFilterBar.vue` | 日期範圍 + 通路篩選列 |
| `ComparisonOverview.vue` | 多產品並排比較概覽 |
| `ProductAnalysisCard.vue` | 單產品深度分析卡片（含 ECharts）|

### Props / Emits 規範

- 子組件**不直接存取 Pinia Store**；所需狀態一律由母組件透過 Props 傳入。
- 子組件的使用者互動（篩選變更、選品等）以 `emit` 通知母組件，由母組件更新 Composable 狀態。
- **ECharts 子組件**須在 `onBeforeUnmount` 呼叫 `dispose()`，在 `onMounted` 及 window resize 事件中呼叫 `resize()`。
- **ApexCharts 子組件**使用宣告式 `<apexchart :options :series>`，不需 `dispose()` 或手動 resize 事件；但因 App Shell 採 `v-show`，需在 `onMounted` 掛載 `ResizeObserver`，偵測容器寬度從 0 → 非零時呼叫 `chart.updateOptions({}, false, false)` 強制重繪（詳見 DECISIONS.md D-11）。

---

## 廣告效率計算（AdEfficiencyView）

`src/utils/dataProcessor.js` 的 `computeAdEfficiency()` 演算法：

```
Step 1：品牌廣告排除
  productName 欄以 BRAND_AD_KEYWORDS 比對（如 AD-品牌字、AD-BH、AD-競品字…共 15 個）
  品牌廣告不計入產品均分

Step 2：廣告費均分至產品代碼
  productName 欄以逗號分隔多個 token
  每個 token 透過 extractProductCode() 萃取代碼
  廣告費 / token 數 → 均分至各代碼

Step 3：前綴模糊比對
  廣告代碼 FIT3102T → 銷售代碼 FIT3102TBK / FIT3102TWH
  規則：adCode 是 salesCode 前綴 && adCode.length >= 4
  均分至所有前綴匹配的銷售代碼

Step 4：與目標月份銷售資料 Join（Union：有業績 OR 有廣告費）

Step 5：計算各項指標
  adRatio = adSpend / salesRevenue（無業績時 = 100%）
  roas    = salesRevenue / adSpend（無廣告費時 = null）
  adLabel:   danger(adRatio ≥ 15%), warning(≥ 5%), good(< 5%)
  roasStatus: good(≥ 5), warning(≥ 3), critical(< 3), neutral(null)
```

> `computeAdEfficiency` 與 `calculations.js` 中的 `calculateROASList` 是兩套邏輯不同的 ROAS 計算函式。前者為 AdEfficiencyView 新版（均分 + 前綴比對），後者為 MarketingView 舊版（直接 1:1 匹配）。

---

## 通路標準化邏輯

`normalizeChannelName(raw)` 使用雙向 `includes`（大寫、去空格）比對：

| 標準 key | 範例原始值 |
|---------|-----------|
| MOMO | MOMO, Momo購物網, Ec-Momo, mo寄倉 |
| PCHOME | PChome 24h, Ec-Pchome, P購, PC寄倉 |
| SHOPEE | 蝦皮, Shopee |
| BH | BH官網, 官網, I-BH |
| 好好運動 | HOW, 好好 |
| FRIDAY | Friday, 遠東 |
| YAHOO | Y購, Yahoo |
| 東森 | 東森 |

無法比對回傳 `OTHER`。

> **維護注意**：`CHANNEL_MAP` 在 `functions/index.js`（後端）與 `src/utils/constants.js`（前端）各維護一份，兩者必須保持同步。任何通路新增都需要同時修改兩處。

---

## 安全架構

### 信任邊界與層級

```
[瀏覽器 / 使用者]
    │  HTTPS only
    ▼
[Firebase Hosting — 靜態資源]
    │  SPA，不含任何機密
    ▼
[Firebase Auth]   ← Google OAuth 2.0 Popup
    │  id_token（JWT）— 由 Firebase 產生，前端無法偽造
    ├──────────────────────────────────────────────────────┐
    ▼                                                      ▼
[Firebase Storage]  ← Security Rules 以 id_token 驗證      [Cloud Functions]  ← requireFirCorpUser()
    │  cache/* 僅 @fir-corp.com 已驗證帳號可讀              │  getSales / getMarketing / getEstimates / getMetaRaw
    │  GCS Bucket IAM：已移除 allUsers 讀取                │  syncSheets / syncSales：x-sync-secret Header
    │  存取方式：Firebase Storage SDK getDownloadURL()      │
    └──────────────────────────────────────────────────────┘
                                                           │
                                                           ▼
                                                  [Google Sheets API]
                                                  Service Account 唯讀（spreadsheets.readonly）
```

### 各層安全控制

| 層級 | 控制手段 | 實作位置 |
|------|---------|---------|
| 傳輸層 | HTTPS 強制（Firebase Hosting 預設）| Firebase CDN |
| 認證層 | Google OAuth 2.0 Popup + Firebase id_token | `stores/auth.js` |
| 授權層（前端）| 網域白名單 UX 防線 | `ALLOWED_DOMAINS`（auth.js）|
| 授權層（後端 Functions）| Firebase ID Token 驗證 + `@fir-corp.com` 網域過濾 | `functions/index.js:requireFirCorpUser` |
| 授權層（後端 Storage）| Firebase Storage Security Rules | `storage.rules` |
| GCS Bucket 公開存取 | 已移除 `allUsers` objectViewer，直接 URL 存取回傳 403 | GCS IAM Policy |
| API 跨域 | CORS 白名單（限 `fd-dashboard-c.web.app` + localhost）| `functions/index.js:ALLOWED_ORIGINS` |
| syncSheets / syncSales 觸發保護 | Shared secret（`x-sync-secret` Header 限定）| `functions/index.js` |
| 服務帳號 | GCP ADC，最小權限（只讀 Sheets + 讀寫指定 Storage bucket）| GCP IAM |
| 機密管理 | Service Account JSON 不進版控；ADC 模式本機不需金鑰檔案 | `.gitignore` / Git pre-commit hook |

---

## ROAS 計算防呆

```js
// calculations.js:calculateROAS
if (!actualSpend || actualSpend === 0)
  return { roas: 0, status: 'neutral', display: 'N/A' }

// 門檻（ROAS_THRESHOLDS）
GOOD     >= 5  → 綠色
WARNING  3–5   → 黃色
CRITICAL < 3   → 紅色
```
