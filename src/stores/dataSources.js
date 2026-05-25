import { defineStore } from 'pinia';
import { ref } from 'vue';
import { auth } from '@/firebase/config';

const GOOGLE_ADS_URL         = 'https://asia-east1-your-demo-project.cloudfunctions.net/getGoogleAds';
const META_RAW_URL           = 'https://asia-east1-your-demo-project.cloudfunctions.net/getMetaRaw';
const META_HISTORY_INDEX_URL = 'https://asia-east1-your-demo-project.cloudfunctions.net/getMetaHistoryIndex';
const META_HISTORY_URL       = 'https://asia-east1-your-demo-project.cloudfunctions.net/getMetaHistory';
const ESTIMATES_URL          = 'https://asia-east1-your-demo-project.cloudfunctions.net/getEstimates';
const SALES_URL              = 'https://asia-east1-your-demo-project.cloudfunctions.net/getSales';
const MARKETING_URL          = 'https://asia-east1-your-demo-project.cloudfunctions.net/getMarketing';

async function getAuthHeaders() {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('尚未登入，無法取得資料。');
  return { Authorization: `Bearer ${token}` };
}

async function fetchJson(url) {
  const headers = await getAuthHeaders();
  const r = await fetch(url, { headers, cache: 'no-store' });
  if (!r.ok) throw new Error(`Fetch ${url} failed: ${r.status}`);
  return r.json();
}

// In-memory cache：同頁面內去重（避免同時多個 component 打同一 API）
// F5 重整後 cache 自動清空，直接向 Cloud Function 重抓（Storage TTL 5 分鐘接手）
const TTL_MS = 5 * 60 * 1000;

export const useDataSourcesStore = defineStore('dataSources', () => {
  const cache = new Map();
  // 每次強制重整時遞增，各 View watch 此值觸發 loadData()
  const refreshKey = ref(0);

  function memoFetch(key, url) {
    const entry = cache.get(key);
    if (entry && Date.now() < entry.expiresAt) return entry.promise;

    const promise = fetchJson(url);
    cache.set(key, { promise, expiresAt: Date.now() + TTL_MS });
    promise.catch(() => cache.delete(key));
    return promise;
  }

  const fetchRealSales        = () => memoFetch('sales',     SALES_URL);
  const fetchRealMarketing    = () => memoFetch('marketing', MARKETING_URL);
  const fetchEstimates        = () => memoFetch('estimates', ESTIMATES_URL);
  const fetchGoogleAds        = () => memoFetch('googleAds', GOOGLE_ADS_URL);
  function fetchGoogleAdsForce() {
    cache.delete('googleAds');
    return fetchJson(`${GOOGLE_ADS_URL}?forceRefresh=1`);
  }
  const fetchRealMetaRaw = (since, until) => {
    if (since && until) {
      return memoFetch(`metaRaw-${since}-${until}`, `${META_RAW_URL}?since=${since}&until=${until}`);
    }
    return memoFetch('metaRaw', META_RAW_URL);
  };
  const fetchMetaHistoryIndex = () => fetchJson(META_HISTORY_INDEX_URL);
  const fetchMetaHistory      = (month) => fetchJson(`${META_HISTORY_URL}?month=${month}`);

  function refreshAll() {
    cache.clear();
    refreshKey.value++;
  }

  return {
    fetchRealSales, fetchRealMarketing, fetchEstimates, fetchGoogleAds, fetchGoogleAdsForce, fetchRealMetaRaw,
    fetchMetaHistoryIndex, fetchMetaHistory,
    refreshAll, refreshKey,
  };
});
