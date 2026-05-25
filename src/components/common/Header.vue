<template>
  <header class="global-header" :style="headerStyle">
    <!-- 頁面標題 -->
    <div class="header-left">
      <span class="header-title">{{ pageTitle }}</span>
    </div>

    <!-- 右側：重整 + 用戶資訊 + 登出 -->
    <div class="header-right">
      <button
        class="refresh-btn"
        :class="{ refreshing, cooldown: cooldownLeft > 0 }"
        :disabled="refreshing || cooldownLeft > 0"
        :title="refreshTitle"
        @click="handleRefresh"
      >
        <span class="refresh-icon" :class="{ spin: refreshing }">↻</span>
        <span class="refresh-label">
          {{ refreshing ? '更新中…' : cooldownLeft > 0 ? `${cooldownLeft}s` : '重新整理' }}
        </span>
      </button>
      <span v-if="authStore.user" class="user-email">{{ authStore.user.email }}</span>
      <button class="logout-btn" @click="handleLogout">登出</button>
    </div>
  </header>
</template>

<script setup>
import { computed, ref, onBeforeUnmount } from 'vue';
import { useRouter } from 'vue-router';
import { useDashboardStore } from '@/stores/dashboard';
import { useAuthStore } from '@/stores/auth';
import { useDataSourcesStore } from '@/stores/dataSources';

const COOLDOWN_SEC = 30;

const props = defineProps({
  currentView: { type: String, default: 'sales' },
  sidebarWidth: { type: Number, default: 240 }
});

const headerStyle = computed(() => ({
  left: props.sidebarWidth + 'px',
  transition: 'left 0.3s ease',
}));

const store = useDashboardStore();
const authStore = useAuthStore();
const dataStore = useDataSourcesStore();
const router = useRouter();

const refreshing = ref(false);
const cooldownLeft = ref(0);
let cooldownTimer = null;

const refreshTitle = computed(() => {
  if (refreshing.value) return '正在重新載入資料…';
  if (cooldownLeft.value > 0) return `請等待 ${cooldownLeft.value} 秒後再試`;
  return '清除快取並強制重新載入所有資料';
});

async function handleRefresh() {
  if (refreshing.value || cooldownLeft.value > 0) return;
  refreshing.value = true;
  try {
    // 清 in-memory cache + 觸發所有 View 重跑 loadData()
    dataStore.refreshAll();
  } finally {
    refreshing.value = false;
    startCooldown();
  }
}

function startCooldown() {
  cooldownLeft.value = COOLDOWN_SEC;
  clearInterval(cooldownTimer);
  cooldownTimer = setInterval(() => {
    cooldownLeft.value--;
    if (cooldownLeft.value <= 0) {
      clearInterval(cooldownTimer);
      cooldownLeft.value = 0;
    }
  }, 1000);
}

onBeforeUnmount(() => clearInterval(cooldownTimer));

async function handleLogout() {
  await authStore.logout();
  router.push('/login');
}

const PAGE_TITLES = {
  sales:     '銷售分析',
  marketing: '廣告分析',
  market:    '市場分析',
  product:   '產品分析',
};

const pageTitle = computed(() => PAGE_TITLES[props.currentView] || 'Dashboard');
</script>

<style scoped>
.global-header {
  position: fixed;
  top: 0;
  right: 0;
  height: 56px;
  background: #fff;
  border-bottom: 1px solid #e8e8e8;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  z-index: 100;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.header-title {
  font-size: 16px;
  font-weight: 600;
  color: #1a1a2e;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.user-email {
  font-size: 13px;
  color: #666;
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 重整按鈕 */
.refresh-btn {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  padding: 4px 10px;
  border: 1px solid #d0d0d0;
  border-radius: 6px;
  background: #fff;
  color: #444;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
  min-width: 96px;
}

.refresh-btn:hover:not(:disabled) {
  background: #f0f7ff;
  border-color: #4a90e2;
  color: #1a6ec0;
}

.refresh-btn:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.refresh-btn.refreshing {
  border-color: #4a90e2;
  color: #1a6ec0;
}

.refresh-btn.cooldown {
  border-color: #ccc;
  color: #999;
}

.refresh-icon {
  font-size: 15px;
  display: inline-block;
}

.refresh-icon.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to   { transform: rotate(360deg); }
}

.logout-btn {
  font-size: 13px;
  padding: 4px 12px;
  border: 1px solid #d0d0d0;
  border-radius: 6px;
  background: #fff;
  color: #444;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}

.logout-btn:hover {
  background: #f5f5f5;
  border-color: #aaa;
}

@media (max-width: 768px) {
  .global-header {
    left: 0;
    flex-wrap: wrap;
    height: auto;
    padding: 8px 12px;
    gap: 8px;
  }
  .refresh-label { display: none; }
}
</style>
