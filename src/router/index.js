import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/LoginView.vue'),
    meta: { requiresAuth: false },
  },
  {
    path: '/',
    name: 'Dashboard',
    component: () => import('@/views/DashboardView.vue'),
    meta: { requiresAuth: true },
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

// 只初始化一次，避免 onAuthStateChanged 重複訂閱
let authInitialized = false

// 路由守衛
router.beforeEach(async (to) => {
  const authStore = useAuthStore()

  // 等待 Auth 初始化完成（只呼叫一次，避免重複訂閱）
  if (!authInitialized) {
    await authStore.initAuth()
    authInitialized = true
  }

  const loggedIn = authStore.isLoggedIn()

  if (to.meta.requiresAuth && !loggedIn) {
    return { name: 'Login' }
  }

  if (to.name === 'Login' && loggedIn) {
    return { name: 'Dashboard' }
  }
})

export default router
