/**
 * FD Dashboard V7.0 - Dynamic YoY/MoM Equivalent-Period Calculations
 *
 * Supports arbitrary date ranges (not just calendar months).
 * P1 = [startDate, endDate]
 *
 * Standard mode (non-MTD):
 *   P2 = MoM prior period: [startDate - D, startDate - 1]  (same duration)
 *   P3 = YoY same period:  [startDate - 1yr, endDate - 1yr] (leap-year safe)
 *
 * MTD-aligned mode (auto-detected when P1 starts on 1st of a month and ends before last day):
 *   P2 = calendar-aligned MoM: [startDate - 1 month, endDate - 1 month]
 *   P3 = calendar-aligned YoY: [startDate - 1 year,  endDate - 1 year]
 */

/**
 * Parse a 'YYYY-MM-DD' string into a UTC midnight Date to avoid timezone shifts.
 * @param {string} dateStr
 * @returns {Date}
 */
function parseDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/**
 * Format a Date to 'YYYY-MM-DD'.
 * @param {Date} date
 * @returns {string}
 */
function formatDate(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Subtract days from a Date (returns a new Date).
 * @param {Date} date
 * @param {number} days
 * @returns {Date}
 */
function subtractDays(date, days) {
  return new Date(date.getTime() - days * 86400000);
}

/**
 * Subtract one calendar month from a Date, clamping to month-end when the day overflows.
 * e.g. 2026-03-31 → 2026-02-28  (Feb has 28 days in 2026)
 *      2026-01-15 → 2025-12-15
 * @param {Date} date
 * @returns {Date}
 */
function subtractOneMonth(date) {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth(); // 0-based; m-1 can be -1 (Dec of previous year, JS handles it)
  const d = date.getUTCDate();
  const candidate = new Date(Date.UTC(y, m - 1, d));
  const targetMonth = ((m - 1) + 12) % 12;
  if (candidate.getUTCMonth() !== targetMonth) {
    // Day overflowed into next month (e.g. March 31 → Feb 31 → March 3); clamp to last day
    return new Date(Date.UTC(y, m, 0)); // day 0 = last day of month m-1
  }
  return candidate;
}

/**
 * Detect whether a date range is an MTD (Month-To-Date) window:
 * starts on the 1st of a month, ends within the same month, and ends before the last day.
 * @param {string} startDate 'YYYY-MM-DD'
 * @param {string} endDate   'YYYY-MM-DD'
 * @returns {boolean}
 */
export function isMTDRange(startDate, endDate) {
  const [sy, sm, sd] = startDate.split('-').map(Number);
  if (sd !== 1) return false; // must start on the 1st
  const [ey, em, ed] = endDate.split('-').map(Number);
  if (ey !== sy || em !== sm) return false; // must be same year and month
  const lastDay = new Date(Date.UTC(sy, sm, 0)).getUTCDate(); // sm is 1-indexed here, so this is correct
  return ed < lastDay;
}

/**
 * Shift a Date by exactly one year back, with leap-year clamping.
 * e.g. 2024-02-29 → 2023-02-28  (no Feb 29 in 2023)
 * @param {Date} date
 * @returns {Date}
 */
function subtractOneYear(date) {
  const y = date.getUTCFullYear() - 1;
  const m = date.getUTCMonth();   // 0-based
  const d = date.getUTCDate();
  // Clamp: if day overflows (only Feb 29 → Feb 28), Date constructor rolls over;
  // we detect by checking if the day changed and clamp back.
  const candidate = new Date(Date.UTC(y, m, d));
  if (candidate.getUTCMonth() !== m) {
    // Rolled over (only happens for Feb 29 in a non-leap year)
    return new Date(Date.UTC(y, m + 1, 0)); // last day of that month
  }
  return candidate;
}

/**
 * Compute the three comparison periods for a given date range.
 *
 * MTD-aligned mode is auto-detected (or can be forced via options.aligned).
 * When aligned:
 *   P2 = same day range shifted one calendar month back (e.g. 05/01-05/06 → 04/01-04/06)
 *   P3 = same day range shifted one year back            (e.g. 2026/05/01-05/06 → 2025/05/01-05/06)
 *
 * Standard (non-aligned) mode:
 *   P2 = equal-length window immediately before P1
 *   P3 = P1 shifted back exactly one year (leap-year safe)
 *
 * @param {string} startDate - 'YYYY-MM-DD'
 * @param {string} endDate   - 'YYYY-MM-DD'
 * @param {{ aligned?: boolean }} [options]
 * @returns {{
 *   p1: { start: string, end: string },
 *   p2: { start: string, end: string },
 *   p3: { start: string, end: string },
 *   aligned: boolean
 * }}
 */
export function computePeriods(startDate, endDate, options = {}) {
  const p1Start = parseDate(startDate);
  const p1End = parseDate(endDate);

  const aligned = options.aligned !== undefined
    ? options.aligned
    : isMTDRange(startDate, endDate);

  let p2Start, p2End, p3Start, p3End;

  if (aligned) {
    // MTD calendar-aligned: shift both endpoints by one month / one year
    p2Start = subtractOneMonth(p1Start);
    p2End   = subtractOneMonth(p1End);
    p3Start = subtractOneYear(p1Start);
    p3End   = subtractOneYear(p1End);
  } else {
    // Standard equal-length: D-day window immediately before P1
    const D = Math.round((p1End - p1Start) / 86400000) + 1;
    p2End   = subtractDays(p1Start, 1);
    p2Start = subtractDays(p1Start, D);
    p3Start = subtractOneYear(p1Start);
    p3End   = subtractOneYear(p1End);
  }

  return {
    p1: { start: formatDate(p1Start), end: formatDate(p1End) },
    p2: { start: formatDate(p2Start), end: formatDate(p2End) },
    p3: { start: formatDate(p3Start), end: formatDate(p3End) },
    aligned,
  };
}

/**
 * Check whether a date string falls within [rangeStart, rangeEnd] (inclusive).
 * @param {string} dateStr
 * @param {string} rangeStart
 * @param {string} rangeEnd
 * @returns {boolean}
 */
function inRange(dateStr, rangeStart, rangeEnd) {
  return dateStr >= rangeStart && dateStr <= rangeEnd;
}

/**
 * Calculate growth rate, returning null (not NaN) when denominator is 0.
 * @param {number} current
 * @param {number} prior
 * @returns {number|null}  percentage value, e.g. 12.5 means +12.5%
 */
function growthRate(current, prior) {
  if (!prior || prior === 0) return null;
  return ((current - prior) / prior) * 100;
}

/**
 * Compute per-channel YoY/MoM rates over an arbitrary date range.
 *
 * Each record in `allSalesData` is expected to have:
 *   - date:     string 'YYYY-MM-DD'
 *   - channel:  string  (raw channel / store name)
 *   - amount:   number  (revenue)
 *   - isStore:  boolean (true = 門市 revenue; false = 電商 revenue)
 *     OR the caller can pre-label using a `channelType` field ('store' | 'ecom')
 *
 * @param {string} startDate
 * @param {string} endDate
 * @param {Array<{date:string, channel:string, amount:number, isStore?:boolean, channelType?:string}>} allSalesData
 * @param {{ getChannelKey?: (item: object) => string, isStore?: (item: object) => boolean }} [options]
 * @returns {Array<{
 *   channelKey: string,
 *   p1_store: number, p1_ecom: number, p1_total: number,
 *   p2_store: number, p2_ecom: number, p2_total: number,
 *   p3_store: number, p3_ecom: number, p3_total: number,
 *   mom_store: number|null, mom_ecom: number|null, mom_total: number|null,
 *   yoy_store: number|null, yoy_ecom: number|null, yoy_total: number|null,
 * }>}
 */
export function computeChannelGrowthRates(startDate, endDate, allSalesData, options = {}) {
  const { p1, p2, p3 } = computePeriods(startDate, endDate);

  // Default key extractor: use channel field directly
  const getChannelKey = options.getChannelKey || ((item) => (item.channel || '').toString().trim());

  // Default store discriminator: check isStore field, then channelType
  const isStoreFn = options.isStore || ((item) => {
    if (typeof item.isStore === 'boolean') return item.isStore;
    return item.channelType === 'store';
  });

  // Accumulator structure per channelKey per period
  const PERIODS = ['p1', 'p2', 'p3'];
  const buckets = {};  // { channelKey: { p1: {store, ecom}, p2: {store, ecom}, p3: {store, ecom} } }

  const ensure = (key) => {
    if (!buckets[key]) {
      buckets[key] = {
        p1: { store: 0, ecom: 0 },
        p2: { store: 0, ecom: 0 },
        p3: { store: 0, ecom: 0 },
      };
    }
    return buckets[key];
  };

  for (const item of allSalesData) {
    const dateStr = item.date;
    if (!dateStr) continue;

    const key = getChannelKey(item);
    const rev = item.amount || 0;
    const store = isStoreFn(item);
    const bucket = ensure(key);

    if (inRange(dateStr, p1.start, p1.end)) {
      store ? (bucket.p1.store += rev) : (bucket.p1.ecom += rev);
    } else if (inRange(dateStr, p2.start, p2.end)) {
      store ? (bucket.p2.store += rev) : (bucket.p2.ecom += rev);
    } else if (inRange(dateStr, p3.start, p3.end)) {
      store ? (bucket.p3.store += rev) : (bucket.p3.ecom += rev);
    }
  }

  return Object.entries(buckets).map(([channelKey, periods]) => {
    const p1s = periods.p1.store, p1e = periods.p1.ecom;
    const p2s = periods.p2.store, p2e = periods.p2.ecom;
    const p3s = periods.p3.store, p3e = periods.p3.ecom;
    const p1t = p1s + p1e, p2t = p2s + p2e, p3t = p3s + p3e;

    return {
      channelKey,

      // Raw period sums
      p1_store: p1s, p1_ecom: p1e, p1_total: p1t,
      p2_store: p2s, p2_ecom: p2e, p2_total: p2t,
      p3_store: p3s, p3_ecom: p3e, p3_total: p3t,

      // Growth rates (null when no prior data)
      mom_store: growthRate(p1s, p2s),
      mom_ecom:  growthRate(p1e, p2e),
      mom_total: growthRate(p1t, p2t),

      yoy_store: growthRate(p1s, p3s),
      yoy_ecom:  growthRate(p1e, p3e),
      yoy_total: growthRate(p1t, p3t),
    };
  });
}

/**
 * Convenience: given activeDateBtn label and the full rawData array,
 * derive startDate/endDate and return computeChannelGrowthRates results.
 *
 * Date mappings (relative to today):
 *   '本月'     → first day of current month … today
 *   '上月'     → first … last day of previous month
 *   '上季'     → first … last day of previous quarter
 *   '去年同月' → first … last day of same month last year
 *   custom     → pass { startDate, endDate } directly
 *
 * @param {string|{startDate:string,endDate:string}} btnLabelOrRange
 * @param {Array} allSalesData
 * @param {object} [options]  forwarded to computeChannelGrowthRates
 * @returns {{ periods: object, results: Array }}
 */
export function computeGrowthByDateButton(btnLabelOrRange, allSalesData, options = {}) {
  const today = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const utcToday = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));

  let startDate, endDate;

  if (typeof btnLabelOrRange === 'object') {
    ({ startDate, endDate } = btnLabelOrRange);
  } else {
    const label = btnLabelOrRange;
    const y = utcToday.getUTCFullYear();
    const m = utcToday.getUTCMonth(); // 0-based

    if (label === '本月') {
      startDate = ymd(new Date(Date.UTC(y, m, 1)));
      endDate = ymd(utcToday);
    } else if (label === '上月') {
      const lastDay = new Date(Date.UTC(y, m, 0));       // day 0 = last day of prev month
      const firstDay = new Date(Date.UTC(y, m - 1, 1));
      startDate = ymd(firstDay);
      endDate = ymd(lastDay);
    } else if (label === '上季') {
      const currentQuarter = Math.floor(m / 3); // 0-based quarter
      const prevQStart = (currentQuarter - 1) * 3;
      const firstDay = new Date(Date.UTC(y, prevQStart < 0 ? prevQStart + 12 : prevQStart, 1));
      const lastMonth = prevQStart < 0 ? prevQStart + 14 : prevQStart + 2;
      const lastYear = prevQStart < 0 ? y - 1 : y;
      const lastDay = new Date(Date.UTC(lastYear, lastMonth + 1, 0));
      startDate = ymd(new Date(Date.UTC(prevQStart < 0 ? y - 1 : y, prevQStart < 0 ? prevQStart + 12 : prevQStart, 1)));
      endDate = ymd(lastDay);
    } else if (label === '去年同月') {
      startDate = ymd(new Date(Date.UTC(y - 1, m, 1)));
      endDate = ymd(new Date(Date.UTC(y - 1, m + 1, 0)));
    } else {
      // Fallback: current month
      startDate = ymd(new Date(Date.UTC(y, m, 1)));
      endDate = ymd(utcToday);
    }
  }

  const periods = computePeriods(startDate, endDate);
  const results = computeChannelGrowthRates(startDate, endDate, allSalesData, options);

  return { startDate, endDate, periods, results };
}
