/**
 * 簡易測試（在瀏覽器 Console 執行）
 */

import { normalizeChannelName, extractProductCode, getChannelGroup, computeAdEfficiency } from './dataProcessor.js';
import { calculateMoM, calculateROAS, calculateTop10 } from './calculations.js';

console.log('===== 測試開始 =====');

// 測試 1：通路標準化
console.log('\n【測試 1】通路標準化');
console.log('Momo購物網 →', normalizeChannelName('Momo購物網'));  // 應該: MOMO
console.log('蝦皮購物 →', normalizeChannelName('蝦皮購物'));      // 應該: SHOPEE
console.log('BH官網 →', normalizeChannelName('BH官網'));          // 應該: OFFICIAL_BH
console.log('未知通路 →', normalizeChannelName('未知通路'));      // 應該: OTHER

// 測試 2：產品代碼提取
console.log('\n【測試 2】產品代碼提取');
console.log('H919CZ 跑步機 →', extractProductCode('H919CZ 跑步機'));        // 應該: H919CZ
console.log('FIT3102B 飛輪車 →', extractProductCode('FIT3102B 飛輪車'));    // 應該: FIT3102B
console.log('G33 按摩椅 →', extractProductCode('G33 按摩椅'));              // 應該: G33

// 測試 3：通路群組
console.log('\n【測試 3】通路群組判定');
console.log('蝦皮購物 →', getChannelGroup('蝦皮購物'));  // 應該: ecom
console.log('高雄店 →', getChannelGroup('高雄店'));      // 應該: store
console.log('經銷商 →', getChannelGroup('經銷商'));      // 應該: distributor

// 測試 4：MoM 計算
console.log('\n【測試 4】MoM 計算');
const mom1 = calculateMoM(120000, 100000);
console.log('本月 120000, 上月 100000 →', mom1);  // 應該: { value: 20, status: 'up', display: '+20.0%' }

const mom2 = calculateMoM(80000, 100000);
console.log('本月 80000, 上月 100000 →', mom2);   // 應該: { value: -20, status: 'down', display: '-20.0%' }

// 測試 5：ROAS 計算
console.log('\n【測試 5】ROAS 計算');
const roas1 = calculateROAS(10000, 60000);
console.log('廣告費 10000, 銷售 60000 →', roas1);  // 應該: { roas: 6, status: 'good', display: '6.00' }

const roas2 = calculateROAS(10000, 40000);
console.log('廣告費 10000, 銷售 40000 →', roas2);  // 應該: { roas: 4, status: 'warning', display: '4.00' }

const roas3 = calculateROAS(10000, 20000);
console.log('廣告費 10000, 銷售 20000 →', roas3);  // 應該: { roas: 2, status: 'critical', display: '2.00' }

// 測試 6：廣告效率前綴模糊比對
console.log('\n【測試 6】廣告效率前綴模糊比對');

const mktRows = [
  { productName: 'FIT3102T 飛利浦感應變速跑步機', actualSpend: 5000 }, // 廣告代碼會抓到 FIT3102T
  { productName: 'H919CZ 跑步機', actualSpend: 3000 },                // 精確匹配
];
const salesRows6 = [
  { date: '2026-03-15', productCode: 'FIT3102TBK', productName: 'FIT3102TBK 飛利浦跑步機(黑)', amount: 80000, quantity: 2 },
  { date: '2026-03-15', productCode: 'FIT3102TWH', productName: 'FIT3102TWH 飛利浦跑步機(白)', amount: 20000, quantity: 1 },
  { date: '2026-03-15', productCode: 'H919CZ',     productName: 'H919CZ 跑步機',               amount: 60000, quantity: 3 },
];
const result6 = computeAdEfficiency(mktRows, salesRows6, '2026-03');
console.log('FIT3102TBK 廣告費應為 2500 →', result6.find(r => r.productCode === 'FIT3102TBK')?.adSpend);
console.log('FIT3102TWH 廣告費應為 2500 →', result6.find(r => r.productCode === 'FIT3102TWH')?.adSpend);
console.log('H919CZ    廣告費應為 3000 →', result6.find(r => r.productCode === 'H919CZ')?.adSpend);
console.log('FIT3102T  孤立廣告應不存在 →', result6.find(r => r.productCode === 'FIT3102T') ? '錯誤：存在' : 'OK');

console.log('\n===== 測試結束 =====');
