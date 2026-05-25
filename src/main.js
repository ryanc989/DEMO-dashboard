import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import './assets/styles/main.css'
import naive from 'naive-ui'
import router from './router'
import { useAuthStore } from './stores/auth'
import VueApexCharts from 'vue3-apexcharts'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(naive)
app.use(router)
app.use(VueApexCharts)

// 初始化 Auth 狀態後再掛載，避免 Flash of Unauthenticated Content
const authStore = useAuthStore(pinia)
authStore.initAuth().then(() => {
  app.mount('#app')
})

// === 開發環境測試 ===
if (import.meta.env.DEV) {
  // 動態 import 測試檔案
  import('./utils/__tests__.js').then(() => {
    console.log('✅ 工具函數測試已執行，請查看上方輸出');
  });
}
