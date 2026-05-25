import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useNavigationStore = defineStore('navigation', () => {
  // 待填入 ProductView 的產品佇列（最多 4 個，累加模式）
  const pendingProducts = ref([])

  // 請求切換的 view + 額外參數
  const navigateTo = ref(null) // { view: 'product' | 'sales', params: {} }

  function pushProduct(productName) {
    if (!productName) return
    if (pendingProducts.value.includes(productName)) return
    pendingProducts.value = [...pendingProducts.value, productName]
  }

  function clearProducts() {
    pendingProducts.value = []
  }

  function requestNavigate(view, params = {}) {
    navigateTo.value = { view, params, ts: Date.now() }
  }

  function clearNavigate() {
    navigateTo.value = null
  }

  return { pendingProducts, navigateTo, pushProduct, clearProducts, requestNavigate, clearNavigate }
})
