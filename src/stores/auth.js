import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth'
import { collection, addDoc, doc, updateDoc, serverTimestamp } from 'firebase/firestore'
import { auth, db } from '@/firebase/config'

const ALLOWED_DOMAINS = [
  'fir-corp.com',
  'fitnessdigital.com.tw',
  'bhasia.com.tw',
  'buroevolution.com',
  'pafers.com',
]

function isAllowedEmail(email) {
  if (!email) return false
  const domain = email.split('@')[1]?.toLowerCase()
  return ALLOWED_DOMAINS.includes(domain)
}

const LOGOUT_HOUR = 21 // 每天 21:00 強制登出

function getNextLogoutTime() {
  const now = new Date()
  const target = new Date(now)
  target.setHours(LOGOUT_HOUR, 0, 0, 0)
  if (now >= target) target.setDate(target.getDate() + 1)
  return target.getTime() - now.getTime()
}

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null)
  const isLoading = ref(true)
  const error = ref(null)
  let logoutTimer = null
  let sessionDocId = null
  let sessionLoginTime = null

  async function logSessionStart(firebaseUser) {
    try {
      sessionLoginTime = Date.now()
      const docRef = await addDoc(collection(db, 'sessions'), {
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        loginAt: serverTimestamp(),
        logoutAt: null,
        durationMinutes: null,
        userAgent: navigator.userAgent,
      })
      sessionDocId = docRef.id
    } catch (e) {
      console.warn('Session log failed:', e)
    }
  }

  async function logSessionEnd() {
    if (!sessionDocId || !sessionLoginTime) return
    try {
      const durationMinutes = Math.round((Date.now() - sessionLoginTime) / 60000)
      await updateDoc(doc(db, 'sessions', sessionDocId), {
        logoutAt: serverTimestamp(),
        durationMinutes,
      })
    } catch (e) {
      console.warn('Session end log failed:', e)
    } finally {
      sessionDocId = null
      sessionLoginTime = null
    }
  }

  function scheduleAutoLogout() {
    clearTimeout(logoutTimer)
    const ms = getNextLogoutTime()
    logoutTimer = setTimeout(() => logout(), ms)
  }

  // 監聽 Firebase 驗證狀態變化
  function initAuth() {
    return new Promise((resolve) => {
      onAuthStateChanged(auth, (firebaseUser) => {
        if (firebaseUser) {
          user.value = firebaseUser
          scheduleAutoLogout()
        } else {
          user.value = null
          clearTimeout(logoutTimer)
        }
        isLoading.value = false
        resolve(firebaseUser)
      })
    })
  }

  // 觸發 Google 登入（Popup 方式，相容性較佳）
  async function loginWithGoogle() {
    error.value = null
    const provider = new GoogleAuthProvider()
    try {
      const result = await signInWithPopup(auth, provider)
      const firebaseUser = result.user

      if (!isAllowedEmail(firebaseUser.email)) {
        await signOut(auth)
        user.value = null
        error.value = '僅允許公司帳號登入。'
        return false
      }

      user.value = firebaseUser
      await logSessionStart(firebaseUser)
      window.addEventListener('beforeunload', logSessionEnd)
      return true
    } catch (err) {
      if (err.code !== 'auth/popup-closed-by-user' && err.code !== 'auth/cancelled-popup-request') {
        error.value = '登入失敗，請稍後再試。'
        console.error('Google 登入錯誤：', err)
      }
      return false
    }
  }

  async function logout() {
    clearTimeout(logoutTimer)
    window.removeEventListener('beforeunload', logSessionEnd)
    await logSessionEnd()
    await signOut(auth)
    user.value = null
  }

  const isLoggedIn = () => !!user.value

  return { user, isLoading, error, initAuth, loginWithGoogle, logout, isLoggedIn }
})
