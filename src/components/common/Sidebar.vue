<template>
  <div :class="['sidebar', { collapsed: isCollapsed }]">
    <!-- Logo 區 -->
    <div class="sidebar-header">
      <h2 v-if="!isCollapsed" class="brand-title">
        <div>FD Dashboard</div>
        <div class="version-badge">V7.0</div>
      </h2>
      <!-- 摺疊按鈕 -->
      <button class="toggle-btn" @click="$emit('toggle-collapse')" :title="isCollapsed ? '展開側邊欄' : '收合側邊欄'">
        <svg v-if="isCollapsed" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="13 17 18 12 13 7"/><polyline points="6 17 11 12 6 7"/>
        </svg>
        <svg v-else xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="11 17 6 12 11 7"/><polyline points="18 17 13 12 18 7"/>
        </svg>
      </button>
    </div>

    <!-- 導覽選單 -->
    <nav class="sidebar-nav">
      <div
        v-for="item in navItems"
        :key="item.id"
        :class="['nav-item', { active: activeView === item.id, 'icon-only': isCollapsed }]"
        :title="isCollapsed ? item.label : ''"
        @click="$emit('navigate', item.id)"
      >
        <span class="nav-icon">{{ item.icon }}</span>
        <template v-if="!isCollapsed">
          <span class="nav-text">{{ item.label }}</span>
          <span v-if="item.beta" class="beta-badge">BETA</span>
        </template>
      </div>
    </nav>
  </div>
</template>

<script setup>
defineProps({
  activeView: String,
  isCollapsed: { type: Boolean, default: false }
});

defineEmits(['navigate', 'toggle-collapse']);

const navItems = [
  { id: 'sales', label: '銷售分析', icon: '📊' },
  { id: 'marketing', label: '廣告分析', icon: '📈' },
  { id: 'market', label: '市場地域', icon: '🗺️' },
  { id: 'product', label: '產品分析', icon: '🔍' },
  { id: 'metaRaw',    label: 'Meta 廣告數據',   icon: '🎯', beta: true },
  { id: 'googleAds', label: 'Google 廣告數據', icon: '🔵', beta: true },
];
</script>

<style scoped>
.sidebar {
  width: 240px;
  height: 100vh;
  background: #1a2332;
  color: #ecf0f1;
  display: flex;
  flex-direction: column;
  padding: 20px;
  position: fixed;
  left: 0;
  top: 0;
  transition: width 0.3s ease, padding 0.3s ease;
  overflow: hidden;
  z-index: 200;
}

.sidebar.collapsed {
  width: 64px;
  padding: 20px 8px;
}

.sidebar-header {
  margin-bottom: 30px;
  padding-bottom: 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  min-height: 48px;
}

.sidebar.collapsed .sidebar-header {
  justify-content: center;
  margin-bottom: 20px;
}

.brand-title {
  font-size: 18px;
  font-weight: 700;
  color: #fff;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.version-badge {
  font-size: 11px;
  background: rgba(255, 255, 255, 0.1);
  color: #bdc3c7;
  padding: 2px 6px;
  border-radius: 4px;
  width: fit-content;
}

.toggle-btn {
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.15);
  color: #a0aec0;
  border-radius: 6px;
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.2s, color 0.2s;
}

.toggle-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
}

.sidebar-nav {
  flex: 1;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 15px;
  margin-bottom: 8px;
  border-radius: 8px;
  color: #a0aec0;
  cursor: pointer;
  transition: all 0.2s;
  font-weight: 500;
  border: 1px solid transparent;
  white-space: nowrap;
}

.nav-item.icon-only {
  justify-content: center;
  padding: 12px 8px;
  gap: 0;
}

.nav-item:hover {
  background: rgba(255, 255, 255, 0.05);
  color: #fff;
}

.nav-item.active {
  background: rgba(52, 152, 219, 0.15);
  color: #3498db;
  border: 1px solid rgba(52, 152, 219, 0.3);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.nav-icon {
  font-size: 18px;
  width: 24px;
  text-align: center;
  flex-shrink: 0;
}

.nav-text {
  font-size: 14px;
}

.beta-badge {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.05em;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(245, 158, 11, 0.2);
  color: #f59e0b;
  border: 1px solid rgba(245, 158, 11, 0.4);
  line-height: 1.4;
}
</style>
