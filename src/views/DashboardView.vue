<template>
  <div id="app" class="flex min-h-screen bg-bg">
    <!-- 側邊欄 -->
    <Sidebar
      :activeView="currentView"
      :isCollapsed="sidebarCollapsed"
      @navigate="handleNavigate"
      @toggle-collapse="sidebarCollapsed = !sidebarCollapsed"
    />

    <!-- 全域 Header（含日期 + 通路過濾器） -->
    <Header :currentView="currentView" :sidebarWidth="sidebarCollapsed ? 64 : 240" />

    <!-- 主要內容區：用 v-show 保留組件狀態，切換 view 時不重建、不重打 API -->
    <div class="main-content" :class="{ collapsed: sidebarCollapsed }">
      <SalesView v-show="currentView === 'sales'" />
      <MarketingView v-show="currentView === 'marketing'" />
      <MarketView v-show="currentView === 'market'" />
      <ProductView v-show="currentView === 'product'" />
      <MetaRawView   v-show="currentView === 'metaRaw'" />
      <GoogleAdsView v-show="currentView === 'googleAds'" />
    </div>
  </div>
</template>

<script setup>
import { ref, watch, defineAsyncComponent, onMounted } from 'vue'
import Sidebar from '@/components/common/Sidebar.vue'
import Header from '@/components/common/Header.vue'
import { useNavigationStore } from '@/stores/navigation'
import { useDataSourcesStore } from '@/stores/dataSources'

const SalesView     = defineAsyncComponent(() => import('@/components/views/SalesView.vue'))
const MarketingView = defineAsyncComponent(() => import('@/components/views/MarketingView/index.vue'))
const MarketView    = defineAsyncComponent(() => import('@/components/views/MarketView.vue'))
const ProductView   = defineAsyncComponent(() => import('@/components/views/ProductView.vue'))
const MetaRawView   = defineAsyncComponent(() => import('@/components/views/MetaRawView.vue'))
const GoogleAdsView = defineAsyncComponent(() => import('@/components/views/GoogleAdsView.vue'))

const currentView = ref('sales')
const sidebarCollapsed = ref(false)

const navStore = useNavigationStore()
const dataStore = useDataSourcesStore()

// 背景預載 Meta 廣告數據，讓使用者切換到廣告數據分頁時不需等待
onMounted(() => {
  dataStore.fetchRealMetaRaw().catch(() => {})
})

function handleNavigate(viewId) {
  currentView.value = viewId
}

// 監聽 store 的跨 view 導航請求（如 SalesView → ProductView）
watch(() => navStore.navigateTo, (req) => {
  if (!req) return
  currentView.value = req.view
  navStore.clearNavigate()
})
</script>

<style scoped>
.main-content {
  margin-left: 240px;
  flex: 1;
  min-height: 100vh;
  min-width: 0;
  overflow-x: hidden;
  padding-top: 56px;
  background: #f4f7f6;
  transition: margin-left 0.3s ease;
}

.main-content.collapsed {
  margin-left: 64px;
}
</style>
