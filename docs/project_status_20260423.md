# FD Dashboard V7 — SalesView 分析功能增強

**更新日期：2026-04-23**
**基準版本：V7.6（見 project_status_20260422.md）**

---

## 一、本次改動清單

| 項目 | 檔案 | 類型 |
|------|------|------|
| 修正 tsToDateStr timezone bug | `src/stores/dashboard.js` | Bug Fix |
| 新增「業績快訊」分析區塊 | `src/components/views/SalesView.vue` | Feature |
| salesAnalysis 建議行動改為訊號驅動 | `src/components/views/SalesView.vue` | Refactor |
| 每張 O2O 卡片加入「本期建議」 | `src/components/views/SalesView.vue` | Feature |
| 刪除 AI 行動建議全局區塊 | `src/components/views/SalesView.vue` | Cleanup |

---

## 二、Timezone Bug 修正

### 問題

`src/stores/dashboard.js` 的 `tsToDateStr()` 原本使用 UTC 方法：

```js
// 修正前（錯誤）
const y   = d.getUTCFullYear();
const m   = d.getUTCMonth() + 1;
const day = d.getUTCDate();
```

`n-date-picker` 儲存的 timestamp 是本地午夜（UTC+8），轉為 UTC 後日期退一天。選 2026/4/1 → 顯示 2026-03-31。

### 修正

```js
// 修正後（正確）
const y   = d.getFullYear();
const m   = d.getMonth() + 1;
const day = d.getDate();
```

改用本地時間方法，與 `n-date-picker` 產生的 timestamp 基準一致。

> **注意**：此修正影響所有依賴 `p1DateRange` / `activePeriods` 的計算（全部 View）。舊版日期顯示一律比選擇值早一天，現在已對齊。

---

## 三、業績快訊（salesAnalysis）

### 位置

插入於 KPI Cards 與「通路業績監控」表格之間。

### 狀態判定

| 狀態 | 條件 | 顏色 |
|------|------|------|
| 超標成長 | YoY ≥ +10% | 綠 |
| 平穩持平 | -5% ≤ YoY < +10% | 黃 |
| 落後警示 | YoY < -5% | 紅 |
| 資料不足 | 無 YoY 資料 | 灰 |

> YoY 以 `p2`（去年同期）對比 `p1`（當期）計算，數據來源為 `kpi` computed 中的 `revenueYoy`。

### 三欄結構

| 欄 | 內容 |
|----|------|
| 本期概覽 | 3 行文字摘要（含數字，依狀態切換句型）|
| 關鍵訊號 | 最多 6 條，各有 emoji icon，條件觸發 |
| 建議行動 | 最多 4 條，訊號驅動優先，狀態托底補齊 |

### 訊號觸發條件（8 項）

| 條件 | Icon | 說明 |
|------|------|------|
| `revMoM - qtyMoM > +5%` | 💰 | 量價齊升 |
| `revMoM - qtyMoM < -5%` | ⚠️ | 以量換價 |
| `aspMoM ≥ ±5%` | 📈/📉 | 客單價趨勢 |
| `bestCh.yoy ≥ +20%` | 🚀 | 成長引擎通路 |
| `worstCh.yoy ≤ -15%` | 🔴 | 弱勢通路 |
| `topChPct > 35%` | ⚖️ | 單通路集中度 |
| `ecom.yoy - store.yoy > 15%` | 🔄 | O2O 分化 |
| `orderMoM < -15%` | 🛒 | 訂單數驟降 |
| `top1ProductShare > 25%` | 📦 | 商品集中度 |

### 建議行動邏輯（訊號驅動，狀態托底）

```
優先依序插入（觸發才加入）：
  1. orderMoM < -15%      → 排查廣告斷投/流量異常
  2. worstCh.yoy ≤ -15%   → 指名通路診斷
  3. revQtyDiff < -5%     → 停折扣改組合包
  4. aspMoM < -5%（非量換價）→ 配件加購提客單
  5. O2O 分化 > 15%       → 門市預算轉投線上
  6. topChPct > 35%       → 布局第二通路
  7. bestCh.yoy ≥ +20%（< 3條）→ 複製成長通路策略
  8. top1Share > 25%（< 3條）→ 庫存 + 第二主力品
  9. revQtyDiff > 5%（< 3條）→ 量價齊升鞏固

最後：若 actions < 4，補入狀態托底建議（great/ok/bad 各一條）
上限：4 條
```

---

## 四、O2O 卡片「本期建議」（deriveCardActions）

### 設計原則

全局 `salesAnalysis` 建議行動為跨通路視角；`deriveCardActions` 聚焦**單一門市或平台**，使用該卡片自有的數據。

### 函式簽名

```js
function deriveCardActions(card, type)  // type: 'store' | 'ecom'
// returns: string[]，最多 3 條
```

### 觸發邏輯（按優先序）

| 優先 | 條件 | 門市 | 電商 |
|------|------|------|------|
| 1 | yoy ≤ -15% | ✅ | ✅ | 排查流量/排名/競品定價 |
| 2 | yoy ≥ +20% | ✅ | ✅ | 加強備貨避免斷貨 |
| 3 | mom ≤ -15% | ✅ | ✅ | 確認促銷斷檔/廣告衰退 |
| 4 | mom ≥ +30% | ✅ | ✅ | 立即確認庫存水位 |
| 5 | ecomRegionRevenue / storeRevenue > 3x | ✅ | — | 商圈電商需求高，加強線上投放 |
| 5' | ecomRegionRevenue / storeRevenue < 0.5 | ✅ | — | 電商份額低，試行導流活動 |
| 6 | weekTopProduct ≠ monthTopProduct | ✅ | ✅ | 需求轉移信號，調配庫存 |
| 7 | topProducts[0].share > 35%（< 3條）| ✅ | ✅ | 集中度高，培育第二主力品 |
| 8 | topCategories[0] 存在（< 3條）| ✅ | ✅ | 加強陳列（門市）或版位投放（電商）|

### 資料來源對照

| 欄位 | 門市卡片 | 電商卡片 |
|------|----------|----------|
| YoY | `growth.yoy_store` | `growth.yoy_ecom` |
| MoM | `growth.mom_store` | `growth.mom_ecom` |
| 商圈電商對比 | `ecomRegionRevenue` / `storeRevenue` | — |
| 熱銷品轉移 | `weekTopProduct` / `monthTopProduct` | 同左 |
| 商品集中度 | `topProducts[0].share` | 同左 |
| 類別優勢 | `topCategories[0]` | 同左 |

### 位置

各 O2O 卡片最底部，`border-t border-gray-100` 分隔線之下，`v-if` 控制（無觸發訊號則不顯示）。

---

## 五、刪除 AI 行動建議

### 移除項目

- **Template**：`<!-- AI 行動建議卡片 -->` 整個 `<div>` 區塊（含標題、grid、卡片迴圈）
- **Script**：`const aiSuggestions = computed(...)` 整個函式（// 5.3 AI Suggestions）

### 移除原因

`aiSuggestions` 的邏輯是靜態模板（每個通路類別集中就輸出固定句型），不回應實際數字或觸發條件，且與新的 `deriveCardActions` 功能高度重疊。集中移除避免重複訊息。

---

## 六、受影響的 computed / 函式清單

| 函式 / computed | 類型 | 說明 |
|----------------|------|------|
| `tsToDateStr` | 修改 | UTC → local time |
| `salesAnalysis` | 修改（actions 邏輯）| 訊號驅動重構 |
| `deriveCardActions` | 新增 | 取代 aiSuggestions |
| `aiSuggestions` | 刪除 | 由 deriveCardActions 替代 |
