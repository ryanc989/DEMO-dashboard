# ApexCharts 遷移紀錄（2026-04-28）

## 背景與動機

原專案全面使用 ECharts 6。ECharts 為命令式 API，在 Vue 3 Composition API + `v-show` 架構下需要手動管理：`echarts.init()` → `setOption()` → `dispose()` → `window resize` 監聽，boilerplate 多且容易遺漏造成記憶體洩漏。

ApexCharts（`vue3-apexcharts`）採宣告式元件，reactive props 自動驅動更新，且自行管理生命週期，更適合目前的 Vue 3 架構。

---

## 已安裝套件

```json
// package.json
"apexcharts": "^5.10.6",
"vue3-apexcharts": "^1.11.1"
```

全局註冊於 `src/main.js`：
```js
import VueApexCharts from 'vue3-apexcharts'
app.use(VueApexCharts)   // 全局元件 <apexchart>
```

ECharts（`"echarts": "^6.0.0"`）目前仍保留，待全部組件遷移完畢後移除。

---

## 已遷移組件（2026-04-28）

| 組件 | 圖表類型 | 說明 |
|------|---------|------|
| `SalesTrendChart.vue` | area | 業績趨勢折線圖，支援日/週/月顆粒度切換，多通路 stacked area |
| `MarketingTrendChart.vue` | bar（兩個） | 廣告花費通路排行 + 廣告類型戰略分析 |
| `ChannelPenetrationChart.vue` | bar | 通路滲透圖（MarketView） |
| `AdEfficiencyView.vue`（雙軸圖） | bar + line（mixed） | 業績 vs 廣告費 / 廣告佔比，bar 兩條 + line 一條 |

`useSalesLogic.js` 的 chart option 產生邏輯也同步從 ECharts 格式改為 ApexCharts 格式（`{ series: [], chartOptions: {} }`）。

---

## 尚未遷移（仍使用 ECharts）

| 組件 | 圖表類型 |
|------|---------|
| `SalesView.vue` | 不明（直接在 view 內） |
| `ProductView/ComparisonOverview.vue` | bar / line |
| `ProductView/ProductAnalysisCard.vue` | bar / line |
| `MarketView.vue` | bar |
| `MarketView/MarketRankingCard.vue` | bar |
| `MarketingView/AdDetailTable.vue` | bar |

---

## 架構差異對照

### Template 寫法

**ECharts（舊）**
```html
<div ref="chartEl" style="width:100%; height:340px;"></div>
```

**ApexCharts（新）**
```html
<div ref="containerRef">
  <apexchart
    ref="chartRef"
    type="bar"
    height="340"
    width="100%"
    :options="chartOptions"
    :series="chartSeries"
  />
</div>
```

### 生命週期

**ECharts（舊）**
```js
let chart = null
onMounted(() => {
  chart = echarts.init(chartEl.value)
  chart.setOption(options)
  window.addEventListener('resize', () => chart?.resize())
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
  chart?.dispose()
  chart = null
})
// data 變化時需要 watch → chart.setOption(newOptions)
```

**ApexCharts（新）**
```js
const chartRef = ref(null)
const containerRef = ref(null)
// options / series 為 computed → reactive 自動更新，不需要 watch
// 不需要 dispose()，不需要 window resize 監聽
onBeforeUnmount(() => {
  resizeObserver?.disconnect()
})
```

### v-show 兼容（ApexCharts 特有問題）

DashboardView 以 `v-show` 切換 view，被隱藏時容器寬度歸零，重新顯示時 ApexCharts 不會自動重繪。

解法：用 `ResizeObserver` 偵測寬度 `0 → 非零`，手動觸發重繪：

```js
let resizeObserver = null
let lastWidth = 0

onMounted(() => {
  resizeObserver = new ResizeObserver((entries) => {
    const width = entries[0]?.contentRect.width ?? 0
    if (width > 0 && lastWidth === 0) {
      chartRef.value?.chart?.updateOptions({}, false, false)
    }
    lastWidth = width
  })
  resizeObserver.observe(containerRef.value)
})
onBeforeUnmount(() => resizeObserver?.disconnect())
```

### Tooltip 自訂格式

**ECharts（舊）**
```js
tooltip: {
  trigger: 'axis',
  formatter(params) {
    return params.map(p => `${p.marker}${p.seriesName}：NT$ ${p.value.toLocaleString('zh-TW')}`).join('<br/>')
  }
}
```

**ApexCharts（新）**
```js
function buildApexTooltip({ series, dataPointIndex, w }) {
  const total = series.reduce((s, arr) => s + (arr[dataPointIndex] || 0), 0)
  const rows = series.map((arr, i) => {
    const name = w.globals.seriesNames[i]
    return `<div>${name}：NT$ ${(arr[dataPointIndex] || 0).toLocaleString('zh-TW')}</div>`
  })
  return `<div class="apx-tooltip">${rows.join('')}<b>合計：NT$ ${total.toLocaleString('zh-TW')}</b></div>`
}
// 在 chartOptions 中：
tooltip: { shared: true, intersect: false, custom: buildApexTooltip }
```

### Mixed Chart（bar + line）

**ApexCharts** 在 `series` 層級設定 `type`，`chart.type` 設為 `'bar'`（主圖預設類型）：

```js
const chartSeries = computed(() => [
  { name: '總業績',   type: 'bar',  data: [...] },
  { name: '廣告費',   type: 'bar',  data: [...] },
  { name: '廣告佔比%', type: 'line', data: [...] },
])
const chartOptions = computed(() => ({
  chart: { type: 'bar' },
  stroke: { width: [0, 0, 2] },   // bar 無邊框，line 寬度 2
  yaxis: [
    { title: { text: 'NT$' } },
    { title: { text: 'NT$' }, show: false },
    { opposite: true, title: { text: '%' }, labels: { formatter: v => `${v}%` } },
  ],
}))
```

---

## 注意事項

1. `echarts` 套件尚未從 `package.json` 移除，待全部組件遷移後一次刪除。
2. 新圖表一律使用 ApexCharts，不引入 `echarts`。
3. ApexCharts 的 `animations: { enabled: false }` 建議預設關閉，避免大資料集渲染卡頓。
4. ApexCharts `toolbar: { show: false }` 預設隱藏工具列，避免使用者誤操作下載 SVG。
