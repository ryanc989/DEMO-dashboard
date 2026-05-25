# FD Dashboard V7

銷售與廣告數據分析儀表板。以 Vue 3 + Firebase 建置，從 Google Apps Script 遷移而來，效能提升 10 倍以上。

## 功能模組

各主要視圖採用「母組件 + 子組件群 + Composable」三層架構：母組件協調資料流，`use[View]Logic.js` Composable 封裝業務邏輯與計算狀態，各子組件各自負責一個 UI 視覺區域的純渲染，提升維護性與二次開發效率。

| 模組 | 子組件 | 功能說明 |
|------|--------|---------|
| SalesView | `SalesKpiGroup` · `SalesTrendChart` · `TopProductTable` · `O2OMonitorPanel` | KPI 卡片、趨勢圖、Top10 產品、O2O 通路監控 |
| MarketView | `CityProductRankGrid` · `CityTreemap` · `CityDetailCard` · `MarketRankingCard` · `ChannelPenetrationChart` · `MarketPenetrationSection` · `MarketPenetrationChart` | 縣市產品基因矩陣（Top5 熱銷品橫向長條圖）、縣市深入分析、通路滲透率、產品區域滲透率分析；**全面 ApexCharts 驅動** |
| ProductView | `ProductSelector` · `ProductFilterBar` · `ComparisonOverview` · `ProductAnalysisCard` | 多產品比較（最多 4 品）、KPI、圖表聯動篩選 |
| MarketingView | `MarketingKpiGroup` · `MarketingTrendChart` · `AdScheduleHealth` · `AdDetailTable` | ROAS 計算、廣告排程健檢、多層級廣告明細表格 |
| AdEfficiencyView | — （單檔元件）| 廣告效率分析（品牌廣告排除、前綴模糊比對、廣告佔比）|

## 快速開始

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # 建置 dist/
npm run preview    # 預覽 dist/
```

## 資料架構

資料來源為 **Google Sheets**，由 Cloud Functions 讀取並快取至 Firebase Storage（TTL 5 分鐘）。前端向 Cloud Functions HTTP 端點取資料，不直接連接 Sheets。

### 自動同步（Apps Script Trigger）

Google Apps Script 設定定時觸發，呼叫 `syncSheets` Cloud Function 清除 Storage 快取，下次前端請求時自動從 Sheets 重抓最新資料。

`syncSheets` 以 shared secret（`x-sync-secret` Header）保護，一般瀏覽器或未授權腳本無法觸發。

### 增量同步（syncSales）

`syncSales` 端點供 GAS 定時呼叫，只替換當月銷售資料：
- SHA-256 Hash 比對：內容未變（休假日）→ 204 無操作
- 筆數防呆：本月新資料 < 舊資料 → 422 拒絕寫入
- 通路校驗：出現未知通路 → 422 拒絕寫入

### 手動強制刷新

```bash
curl -X POST \
  -H "x-sync-secret: <SYNC_SECRET>" \
  https://asia-east1-your-demo-project.cloudfunctions.net/syncSheets
```

## 認證與授權

登入採 Google Popup OAuth，前端 UI 允許以下網域的公司帳號登入：

- `fir-corp.com`
- `fitnessdigital.com.tw`
- `bhasia.com.tw`
- `buroevolution.com`
- `pafers.com`

**後端資料存取**（Cloud Functions）限制更嚴格，僅接受 `@fir-corp.com` 且 email 已驗證的 Firebase ID Token。其他網域帳號可登入前端，但呼叫 API 時後端會回傳 `403 Forbidden`。

## 技術棧

| 技術 | 版本 | 用途 |
|------|------|------|
| Vue 3 | ^3.5.30 | 前端框架（Composition API）|
| Vite | ^8.0.1 | 建置工具 |
| Pinia | ^3.0.4 | 狀態管理 |
| Naive UI | ^2.44.1 | UI 元件庫 |
| Tailwind CSS | ^3.4.19 | Utility CSS |
| ECharts | ^6.0.0 | 圖表庫（遷移中，僅 ProductView / MarketRankingCard 等尚未遷移的組件）|
| ApexCharts | vue3-apexcharts | 圖表庫（已遷移組件的主力；MarketView 已全面採用）|
| date-fns | ^4.1.0 | 日期工具 |
| Firebase | ^12.12.0 | Auth + Hosting |
| googleapis | ^171.4.0 | 讀取 Google Sheets（Cloud Functions 用）|
| Node.js（Cloud Functions）| **22** | Firebase Functions v2 runtime |

詳細說明請參閱 [ARCHITECTURE.md](ARCHITECTURE.md)、[DECISIONS.md](DECISIONS.md)、[DEPLOY.md](DEPLOY.md)。
