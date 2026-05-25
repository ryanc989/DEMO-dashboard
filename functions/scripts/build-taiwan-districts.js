'use strict';
/**
 * 一次性腳本：從 donma/TaiwanAddressCityAreaRoadChineseEnglishJSON 下載
 * CityCountyData.json，轉換後存為 functions/taiwan_districts.json。
 *
 * 轉換規則：
 *  - 套用 臺→台 正規化
 *  - 移除英文欄位（減少檔案大小）
 *  - 過濾純重複的離島行政區（釣魚台、南海島）
 *
 * 執行：node functions/scripts/build-taiwan-districts.js
 */

const https = require('https');
const fs    = require('fs');
const path  = require('path');

const RAW_URL  = 'https://raw.githubusercontent.com/donma/TaiwanAddressCityAreaRoadChineseEnglishJSON/master/CityCountyData.json';
const OUT_PATH = path.join(__dirname, '..', 'taiwan_districts.json');

// 這些是資料集中的人工衛星重複項（正式行政上屬其他縣市管轄）
const SKIP_CITIES = new Set(['釣魚臺', '釣魚台', '南海島']);

function normalize(str) {
  return (str || '').replace(/臺/g, '台').trim();
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, res => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(body)); }
        catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

async function main() {
  console.log('下載中…', RAW_URL);
  const raw = await fetchJson(RAW_URL);

  const result = [];
  for (const city of raw) {
    const cityName = normalize(city.CityName);
    if (SKIP_CITIES.has(cityName)) continue;

    result.push({
      city:  cityName,
      areas: city.AreaList.map(a => ({
        zip:      a.ZipCode,
        district: normalize(a.AreaName),
      })),
    });
  }

  fs.writeFileSync(OUT_PATH, JSON.stringify(result, null, 2), 'utf8');
  console.log(`完成：${result.length} 個縣市，寫入 ${OUT_PATH}`);
}

main().catch(err => { console.error(err); process.exit(1); });
