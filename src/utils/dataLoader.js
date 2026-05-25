// Data Loader

/**
 * 將 YYYY-MM 格式轉換為 Google Sheet 分頁名稱
 * @param {string} dateString - 格式 'YYYY-MM'，例: '2026-03'
 * @returns {string} 例: '26年03月廣告編排'
 */
export function formatSheetTabName(dateString) {
  if (!dateString) return '';
  const [year, month] = dateString.split('-');
  const shortYear = year.slice(-2);
  return `${shortYear}年${month}月廣告編排`;
}
