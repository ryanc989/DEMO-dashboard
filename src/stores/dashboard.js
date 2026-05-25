import { defineStore } from 'pinia';
import { computePeriods } from '@/utils/periodCalculations';

function getThisMonthRange() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth(); // 0-indexed
  const start = new Date(Date.UTC(y, m, 1)).getTime();
  const end   = new Date(Date.UTC(y, m, now.getDate())).getTime(); // today (MTD)
  return [start, end];
}

const [DEFAULT_START, DEFAULT_END] = getThisMonthRange();

function tsToDateStr(ts) {
  const d = new Date(ts);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isValidRange(val) {
  return Array.isArray(val) && val.length === 2 && val[0] != null && val[1] != null;
}

export const useDashboardStore = defineStore('dashboard', {
  state: () => ({
    selectedDateRange: [DEFAULT_START, DEFAULT_END],
    selectedChannel: 'ALL',
    selectedBrand: 'ALL',
  }),

  getters: {
    // Returns { p1, p2, p3, aligned } with start/end date strings.
    // aligned=true when the range is MTD (starts on 1st, same month, before last day).
    activePeriods(state) {
      const range = isValidRange(state.selectedDateRange)
        ? state.selectedDateRange
        : [DEFAULT_START, DEFAULT_END];
      const [startTs, endTs] = range;
      return computePeriods(tsToDateStr(startTs), tsToDateStr(endTs));
    },

    isMTD() {
      return this.activePeriods.aligned;
    },

    // Convenience: date strings for the active P1 period.
    // Keys match computeGrowthByDateButton({ startDate, endDate }) AND
    // direct range guards (start/end aliases also exposed).
    p1DateRange(state) {
      const range = isValidRange(state.selectedDateRange)
        ? state.selectedDateRange
        : [DEFAULT_START, DEFAULT_END];
      const [startTs, endTs] = range;
      const startDate = tsToDateStr(startTs);
      const endDate   = tsToDateStr(endTs);
      return {
        startDate,        // for computeGrowthByDateButton
        endDate,
        start: startDate, // for direct range filtering in SalesView
        end:   endDate,
      };
    },
  },

  actions: {
    // Ignore null/incomplete values (e.g. n-date-picker cleared mid-selection)
    updateDateRange(val) {
      if (isValidRange(val)) {
        this.selectedDateRange = val;
      }
    },
    updateChannel(val) {
      this.selectedChannel = val;
    },
    updateBrand(val) {
      this.selectedBrand = val;
    },
  },
});
