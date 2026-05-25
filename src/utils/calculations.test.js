import { describe, it, expect } from 'vitest';
import { calculateMoM, calculateROAS, calculateTop10, generateRecommendation } from './calculations.js';

// ─── calculateMoM ────────────────────────────────────────────────────────────

describe('calculateMoM', () => {
  it('成長 20%：回傳正值、up 狀態、加號前綴', () => {
    const result = calculateMoM(120000, 100000);
    expect(result.value).toBe(20);
    expect(result.status).toBe('up');
    expect(result.display).toBe('+20.0%');
  });

  it('衰退 20%：回傳負值、down 狀態', () => {
    const result = calculateMoM(80000, 100000);
    expect(result.value).toBe(-20);
    expect(result.status).toBe('down');
    expect(result.display).toBe('-20.0%');
  });

  it('持平（0%）：status 為 neutral', () => {
    const result = calculateMoM(100000, 100000);
    expect(result.value).toBe(0);
    expect(result.status).toBe('neutral');
    expect(result.display).toBe('0.0%');
  });

  it('上月為 0：回傳 N/A neutral', () => {
    const result = calculateMoM(100000, 0);
    expect(result.value).toBe(0);
    expect(result.status).toBe('neutral');
    expect(result.display).toBe('N/A');
  });

  it('上月為 null/undefined：回傳 N/A neutral', () => {
    expect(calculateMoM(100000, null).display).toBe('N/A');
    expect(calculateMoM(100000, undefined).display).toBe('N/A');
  });

  it('本月為 0、上月有值：回傳 -100%', () => {
    const result = calculateMoM(0, 100000);
    expect(result.value).toBe(-100);
    expect(result.status).toBe('down');
  });

  it('小數點精度：四捨五入到小數第一位', () => {
    // 100/3 ≈ 33.333... → 33.3
    const result = calculateMoM(100, 75);
    expect(result.value).toBe(33.3);
    expect(result.display).toBe('+33.3%');
  });
});

// ─── calculateROAS ───────────────────────────────────────────────────────────

describe('calculateROAS', () => {
  it('ROAS >= 5：status 為 good', () => {
    const result = calculateROAS(10000, 60000); // ROAS = 6
    expect(result.roas).toBe(6);
    expect(result.status).toBe('good');
    expect(result.display).toBe('6.00');
  });

  it('ROAS = 5（邊界值）：status 為 good', () => {
    const result = calculateROAS(10000, 50000); // ROAS = 5
    expect(result.roas).toBe(5);
    expect(result.status).toBe('good');
  });

  it('3 <= ROAS < 5：status 為 warning', () => {
    const result = calculateROAS(10000, 40000); // ROAS = 4
    expect(result.roas).toBe(4);
    expect(result.status).toBe('warning');
  });

  it('ROAS = 3（邊界值）：status 為 warning', () => {
    const result = calculateROAS(10000, 30000); // ROAS = 3
    expect(result.roas).toBe(3);
    expect(result.status).toBe('warning');
  });

  it('ROAS < 3：status 為 critical', () => {
    const result = calculateROAS(10000, 20000); // ROAS = 2
    expect(result.roas).toBe(2);
    expect(result.status).toBe('critical');
  });

  it('adSpend 為 0：回傳 N/A neutral', () => {
    const result = calculateROAS(0, 60000);
    expect(result.roas).toBe(0);
    expect(result.status).toBe('neutral');
    expect(result.display).toBe('N/A');
  });

  it('adSpend 為 null/undefined：回傳 N/A neutral', () => {
    expect(calculateROAS(null, 60000).display).toBe('N/A');
    expect(calculateROAS(undefined, 60000).display).toBe('N/A');
  });

  it('salesRevenue 為 0：ROAS = 0，status 為 critical', () => {
    const result = calculateROAS(10000, 0); // ROAS = 0
    expect(result.roas).toBe(0);
    expect(result.status).toBe('critical');
  });

  it('ROAS 精度：四捨五入到小數第二位', () => {
    // 25000 / 10000 = 2.5 → 2.50
    const result = calculateROAS(10000, 25000);
    expect(result.roas).toBe(2.5);
    expect(result.display).toBe('2.50');
  });
});

// ─── calculateTop10 ──────────────────────────────────────────────────────────

describe('calculateTop10', () => {
  const sampleData = [
    { productName: 'H919CZ 跑步機', amount: 500000, quantity: 5, channel: 'MOMO' },
    { productName: 'H919CZ 跑步機', amount: 300000, quantity: 3, channel: 'SHOPEE' },
    { productName: 'FIT3102B 飛輪車', amount: 200000, quantity: 2, channel: 'MOMO' },
    { productName: 'FIT3102B 飛輪車', amount: 150000, quantity: 1, channel: 'PCHOME' },
    { productName: 'A001 啞鈴組', amount: 80000, quantity: 8, channel: 'BH官網' },
  ];

  it('依營收高到低排序', () => {
    const top10 = calculateTop10(sampleData);
    expect(top10[0].name).toBe('H919CZ 跑步機');
    expect(top10[1].name).toBe('FIT3102B 飛輪車');
    expect(top10[2].name).toBe('A001 啞鈴組');
  });

  it('正確聚合同產品多筆記錄', () => {
    const top10 = calculateTop10(sampleData);
    const bike = top10.find(p => p.name === 'H919CZ 跑步機');
    expect(bike.revenue).toBe(800000);
    expect(bike.qty).toBe(8);
  });

  it('份額加總約為 100%', () => {
    const top10 = calculateTop10(sampleData);
    const total = top10.reduce((sum, p) => sum + p.share, 0);
    expect(total).toBeCloseTo(100, 0);
  });

  it('最多回傳 10 筆', () => {
    // 製造 15 個不同產品
    const bigData = Array.from({ length: 15 }, (_, i) => ({
      productName: `PROD${i} 產品`,
      amount: (15 - i) * 10000,
      quantity: 1,
      channel: 'MOMO'
    }));
    const top10 = calculateTop10(bigData);
    expect(top10.length).toBe(10);
  });

  it('空資料：回傳空陣列', () => {
    expect(calculateTop10([])).toEqual([]);
  });

  it('groupBy 篩選：只計算指定 group 的資料', () => {
    const mixed = [
      { productName: 'A001 跑步機', amount: 500000, quantity: 5, channel: 'MOMO', group: 'ecom' },
      { productName: 'B001 飛輪車', amount: 200000, quantity: 2, channel: 'SHOPEE', group: 'store' },
    ];
    const ecomOnly = calculateTop10(mixed, 'ecom');
    expect(ecomOnly.length).toBe(1);
    expect(ecomOnly[0].name).toBe('A001 跑步機');
  });

  it('topChannels 格式：取前 3 通路，格式為「通路*數量」', () => {
    const data = [
      { productName: 'H919CZ 跑步機', amount: 100000, quantity: 10, channel: 'MOMO' },
      { productName: 'H919CZ 跑步機', amount: 80000, quantity: 8, channel: 'SHOPEE' },
      { productName: 'H919CZ 跑步機', amount: 60000, quantity: 6, channel: 'PCHOME' },
      { productName: 'H919CZ 跑步機', amount: 40000, quantity: 4, channel: 'BH官網' },
    ];
    const top10 = calculateTop10(data);
    const product = top10[0];
    // topChannels 只取前 3，數量最多的排前面
    expect(product.topChannels).toBe('MOMO*10,SHOPEE*8,PCHOME*6');
  });
});

// ─── generateRecommendation ──────────────────────────────────────────────────

describe('generateRecommendation', () => {
  it('critical → 建議停投文字', () => {
    const result = generateRecommendation({ status: 'critical', notes: '' });
    expect(result).toContain('建議停投');
  });

  it('good → 建議加大預算文字', () => {
    const result = generateRecommendation({ status: 'good', notes: '' });
    expect(result).toContain('加大預算');
  });

  it('warning + 文案更新備註 → 觀察一週文字', () => {
    const result = generateRecommendation({ status: 'warning', notes: '新文案上線' });
    expect(result).toContain('觀察一週');
  });

  it('warning + 無備註 → 持續監控', () => {
    const result = generateRecommendation({ status: 'warning', notes: '' });
    expect(result).toContain('持續監控');
  });

  it('critical 優先於備註（即使有文案更新也走 critical 規則）', () => {
    const result = generateRecommendation({ status: 'critical', notes: '新文案上線' });
    expect(result).toContain('建議停投');
  });
});
