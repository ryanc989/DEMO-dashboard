<template>
  <n-config-provider :locale="zhTW" :date-locale="dateZhTW">
    <RouterView />
  </n-config-provider>
</template>

<script setup>
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { NConfigProvider, zhTW, dateZhTW } from 'naive-ui'
import { RouterView } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const authStore = useAuthStore()

onMounted(() => {
  // handleRedirectResult 已移除，改用 popup 登入流程
})
</script>

<style>
#app {
  font-family: 'Noto Sans TC', -apple-system, BlinkMacSystemFont, sans-serif;
}

/* 今天日期：加底色取代小點，更明顯 */
.n-date-panel .n-date-panel-date__date--current {
  position: relative;
  font-weight: 700;
  color: #2563eb !important;
}
.n-date-panel .n-date-panel-date__date--current::after {
  display: none !important;
}
.n-date-panel .n-date-panel-date--current:not(.n-date-panel-date--selected) .n-date-panel-date__date {
  background-color: #dbeafe !important;
  border-radius: 50%;
}
</style>
