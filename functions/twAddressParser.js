'use strict';

/**
 * twAddressParser.js
 *
 * 解析台灣地址 → { standardCity, standardDistrict }
 * 資料來源：taiwan_districts.json（由 taiwan_districts.xml 產生，中華郵政官方資料）
 *
 * 解析策略（字典優先、正則輔助）：
 *
 *   Priority A — 郵遞區號 + 字典
 *     地址前端有 3–5 碼數字 → 取前 3 碼查 zipMap
 *     ‧ 一對一（zip 唯一）：直接回傳
 *     ‧ 一對多（同 zip 多區，如新竹市 300）：
 *       在候選清單中以 includes() 二次比對，確定鄉鎮市區
 *
 *   Priority B — 字典 includes 掃描（無郵遞區號）
 *     縣市名由長至短 includes() → 命中後區域名由長至短 includes()
 *
 *   Priority C — 正則輔助（字典未收錄 / 解析失敗的 fallback）
 *     以 /^(.{2,6}?[市縣])/ + /^(.{1,4}?[市區鄉鎮])/ 萃取
 *     保證任何符合台灣地址格式的字串都能回傳結果
 *
 * Export API（與 cleanSalesRows 串接時不需修改）：
 *   parseAddress(rawAddress) → { standardCity, standardDistrict }
 */

const districts = require('./taiwan_districts.json');

// ── 建立查詢結構（模組載入時執行一次）────────────────────────────────────────

// zipMap: "100" → [{ city, district }, ...]  (一對多陣列，保留全部候選)
const zipMap = {};

// cityList: 縣市名，由長至短，避免短前綴提前命中
const cityList = [];

// districtsByCityMap: city → 區域名陣列（由長至短）
const districtsByCityMap = {};

for (const entry of districts) {
  const { city, areas } = entry;
  cityList.push(city);
  districtsByCityMap[city] = [...areas.map(a => a.district)]
    .sort((a, b) => b.length - a.length);

  for (const area of areas) {
    if (!zipMap[area.zip]) zipMap[area.zip] = [];
    zipMap[area.zip].push({ city, district: area.district });
  }
}

cityList.sort((a, b) => b.length - a.length);

// ── 正則（Priority C fallback 用）────────────────────────────────────────────

const CITY_RE     = /^(.{2,6}?[市縣])/;
const DISTRICT_RE = /^(.{1,4}?[市區鄉鎮])/;

// ── 工具 ───────────────────────────────────────────────────────────────────

function normalize(str) {
  if (!str) return '';
  return str
    .replace(/臺/g, '台')
    .replace(/^[""\s]+|[""\s]+$/g, '')
    .trim();
}

// ── 主要 API ────────────────────────────────────────────────────────────────

/**
 * 解析台灣地址。
 * @param {string|null|undefined} rawAddress
 * @returns {{ standardCity: string, standardDistrict: string }}
 */
function parseAddress(rawAddress) {
  if (!rawAddress) return { standardCity: '', standardDistrict: '' };

  const addr = normalize(rawAddress);
  if (!addr) return { standardCity: '', standardDistrict: '' };

  // ── Priority A：郵遞區號查字典 ──────────────────────────────────────────
  const leadingDigits = addr.match(/^\d+/);
  if (leadingDigits) {
    const zip3       = leadingDigits[0].slice(0, 3);
    const candidates = zipMap[zip3];
    if (candidates?.length) {
      const city = candidates[0].city;
      if (candidates.length === 1) {
        // 一對一：直接回傳
        return { standardCity: city, standardDistrict: candidates[0].district };
      }
      // 一對多（同 zip 多鄉鎮市區）：用 includes 二次比對鎖定區域
      const districtNames = districtsByCityMap[city];
      const district = districtNames.find(d => addr.includes(d)) || candidates[0].district;
      return { standardCity: city, standardDistrict: district };
    }
  }

  // ── Priority B：字典 includes 掃描 ──────────────────────────────────────
  for (const city of cityList) {
    if (!addr.includes(city)) continue;
    const districtNames = districtsByCityMap[city];
    const district = districtNames.find(d => addr.includes(d)) || '';
    return { standardCity: city, standardDistrict: district };
  }

  // ── Priority C：正則輔助（字典之外的兜底）──────────────────────────────
  // 去除前導郵遞區號再做正則匹配
  const stripped     = addr.replace(/^\d{3,5}\s*/, '');
  const cityMatch    = stripped.match(CITY_RE);
  const city         = cityMatch ? cityMatch[1] : '';
  const afterCity    = stripped.slice(city.length);
  const districtMatch = afterCity.match(DISTRICT_RE);
  const district     = districtMatch ? districtMatch[1] : '';

  return { standardCity: city, standardDistrict: district };
}

module.exports = { parseAddress };
