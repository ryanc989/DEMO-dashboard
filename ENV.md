# Environment Variables

## 前端（Vite / `.env`）

以 `VITE_` 為前綴，會被打包進瀏覽器 bundle，**不可放機密資訊**。

> **Demo 專案注意**：本機開發使用 `.env`（已在 `.gitignore` 排除）。`VITE_DATA_MODE=mock` 是安全預設，**不可改為 `live`** 除非明確進行 staging 測試。Firebase 專案必須使用 demo/staging 專案，**絕對不可**指向正式專案 `fd-dashboard-c` 或 `fir-overview-44ffe`。

| 變數名稱 | 必要 | 說明 |
|---------|------|------|
| `VITE_DATA_MODE` | ✅ | `mock`（預設）或 `live`；mock 模式從 `public/mock-*.json` 讀取，不呼叫 Cloud Functions |
| `VITE_MOCK_SCENARIO` | 選填 | mock 情境，目前值為 `tw-saas` |
| `VITE_DEMO_CURRENT_DATE` | 選填 | mock 模式下的「今天」，格式 `YYYY-MM-DD`，用於期間計算 |
| `VITE_FUNCTIONS_BASE_URL` | 選填 | Cloud Functions 基底 URL，`live` 模式必填；`mock` 模式留空 |
| `VITE_FIREBASE_API_KEY` | ✅ | Firebase Web API Key（非機密，Firebase Console 公開）|
| `VITE_FIREBASE_AUTH_DOMAIN` | ✅ | Firebase Auth 網域，格式 `<project>.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | ✅ | Firebase 專案 ID（demo 專案：`vistaboard-demo`）|
| `VITE_FIREBASE_STORAGE_BUCKET` | ✅ | Storage bucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | ✅ | Firebase Cloud Messaging Sender ID |
| `VITE_FIREBASE_APP_ID` | ✅ | Firebase App ID |
| `VITE_FIREBASE_MEASUREMENT_ID` | 選填 | Firebase Analytics Measurement ID（`G-XXXXXXXX`）；**留空則完全停用 Analytics**，不會向任何 GA4 串流送出資料 |

取得方式：Firebase Console → 專案設定 → 你的應用程式 → Firebase SDK 設定。

**Analytics 行為**：`src/firebase/config.js` 只在 `measurementId` 有值時才初始化 `getAnalytics()`。若不需要追蹤（例如本機開發、純 mock 演示），將 `VITE_FIREBASE_MEASUREMENT_ID` 留空即可確保不發出任何 GA 請求。

### `.env` 範例（demo 本機開發）

```ini
VITE_DATA_MODE=mock
VITE_MOCK_SCENARIO=tw-saas
VITE_DEMO_CURRENT_DATE=2026-05-25
VITE_FUNCTIONS_BASE_URL=

VITE_FIREBASE_API_KEY=AIzaSy...
VITE_FIREBASE_AUTH_DOMAIN=vistaboard-demo.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=vistaboard-demo
VITE_FIREBASE_STORAGE_BUCKET=vistaboard-demo.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=000000000000
VITE_FIREBASE_APP_ID=1:000000000000:web:abc123
VITE_FIREBASE_MEASUREMENT_ID=G-XXXXXXXX
```

`.env` 已在 `.gitignore` 排除，**不可 commit**。

---

## 後端腳本（Node.js scripts/）

下列環境變數供 `scripts/fetchSheetsData.js` 與 `scripts/uploadToStorage.js` 使用，在 CI/CD 中以 secret 注入；本機開發使用 gcloud ADC。

| 變數名稱 | 必要 | 說明 |
|---------|------|------|
| `GOOGLE_CREDENTIALS_JSON` | CI 必要 | Service Account JSON 的**完整字串**（非檔案路徑），僅用於 CI/CD 環境 |
| `FIREBASE_STORAGE_BUCKET` | ✅ | 上傳目標 bucket 名稱，例如 `your-demo-cache-bucket.firebasestorage.app` |
| `SPREADSHEET_ID` | ✅ | Google Sheets ID，必須由環境變數提供 |

### 本機開發：使用 Application Default Credentials（ADC）

**不再使用 `google-credentials.json` 金鑰檔案**。本機開發改用 gcloud ADC：

```bash
# 初始化 ADC（僅需執行一次，token 由 Google CLI 自動管理與刷新）
gcloud auth application-default login

# 此後直接執行腳本，無需設定任何環境變數
npm run update-data
```

ADC 的優點：
- Token 不以檔案形式落地於專案目錄，無意外 commit 風險
- Google CLI 自動處理 token 刷新，無需管理金鑰有效期
- 與 CI/CD 環境（使用 `GOOGLE_CREDENTIALS_JSON`）的切換完全透明

---

## Cloud Functions（functions/）

Functions 部署於 GCP，透過 **Application Default Credentials** 自動取得服務帳號權限，無需額外環境變數設定。

`SPREADSHEET_ID` 與 `BUCKET_NAME` 目前 hardcode 於 `functions/index.js`：

```js
const SPREADSHEET_ID = process.env.SPREADSHEET_ID;
const BUCKET_NAME    = process.env.FIREBASE_STORAGE_BUCKET;
```

---

## 敏感程度分類

### 可以進版控（非機密）

| 變數 / 檔案 | 理由 |
|------------|------|
| `VITE_FIREBASE_API_KEY` | Firebase 設計為公開，安全性由 Security Rules 提供，非 API Key |
| `VITE_FIREBASE_AUTH_DOMAIN` | 公開網域識別，無機密性 |
| `VITE_FIREBASE_PROJECT_ID` | 專案識別，無機密性 |
| `VITE_FIREBASE_STORAGE_BUCKET` | bucket 名稱，存取控制由 Security Rules 負責 |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | 公開識別碼 |
| `VITE_FIREBASE_APP_ID` | 公開識別碼 |
| `VITE_FIREBASE_MEASUREMENT_ID` | Analytics 識別碼，公開 |

> 上述 `VITE_*` 變數會被 Vite 打包進前端 bundle，任何人開啟 DevTools 均可看到。這是 Firebase Web SDK 的設計預期，不構成安全風險，但仍建議以 `.env.local` 管理以利不同環境切換。

### 絕對不可進版控（高度機密）

| 變數 / 檔案 | 風險說明 |
|------------|---------|
| `GOOGLE_CREDENTIALS_JSON`（完整 JSON 字串）| 等同 Service Account 私鑰，一旦外洩可無限制存取 GCP 資源 |
| `google-credentials.json`（本機金鑰檔）| 同上。**本機開發應改用 ADC（`gcloud auth application-default login`），不再需要此檔案** |
| `.env.local` / `.env.*.local` | 可能包含上述機密或其他本機設定 |
| `public/data/real-*.json` | 含真實銷售與廣告數字，屬公司機密 |
| `public/data/*.csv` | 原始業務資料，含地址、金額、通路明細 |

---

## 版控防護設定

### .gitignore 必要項目

確認以下項目已在 `.gitignore`：

```gitignore
# 機密金鑰
google-credentials.json
.env.local
.env.*.local

# 業務資料（不部署至 Hosting，不進版控）
public/data/real-*.json
public/data/*.csv

# Firebase 部署產物
dist/
.firebase/
```

### Git Pre-commit Hook（自動攔截機密檔案）

專案已在 `.git/hooks/pre-commit` 安裝防護腳本，每次執行 `git commit` 前自動檢查，阻止 `google-credentials.json` 與 `.env` 被意外提交：

```bash
# .git/hooks/pre-commit（已自動安裝）
#!/bin/sh
BLOCKED_FILES="google-credentials.json .env"
for f in $BLOCKED_FILES; do
  if git diff --cached --name-only | grep -qF "$f"; then
    echo "❌ [pre-commit] 禁止 commit 敏感檔案：$f"
    echo "   請執行：git restore --staged $f"
    exit 1
  fi
done
```

若在新機器上 clone 專案，hook 不會自動複製，需手動安裝：

```bash
# 重新安裝 pre-commit hook
cp .git/hooks/pre-commit.sample .git/hooks/pre-commit 2>/dev/null || true
# 或直接建立（參考上方腳本內容）
chmod +x .git/hooks/pre-commit
```

### 防止意外 commit 的 CI 事前檢查

建議在 CI 加入以下檢查，阻止機密進入 PR：

```bash
# 確認無機密檔案被追蹤
if git ls-files | grep -qE "google-credentials\.json|real-.*\.json|\.csv$"; then
  echo "ERROR: 機密或業務資料檔案被 git 追蹤，請立即移除"
  exit 1
fi
```

### 萬一 Service Account 金鑰外洩

1. **立即**在 GCP Console → IAM → Service Accounts → 找到對應帳號 → 停用或刪除該金鑰
2. 產生新金鑰並更新 CI secret；本機開發維持使用 ADC
3. 確認 GCP 稽核日誌（Cloud Audit Logs）無異常使用記錄
4. 若金鑰已 commit 進 git history，需用 `git filter-repo` 清除 history 並強制推送（需所有協作者重新 clone）

---

## 敏感檔案清單（務必在 .gitignore 中排除）

```
.env.local
.env.*.local
google-credentials.json
public/data/real-*.json
public/data/*.csv
```
