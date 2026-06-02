# Troubleshooting

## Demo 環境問題

### Demo 的頁面瀏覽出現在正式 GA4 報表

**症狀**：正式 Firebase Analytics 專案出現 `VistaPulse Demo` 或其他 demo 頁面標題的流量，與正式用戶資料混在一起。

**根因**：本機 `.env` 的 `VITE_FIREBASE_MEASUREMENT_ID` 設為正式 GA4 串流 ID（`G-ZSJJSS7PEV`），`src/firebase/config.js` 無條件初始化 `getAnalytics()`，導致 demo 的每次 page_view 都打進正式 GA4。

**解法**：
1. 確認 `.env` 的 `VITE_FIREBASE_PROJECT_ID` 是 demo/staging 專案，**不是**正式 Firebase 專案
2. 確認 `VITE_FIREBASE_MEASUREMENT_ID` 是 `vistaboard-demo` 自己的 GA stream（`G-ETFD2279ZZ`），或留空停用 Analytics
3. `src/firebase/config.js` 已有條件初始化防護：`measurementId` 為空時不會呼叫 `getAnalytics()`

**已累積的 demo 資料**：無法從程式碼回溯清除，需至 GA4 Console 用 hostname 或資料篩選排除。

---

### Firebase CLI 操作到了公司帳號/專案

**症狀**：`firebase apps:create`、`firebase deploy` 等指令操作到了 `ryan.chao@fir-corp.com` 帳號下的公司專案。

**原因**：本機 Firebase CLI 全域預設帳號是公司帳號；在沒有目錄綁定的情況下，所有指令都走公司帳號。

**解法**：
```bash
# 1. 確認目前目錄作用帳號
firebase login:list   # 最上面那行是作用帳號

# 2. 切換本目錄預設帳號為個人帳號（只需做一次）
firebase login:use naiviang2@gmail.com

# 3. 若個人帳號尚未加入 CLI
firebase login:add naiviang2@gmail.com
```

**預防**：每次在新目錄執行 Firebase 指令前，先瞄一眼 `firebase login:list` 的第一行。

---

## 登入問題

### 登入後跳回登入頁（無限循環）

**原因**：`onAuthStateChanged` 重複訂閱導致 `initAuth()` 被呼叫多次。  
**解法**：`router/index.js` 中 `authInitialized` flag 確保只初始化一次；若問題重現，檢查 `authInitialized` 是否被重置。

### Google Popup 被封鎖

**原因**：瀏覽器阻擋 Popup，或在 VSCode Extension webview 中 redirect 模式失效。  
**解法**：已切換為 `signInWithPopup`，確保瀏覽器允許 popup。VSCode 內建瀏覽器需用外部瀏覽器開啟。

### 「僅允許公司帳號登入」

**原因**：登入的 Google 帳號網域不在白名單。  
**解法**：確認使用以下網域帳號登入：`fir-corp.com`、`fitnessdigital.com.tw`、`bhasia.com.tw`、`buroevolution.com`、`pafers.com`。  
若需新增網域，修改 `src/stores/auth.js` 的 `ALLOWED_DOMAINS`。

---

## 資料載入問題

### 圖表空白 / 顯示「載入中」卡住

**原因 1**：Cloud Function 呼叫失敗（Storage 快取不存在且 Sheets 抓取出錯）。  
**排查**：DevTools → Network，確認 Cloud Function 請求（`getSales` / `getMarketing`）的回應狀態碼。

**原因 2**：尚未登入，`getAuthHeaders()` 拋出「尚未登入，無法取得資料。」  
**排查**：確認已完成 Google Popup 登入，`auth.currentUser` 不為 null。

**原因 3**：登入帳號為非 `@fir-corp.com` 網域 → Cloud Function 回傳 403。  
**排查**：確認帳號網域（見「403 Forbidden」章節）。

**手動強制刷新快取**：
```bash
curl -X POST \
  -H "x-sync-secret: <SYNC_SECRET>" \
  https://asia-east1-your-demo-project.cloudfunctions.net/syncSheets
```

### 銷售資料顯示 0 筆或筆數明顯偏少

**原因 1**：Sheets 分頁名稱不符合命名規則，`getSalesSheetYear()` 正則未匹配到。

`functions/index.js` 的比對規則：
```
/^(20\d{2})[TＴ]9銷量$/
```
注意全型 `Ｔ`（U+FF34）與半型 `T`（U+0054）的差異；分頁名稱前後不允許空格。

**排查**：呼叫 `syncSheets?debugSheet=<分頁名稱>` 診斷（需帶 `x-sync-secret` Header），可查看分頁的前 5 列原始資料與欄位索引。

**原因 2**：`cleanSalesRows()` 的最低筆數校驗觸發（< 500 筆）→ Cloud Function 拋出 Error 並回傳 500。  
**排查**：Cloud Functions 日誌（Firebase Console → Functions → 日誌）搜尋 `Sales data validation failed`。

**原因 3**：日期 carry-forward 問題 — 若 Sheets 中同一天訂單沒有連續排列（有跨日混排），carry-forward 邏輯會為後續訂單補上錯誤的日期。  
**排查**：檢查 Sheets 資料排序是否按「單據日期」升序排列。

### 廣告資料顯示「本月無廣告數據紀錄」

**原因 1**：所選月份在 `marketing.json` 中無對應資料（`cleanMarketingRows` 注入的 `month` 欄位與 UI 選擇的月份不符）。

**原因 2**：廣告分頁名稱不符規則，`getAdSheetYear()` 未匹配：
```
/^\s*(\d{2})年(\d{2})月廣告編排\s*$/
```
年份為兩位數（如 `26`），會自動加 2000。

**解法**：確認 Sheets 廣告分頁名稱格式，例如 `26年03月廣告編排`。

---

## 401 Unauthorized / 403 Forbidden

### Cloud Functions 回傳 `401 Unauthorized`

**症狀**：HTTP 回應為 `401 Unauthorized`，body 為 `{"error":"Unauthorized"}` 或 `{"error":"Invalid token"}`。

**常見原因**：

| 原因 | 排查方式 |
|------|---------|
| 未登入，`auth.currentUser` 為 null | 確認已完成 Google Popup 登入後再讀取資料 |
| ID Token 已過期 | 呼叫 `auth.currentUser.getIdToken(true)` 強制刷新後重試 |
| 前端未正確附帶 `Authorization: Bearer <token>` header | 確認 `dataSources.js` 的 `getAuthHeaders()` 正常執行 |

**手動取得 ID Token 測試**（瀏覽器 Console）：
```js
const token = await firebase.auth().currentUser.getIdToken()
console.log(token)
// curl -H "Authorization: Bearer <token>" https://asia-east1-your-demo-project.cloudfunctions.net/getSales
```

### Cloud Functions 回傳 `403 Forbidden`

**症狀**：HTTP 回應為 `403 Forbidden`，body 為 `{"error":"Forbidden"}`。

**常見原因**：

| 原因 | 排查方式 |
|------|---------|
| 登入帳號 email 網域不是 `@fir-corp.com` | 前端白名單包含 5 個網域，但 Cloud Functions 後端只接受 `@fir-corp.com`；其他網域帳號需要額外更新 Cloud Function 白名單 |
| `email_verified` 為 false | Google 帳號通常預設已驗證；若為測試帳號需先完成 email 驗證 |

---

## syncSales 端點錯誤

### syncSales 回傳 `422 Unprocessable Entity`

**症狀**：呼叫 `syncSales` 時回傳 422，body 包含 `"error": "DataLossError"` 或 `"error": "UnknownChannelException"`。

**DataLossError** — 本月新資料筆數少於現有快取筆數：
```json
{ "error": "DataLossError", "message": "new month count (X) < existing (Y). Write blocked." }
```
**原因**：Sheets 資料被刪除、分頁名稱變更導致抓到空頁、或合併儲存格格式改變。  
**解法**：
1. 確認 Sheets 本月資料完整性
2. 若確認是誤判（如月初資料本來就比上月少），先呼叫 `syncSheets` 清除快取，再重試 `syncSales`

**UnknownChannelException** — 解析出不在 `CHANNEL_MAP` 的通路名稱：
```json
{ "error": "UnknownChannelException", "message": "Unknown channel \"XXX\" (raw: \"YYY\") not in CHANNEL_MAP." }
```
**解法**：
1. 確認 Sheets 中出現的新通路名稱
2. 在 `functions/index.js` 的 `CHANNEL_MAP` 中加入對應值（同步更新 `src/utils/constants.js`）
3. 重新部署 Cloud Functions 後重試

### syncSheets / syncSales 回傳 `401 Unauthorized`

**原因**：`x-sync-secret` Header 值與 Cloud Function 環境變數 `SYNC_SECRET` 不符，或未附帶 Header。

**注意**：2026-04-20 後，secret **只接受 Header 傳入**，不再接受 URL query 參數（舊版 `?secret=...` 已停用）。

**確認 Apps Script 呼叫方式**：
```js
// 正確
const response = UrlFetchApp.fetch(url, {
  method: 'POST',
  headers: { 'x-sync-secret': '<SYNC_SECRET>' }
});

// 錯誤（2026-04-20 後停用）
const response = UrlFetchApp.fetch(url + '?secret=<SYNC_SECRET>');
```

---

## Cloud Functions 問題

### Functions 部署失敗：Node 版本不符

**解法**：確認 `functions/package.json` 中 `"engines": {"node": "22"}` 且本機 Node.js 版本為 v22 以上：

```bash
node -v  # 需要 v22.x.x 以上

# 若版本過低，使用 nvm 升級：
nvm install 22 && nvm use 22

# 重新安裝依賴
cd functions && rm -rf node_modules package-lock.json && npm install
```

> Node.js 20 已於 2026-04-30 進入 deprecated，2026-10-30 停止支援部署。

### CORS 錯誤（前端呼叫 Functions 被擋）

**原因**：請求來源不在 `ALLOWED_ORIGINS` 白名單。  
**解法**：修改 `functions/index.js` 中的 `ALLOWED_ORIGINS`，加入自訂網域後重新部署 Functions。

目前白名單：
```js
const ALLOWED_ORIGINS = new Set([
  'https://your-demo-project.web.app',
  // localhost 以 regex 動態允許：/^http:\/\/localhost:\d+$/
]);
```

### Functions 超時或 Google Sheets 抓取過慢

**原因 1**：第一次請求需全量抓取所有分頁，歷史年份快取尚未建立。  
**解法**：呼叫 `syncSheets` 觸發一次完整快取建立；後續請求有 Storage TTL 5 分鐘保護。

**原因 2**：`batchGet` 分頁名稱比對失敗，導致抓到空資料觸發最低筆數校驗，Cloud Function 拋出 500。  
**排查**：Firebase Console → Functions → 日誌，搜尋 `[fetchFromSheets] allSheets` 查看實際分頁名稱列表。

### Storage 快取寫入失敗（靜默錯誤）

`writeToStorage()` 內部有 `try/catch`，寫入失敗時只打印 `console.warn`，不會向呼叫方拋出 Error。若發現資料一直是舊的，可能是 Storage bucket 權限問題導致寫入一直失敗。

**排查**：Firebase Console → Functions → 日誌，搜尋 `Storage write failed`。

---

## Google Sheets API 問題

### 403 / `Request had insufficient authentication scopes`

**原因**：Service Account 沒有 Google Sheets API 存取權，或 Sheets 未分享給該 Service Account。

**排查步驟**：
1. 確認 Service Account email（格式：`xxx@your-demo-project.iam.gserviceaccount.com`）
2. 在 Google Sheets → 分享 → 貼上 Service Account email → 設定「檢視者」權限

### `invalid_grant` / Token 過期

**症狀**：拋出 `invalid_grant: Invalid JWT: Token must be in the future`。

**原因**：本機系統時間與 Google 伺服器時差超過容忍範圍（通常 5 分鐘）。

**解法**：同步系統時間：
```bash
# macOS
sudo sntp -sS time.apple.com

# Linux
sudo timedatectl set-ntp true
```

---

## Firebase Storage 問題

### 403 Forbidden / Permission Denied

**常見原因與排查**：

| 情境 | 排查方式 |
|------|---------|
| 未登入就嘗試讀取 | 確認 `auth.currentUser` 不為 null |
| 登入帳號為個人 Gmail 或非 `@fir-corp.com` 網域 | `cache/*` 需 `@fir-corp.com` + `email_verified` |
| 直接以 `storage.googleapis.com` URL 存取 | GCS Bucket IAM 已移除 `allUsers`，直接 URL 存取回傳 403；應使用 Firebase Storage SDK `getDownloadURL()` |

**快速確認登入狀態**（瀏覽器 Console）：
```js
import { getAuth } from 'firebase/auth'
const user = getAuth().currentUser
console.log(user?.email, user?.emailVerified)
```

---

## Firebase Auth 問題

### `auth/unauthorized-domain`

**症狀**：Google Popup 開啟後立即出現 `Firebase: Error (auth/unauthorized-domain)`。

**解法**：Firebase Console → Authentication → Settings → Authorized domains → 加入對應網域。

### `auth/popup-blocked`

**症狀**：`signInWithPopup` 呼叫後 Popup 視窗沒有出現，Console 出現 `auth/popup-blocked`。

**解法**：確保 `loginWithGoogle()` 由按鈕點擊事件直接呼叫，不可放在 `setTimeout` 或 async 延遲後呼叫（會失去「使用者手勢」認定）。

---

## ApexCharts 問題

### 圖表在 v-show 切換後空白或擠壓

**原因**：App Shell 以 `v-show` 隱藏視圖時，容器 `display: none` 導致寬度歸零。ApexCharts 記錄此零寬狀態，Tab 切回時不會自動重算尺寸。

**標準解法（ResizeObserver SOP）**：在圖表容器上掛載 `ResizeObserver`，偵測寬度從 0 → 非零時呼叫 `chartRef.value?.chart?.updateOptions({}, false, false)`；在 `onBeforeUnmount` 呼叫 `resizeObserver.disconnect()`（詳見 DECISIONS.md D-11）。

若某個 ApexCharts 組件漏掛 ResizeObserver，可快速確認：
```js
// 瀏覽器 Console（切換到有問題的 View 之後）
// 若 chart width 為 0，代表缺少 ResizeObserver
document.querySelectorAll('.apexcharts-canvas').forEach(el => {
  console.log(el.closest('[data-chart]')?.id, el.getBoundingClientRect().width);
});
```

### Treemap 在小容器內字體被強制縮小（Auto-shrink）

**現象**：ApexCharts Treemap 在容器寬度 < ≈ 300px 時，內部 label 字體會被 ApexCharts 自動縮小至不可讀的大小（約 6–8px），且此行為無法透過 `dataLabels.style.fontSize` 覆蓋。

**根本原因**：Treemap 的 label 字體大小由 ApexCharts 根據方塊面積動態計算，並非直接採用配置值。面積過小時縮放不可控。

**解決方案**：改用 Horizontal Bar Chart（`plotOptions.bar.horizontal: true`，`distributed: true`）。  
- 每條 Bar 對應一個資料點，字體大小完全由 `yaxis.labels.style.fontSize` / `dataLabels.style.fontSize` 控制，不受容器尺寸影響。  
- 以 `grid.padding.right: 55` 留出 data label 顯示空間。  
- 以 `plotOptions.bar.dataLabels.position: 'top'` 將 label 置於 Bar 末端（視覺上的右側）。

此策略已用於 `CityTreemap.vue`：原為 Treemap，改為 Horizontal Bar 後完全解決可讀性問題（見 DECISIONS.md D-10）。

---

## ECharts 問題

### 圓餅圖（Donut）不更新 / DOM 錯誤

**原因**：`v-for` 動態渲染中，ECharts 實例與容器 DOM 脫鉤（DOM 被複用但 chart instance 已失效）。

**現狀（2026-04 重構後）**：各 View 的圖表已拆至獨立子組件（如 `SalesTrendChart.vue`、`ChannelPenetrationChart.vue`、`ProductAnalysisCard.vue`），ECharts 生命週期與 Vue 組件生命週期一一對應，此問題已大幅消除。子組件在 `onBeforeUnmount` 中呼叫 `dispose()`，在 `onMounted` 及 window resize 事件中呼叫 `resize()`。

**若問題重現**：確認該圖表子組件的 `onBeforeUnmount` 有正確呼叫 `dispose()`；若資料更新後圖表無反應，以 `watch` + `nextTick` 觸發重建 chart instance。

### 圖表在切換 Tab 後空白

**原因**：App Shell 使用 `v-show` 保留各 View 狀態，ECharts 在隱藏狀態下無法計算容器尺寸，切回可見時渲染尺寸為零。

**解法**：各圖表子組件監聽父層傳入的 `visible` prop 或 `DashboardView.vue` 的 Tab 切換事件，在 `nextTick` 後呼叫 `chartInstance.resize()`。若使用 window resize 事件監聽，確認在 `onBeforeUnmount` 時移除監聽，避免記憶體洩漏。

---

## 建置問題

### `npm run build` 後白屏（SPA 路由失效）

**原因**：直接開啟 `dist/index.html` 而非透過 HTTP Server，或 Hosting 未設定 rewrite。  
**解法**：確認 `firebase.json` 中 `rewrites` 已設定 `"source": "**" → "destination": "/index.html"`。本機預覽用 `npm run preview` 而非直接開檔案。

---

## 資安相關錯誤

### 意外將機密 commit 進 git

若不小心將 `google-credentials.json` 或 `.env.local` 推上遠端：

1. **立即**在 GCP / Firebase Console 廢止對應金鑰或 rotate secret
2. 從 git history 清除（本地端先確認遠端已廢止金鑰，再執行）：
   ```bash
   pip install git-filter-repo
   git filter-repo --path google-credentials.json --invert-paths --force
   git push origin --force --all
   ```
3. 通知所有協作者重新 clone

> 廢止金鑰是第一步，清除 history 是第二步。順序不可顛倒。

### `npm audit` 發現高風險漏洞

```bash
npm audit
npm audit fix
npm audit fix --force  # 可能有 breaking change，需測試
```

若漏洞在 `devDependencies` 且不影響生產 bundle，可評估接受風險並記錄於此。若在 `dependencies`（前端 bundle 或 Functions），必須修補。
