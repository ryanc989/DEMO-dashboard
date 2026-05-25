'use strict';
/**
 * 解析 functions/taiwan_districts.xml（中華郵政官方資料）
 * 輸出 functions/taiwan_districts.json（與 twAddressParser.js 相容的格式）
 *
 * 輸入格式（每筆紀錄）：
 *   <欄位1> 郵遞區號（3碼）
 *   <欄位2> 縣市+鄉鎮市區合體，e.g. "臺北市中正區"
 *
 * 輸出格式：
 *   [{ city: "台北市", areas: [{ zip: "100", district: "中正區" }] }]
 *
 * 執行：node functions/scripts/build-taiwan-districts-xml.js
 */

const fs   = require('fs');
const path = require('path');

const XML_PATH = path.join(__dirname, '..', 'taiwan_districts.xml');
const OUT_PATH = path.join(__dirname, '..', 'taiwan_districts.json');

// 用於從合體字串中切割縣市名（2–4字 + 市/縣）
const CITY_RE     = /^(.{2,6}?[市縣])/;
// 縣市後的鄉鎮市區（1–4字 + 市/區/鄉/鎮）
const DISTRICT_RE = /^(.{1,4}?[市區鄉鎮])/;

function normalize(str) {
  return (str || '').replace(/臺/g, '台').trim();
}

function splitCityDistrict(combined) {
  const norm = normalize(combined);
  const cityMatch = norm.match(CITY_RE);
  const city = cityMatch ? cityMatch[1] : '';
  const afterCity = norm.slice(city.length);
  const districtMatch = afterCity.match(DISTRICT_RE);
  const district = districtMatch ? districtMatch[1] : afterCity.trim();
  return { city, district };
}

function main() {
  const xml = fs.readFileSync(XML_PATH, 'utf8');

  // 以 regex 提取每筆 <County_h_10906> 紀錄的 欄位1/欄位2
  const recordRe = /<County_h_10906>[\s\S]*?<欄位1>(\d+)<\/欄位1>[\s\S]*?<欄位2>([^<]+)<\/欄位2>[\s\S]*?<\/County_h_10906>/g;

  // 以 city 為 key 聚合，保留插入順序（行政院順序）
  const cityMap = new Map();
  let total = 0;

  for (const m of xml.matchAll(recordRe)) {
    const zip      = m[1].trim();
    const combined = m[2].trim();
    const { city, district } = splitCityDistrict(combined);

    if (!city) {
      console.warn(`⚠ 無法解析縣市：zip=${zip}, combined="${combined}"`);
      continue;
    }

    if (!cityMap.has(city)) cityMap.set(city, []);
    cityMap.get(city).push({ zip, district });
    total++;
  }

  const result = [];
  for (const [city, areas] of cityMap) {
    result.push({ city, areas });
  }

  fs.writeFileSync(OUT_PATH, JSON.stringify(result, null, 2), 'utf8');
  console.log(`完成：${result.length} 個縣市，${total} 筆行政區，寫入 ${OUT_PATH}`);
}

main();
