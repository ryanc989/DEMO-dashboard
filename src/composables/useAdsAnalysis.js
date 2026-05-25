import { ref, computed, onUnmounted } from 'vue'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '@/firebase/config'

export function useAdsAnalysis() {
  const analysisText = ref('')
  const generatedAt  = ref('')
  const timeRange    = ref('')
  const accounts     = ref([])
  const healthAlerts = ref([])
  const hasAnalysis  = ref(false)
  const isLoading    = ref(true)
  const error        = ref(null)

  // 只有有花費且非健康（非🟢）的活動才列入警報
  const activeAlerts = computed(() =>
    healthAlerts.value.filter(h => h.status !== '🟢' && (h.spend || 0) > 0)
  )
  // 花費為 0 的異常活動 → 可能已暫停/結束，折疊顯示
  const pausedAlerts = computed(() =>
    healthAlerts.value.filter(h => h.status !== '🟢' && (h.spend || 0) === 0)
  )

  const unsub = onSnapshot(
    doc(db, 'ads_analysis', 'latest'),
    (snap) => {
      isLoading.value = false
      if (!snap.exists()) {
        hasAnalysis.value = false
        return
      }
      const d = snap.data()
      analysisText.value = d.analysis_text    || ''
      generatedAt.value  = d.generated_at_str || ''
      timeRange.value    = d.time_range        || ''
      accounts.value     = d.accounts          || []
      healthAlerts.value = d.health_alerts     || []
      hasAnalysis.value  = d.has_analysis      || false
    },
    (err) => {
      isLoading.value = false
      error.value = err.message
      console.error('[useAdsAnalysis]', err)
    }
  )

  onUnmounted(unsub)

  return {
    analysisText, generatedAt, timeRange,
    accounts, healthAlerts,
    activeAlerts, pausedAlerts,
    hasAnalysis, isLoading, error,
  }
}
