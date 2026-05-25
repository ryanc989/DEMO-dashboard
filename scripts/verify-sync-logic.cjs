/**
 * verify-sync-logic.js
 * Simulates syncSalesIncremental() offline without Firebase/Sheets dependencies.
 * Run with: node scripts/verify-sync-logic.js
 */

'use strict';

const crypto = require('crypto');

// ─── Copied constants (mirror of functions/index.js) ────────────────────────
const CHANNEL_MAP = {
  MOMO:     ['MOMO', 'Momo購物網', 'Ec-Momo', 'momo購物', 'Momo', 'mo寄倉'],
  PCHOME:   ['PCHOME', 'PChome 24h', 'Ec-Pchome', 'P購', 'PC24', 'PChome', 'PC寄倉'],
  SHOPEE:   ['SHOPEE', '蝦皮', 'Shopee', '蝦皮購物'],
  BH:       ['BH官網', '官網', 'BH-Online', 'BH', 'I-BH'],
  好好運動: ['好好運動', 'HOW', '好好'],
  FRIDAY:   ['Friday', '遠東'],
  YAHOO:    ['Y購', 'Yahoo'],
  東森:     ['東森'],
  OTHER:    ['其他'],
};

const KNOWN_CHANNELS = new Set(Object.keys(CHANNEL_MAP));
KNOWN_CHANNELS.add('OTHER');

class DataLossError extends Error {
  constructor(msg) { super(msg); this.name = 'DataLossError'; }
}
class UnknownChannelException extends Error {
  constructor(msg) { super(msg); this.name = 'UnknownChannelException'; }
}

// ─── Stripped-down sync core (no I/O) ───────────────────────────────────────
function hashRows(rows) {
  return crypto.createHash('sha256').update(JSON.stringify(rows)).digest('hex');
}

/**
 * Runs the incremental merge logic in-memory.
 * @param {object} opts
 *   newRawRows     - simulated Sheet rows for current month
 *   existingCache  - simulated existing sales.json (null if absent)
 *   currentMonthPrefix - e.g. "2026-04"
 * @returns {{ status, merged?, newMonthRows?, oldMonthRows?, archived? }}
 */
function runSyncCore({ newRawRows, existingCache, currentMonthPrefix }) {
  const newHash = hashRows(newRawRows);
  const baseRows = existingCache ? (existingCache.data || []) : [];
  const existingHash = existingCache ? (existingCache.month_hash || null) : null;

  // Holiday detection
  if (existingHash && existingHash === newHash) {
    return { status: 204, message: 'No changes detected (holiday/no-op)' };
  }

  // Simulate cleanSalesRows: rows are already clean objects in the test
  const newMonthRows = newRawRows;

  // Channel validation
  for (const row of newMonthRows) {
    if (!KNOWN_CHANNELS.has(row.channel)) {
      throw new UnknownChannelException(
        `Unknown channel "${row.channel}" (raw: "${row.channelRaw || row.channel}") not in CHANNEL_MAP. Write blocked.`
      );
    }
  }

  // Count validation
  const oldMonthRows = baseRows.filter(r => (r.date || '').startsWith(currentMonthPrefix));
  if (newMonthRows.length < oldMonthRows.length) {
    throw new DataLossError(
      `DataLossError: new month count (${newMonthRows.length}) < existing (${oldMonthRows.length}). Write blocked.`
    );
  }

  // Yearly freeze check
  const archived = [];
  const thisYear = parseInt(currentMonthPrefix.slice(0, 4), 10);
  const oldYears = [...new Set(baseRows.map(r => (r.date || '').slice(0, 4)).filter(Boolean))];
  for (const yr of oldYears) {
    if (parseInt(yr, 10) < thisYear) {
      const yearRows = baseRows.filter(r => (r.date || '').startsWith(yr));
      if (yearRows.length > 0) archived.push({ year: yr, count: yearRows.length });
    }
  }

  const otherRows = baseRows.filter(r => !(r.date || '').startsWith(currentMonthPrefix));
  const merged = [...otherRows, ...newMonthRows];

  return {
    status: 200,
    merged: merged.length,
    newMonthRows: newMonthRows.length,
    oldMonthRows: oldMonthRows.length,
    archived,
    month_hash: newHash,
  };
}

// ─── Test harness ─────────────────────────────────────────────────────────────
const PASS = '\x1b[32m✔ PASS\x1b[0m';
const FAIL = '\x1b[31m✗ FAIL\x1b[0m';

let totalPass = 0;
let totalFail = 0;

function assert(label, condition, detail = '') {
  if (condition) {
    console.log(`  ${PASS}  ${label}`);
    totalPass++;
  } else {
    console.log(`  ${FAIL}  ${label}${detail ? ' — ' + detail : ''}`);
    totalFail++;
  }
}

// ─── Shared fixtures ──────────────────────────────────────────────────────────
const MONTH = '2026-04';

function makeRows(count, channel = 'MOMO', datePrefix = MONTH) {
  return Array.from({ length: count }, (_, i) => ({
    date: `${datePrefix}-${String(i % 28 + 1).padStart(2, '0')}`,
    channel,
    channelRaw: channel,
    productCode: `P${String(i).padStart(3, '0')}`,
    productName: `Product ${i}`,
    amount: 1000 + i,
    quantity: 1,
  }));
}

// ─── Case 1: Normal day — new rows arrive, history untouched ─────────────────
console.log('\n── Case 1: 正常日（新筆數增加，歷史數據完整）──────────────────────────────');
(function () {
  const historicalRows = makeRows(50, 'SHOPEE', '2026-03');
  const oldMonthRows = makeRows(10, 'MOMO', MONTH);
  const existingCache = {
    data: [...historicalRows, ...oldMonthRows],
    month_hash: hashRows(oldMonthRows), // old hash of 10 rows
  };
  const newRawRows = makeRows(15, 'MOMO', MONTH); // 15 > 10

  const result = runSyncCore({ newRawRows, existingCache, currentMonthPrefix: MONTH });

  assert('status is 200', result.status === 200, `got ${result.status}`);
  assert('merged total = historical(50) + new month(15) = 65', result.merged === 65, `got ${result.merged}`);
  assert('newMonthRows = 15', result.newMonthRows === 15, `got ${result.newMonthRows}`);
  assert('oldMonthRows = 10', result.oldMonthRows === 10, `got ${result.oldMonthRows}`);
  assert('history not destroyed (merged >= old total)', result.merged >= historicalRows.length, `merged=${result.merged}`);
})();

// ─── Case 2: Holiday — identical content, skip write ─────────────────────────
console.log('\n── Case 2: 休假日（內容無異動，優雅跳過 204）──────────────────────────────');
(function () {
  const existingRows = makeRows(10, 'MOMO', MONTH);
  const existingCache = {
    data: existingRows,
    month_hash: hashRows(existingRows), // same hash
  };
  const newRawRows = existingRows.slice(); // identical content

  const result = runSyncCore({ newRawRows, existingCache, currentMonthPrefix: MONTH });

  assert('status is 204', result.status === 204, `got ${result.status}`);
  assert('message mentions no changes', result.message.includes('No changes'), `"${result.message}"`);
})();

// ─── Case 3: Anomaly — new count < old count, block write ────────────────────
console.log('\n── Case 3: 異常日（新筆數少於舊筆數，DataLossError 阻擋）──────────────────');
(function () {
  const oldMonthRows = makeRows(10, 'MOMO', MONTH);
  const existingCache = {
    data: oldMonthRows,
    month_hash: 'differenthash', // force past hash check
  };
  const newRawRows = makeRows(5, 'MOMO', MONTH); // 5 < 10

  let threw = null;
  try {
    runSyncCore({ newRawRows, existingCache, currentMonthPrefix: MONTH });
  } catch (err) {
    threw = err;
  }

  assert('throws DataLossError', threw && threw.name === 'DataLossError', threw ? threw.name : 'no error');
  assert('error message mentions count', threw && threw.message.includes('5') && threw.message.includes('10'), threw ? threw.message : '');
  assert('no write occurred (exception path)', threw !== null);
})();

// ─── Case 4: Unknown channel — block write ────────────────────────────────────
console.log('\n── Case 4: 新標籤（未知通路，UnknownChannelException 阻擋）────────────────');
(function () {
  const existingCache = {
    data: makeRows(5, 'MOMO', MONTH),
    month_hash: 'differenthash',
  };
  const newRawRows = [
    ...makeRows(6, 'MOMO', MONTH),
    { date: `${MONTH}-05`, channel: 'TIKTOK_SHOP', channelRaw: 'TikTok Shop新開業', productCode: 'X001', amount: 5000, quantity: 1 },
  ];

  let threw = null;
  try {
    runSyncCore({ newRawRows, existingCache, currentMonthPrefix: MONTH });
  } catch (err) {
    threw = err;
  }

  assert('throws UnknownChannelException', threw && threw.name === 'UnknownChannelException', threw ? threw.name : 'no error');
  assert('error mentions unknown channel', threw && threw.message.includes('TIKTOK_SHOP'), threw ? threw.message : '');
  assert('no write occurred (exception path)', threw !== null);
})();

// ─── Bonus Case 5: Yearly freeze triggered ────────────────────────────────────
console.log('\n── Case 5: 跨年凍結（舊年資料自動歸檔偵測）────────────────────────────────');
(function () {
  const oldYearRows = makeRows(30, 'MOMO', '2025-12');
  const existingCache = {
    data: oldYearRows,
    month_hash: 'differenthash',
  };
  const newRawRows = makeRows(5, 'MOMO', '2026-01');

  const result = runSyncCore({ newRawRows, existingCache, currentMonthPrefix: '2026-01' });

  assert('status is 200', result.status === 200, `got ${result.status}`);
  assert('year 2025 flagged for archive', result.archived.some(a => a.year === '2025'), JSON.stringify(result.archived));
  assert('archived 30 rows for 2025', result.archived.find(a => a.year === '2025')?.count === 30);
})();

// ─── Summary ──────────────────────────────────────────────────────────────────
console.log('\n══════════════════════════════════════════════════════════════════════');
console.log(`  Results: ${totalPass} passed, ${totalFail} failed`);
if (totalFail === 0) {
  console.log('  \x1b[32mAll tests passed.\x1b[0m');
} else {
  console.log('  \x1b[31mSome tests failed — review output above.\x1b[0m');
  process.exit(1);
}
