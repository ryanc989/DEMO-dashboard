# Architecture Decisions

記錄重要技術選型與架構演變的背景與理由。

---

## 技術選型

### Vue 3 + Vite（取代 Google Apps Script）

從 Google Apps Script HTML Service 遷移至 Vue 3 + Vite 的主要動機：

- Apps Script UI 限制多（無法使用現代 UI 庫、狀態管理困難）
- Vite HMR 開發體驗大幅提升，建置速度快
- Composition API 讓複雜邏輯（如多產品比較、圖表聯動）易於維護
- 效能提升估計 10 倍以上（純靜態 + CDN vs. Apps Script 伺服器渲染）

### Naive UI（取代 Element Plus / Vuetify）

- 與 Vue 3 Composition API 原生整合，無版本相容問題
- 內建 TypeScript 支援，`n-select` filterable 模式完美符合產品搜尋需求
- 元件豐富（DataTable、Tabs、Progress、Badge），不需另外引入多個庫

### ApexCharts（取代 ECharts，遷移中 — 2026-04-28）

- ECharts 為命令式 API，在 Vue 3 `v-show` 架構下需手動管理 `init / setOption / dispose / resize`，boilerplate 多
- ApexCharts（`vue3-apexcharts`）採宣告式 `<apexchart :options :series>`，reactive computed 自動驅動更新，不需 `dispose()` 或 `window resize` 監聽
- 已遷移：`SalesTrendChart`、`MarketingTrendChart`、`ChannelPenetrationChart`、`AdEfficiencyView` 雙軸圖
- 尚未遷移：`SalesView`、`ProductView`（ComparisonOverview、ProductAnalysisCard）、`MarketView`、`MarketingView/AdDetailTable`
- 詳細對照見 `docs/apexcharts_migration_20260428.md`

> 舊決策（已廢棄）：原選 ECharts 取代 Chart.js / ApexCharts，理由是複雜圖表支援與 Tree-shaking；後因 Vue 3 + v-show 維護成本決定改換 ApexCharts。

### Pinia（取代 Vuex）

- Vue 3 官方推薦，Composition API 友好
- `defineStore` 的 setup 語法與 `<script setup>` 一致，學習曲線低
- DevTools 支援良好，除錯方便

### Firebase（取代自架後端）

- Auth：Google Popup OAuth 開箱即用，不需自建 JWT 機制
- Hosting：靜態部署免伺服器，CDN 全球分發
- Storage：JSON 快取存放
- Cloud Functions：輕量 Sheets 同步邏輯，無需完整後端

---

## 架構演變

### D-01：資料層從本機 CSV 改為 Google Sheets → Cloud Functions

**初始版本（V7.4）**：CSV 轉換後的 `real-*.json` 直接放在 `public/data/`，隨前端一起部署。

**問題**：
- 每次資料更新需手動執行腳本並重新部署前端
- 原始資料（含機密欄位）容易隨 build artifact 流出
- 無法在不重新部署的情況下更新資料

**現狀（V7.6）**：
```
Google Sheets → Cloud Function → Storage cache（TTL 5 分鐘）→ 前端 fetch
```
- 前端永遠從 Cloud Function 取最新資料，Storage 作為快取層
- GAS trigger 呼叫 `syncSheets` 清除快取，下次請求自動重抓
- `public/data/real-*.json` 已在 `firebase.json` 的 `ignore` 中排除

### D-02：batchGet 取代逐一呼叫

**問題**：多個分頁（銷量、廣告排程、Products List）逐一呼叫 Sheets API，在高頻刷新時觸發 per-minute quota 限制（429 錯誤）。

**解法**：`batchFetchSheets()` 一次 `batchGet` 請求抓取所有需要的分頁，大幅減少 API 呼叫次數。

**實作細節**：`batchGet` 回傳的 `range` 欄位格式為 `'SheetName'!A1:Z9999`，以 Regex `/^'?(.+?)'?!/` 反解 sheet 名（處理含特殊字元的分頁名稱，API 會在外層加引號）。

### D-03：歷史分頁永久快取（hist-*）

**問題**：每次全量同步都要重新抓取過去年度的大量靜態資料，浪費 quota 和時間。

**解法**：歷史年份資料（year < thisYear）一旦寫入 `hist-sales-YYYY.json` / `hist-marketing-YYYY.json`，後續使用 `skipTtl: true` 讀取，永不過期，完全跳過 Sheets API。

**觸發清除**：呼叫 `syncSheets` 端點時，所有快取（含 hist-*）一律刪除，確保強制刷新時可以拿到修正後的歷史資料。

**取捨**：若歷史年度的 Sheets 資料被回溯修正，必須手動呼叫 `syncSheets` 才能清除舊快取。日常使用中歷史資料不變，這個取捨是合理的。

### D-04：增量同步（syncSalesIncremental）取代全量同步

**問題**：業務每天在 Sheets 陸續填入當月訂單，需要即時推送最新資料，但不能覆蓋已凍結的歷史月份。

**解法**：`syncSales` 端點只替換「本月」資料，保留其他月份：
1. SHA-256 Hash 比對：內容未變（休假日）→ HTTP 204，跳過寫入
2. `DataLossError`：本月新資料筆數 < 舊資料 → HTTP 422 阻止
3. `UnknownChannelException`：出現未知通路 → HTTP 422 阻止
4. 跨年自動歸檔：偵測到前一年度資料 → 寫入 `archive-YYYY.json`

### D-05：carry-forward 日期補齊

**問題**：Google Sheets API 回傳合併儲存格時，只有合併範圍的第一列有值，其餘為空字串。同一天的多筆訂單中，後續訂單的「單據日期」欄為空，導致解析後大量訂單日期遺失。

此問題在舊版 CSV 流程中不存在（Excel 匯出時合併儲存格會自動填充每列）。

**解法**：`cleanSalesRows()` 維護 `lastDate` 變數，遇到空日期時沿用前一筆的日期。這使得 Sheets 的順序依賴性成為隱含假設：同一天的訂單必須連續排列，不能有跨日混排。

### D-06：Auth 前後端分開實作

**現狀**：前端允許 5 個網域登入（業務彈性），後端 Cloud Function `requireFirCorpUser()` 只接受 `@fir-corp.com`（安全邊界）。

**原因**：前端白名單是 UX 防線，後端是實際授權邊界。前端允許多網域方便未來擴充，後端嚴格限制保持資料安全。

**已知問題**：除 `fir-corp.com` 以外的帳號登入後呼叫 API 會收到 HTTP 403。若需讓其他網域帳號完整使用系統，須同步更新 Cloud Function 的網域白名單。

### D-07：Google 登入改用 Popup 取代 Redirect

**問題**：`signInWithRedirect`（Firebase 推薦的 SPA 方案）在 VSCode Extension 內建 webview 環境中，redirect 後無法正確回到原頁面，導致登入迴圈。

**決策**：改用 `signInWithPopup`，相容所有環境（瀏覽器、VSCode Extension、Electron）。

### D-08：pendingFetch Lock（Cloud Function 並發保護）

**問題**：Cloud Function 在冷啟動或快取失效後，若多個請求同時到達，每個請求都會各自呼叫 Sheets API，造成 quota 浪費和競態條件。

**解法**：`getData()` 中維護 `pendingFetch` Promise。第一個請求發起 Sheets 抓取後，後續請求 `await pendingFetch`，等第一個完成後直接從 Storage 讀取結果，不重複抓取。

### D-09：視圖組件化與邏輯抽離重構

**背景**：

各主要 View 檔案在功能持續擴充後嚴重膨脹（`SalesView.vue` 超過 2600 行、`MarketingView.vue` 超過 1500 行），造成三項核心問題：

1. **AI 維護困難**：單一超大型 `.vue` 檔案超過 AI Agent 的有效上下文視窗，修改任一區域時 AI 容易遺漏其他區域的相關邏輯，導致錯誤引入或邏輯不一致。
2. **邏輯耦合度過高**：UI 模板、業務邏輯、圖表 options 混雜在同一檔案，任何改動均需通讀全檔才能評估影響範圍，改動風險大。
3. **ECharts 實例衝突**：多個 ECharts 實例共存於同一組件，生命週期難以精確控制，`dispose()` 時機不當會導致圖表在 Tab 切換後空白或 `v-for` 動態圖表脫鉤。

**決策**：

採用「一視覺區域 = 一組件」原則進行物理拆分，並以 Vue 3 Composition API 將業務邏輯封裝至 Composable：

- 每個 View 建立專屬的 `components/` 子目錄，各 UI 區塊（KPI 群、趨勢圖、表格、監控面板）獨立為子組件
- 資料聚合、computed 狀態、ECharts options 集中至 `use[View]Logic.js` Composable（MarketingView、MarketView、ProductView）或 `src/composables/useSalesLogic.js`（SalesView）
- 子組件不直接存取 Pinia Store；所需狀態由母組件透過 Props 傳入，互動事件透過 Emits 回傳

**重構產出**：

| View | Composable | 子組件 |
|------|-----------|--------|
| SalesView | `src/composables/useSalesLogic.js` | SalesKpiGroup · SalesTrendChart · TopProductTable · O2OMonitorPanel |
| MarketingView | `useMarketingLogic.js` | MarketingKpiGroup · MarketingTrendChart · AdScheduleHealth · AdDetailTable |
| MarketView | `useMarketLogic.js` | MarketRankingCard · ChannelPenetrationChart |
| ProductView | `useProductLogic.js` | ProductSelector · ProductFilterBar · ComparisonOverview · ProductAnalysisCard |

**優點**：

- **降低認知負荷**：單一子組件檔案 < 300 行，AI Agent 與人工開發者均可在有效上下文範圍內完整理解一個 UI 區塊
- **提升 AI 輔助準確度**：修改圖表組件時 AI 只需讀取該組件與其 Composable，不再需要通讀 2600 行的全視圖檔案
- **ECharts 生命週期隔離**：每個圖表子組件獨立管理自身的 chart instance，`dispose()` / `resize()` 與組件生命週期精確對應，消除實例衝突
- **提升代碼復用性**：子組件可跨 View 引用；Composable 狀態可在測試中獨立驗證

### D-10：MarketView 從「讀取型」轉向「洞察型」設計，引入縣市產品基因矩陣

**背景**：原始 MarketView 只提供縣市排行榜與通路滲透率圖，屬於被動查閱型——使用者必須自己知道要看什麼，無法從介面主動得到「哪個城市主要靠哪個產品」的洞察。

**決策**：在篩選列正下方引入「縣市產品基因矩陣」，以 4 欄網格並排展示所有縣市各自的 Top 5 熱銷產品，讓使用者一眼掌握各地「銷售基因」。

**視覺載體選型歷程**：

1. **初版：Treemap**  
   選擇理由：可同時以面積（營收）和填色（滲透率）表達兩個維度，資訊密度高。  
   問題：在小尺寸卡片容器（約 250px 寬）中，ApexCharts Treemap 會對標籤字體進行不可控的強制縮放（auto-shrink），導致產品代碼文字極小，完全無法閱讀。

2. **現行：Horizontal Bar Chart**  
   替換理由：橫向長條圖在同等寬度下對字體無強制縮放，每條 Bar 獨立呈現，可讀性遠高於 Treemap。  
   保留了雙維度表達：長條長度 = 營收、顏色深淺（emerald 熱力色 6 段）= 滲透率，Bar 末端 data label 直接顯示滲透率 %。

**事件橋聯動**：點擊任一 Bar（`dataPointSelection` → `emit selectProduct`）可自動滾動並連動下方「產品區域滲透率分析」（`MarketPenetrationSection`），形成「發現熱點 → 深入追蹤」的完整操作流。

**取捨**：Treemap 面積變化傳遞的「佔比感」略優於長條長度，但在小容器內可讀性問題是不可接受的，因此優先選擇可讀性。

---

### D-11：ApexCharts 在 v-show 架構下的渲染 SOP（ResizeObserver）

**背景**：App Shell（`DashboardView.vue`）以 `v-show`（非 `v-if`）切換視圖，以保留各 View 的組件狀態和避免重複 fetch。`v-show: false` 時容器的 CSS `display: none` 導致寬度縮為 0，ApexCharts 以此初始化後便記錄了零寬狀態；當 View 再次顯示時，圖表不會自動重算尺寸，造成空白或擠壓渲染。

**SOP（所有 ApexCharts 子組件均須套用）**：

```js
// template: <div ref="containerRef"><apexchart ref="chartRef" .../></div>

let resizeObserver = null;
let lastWidth = 0;

onMounted(() => {
  if (!containerRef.value) return;
  resizeObserver = new ResizeObserver((entries) => {
    const width = entries[0]?.contentRect.width ?? 0;
    if (width > 0 && lastWidth === 0) {
      // 寬度從 0 → 非零：v-show 切回可見，強制重繪
      chartRef.value?.chart?.updateOptions({}, false, false);
    }
    lastWidth = width;
  });
  resizeObserver.observe(containerRef.value);
});

onBeforeUnmount(() => resizeObserver?.disconnect());
```

**已套用的組件**：`SalesTrendChart`、`MarketingTrendChart`、`ChannelPenetrationChart`、`AdEfficiencyView`、`MarketPenetrationChart`、`CityTreemap`。所有未來新增的 ApexCharts 子組件均須套用此 SOP。

**不套用的情境**：ECharts 組件不需要（另有 `resize()` + window resize listener 機制）；以 `v-if` 切換的組件不需要（unmount 後重新 mount 會自行計算尺寸）。

### D-12：全系統「台/臺」異體字標準化 (2026-04-29)

**背景**：原始 Google Sheets 資料中「台北」與「臺北」並存，兩種寫法在字串比對（includes、Map key）時視為不同值，導致 MarketView 縣市聚合數據分裂——同一縣市出現兩條記錄，銷售額各自偏低。

**決策**：在 `twAddressParser.js` 的 `normalize()` 函式中統一執行「臺」→「台」轉換，確保所有地址在進入字典查詢與 Map 聚合前都已標準化。前端 `src/utils/dataProcessor.js` 的 `normalizeChannelName()` 亦納入此原則，禁止原始地址字串直接作為 Map key。

**範圍**：後端 `cleanSalesRows()` 呼叫 `parseAddress()` 時自動套用；前端消費 `standardCity` 欄位，不需另行處理。

### D-13：縣市下鑽區域（District-level）分析架構 (2026-04-29)

**背景**：MarketView 原本只支援縣市層級的銷售分析，無法進一步下鑽至鄉鎮市區。為實現精準行銷洞察（識別高成長潛力區域）並為後續區域優勢指數（Location Quotient）分析奠基，需將資料粒度提升至鄉鎮市區。

**決策**：在 `cleanSalesRows()` 的後端清洗流程中，對每筆銷售資料注入 `standardCity` 與 `standardDistrict` 兩個欄位，由 `parseAddress(row.address)` 填入。Storage 快取的資料結構因此包含這兩個新欄位，前端 composable 可直接消費，不需任何即時計算。

**取捨**：每次全量同步會對所有地址執行解析（CPU 成本低，字典查詢為 O(1)）；歷史快取（`hist-sales-YYYY.json`）在下次 `syncSheets` 清除前不會含有這兩個欄位，需注意相容性。

### D-14：採用官方 XML 作為 2026 地理資訊字典 (2026-04-29)

**背景**：行政區資料有多種來源選項（GitHub 第三方維護、手動整理 CSV、Regex 純解析），但第三方資料過時（未含 2024 年後新設區域）且 Regex fallback 在無結構地址上準確度不足。

**決策**：採用 2026 年最新中華郵政官方 XML 資料（`taiwan_districts.xml`）轉換為 `taiwan_districts.json`，作為地理資訊的單一真值來源（Single Source of Truth）。解析邏輯採「字典優先、正則輔助」三段策略：Priority A 郵遞區號查字典（最準確）→ Priority B 字典 includes 掃描（無郵遞區號）→ Priority C 正則 fallback（不在字典的罕見格式）。

**維護規則**：若行政區調整（如新設區或改名），更新 `taiwan_districts.xml` 並重新生成 `taiwan_districts.json`，無需修改解析邏輯。`taiwan_districts.json` 已加入 `functions/` 目錄並隨 Cloud Functions 部署。

---

## 資安強化紀錄

### 2026-04-16：安全架構全面硬化

**背景**：全方位資安審查發現三項高風險問題：

1. `getSales`、`getMarketing`、`syncSheets` 設定 `invoker: 'public'` 且無任何身分驗證，任何人皆可無憑證呼叫，公司銷售與廣告數據完全暴露。
2. 前端以直接 URL 存取 GCS bucket，繞過 Firebase Storage Rules（Rules 只保護 Firebase SDK 路徑），且 bucket IAM 設定 `allUsers` 可讀。
3. `syncSheets` 公開可呼叫，任何人可觸發快取清除。

**決策（按優先順序）**：

| 問題 | 解法 |
|------|------|
| Functions 無身分驗證 | 實作 `requireFirCorpUser()`，以 Firebase Admin SDK `verifyIdToken()` 驗證 ID Token 並過濾 `@fir-corp.com` |
| GCS Bucket `allUsers` 可讀 | 移除 `allUsers` objectViewer IAM 綁定 |
| `cache/*` 規則過鬆 | 加上與 `data/*` 相同的網域過濾條件 |
| `google-credentials.json` 本機存在 | 移除本機金鑰檔案，改用 `gcloud auth application-default login`（ADC 模式）|
| 防止意外 commit | 新增 Git pre-commit hook 攔截 `google-credentials.json` 與 `.env` |

### 2026-04-20：Node.js 22 升級與 syncSheets 資安補強

**背景**：Firebase 宣告 Node.js 20 將於 2026-04-30 進入 deprecated、2026-10-30 停止支援部署。同期資安審查發現兩項問題：

1. `debugEstimatesHeaders` endpoint 暴露 estimates sheet 資料結構。
2. `syncSheets` 同時接受 Header 與 URL query 參數傳入 secret，URL 中的 secret 會出現在 Cloud Run access log。

**決策**：

| 項目 | 決策 | 理由 |
|------|------|------|
| Node.js runtime | 升級至 22 | 符合 Firebase/GCP 生命週期要求 |
| `debugEstimatesHeaders` | 直接刪除 | Debug endpoint 不應存在於生產環境 |
| `syncSheets` secret 傳入方式 | 移除 `req.query.secret`，僅接受 `x-sync-secret` Header | URL 中的 secret 會被 Cloud Run access log 記錄，Header 不會 |

---

## 已知設計瑕疵

### ROAS 計算函式分裂

`calculations.js:calculateROASList`（MarketingView 舊版，1:1 匹配）與 `dataProcessor.js:computeAdEfficiency`（AdEfficiencyView 新版，均分 + 前綴比對）並存，兩者邏輯不同。

目前兩個 View 的 ROAS 數字可能不一致，未來應評估是否統一，或明確記錄各自適用場景的差異。

### SYNC_SECRET 宣告位置

`functions/index.js` 中 `SYNC_SECRET` 的 `const` 宣告位於檔案末尾（`syncSheets` export 之後），被前面的函式引用。功能正常（`exports.syncSheets` 在 runtime 呼叫時才執行），但位置容易誤導閱讀者。建議移至檔案頂部常數區。

### estimates 年份寫死

`fetchFromSheets()` 解析目標銷量時使用 `new Date().getFullYear()` 作為年份，跨年後舊月份會被標記為新年度。應從分頁名稱或資料行欄位明確取得年份。
