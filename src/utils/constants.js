/**
 * FD Dashboard V7.0 - 常數定義
 * 來源：code.gs (line 9-22)
 */

// 電商核心通路（Smart Dynamic Channel Grouping 預設獨立顯示的通路）
// 使用 normalizeChannelName() 實際回傳的 CHANNEL_MAP key
export const CORE_CHANNELS = ['MOMO', 'PCHOME', 'SHOPEE', 'BH', '好好運動'];

// 排除關鍵詞（贈品、報廢等不納入統計）
export const EXCLUDE_KEYWORDS = [
  "贈品",
  "報廢",
  "轉借出單",
  "轉廣告費",
  "維修派工單-消費者"
];

// 通路標準化對照表
// 用途：把各種不同的通路名稱統一成標準名稱
export const CHANNEL_MAP = {
  "MOMO": ["MOMO", "Momo購物網", "Ec-Momo", "momo購物", "Momo", "mo寄倉"],
  "PCHOME": ["PCHOME", "PChome 24h", "Ec-Pchome", "P購", "PC24", "PChome", "PC寄倉"],
  "SHOPEE": ["SHOPEE", "蝦皮", "Shopee", "蝦皮購物"],
  "BH": ["BH官網", "官網", "BH-Online", "BH", "I-BH"],
  "好好運動": ["好好運動", "HOW", "好好"],
  "FRIDAY": ["Friday", "遠東"],
  "YAHOO": ["Y購", "Yahoo"],
  "東森": ["東森"],
  "OTHER": ["其他"]
};

// 通路群組對照表（用於 Market View）
// ecom = 電商, store = 實體門市, distributor = 經銷商, commercial = 商用, other = 其他
export const CHANNEL_GROUP_CONFIG = {
  ecom: [
    // 標準化後名稱（後端已處理）
    'MOMO', 'PCHOME', 'SHOPEE', 'BH', '好好運動', 'FRIDAY', 'YAHOO', '東森',
    // 原始名稱（前端直接用原始資料時）
    'P購', '蝦皮', '環球購物', 'Friday', 'momo', 'mo寄倉',
    '全國電子', 'BH官網', '嘖嘖', 'BLADEZ官網', '誠品', 'citiesocial',
    'Y購', 'PC寄倉', '全電商', '家樂福線上', '愛料理',
  ],
  store: ['高雄店', '台南店', '家福經國店', '竹北店', '員林店', '北屯店',
          '巨城店', '環球青埔店', '頭份店'],
  distributor: ['經銷商', '沙鹿店', '達康', '花蓮店'],
  commercial: ['商用', '電話', '外銷'],
  other: ['其他', 'OTHER'],
};

// ROAS 狀態判定門檻
export const ROAS_THRESHOLDS = {
  GOOD: 5,      // ROAS >= 5: 優秀（綠色）
  WARNING: 3,   // 3 <= ROAS < 5: 警告（黃色）
  CRITICAL: 0   // ROAS < 3: 關鍵（紅色）
};

// MoM 狀態判定門檻
export const MOM_THRESHOLDS = {
  UP: 0,        // MoM > 0: 成長（綠色）
  DOWN: 0,      // MoM < 0: 衰退（紅色）
  NEUTRAL: 0    // MoM = 0: 持平（灰色）
};

// 品牌清單（key 與後端 BRAND_MAP 保持一致）
export const BRAND_LIST = [
  { key: 'ALL',     label: '全部品牌' },
  { key: 'BH',      label: 'BH' },
  { key: 'JOINFIT', label: 'JOINFIT' },
  { key: 'TRX',     label: 'TRX' },
  { key: 'OTHER',   label: '其他' },
];
