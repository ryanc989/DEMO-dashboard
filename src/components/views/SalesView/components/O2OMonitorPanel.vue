<template>
  <div ref="rootEl" class="mt-10 border-t-2 border-blue-200 pt-8">

    <!-- Tab 切換：門市分析 / 電商分析 -->
    <div class="flex items-center gap-4 mb-6">
      <h2 class="text-xl font-bold text-gray-800 flex items-center gap-2">
        <span class="inline-block w-1.5 h-6 bg-blue-500 rounded-full"></span>
        O2O 通路監控
      </h2>
      <div class="flex gap-1 bg-gray-100 rounded-lg p-0.5">
        <button
          class="px-4 py-1.5 text-sm rounded-md transition-colors"
          :class="tab === 'store' ? 'bg-white text-blue-700 font-semibold shadow-sm' : 'text-gray-500 hover:text-gray-700'"
          @click="$emit('update:tab', 'store')"
        >
          O2O 門市分析
        </button>
        <button
          class="px-4 py-1.5 text-sm rounded-md transition-colors"
          :class="tab === 'ecom' ? 'bg-white text-blue-700 font-semibold shadow-sm' : 'text-gray-500 hover:text-gray-700'"
          @click="$emit('update:tab', 'ecom')"
        >
          O2O 電商分析
        </button>
      </div>
      <span class="text-sm text-gray-400">
        共 {{ tab === 'store' ? storeCards.length : ecomCards.length }} 個{{ tab === 'store' ? '門市' : '平台' }}
      </span>
    </div>

    <!-- ========== 門市卡片 ========== -->
    <template v-if="tab === 'store'">
      <div class="grid grid-cols-1 gap-6 mb-6">
        <div
          v-for="card in storeCards"
          :key="card.storeName"
          class="bg-white rounded-lg shadow-md border border-gray-100 overflow-hidden"
        >
          <!-- 卡片 Header：門市名 + 地區 + 健康標籤 -->
          <div class="px-5 pt-4 pb-3 flex items-start justify-between border-b border-gray-100">
            <div>
              <h3 class="text-lg font-bold text-gray-800">{{ card.storeName }}</h3>
              <span class="text-sm text-gray-400">{{ card.city }}</span>
            </div>
            <span
              class="text-xs px-2.5 py-1 rounded-full font-medium border"
              :class="card.healthTag === '良好' ? 'bg-green-50 text-green-700 border-green-200' : card.healthTag === '待改善' ? 'bg-orange-50 text-orange-700 border-orange-200' : 'bg-gray-50 text-gray-500 border-gray-200'"
            >
              {{ card.healthTag }}
            </span>
          </div>

          <!-- 雙欄主體：左=績效+主力商品 / 右=通路洞察 -->
          <div class="px-5 pt-4 grid grid-cols-1 lg:grid-cols-2 gap-4 lg:items-stretch">

            <!-- ===== 左欄：績效 + 主力商品 ===== -->
            <div class="grid gap-4 h-full lg:grid-rows-2">
              <!-- KPI 概要 -->
              <div>
                <h4 class="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-1.5">
                  <span class="w-1 h-3.5 rounded-sm bg-emerald-400"></span>門市營收
                </h4>
                <div class="flex items-start justify-between flex-wrap gap-x-4 gap-y-1">
                  <div class="text-2xl font-bold text-gray-800 leading-none">${{ card.storeRevenue.toLocaleString() }}</div>
                  <div class="text-right cursor-default" title="同商圈（同縣市）內，所有電商平台的銷售額合計">
                    <div class="text-xs text-gray-400 mb-0.5">電商商圈營收 ⓘ</div>
                    <div class="text-sm font-semibold text-gray-600">${{ card.ecomRegionRevenue.toLocaleString() }}</div>
                  </div>
                </div>
                <div class="flex gap-3 mt-2">
                  <span
                    class="text-xs cursor-default"
                    :class="pillClass(card.growth.mom_store)"
                    :title="pillTooltip('MoM', card.growth.periods)"
                  >
                    <span class="text-slate-400" style="font-size:10px">[M]</span>
                    {{ pillNum(card.growth.mom_store) }}
                  </span>
                  <span
                    class="text-xs cursor-default"
                    :class="pillClass(card.growth.yoy_store)"
                    :title="pillTooltip('YoY', card.growth.periods)"
                  >
                    <span class="text-slate-400" style="font-size:10px">[Y]</span>
                    {{ pillNum(card.growth.yoy_store) }}
                  </span>
                </div>
              </div>

              <!-- 週熱銷 / 月熱銷 -->
              <div class="grid grid-cols-2 gap-3">
                <div class="bg-blue-50 rounded-lg p-3 cursor-default" title="篩選期間末 7 天內，門市銷售數量最高的商品（排除服務費、運費等非商品項目，且單價需大於 $500）">
                  <div class="text-xs text-blue-500 mb-0.5">週熱銷 <span class="text-blue-300">ⓘ</span></div>
                  <div class="text-sm font-semibold text-blue-700 line-clamp-2 leading-snug" :title="card.weekTopProduct">{{ card.weekTopProduct }}</div>
                </div>
                <div class="bg-indigo-50 rounded-lg p-3 cursor-default" title="篩選期間末 30 天內，門市銷售數量最高的商品（排除服務費、運費等非商品項目，且單價需大於 $500）">
                  <div class="text-xs text-indigo-500 mb-0.5">月熱銷 <span class="text-indigo-300">ⓘ</span></div>
                  <div class="text-sm font-semibold text-indigo-700 line-clamp-2 leading-snug" :title="card.monthTopProduct">{{ card.monthTopProduct }}</div>
                </div>
              </div>

              <!-- 門市熱銷商品 -->
              <div>
                <h4 class="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-1.5">
                  <span class="w-1 h-3.5 rounded-sm bg-blue-400"></span>門市熱銷商品
                </h4>
                <table class="w-full text-xs table-fixed">
                  <colgroup>
                    <col style="width:48%" /><col style="width:22%" /><col style="width:12%" /><col style="width:18%" />
                  </colgroup>
                  <thead>
                    <tr class="text-gray-400 border-b">
                      <th class="text-left py-1.5 font-medium">商品名稱</th>
                      <th class="text-right py-1.5 font-medium">營收</th>
                      <th class="text-right py-1.5 font-medium">數量</th>
                      <th class="text-right py-1.5 font-medium">佔比</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="p in card.topProducts" :key="p.code" class="border-b border-gray-50">
                      <td class="py-1.5 text-gray-700 truncate" :title="p.name">{{ p.name }}</td>
                      <td class="py-1.5 text-right text-gray-600">${{ p.revenue.toLocaleString() }}</td>
                      <td class="py-1.5 text-right text-gray-600">{{ p.qty }}</td>
                      <td class="py-1.5 text-right text-gray-600">{{ p.share }}%</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <!-- ===== 右欄：通路洞察 ===== -->
            <div class="grid gap-4 h-full lg:grid-rows-2">
              <!-- 商圈分佈 -->
              <div>
                <h4 class="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-1.5 cursor-default" title="依送貨地址縣市統計，門市 + 同商圈電商的合計銷售額分佈">
                  <span class="w-1 h-3.5 rounded-sm bg-amber-400"></span>商圈分佈 ⓘ
                </h4>
                <!-- TOP3 城市 + 主力類別 -->
                <div class="mb-2 space-y-1.5" v-if="card.regionCategoryInsights?.length">
                  <div
                    v-for="(insight, i) in card.regionCategoryInsights"
                    :key="insight.city"
                    class="flex items-center justify-between text-xs rounded-lg px-2 py-1.5 cursor-default"
                    :class="[
                      i === 0 ? 'bg-amber-50 border border-amber-200' :
                      i === 1 ? 'bg-slate-50 border border-slate-200' :
                                'bg-orange-50 border border-orange-200'
                    ]"
                    :title="`${insight.city} 銷售額佔比 ${insight.share}%，最熱銷類別為「${insight.topCategory}」`"
                  >
                    <span
                      class="font-semibold"
                      :class="i === 0 ? 'text-amber-700' : i === 1 ? 'text-slate-600' : 'text-orange-700'"
                    >{{ insight.medal }} {{ insight.city }} {{ insight.share }}%</span>
                    <span class="text-gray-400 ml-2">主力：<span
                      class="font-medium"
                      :class="i === 0 ? 'text-amber-600' : i === 1 ? 'text-slate-500' : 'text-orange-600'"
                    >{{ insight.topCategory }}</span></span>
                  </div>
                </div>
                <!-- 其餘城市 tag cloud（低調灰色，固定長度多的收折） -->
                <div class="flex flex-wrap gap-1.5">
                  <span
                    v-for="tag in visibleRegionTags(card, card.storeName)"
                    :key="tag.region"
                    class="inline-block px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-500 border border-gray-200"
                  >
                    {{ tag.region }} {{ tag.share }}%
                  </span>
                  <button
                    v-if="hiddenRegionCount(card) > 0 && !expandedRegions.has(card.storeName)"
                    type="button"
                    class="inline-block px-2 py-0.5 rounded-full text-xs bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100"
                    @click="toggleRegion(card.storeName)"
                  >+{{ hiddenRegionCount(card) }} 更多</button>
                  <button
                    v-if="expandedRegions.has(card.storeName)"
                    type="button"
                    class="inline-block px-2 py-0.5 rounded-full text-xs bg-gray-50 text-gray-400 border border-gray-200 hover:bg-gray-100"
                    @click="toggleRegion(card.storeName)"
                  >收合</button>
                </div>
              </div>

              <!-- 門市熱銷類別 TOP5 -->
              <div v-if="card.topCategories?.length">
                <h4 class="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-1.5 cursor-default" title="篩選期間內，依銷售額排名的 TOP5 產品類別（來源：RAW 資料 D 欄）">
                  <span class="w-1 h-3.5 rounded-sm bg-violet-400"></span>門市熱銷類別 ⓘ
                </h4>
                <div class="space-y-1.5">
                  <div
                    v-for="cat in card.topCategories"
                    :key="cat.category"
                    class="flex items-center justify-between text-xs"
                  >
                    <span class="text-gray-700 truncate flex-1">{{ cat.category }}</span>
                    <span class="text-violet-600 font-medium ml-2 whitespace-nowrap">${{ cat.revenue.toLocaleString() }} · {{ cat.share }}%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 本期建議（全寬 footer） -->
          <div class="px-5 pb-4 border-t border-gray-100 pt-3 mt-4" v-if="deriveCardActions(card, 'store').length">
            <h4 class="text-sm font-semibold text-gray-600 mb-2">本期建議</h4>
            <ul class="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-1.5">
              <li v-for="(action, i) in deriveCardActions(card, 'store')" :key="i" class="flex items-start gap-2 text-xs text-gray-700">
                <span class="shrink-0 mt-0.5 w-4 h-4 rounded-full flex items-center justify-center text-xs font-bold bg-blue-50 text-blue-600 border border-blue-200">{{ i + 1 }}</span>
                <span class="leading-5">{{ action }}</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </template>

    <!-- ========== 電商卡片 ========== -->
    <template v-if="tab === 'ecom'">
      <div class="grid grid-cols-1 gap-6 mb-6">
        <div
          v-for="card in ecomCards"
          :key="card.platformKey"
          class="bg-white rounded-lg shadow-md border border-gray-100 overflow-hidden"
        >

          <!-- ===== Others 匯總卡片（簡化版）===== -->
          <template v-if="card.isOthersGroup">
            <div class="px-5 pt-4 pb-3 flex items-start justify-between bg-slate-50 border-b border-slate-100">
              <div>
                <h3 class="text-lg font-bold text-gray-700">其他通路</h3>
                <span class="text-xs text-gray-400">共 {{ card.channelCount }} 個通路（未達分群門檻）</span>
              </div>
              <span class="text-xs px-2.5 py-1 rounded-full font-medium border bg-slate-100 text-slate-500 border-slate-200">匯總</span>
            </div>
            <div class="px-5 py-4 space-y-4">
              <div class="grid grid-cols-2 gap-4">
                <div class="bg-gray-50 rounded-lg p-3">
                  <div class="text-xs text-gray-400 mb-1">總銷售額</div>
                  <div class="text-base font-bold text-gray-800">${{ card.platformRevenue.toLocaleString() }}</div>
                </div>
                <div class="bg-gray-50 rounded-lg p-3">
                  <div class="text-xs text-gray-400 mb-1">MoM 成長率</div>
                  <div
                    class="text-base font-bold"
                    :class="pillClass(card.growth.mom_ecom)"
                  >{{ pillNum(card.growth.mom_ecom) }}</div>
                </div>
              </div>
              <div v-if="card.channelLabels?.length" class="flex flex-wrap gap-1.5">
                <span
                  v-for="label in card.channelLabels"
                  :key="label"
                  class="inline-block px-2 py-0.5 rounded-full text-xs bg-slate-100 text-slate-500 border border-slate-200"
                >{{ label }}</span>
              </div>
            </div>
          </template>

          <!-- ===== 一般電商卡片 ===== -->
          <template v-else>
          <!-- 卡片 Header -->
          <div class="px-5 pt-4 pb-3 flex items-start justify-between border-b border-gray-100">
            <div>
              <h3 class="text-lg font-bold text-gray-800">{{ card.platformLabel }}</h3>
            </div>
            <span
              class="text-xs px-2.5 py-1 rounded-full font-medium border"
              :class="card.healthTag === '良好' ? 'bg-green-50 text-green-700 border-green-200' : card.healthTag === '待改善' ? 'bg-orange-50 text-orange-700 border-orange-200' : 'bg-gray-50 text-gray-500 border-gray-200'"
            >
              {{ card.healthTag }}
            </span>
          </div>

          <!-- 雙欄主體：左=績效+主力商品 / 右=通路洞察 -->
          <div class="px-5 pt-4 grid grid-cols-1 lg:grid-cols-2 gap-4 lg:items-stretch">

            <!-- ===== 左欄：績效 + 主力商品 ===== -->
            <div class="grid gap-4 h-full lg:grid-rows-2">
              <!-- KPI -->
              <div>
                <h4 class="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-1.5">
                  <span class="w-1 h-3.5 rounded-sm bg-emerald-400"></span>平台營收
                </h4>
                <div class="flex items-end justify-between flex-wrap gap-x-4 gap-y-1">
                  <div class="text-2xl font-bold text-gray-800 leading-none">${{ card.platformRevenue.toLocaleString() }}</div>
                  <div class="text-right text-xs text-gray-500 space-y-0.5">
                    <div>銷售數量 <span class="font-semibold text-gray-700">{{ card.platformQty.toLocaleString() }}</span></div>
                    <div>客單價 <span class="font-semibold text-gray-700">${{ card.avgPrice.toLocaleString() }}</span></div>
                  </div>
                </div>
                <div class="flex gap-3 mt-2">
                  <span
                    class="text-xs cursor-default"
                    :class="pillClass(card.growth.mom_ecom)"
                    :title="pillTooltip('MoM', card.growth.periods)"
                  >
                    <span class="text-slate-400" style="font-size:10px">[M]</span>
                    {{ pillNum(card.growth.mom_ecom) }}
                  </span>
                  <span
                    class="text-xs cursor-default"
                    :class="pillClass(card.growth.yoy_ecom)"
                    :title="pillTooltip('YoY', card.growth.periods)"
                  >
                    <span class="text-slate-400" style="font-size:10px">[Y]</span>
                    {{ pillNum(card.growth.yoy_ecom) }}
                  </span>
                </div>
              </div>

              <!-- 週熱銷 / 月熱銷 -->
              <div class="grid grid-cols-2 gap-3">
                <div class="bg-blue-50 rounded-lg p-3 cursor-default" title="篩選期間末 7 天內，平台銷售數量最高的商品（排除服務費、運費等非商品項目，且單價需大於 $500）">
                  <div class="text-xs text-blue-500 mb-0.5">週熱銷 <span class="text-blue-300">ⓘ</span></div>
                  <div class="text-sm font-semibold text-blue-700 line-clamp-2 leading-snug" :title="card.weekTopProduct">{{ card.weekTopProduct }}</div>
                </div>
                <div class="bg-indigo-50 rounded-lg p-3 cursor-default" title="篩選期間末 30 天內，平台銷售數量最高的商品（排除服務費、運費等非商品項目，且單價需大於 $500）">
                  <div class="text-xs text-indigo-500 mb-0.5">月熱銷 <span class="text-indigo-300">ⓘ</span></div>
                  <div class="text-sm font-semibold text-indigo-700 line-clamp-2 leading-snug" :title="card.monthTopProduct">{{ card.monthTopProduct }}</div>
                </div>
              </div>

              <!-- 平台熱銷商品 -->
              <div>
                <h4 class="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-1.5">
                  <span class="w-1 h-3.5 rounded-sm bg-blue-400"></span>平台熱銷商品
                </h4>
                <table class="w-full text-xs table-fixed">
                  <colgroup>
                    <col style="width:48%" /><col style="width:22%" /><col style="width:12%" /><col style="width:18%" />
                  </colgroup>
                  <thead>
                    <tr class="text-gray-400 border-b">
                      <th class="text-left py-1.5 font-medium">商品名稱</th>
                      <th class="text-right py-1.5 font-medium">營收</th>
                      <th class="text-right py-1.5 font-medium">數量</th>
                      <th class="text-right py-1.5 font-medium">佔比</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="p in card.topProducts" :key="p.code" class="border-b border-gray-50">
                      <td class="py-1.5 text-gray-700 truncate" :title="p.name">{{ p.name }}</td>
                      <td class="py-1.5 text-right text-gray-600">${{ p.revenue.toLocaleString() }}</td>
                      <td class="py-1.5 text-right text-gray-600">{{ p.qty }}</td>
                      <td class="py-1.5 text-right text-gray-600">{{ p.share }}%</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <!-- ===== 右欄：通路洞察 ===== -->
            <div class="grid gap-4 h-full lg:grid-rows-2">
              <!-- 客戶地區分佈 -->
              <div>
                <h4 class="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-1.5 cursor-default" title="依送貨地址縣市統計，平台訂單銷售額分佈">
                  <span class="w-1 h-3.5 rounded-sm bg-amber-400"></span>客戶地區分佈 ⓘ
                </h4>
                <!-- TOP3 城市 + 主力類別 -->
                <div class="mb-2 space-y-1.5" v-if="card.regionCategoryInsights?.length">
                  <div
                    v-for="(insight, i) in card.regionCategoryInsights"
                    :key="insight.city"
                    class="flex items-center justify-between text-xs rounded-lg px-2 py-1.5 cursor-default"
                    :class="[
                      i === 0 ? 'bg-amber-50 border border-amber-200' :
                      i === 1 ? 'bg-slate-50 border border-slate-200' :
                                'bg-orange-50 border border-orange-200'
                    ]"
                    :title="`${insight.city} 銷售額佔比 ${insight.share}%，最熱銷類別為「${insight.topCategory}」`"
                  >
                    <span
                      class="font-semibold"
                      :class="i === 0 ? 'text-amber-700' : i === 1 ? 'text-slate-600' : 'text-orange-700'"
                    >{{ insight.medal }} {{ insight.city }} {{ insight.share }}%</span>
                    <span class="text-gray-400 ml-2">主力：<span
                      class="font-medium"
                      :class="i === 0 ? 'text-amber-600' : i === 1 ? 'text-slate-500' : 'text-orange-600'"
                    >{{ insight.topCategory }}</span></span>
                  </div>
                </div>
                <!-- 其餘城市 tag cloud（低調灰色，固定長度多的收折） -->
                <div class="flex flex-wrap gap-1.5">
                  <span
                    v-for="tag in visibleRegionTags(card, card.platformKey)"
                    :key="tag.region"
                    class="inline-block px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-500 border border-gray-200"
                  >
                    {{ tag.region }} {{ tag.share }}%
                  </span>
                  <button
                    v-if="hiddenRegionCount(card) > 0 && !expandedRegions.has(card.platformKey)"
                    type="button"
                    class="inline-block px-2 py-0.5 rounded-full text-xs bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100"
                    @click="toggleRegion(card.platformKey)"
                  >+{{ hiddenRegionCount(card) }} 更多</button>
                  <button
                    v-if="expandedRegions.has(card.platformKey)"
                    type="button"
                    class="inline-block px-2 py-0.5 rounded-full text-xs bg-gray-50 text-gray-400 border border-gray-200 hover:bg-gray-100"
                    @click="toggleRegion(card.platformKey)"
                  >收合</button>
                </div>
              </div>

              <!-- 平台熱銷類別 TOP5 -->
              <div v-if="card.topCategories?.length">
                <h4 class="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-1.5 cursor-default" title="篩選期間內，依銷售額排名的 TOP5 產品類別（來源：RAW 資料 D 欄）">
                  <span class="w-1 h-3.5 rounded-sm bg-violet-400"></span>平台熱銷類別 ⓘ
                </h4>
                <div class="space-y-1.5">
                  <div
                    v-for="cat in card.topCategories"
                    :key="cat.category"
                    class="flex items-center justify-between text-xs"
                  >
                    <span class="text-gray-700 truncate flex-1">{{ cat.category }}</span>
                    <span class="text-violet-600 font-medium ml-2 whitespace-nowrap">${{ cat.revenue.toLocaleString() }} · {{ cat.share }}%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- 本期建議（全寬 footer） -->
          <div class="px-5 pb-4 border-t border-gray-100 pt-3 mt-4" v-if="deriveCardActions(card, 'ecom').length">
            <h4 class="text-sm font-semibold text-gray-600 mb-2">本期建議</h4>
            <ul class="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-1.5">
              <li v-for="(action, i) in deriveCardActions(card, 'ecom')" :key="i" class="flex items-start gap-2 text-xs text-gray-700">
                <span class="shrink-0 mt-0.5 w-4 h-4 rounded-full flex items-center justify-center text-xs font-bold bg-blue-50 text-blue-600 border border-blue-200">{{ i + 1 }}</span>
                <span class="leading-5">{{ action }}</span>
              </li>
            </ul>
          </div>
          </template><!-- end v-else normal card -->
        </div>
      </div>
    </template>

  </div>
</template>

<script setup>
import { ref } from 'vue';

const props = defineProps({
  storeCards: { type: Array, required: true },
  ecomCards:  { type: Array, required: true },
  tab:        { type: String, default: 'store' }, // 'store' | 'ecom'
});

defineEmits(['update:tab']);

const rootEl = ref(null);
defineExpose({
  scrollIntoView: (options) => rootEl.value?.scrollIntoView(options),
});

// 客戶地區分佈 tag cloud：固定顯示前 N 個，其餘收折（壓住右欄高度，與左欄對齊）
const REGION_TAG_LIMIT = 8;
const expandedRegions = ref(new Set());
function regionTagPool(card) {
  return card.regionTags.slice(3); // 前 3 名已以獎牌列呈現
}
function visibleRegionTags(card, key) {
  const pool = regionTagPool(card);
  return expandedRegions.value.has(key) ? pool : pool.slice(0, REGION_TAG_LIMIT);
}
function hiddenRegionCount(card) {
  return Math.max(0, regionTagPool(card).length - REGION_TAG_LIMIT);
}
function toggleRegion(key) {
  const next = new Set(expandedRegions.value);
  next.has(key) ? next.delete(key) : next.add(key);
  expandedRegions.value = next;
}

// Growth pill display helpers
function pillArrow(value) {
  if (value === null || value === undefined) return '';
  return value >= 0 ? '▲' : '▼';
}
function pillClass(value) {
  if (value === null || value === undefined) return 'text-gray-400';
  return value >= 0 ? 'text-emerald-600' : 'text-rose-600';
}
function pillNum(value) {
  if (value === null || value === undefined) return '--';
  const sign = value > 0 ? '+' : '';
  return `${pillArrow(value)} ${sign}${value.toFixed(1)}%`;
}
function pillTooltip(label, periods) {
  if (!periods) return label;
  const fmt = (s) => s.replace(/-/g, '/');
  if (label === 'MoM') {
    return `對比區間：${fmt(periods.p2.start)} - ${fmt(periods.p2.end)}`;
  }
  return `對比區間：${fmt(periods.p3.start)} - ${fmt(periods.p3.end)}`;
}

// Per-channel signal-driven action suggestions
function deriveCardActions(card, type) {
  const fmtPct = v => v === null ? 'N/A' : `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
  const mom = type === 'store' ? card.growth.mom_store : card.growth.mom_ecom;
  const yoy = type === 'store' ? card.growth.yoy_store : card.growth.yoy_ecom;
  const actions = [];

  if (yoy !== null) {
    if (yoy <= -15)
      actions.push(`YoY ${fmtPct(yoy)}，優先排查流量來源、商品排名與競品定價是否異常`);
    else if (yoy >= 20)
      actions.push(`YoY ${fmtPct(yoy)}，動能強勁，加強備貨確保主力商品不因斷貨流失訂單`);
  }

  if (mom !== null) {
    if (mom <= -15)
      actions.push(`MoM ${fmtPct(mom)}，本月動能明顯下滑，確認促銷是否斷檔或廣告效益是否衰退`);
    else if (mom >= 30)
      actions.push(`MoM ${fmtPct(mom)}，成長動能強勁，立即確認庫存水位避免缺貨流失轉換機會`);
  }

  if (type === 'store' && card.storeRevenue > 0 && card.ecomRegionRevenue > 0) {
    const ratio = card.ecomRegionRevenue / card.storeRevenue;
    if (ratio > 3)
      actions.push(`${card.city}商圈電商營收為門市 ${ratio.toFixed(1)}x，線上需求遠高於線下，評估加強商圈電商投放`);
    else if (ratio < 0.5 && actions.length < 2)
      actions.push(`${card.city}商圈電商份額低，可試行門市導流電商的聯合活動擴大觸及`);
  }

  if (card.weekTopProduct && card.monthTopProduct &&
      card.weekTopProduct !== '-' && card.monthTopProduct !== '-' &&
      card.weekTopProduct !== card.monthTopProduct)
    actions.push(`近期熱銷從「${card.monthTopProduct}」轉為「${card.weekTopProduct}」，注意庫存調配與需求轉移`);

  const top1Share = card.topProducts?.[0]?.share;
  if (top1Share && top1Share > 35 && actions.length < 3)
    actions.push(`主力商品佔比 ${top1Share}%，集中度高，確保備貨充裕並培育第二主力品`);

  const topCat = card.topCategories?.[0];
  if (topCat && actions.length < 3)
    actions.push(`熱銷類別「${topCat.category}」佔 ${topCat.share}%，可加強${type === 'store' ? '陳列展示' : '廣告版位投放'}以鞏固優勢`);

  return actions.slice(0, 3);
}
</script>
