'use strict';
/**
 * Mock 測試：驗證 twAddressParser（JSON 字典版）
 * 執行方式：node functions/test-tw-address.js
 */

const { parseAddress } = require('./twAddressParser');

const cases = [
  // ── Priority A：郵遞區號路徑 ─────────────────────────────────────────────
  ['350 苗栗縣竹南鎮中正路1號',  '苗栗縣', '竹南鎮',  'A: 3碼+空格，完整地址'],
  ['350苗栗縣竹南鎮',            '苗栗縣', '竹南鎮',  'A: 3碼無空格'],
  ['35055苗栗縣竹南鎮',          '苗栗縣', '竹南鎮',  'A: 5碼（新制）取前3碼'],
  ['403台中市西區府會園道',       '台中市', '西區',    'A: 台中市西區（403）'],
  // 新竹市 300 一對多模糊碼：須靠 includes 二次比對
  ['300新竹市北區光復路',         '新竹市', '北區',    'A: 模糊碼300 → 二次比對北區'],
  ['300新竹市香山區五福路',       '新竹市', '香山區',  'A: 模糊碼300 → 二次比對香山區'],
  // ── Priority B：無郵遞區號路徑 ───────────────────────────────────────────
  ['苗栗縣竹南鎮',                '苗栗縣', '竹南鎮',  'B: 無郵遞區號'],
  ['臺中市西區府會園道',          '台中市', '西區',    'B: 臺→台 異體字正規化'],
  ['台北市中正區重慶南路',        '台北市', '中正區',  'B: 台北市'],
  ['高雄市左營區中華一路',        '高雄市', '左營區',  'B: 高雄市'],
  ['連江縣南竿鄉介壽村',          '連江縣', '南竿鄉',  'B: 離島縣'],
  ['澎湖縣馬公市中正路',          '澎湖縣', '馬公市',  'B: 離島縣'],
  // ── Edge Cases ──────────────────────────────────────────────────────────
  ['"350苗栗縣竹南鎮"',           '苗栗縣', '竹南鎮',  'Edge: 首尾引號'],
  [null,                           '',       '',         'Edge: null 不崩潰'],
  ['',                             '',       '',         'Edge: 空字串不崩潰'],
  ['備註：請勿轉寄',               '',       '',         'Edge: 無地址資訊'],
];

let passed = 0;
let failed = 0;

console.log('\n=== twAddressParser（JSON 字典版）測試 ===\n');

for (const [input, expCity, expDistrict, desc] of cases) {
  const { standardCity, standardDistrict } = parseAddress(input);
  const ok = standardCity === expCity && standardDistrict === expDistrict;

  if (ok) {
    console.log(`  ✓  ${desc}`);
    passed++;
  } else {
    console.log(`  ✗  ${desc}`);
    console.log(`       input:    ${JSON.stringify(input)}`);
    console.log(`       city:     got="${standardCity}"  expected="${expCity}"`);
    console.log(`       district: got="${standardDistrict}"  expected="${expDistrict}"`);
    failed++;
  }
}

console.log(`\n結果: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
