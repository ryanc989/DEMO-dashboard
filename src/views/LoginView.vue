<template>
  <div class="login-page">
    <n-card class="login-card" :bordered="false">
      <!-- Logo / Brand -->
      <div class="brand">
        <div class="brand-icon">FIR</div>
        <h1 class="brand-name">Fir Overview</h1>
        <p class="brand-subtitle">企業內部數據分析平台</p>
      </div>

      <!-- 錯誤訊息 -->
      <n-alert
        v-if="authStore.error"
        type="error"
        :show-icon="true"
        closable
        @close="authStore.error = null"
        style="margin-bottom: 20px; text-align: left;"
      >
        {{ authStore.error }}
      </n-alert>

      <!-- 登入按鈕 -->
      <n-button
        class="google-btn"
        :loading="isSigningIn"
        :disabled="isSigningIn"
        size="large"
        @click="handleGoogleLogin"
      >
        <template #icon>
          <svg width="20" height="20" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
          </svg>
        </template>
        使用 Google 帳號登入
      </n-button>

      <p class="login-hint">請使用公司 Google 帳號登入</p>
    </n-card>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { NCard, NButton, NAlert } from 'naive-ui'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
const router = useRouter()
const isSigningIn = ref(false)

async function handleGoogleLogin() {
  isSigningIn.value = true
  const success = await authStore.loginWithGoogle()
  isSigningIn.value = false
  if (success) {
    router.push({ name: 'Dashboard' })
  }
}
</script>

<style scoped>
.login-page {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);
}

.login-card {
  width: 420px;
  padding: 48px 40px;
  border-radius: 16px;
  background: #ffffff;
  box-shadow: 0 25px 60px rgba(0, 0, 0, 0.4);
  text-align: center;
}

.brand {
  margin-bottom: 36px;
}

.brand-icon {
  width: 64px;
  height: 64px;
  border-radius: 16px;
  background: linear-gradient(135deg, #0f3460, #533483);
  color: #fff;
  font-size: 22px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 auto 16px;
  letter-spacing: 1px;
}

.brand-name {
  font-size: 24px;
  font-weight: 700;
  color: #1a1a2e;
  margin: 0 0 6px;
}

.brand-subtitle {
  font-size: 14px;
  color: #8a8a9a;
  margin: 0;
}

.google-btn {
  width: 100%;
  height: 48px;
  font-size: 15px;
  font-weight: 600;
  border: 1.5px solid #dadce0;
  border-radius: 8px;
  background: #fff;
  color: #3c4043;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  transition: background 0.2s, box-shadow 0.2s;
}

.google-btn:hover {
  background: #f8f8f8;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
}

.login-hint {
  font-size: 12px;
  color: #b0b0be;
  margin-top: 14px;
  margin-bottom: 0;
}
</style>
