import { defineStore } from 'pinia';
import { ref } from 'vue';
import { auth } from '@/firebase/config';

const DATA_MODE = (import.meta.env.VITE_DATA_MODE || 'mock').toLowerCase();
const IS_MOCK_MODE = DATA_MODE !== 'live';
const FUNCTIONS_BASE_URL = (import.meta.env.VITE_FUNCTIONS_BASE_URL || '').replace(/\/+$/, '');

function getFunctionUrl(name) {
  if (!FUNCTIONS_BASE_URL) {
    throw new Error('VITE_FUNCTIONS_BASE_URL 未設定，live 模式無法連線。');
  }
  return `${FUNCTIONS_BASE_URL}/${name}`;
}

const MOCK_PATHS = {
  sales: '/mock-sales.json',
  marketing: '/mock-marketing.json',
  estimates: '/mock-data/estimates.json',
  googleAds: '/mock-data/google-ads.json',
  metaRaw: '/mock-data/meta-raw.json',
  metaHistoryIndex: '/mock-data/meta-history-index.json',
  metaHistory: '/mock-data/meta-history.json',
};

async function getAuthHeaders() {
  if (IS_MOCK_MODE) return {};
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

function fetchMock(key) {
  const url = MOCK_PATHS[key];
  if (!url) throw new Error(`Unknown mock key: ${key}`);
  return fetchJson(url);
}

const TTL_MS = 5 * 60 * 1000;

export const useDataSourcesStore = defineStore('dataSources', () => {
  const cache = new Map();
  const refreshKey = ref(0);

  function memoFetch(key, url) {
    const entry = cache.get(key);
    if (entry && Date.now() < entry.expiresAt) return entry.promise;

    const promise = fetchJson(url);
    cache.set(key, { promise, expiresAt: Date.now() + TTL_MS });
    promise.catch(() => cache.delete(key));
    return promise;
  }

  const fetchRealSales = () => (
    IS_MOCK_MODE
      ? memoFetch('sales', MOCK_PATHS.sales)
      : memoFetch('sales', getFunctionUrl('getSales'))
  );

  const fetchRealMarketing = () => (
    IS_MOCK_MODE
      ? memoFetch('marketing', MOCK_PATHS.marketing)
      : memoFetch('marketing', getFunctionUrl('getMarketing'))
  );

  const fetchEstimates = () => (
    IS_MOCK_MODE
      ? memoFetch('estimates', MOCK_PATHS.estimates)
      : memoFetch('estimates', getFunctionUrl('getEstimates'))
  );

  const fetchGoogleAds = () => (
    IS_MOCK_MODE
      ? memoFetch('googleAds', MOCK_PATHS.googleAds)
      : memoFetch('googleAds', getFunctionUrl('getGoogleAds'))
  );

  function fetchGoogleAdsForce() {
    cache.delete('googleAds');
    if (IS_MOCK_MODE) return fetchMock('googleAds');
    return fetchJson(`${getFunctionUrl('getGoogleAds')}?forceRefresh=1`);
  }

  const fetchRealMetaRaw = (since, until) => {
    if (IS_MOCK_MODE) return memoFetch('metaRaw', MOCK_PATHS.metaRaw);
    if (since && until) {
      return memoFetch(`metaRaw-${since}-${until}`, `${getFunctionUrl('getMetaRaw')}?since=${since}&until=${until}`);
    }
    return memoFetch('metaRaw', getFunctionUrl('getMetaRaw'));
  };

  const fetchMetaHistoryIndex = () => (
    IS_MOCK_MODE
      ? fetchMock('metaHistoryIndex')
      : fetchJson(getFunctionUrl('getMetaHistoryIndex'))
  );

  const fetchMetaHistory = (month) => (
    IS_MOCK_MODE
      ? fetchMock('metaHistory')
      : fetchJson(`${getFunctionUrl('getMetaHistory')}?month=${month}`)
  );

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

