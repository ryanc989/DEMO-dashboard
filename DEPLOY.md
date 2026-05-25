# Deploy

本專案部署至 **Firebase Hosting**（靜態前端）+ **Firebase Cloud Functions**（後端 API）+ **Firebase Storage**（資料快取）。

---

## 前置需求

- Node.js **22**+（Node.js 20 已於 2026-04-30 進入 deprecated）
- Firebase CLI：`npm install -g firebase-tools`
- 已登入：`firebase login`
- 目標 Firebase 專案：`fd-dashboard-c`

---

## 完整部署流程

### 1. 建置前端

```bash
npm install
npm run build
# 輸出至 dist/
```

### 2. 部署前端（Firebase Hosting）

```bash
firebase deploy --only hosting
```

部署後網址：`https://your-demo-project.web.app`

### 3. 部署 Cloud Functions

```bash
cd functions
npm install
cd ..
firebase deploy --only functions
```

部署後 endpoints（asia-east1）：

| Function | invoker | 呼叫者限制 | URL |
|----------|---------|-----------|-----|
| `getSales` | `public` | Firebase ID Token（`@fir-corp.com`）| `https://asia-east1-your-demo-project.cloudfunctions.net/getSales` |
| `getMarketing` | `public` | Firebase ID Token（`@fir-corp.com`）| `https://asia-east1-your-demo-project.cloudfunctions.net/getMarketing` |
| `getEstimates` | `public` | Firebase ID Token（`@fir-corp.com`）| `https://asia-east1-your-demo-project.cloudfunctions.net/getEstimates` |
| `getMetaRaw` | `public` | Firebase ID Token（`@fir-corp.com`）| `https://asia-east1-your-demo-project.cloudfunctions.net/getMetaRaw` |
| `syncSheets` | `public` | Shared secret（`x-sync-secret` Header）| `https://asia-east1-your-demo-project.cloudfunctions.net/syncSheets` |
| `syncSales` | `public` | Shared secret（`x-sync-secret` Header）| `https://asia-east1-your-demo-project.cloudfunctions.net/syncSales` |

`syncSheets` — 清除所有 Storage 快取（含 hist-* 歷史快取），下次請求重新從 Sheets 全量抓取。
`syncSales` — 增量同步當月銷售：Hash 去重 + DataLoss 防呆 + 跨年歸檔。

> **共用驗證機制**：兩個同步端點均使用 shared secret 保護（GAS 無法傳 OIDC token）。
> secret 必須透過 `x-sync-secret` **Header** 傳入，**不接受** URL query 參數（防 Cloud Run access log 洩漏）。
> ```bash
> curl -X POST \
>   -H "x-sync-secret: <SYNC_SECRET>" \
>   https://asia-east1-your-demo-project.cloudfunctions.net/syncSheets
> ```

### 4. 部署 Storage Rules

```bash
firebase deploy --only storage
```

### 5. 一次全部部署

```bash
firebase deploy
```

---

## 環境變數設定（前端）

在專案根目錄建立 `.env.local`（本機開發）或在 CI/CD 中設定：

```
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_MEASUREMENT_ID=
```

詳細說明見 [ENV.md](ENV.md)。

---

## Cloud Functions 認證

Functions 使用 Firebase Admin SDK，以 **Application Default Credentials (ADC)** 自動取得服務帳號權限（在 GCP 環境中無需額外設定，不需要本機金鑰檔案）。

本地測試 Functions 時，使用 gcloud ADC 而非金鑰檔案：

```bash
# 初始化 ADC（僅需執行一次）
gcloud auth application-default login

# 啟動 Functions emulator
firebase functions:shell
```

> **不再使用 `google-credentials.json`**：本機開發應使用 `gcloud auth application-default login` 取得的 ADC token，而非金鑰檔案。若在舊文件或舊腳本中看到 `GOOGLE_APPLICATION_CREDENTIALS=/path/to/google-credentials.json` 的設定，應改用 ADC 模式。

---

## 手動更新資料快取

資料正常由 Apps Script trigger 自動清除快取（呼叫 `syncSheets`），下次前端請求時重新從 Sheets 抓取。

`syncSheets` 使用 shared secret 保護（`invoker: 'public'`），secret 透過 `x-sync-secret` Header 傳入，不接受 URL query 參數。

若需手動強制刷新：

```bash
curl -X POST \
  -H "x-sync-secret: <SYNC_SECRET>" \
  https://asia-east1-your-demo-project.cloudfunctions.net/syncSheets
```

或手動更新本機 JSON 再上傳：

```bash
# 1. 從 Sheets 拉取至 public/data/
SPREADSHEET_ID=xxx GOOGLE_CREDENTIALS_JSON='...' npm run update-data

# 2. 上傳至 Firebase Storage
FIREBASE_STORAGE_BUCKET=your-demo-cache-bucket.firebasestorage.app \
  GOOGLE_CREDENTIALS_JSON='...' npm run upload-data
```

---

## CORS 設定

`functions/index.js` 白名單：

```
https://your-demo-project.web.app
http://localhost:5173
http://localhost:4173
http://localhost:5000
```

若新增自訂網域，需同步更新 `ALLOWED_ORIGINS`。

---

## Firebase Hosting 設定重點（firebase.json）

- `public: "dist"` — 部署 Vite 建置輸出
- SPA rewrite：所有路由指向 `index.html`
- `ignore` 排除 `data/**`、`*.csv`、`real-*.json`（避免原始資料被部署）

---

## 上線安全設定

### 環境變數與金鑰管理

**原則：所有機密只存在兩個地方：CI/CD secret store 或本機本人電腦。**

| 機密 | 正確存放 | 絕對禁止 |
|------|---------|---------|
| `GOOGLE_CREDENTIALS_JSON` | GitHub Actions Secret / CI secret | commit 至 git、寫入 `.env` 並 push |
| `google-credentials.json` | 本機根目錄（.gitignore）| 任何雲端儲存空間、Slack、Email |
| `.env.local` | 本機（.gitignore）| 任何公開或共享位置 |

上線前確認清單：
```bash
# 確認敏感檔案未被追蹤
git status --short | grep -E "google-credentials|\.env"

# 確認 .gitignore 有效
git check-ignore -v google-credentials.json
git check-ignore -v .env.local
```

### Firebase Security Rules 上線前驗證

每次異動 `storage.rules` 前，先在 Firebase Console 的 Rules Playground 驗證以下情境：

| 情境 | 預期結果 |
|------|---------|
| 未登入讀取 `cache/sales.json` | **拒絕** |
| 已登入（gmail.com）讀取 `cache/sales.json` | **拒絕**（2026-04-16 強化後，`cache/*` 需 `@fir-corp.com`）|
| 已登入（fir-corp.com，已驗證）讀取 `cache/sales.json` | **允許** |
| 已登入（gmail.com）讀取 `data/real-sales.json` | **拒絕** |
| 已登入（fir-corp.com，已驗證）讀取 `data/real-sales.json` | **允許** |
| 已登入（fir-corp.com，**未驗證 email**）讀取任何路徑 | **拒絕** |
| 任何人寫入任何路徑 | **拒絕** |

部署 rules 後立即以上述情境再次驗證：

```bash
firebase deploy --only storage
# 接著在 Firebase Console → Storage → Rules → Playground 手動測試
```

### HTTPS 與網域

- Firebase Hosting 強制 HTTPS，無需額外設定。
- 若使用自訂網域，在 Firebase Console → Hosting → 新增自訂網域，Firebase 會自動佈建 SSL 憑證（Let's Encrypt）。
- 自訂網域上線後同步更新：
  1. `functions/index.js` 的 `ALLOWED_ORIGINS`（CORS 白名單）
  2. Firebase Console → Authentication → Authorized domains

### Cloud Functions 存取限制

**2026-04-16 更新後的架構**：

| Function | invoker | 身分驗證機制 |
|----------|---------|-------------|
| `getSales` | `public` | 應用層 `requireFirCorpUser()`：驗證 Firebase ID Token + `@fir-corp.com` 網域過濾 |
| `getMarketing` | `public` | 同上 |
| `getEstimates` | `public` | 同上 |
| `getMetaRaw` | `public` | 同上 |
| `syncSheets` | `public` | Shared secret（`x-sync-secret` Header）+ User-Agent 來源檢查 |

`syncSheets` 使用 `invoker: 'public'` 以相容 Google Apps Script（GAS 無法使用 OIDC token）。secret 僅接受 Header 傳入，非 GAS 來源且 secret 不正確回傳 `403`；secret 不符回傳 `401`。

### Service Account 最小權限原則

部署使用的 Service Account 應只授予必要權限：

```
roles/storage.objectAdmin   ← 限縮至 your-demo-cache-bucket bucket
Google Sheets API scope: spreadsheets.readonly
```

在 GCP Console → IAM 確認 Service Account **不持有** `roles/editor` 或 `roles/owner`。

### 定期維護項目

| 週期 | 項目 |
|------|------|
| 每次部署前 | `npm audit`，修補 high / critical 漏洞 |
| 每季 | 輪換 Service Account 金鑰（舊金鑰立即停用）|
| 有人員異動時 | 立即從 `ALLOWED_DOMAINS` 移除或在 Firebase Auth 停用該使用者帳號 |
| 每半年 | 檢視 GCP IAM 確認無多餘權限 |
# ⚠️ Demo/Staging 專案警示

本 repository 目前是 **demo/staging clone**，不得使用或覆蓋 production 資源。  
本檔內容保留為歷史/production 參考，**不應作為此專案的部署流程**。

- 禁用的 Firebase 專案：`fd-dashboard-c`、`fir-overview-44ffe`
- 請改用 demo/staging 部署文件：[`DEPLOY_DEMO.md`](/c:/Users/User/DEMO-dashboard/DEPLOY_DEMO.md)
- 預設資料模式應為 `VITE_DATA_MODE=mock`
