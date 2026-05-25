<template>
  <section class="mb-6">
    <div class="flex items-center justify-between mb-3">
      <div class="flex items-center gap-2">
        <span class="w-1 h-5 bg-violet-500 rounded-full inline-block"></span>
        <h2 class="text-sm font-semibold text-violet-500 uppercase tracking-widest">活動策略</h2>
      </div>
      <n-input
        v-model:value="searchKeyword"
        placeholder="搜尋活動、平台 (Google/Meta)、通路 (momo/官網) 或產品..."
        clearable
        style="width: 280px"
      />
    </div>
    <div class="bg-white rounded-lg shadow-md p-4">
      <!-- 廣告效率對比圖（蝴蝶圖） -->
      <div class="border border-gray-100 rounded-lg p-4 mb-4 bg-gray-50">
        <h4
          class="text-sm font-semibold text-gray-600 mb-2 cursor-default"
          title="蝴蝶圖：左軸為廣告費佔比（佔總花費），右軸為銷售貢獻佔比（佔總業績）。&#10;若廣告費佔比 &gt; 銷售貢獻佔比，代表該通路效率偏低。"
        >廣告效率對比（廣告費佔比 vs 銷售貢獻佔比）ⓘ</h4>
        <div
          ref="butterflyChartRef"
          :style="`width: 100%; height: ${Math.max(260, strategyTableData.filter(r => !r.isTotal && r.isCampaignRow).length * 36 + 50)}px;`"
        ></div>
      </div>

      <!-- 廣告活動明細表 -->
      <h4 class="text-sm font-semibold text-gray-600 mb-3 border-l-4 border-blue-500 pl-3">廣告活動明細</h4>
      <n-data-table
        :columns="strategyColumns"
        :data="strategyTableData"
        :pagination="{ pageSize: 10 }"
        :row-key="(row) => row.key"
        :default-expanded-row-keys="[]"
        :row-props="(row) => row.isTotal
          ? { style: 'background:#f1f5f9;font-weight:700;border-bottom:2px solid #cbd5e1;' }
          : row.isGroupHeader
            ? { style: `background:${row.groupBg};border-top:3px solid ${row.groupBorder};border-bottom:2px solid ${row.groupBorder};` }
            : row.isCampaignRow
              ? { style: 'background:#fafafa;' }
              : {}"
        striped
        scroll-x="780"
      />
    </div>
  </section>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, h } from 'vue';
import { NInput, NDataTable } from 'naive-ui';
import * as echarts from 'echarts';
import { calculateROAS, generateRecommendation } from '@/utils/calculations';
import { normalizeChannelName } from '@/utils/dataProcessor';

const props = defineProps({
  filteredData:  { type: Array,  required: true },
  campaignMeta:  { type: Object, required: true },
  salesData:     { type: Array,  required: true },
  selectedMonth: { type: String, required: true },
  activeTab:     { type: String, required: true },
});

// ── Internal state ─────────────────────────────────────────────────────────
const searchKeyword = ref('');

// ── Lookup constants ───────────────────────────────────────────────────────
const channelLabelMap = {
  MOMO: 'momo', SHOPEE: '蝦皮', PCHOME: 'PChome',
  OFFICIAL_BH: 'BH官網', OFFICIAL_HOW: 'HOW官網', ALL: '全通路',
};

const objectiveMap = {
  CONVERSION: { icon: '🎯', label: '轉換',   color: '#7c3aed', bg: '#ede9fe' },
  TRAFFIC:    { icon: '🚦', label: '流量',   color: '#047857', bg: '#d1fae5' },
  PMAX:       { icon: '⚡', label: 'PMAX',   color: '#b45309', bg: '#fef3c7' },
  KEYWORD:    { icon: '🔍', label: '關鍵字', color: '#0369a1', bg: '#e0f2fe' },
  AWARENESS:  { icon: '👁️', label: '曝光',  color: '#64748b', bg: '#f1f5f9' },
  LEADS:      { icon: '📋', label: '名單',   color: '#0f766e', bg: '#ccfbf1' },
};

const platformLabelMap = { META: 'FB', GOOGLE: 'Google', TIKTOK: 'TikTok', LINE: 'LINE' };

// ── Utilities ──────────────────────────────────────────────────────────────
function formatCurrency(amount) {
  if (!amount && amount !== 0) return 'NT$ 0';
  return `NT$ ${Math.round(amount).toLocaleString('zh-TW')}`;
}

// ── strategyTableData ──────────────────────────────────────────────────────
const strategyTableData = computed(() => {
  const data = props.filteredData;

  const campaignMap = {};
  data.forEach(item => {
    const key = item.campaign || item.adAccount;
    if (!campaignMap[key]) campaignMap[key] = [];
    campaignMap[key].push(item);
  });

  let filteredCampaignEntries = Object.entries(campaignMap);
  if (searchKeyword.value) {
    const keyword = searchKeyword.value.toLowerCase();
    filteredCampaignEntries = filteredCampaignEntries.filter(([campaignKey, items]) => {
      const meta = props.campaignMeta[campaignKey];
      const matchParent =
        campaignKey.toLowerCase().includes(keyword) ||
        (meta?.source_platform && meta.source_platform.toLowerCase().includes(keyword)) ||
        (meta?.target_channel  && meta.target_channel.toLowerCase().includes(keyword));
      const matchChildren = items.some(item =>
        item.productName.toLowerCase().includes(keyword) ||
        item.productCode.toLowerCase().includes(keyword)
      );
      return matchParent || matchChildren;
    });
  }

  const rows = filteredCampaignEntries.map(([campaignKey, items]) => {
    const totalSpend   = items.reduce((sum, i) => sum + i.actualSpend, 0);
    const totalRevenue = items.reduce((sum, i) => sum + i.salesRevenue, 0);
    const roasResult   = calculateROAS(totalSpend, totalRevenue);

    const uniqueCodes    = [...new Set(items.map(i => i.productCode))];
    const uniquePlatforms = [...new Set(items.map(i => i.platform))];
    const uniqueChannels  = [...new Set(items.map(i => i.targetChannel))];

    const totalTargetQty = items.reduce((sum, i) => sum + (i.targetQty || 0), 0);
    const totalActualQty = items.reduce((sum, i) => sum + (i.actualQty || 0), 0);

    const objectiveCountMap = {};
    items.forEach(i => {
      const obj = i.adObjective || i.objective || 'CONVERSION';
      objectiveCountMap[obj] = (objectiveCountMap[obj] || 0) + 1;
    });

    const totalDays   = items.reduce((s, i) => s + (i.days || 0), 0);
    const totalBudget = items.reduce((sum, i) => sum + (i.totalBudget || 0), 0);

    return {
      key: campaignKey,
      campaign: campaignKey,
      productCode: uniqueCodes.join(', '),
      productName: uniqueCodes.length === 1 ? items[0].productName : `${uniqueCodes.length} 個品項`,
      platform: props.campaignMeta[campaignKey]?.source_platform
        ?? (uniquePlatforms.length === 1 ? uniquePlatforms[0] : uniquePlatforms.join(' / ')),
      targetChannel: props.campaignMeta[campaignKey]?.target_channel
        ?? (uniqueChannels.length === 1 ? uniqueChannels[0] : uniqueChannels.join(' / ')),
      adObjective: props.campaignMeta[campaignKey]?.objective || null,
      objectiveSummary: objectiveCountMap,
      totalBudget,
      actualSpend: totalSpend,
      salesRevenue: totalRevenue,
      targetQty: totalTargetQty,
      actualQty: totalActualQty,
      roas: roasResult.roas,
      roasStatus: roasResult.status,
      recommendation: generateRecommendation({ status: roasResult.status }),
      isCampaignRow: true,
      childAds: items,
      days: totalDays,
    };
  });

  const grandTotalSpend   = rows.reduce((s, r) => s + r.actualSpend, 0);
  const grandTotalRevenue = rows.reduce((s, r) => s + r.salesRevenue, 0);
  rows.forEach(row => {
    row.adSpendShare = grandTotalSpend > 0
      ? parseFloat((row.actualSpend   / grandTotalSpend   * 100).toFixed(1)) : 0;
    row.salesRevenueShare = grandTotalRevenue > 0
      ? parseFloat((row.salesRevenue / grandTotalRevenue * 100).toFixed(1)) : 0;
  });

  const grandTotalQty  = rows.reduce((s, r) => s + (r.targetQty || 0), 0);
  const grandActualQty = rows.reduce((s, r) => s + (r.actualQty  || 0), 0);
  const grandROAS      = grandTotalSpend > 0
    ? parseFloat((grandTotalRevenue / grandTotalSpend).toFixed(2)) : 0;
  const grandTotalBudget = rows.reduce((s, r) => s + (r.totalBudget || 0), 0);

  const totalRow = {
    key: '__total__',
    isTotal: true,
    isCampaignRow: false,
    campaign: '',
    productCode: '',
    platform: '',
    targetChannel: '',
    totalBudget: grandTotalBudget,
    actualSpend: grandTotalSpend,
    salesRevenue: grandTotalRevenue,
    targetQty: grandTotalQty,
    actualQty: grandActualQty,
    roas: grandROAS,
    roasStatus: grandROAS > 15 ? 'good' : grandROAS >= 5 ? 'warning' : 'critical',
    adSpendShare: 100,
    salesRevenueShare: 100,
  };

  // Group rows by campaign name prefix (FB_ → Meta, G_ → Google, else Other)
  const prefixGroups = {
    META:   { rows: [], label: 'Facebook / Meta', icon: '📘', color: '#1877f2', bg: '#eff6ff', border: '#bfdbfe' },
    GOOGLE: { rows: [], label: 'Google Ads',       icon: '🔍', color: '#db4437', bg: '#fff1f0', border: '#fca5a5' },
    OTHER:  { rows: [], label: '其他平台',           icon: '📡', color: '#6b7280', bg: '#f9fafb', border: '#e5e7eb' },
  };
  rows.forEach(row => {
    const key = (row.campaign || '').toUpperCase();
    if (key.startsWith('FB_')) prefixGroups.META.rows.push(row);
    else if (key.startsWith('G_')) prefixGroups.GOOGLE.rows.push(row);
    else prefixGroups.OTHER.rows.push(row);
  });
  const groupedRows = [];
  Object.values(prefixGroups).forEach(grp => {
    if (grp.rows.length === 0) return;
    const grpSpend   = grp.rows.reduce((s, r) => s + r.actualSpend, 0);
    const grpRevenue = grp.rows.reduce((s, r) => s + r.salesRevenue, 0);
    const grpROAS    = grpSpend > 0 ? parseFloat((grpRevenue / grpSpend).toFixed(2)) : 0;
    groupedRows.push({
      key:           `__group_${grp.label}__`,
      isGroupHeader: true,
      isCampaignRow: false,
      isTotal:       false,
      groupLabel:    grp.label,
      groupIcon:     grp.icon,
      groupColor:    grp.color,
      groupBg:       grp.bg,
      groupBorder:   grp.border,
      groupCount:    grp.rows.length,
      actualSpend:   grpSpend,
      salesRevenue:  grpRevenue,
      roas:          grpROAS,
    });
    groupedRows.push(...grp.rows);
  });

  return [totalRow, ...groupedRows];
});

// ── Column render helpers ──────────────────────────────────────────────────

function renderCampaignCell(row) {
  if (row.isTotal) return h('span', { style: 'font-weight:700;color:#374151;font-size:13px;' }, '全計畫總計');
  if (row.isGroupHeader) {
    return h('div', { style: 'display:flex;align-items:center;gap:8px;' }, [
      h('span', { style: `font-size:13px;font-weight:700;color:${row.groupColor};` },
        `${row.groupIcon} ${row.groupLabel}`),
      h('span', {
        style: `font-size:11px;font-weight:600;color:${row.groupColor};background:white;padding:1px 8px;border-radius:99px;border:1px solid ${row.groupBorder};`
      }, `${row.groupCount} 個計畫`),
    ]);
  }
  if (row.isCampaignRow) {
    return h('div', { style: 'display:flex;flex-direction:column;gap:1px;' }, [
      h('span', { style: 'font-weight:700;color:#1a56db;font-size:13px;' }, row.campaign),
      h('span', { style: 'font-size:11px;color:#6b7280;' }, row.productCode),
    ]);
  }
  return h('div', { style: 'padding-left:16px;border-left:2px solid #e5e7eb;margin-left:4px;' }, [
    h('span', { style: 'font-size:12px;color:#374151;' }, row.productCode),
  ]);
}

function renderStrategyCell(row) {
  if (row.isTotal || row.isGroupHeader) return h('span', { style: 'color:#9ca3af;font-size:12px;' }, '—');
  if (row.isCampaignRow) {
    const src = platformLabelMap[row.platform] || row.platform || '?';
    const dst = channelLabelMap[row.targetChannel] || row.targetChannel || '?';
    const pathTag = h('span', {
      style: 'display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:700;color:#475569;background:#f1f5f9;white-space:nowrap;'
    }, `${src} → ${dst}`);

    const summaryMap = row.objectiveSummary || {};
    const objTags = Object.entries(summaryMap).map(([objKey, count]) => {
      const obj = objectiveMap[objKey] || { icon: '📌', label: objKey, color: '#6b7280', bg: '#f3f4f6' };
      return h('span', {
        style: `display:inline-flex;align-items:center;gap:4px;padding:2px 10px;border-radius:99px;font-size:11px;font-weight:700;color:${obj.color};background:${obj.bg};white-space:nowrap;`
      }, `${obj.icon} ${obj.label} ×${count}`);
    });

    const tagsRow = objTags.length > 0
      ? h('div', { style: 'display:flex;flex-wrap:wrap;gap:4px;margin-top:2px;' }, objTags)
      : null;
    return h('div', { style: 'display:flex;flex-direction:column;gap:4px;' }, tagsRow ? [pathTag, tagsRow] : [pathTag]);
  }
  return h('span', {}, '');
}

function renderBudgetCell(row) {
  if (row.isGroupHeader) return h('span', {}, '');
  if (row.isTotal) {
    return h('div', { style: 'font-size:13px;font-weight:700;color:#111827;' }, formatCurrency(row.totalBudget || 0));
  }
  if (row.isCampaignRow) {
    const budget = row.totalBudget || 0;
    const spend  = row.actualSpend || 0;
    const usageRate = budget > 0 ? Math.round(spend / budget * 100) : null;
    const rateColor = usageRate == null ? '#9ca3af' : usageRate > 95 ? '#ef4444' : usageRate > 80 ? '#f59e0b' : '#6b7280';
    return h('div', {}, [
      h('div', { style: 'font-size:13px;font-weight:700;color:#111827;' }, formatCurrency(budget)),
      usageRate != null ? h('div', { style: `font-size:11px;color:${rateColor};margin-top:2px;` }, `已用 ${usageRate}%`) : null,
    ]);
  }
  return h('span', { style: 'font-size:11px;color:#9ca3af;padding-left:20px;' }, '—');
}

function renderInvestCell(row) {
  if (row.isGroupHeader) {
    const roas = row.roas ?? 0;
    const roasColor = roas > 15 ? '#10b981' : roas >= 5 ? '#f59e0b' : roas > 0 ? '#ef4444' : '#9ca3af';
    return h('div', {}, [
      h('div', { style: `font-size:12px;font-weight:700;color:${row.groupColor};` }, formatCurrency(row.actualSpend)),
      h('div', { style: `font-size:11px;font-weight:600;color:${roasColor};margin-top:2px;` },
        `ROAS ${roas > 0 ? roas.toFixed(2) : 'N/A'}`),
    ]);
  }
  if (row.isTotal) {
    const roas = row.roas ?? 0;
    const roasColor = roas > 15 ? '#10b981' : roas >= 5 ? '#f59e0b' : '#9ca3af';
    return h('div', {}, [
      h('div', { style: 'font-size:13px;font-weight:700;color:#111827;' }, formatCurrency(row.actualSpend)),
      h('div', { style: `font-size:11px;font-weight:600;color:${roasColor};margin-top:2px;` },
        `ROAS ${roas > 0 ? roas.toFixed(2) : 'N/A'}`),
    ]);
  }
  if (row.isCampaignRow) {
    const roas = row.roas ?? 0;
    const roasColor = roas > 15 ? '#10b981' : roas >= 5 ? '#f59e0b' : roas > 0 ? '#ef4444' : '#9ca3af';
    return h('div', {}, [
      h('div', { style: 'font-size:13px;font-weight:700;color:#111827;line-height:1.3;' }, formatCurrency(row.actualSpend)),
      h('div', { style: `font-size:11px;font-weight:600;color:${roasColor};margin-top:2px;` },
        `ROAS ${roas > 0 ? roas.toFixed(2) : 'N/A'}`),
    ]);
  }
  const start = row.startDate || '—';
  const end   = row.endDate   || '—';
  const days  = row.days || 0;
  return h('div', { style: 'padding-left:20px;' }, [
    h('div', { style: 'font-size:12px;font-weight:600;color:#111827;' }, formatCurrency(row.actualSpend)),
    h('div', { style: 'font-size:10px;color:#9ca3af;margin-top:1px;' }, `${start} ～ ${end}（${days} 天）`),
  ]);
}

function renderGoalCell(row) {
  if (row.isGroupHeader) return h('span', {}, '');
  if (row.isTotal) {
    const totalDays = (strategyTableData.value || [])
      .filter(r => !r.isTotal)
      .reduce((s, r) => s + (r.days || (r.children || []).reduce((cs, c) => cs + (c.days || 0), 0)), 0);
    const campaignCount = (strategyTableData.value || []).filter(r => r.isCampaignRow).length;
    return h('div', {}, [
      h('div', { style: 'font-size:13px;font-weight:700;color:#111827;' }, `${campaignCount} 個廣告帳號`),
      h('div', { style: 'font-size:11px;color:#6b7280;margin-top:2px;' }, `累計 ${totalDays} 天走期`),
    ]);
  }
  if (!row.isCampaignRow) {
    const name    = row.productName || '—';
    const display = name.length > 35 ? name.substring(0, 35) + '…' : name;
    return h('div', { style: 'padding-left:20px;' }, [
      h('span', { style: 'font-size:11px;color:#374151;', title: name }, display),
    ]);
  }
  const children = row.children || [];
  const totalDays = children.length > 0
    ? children.reduce((s, c) => s + (c.days || 0), 0)
    : (row.days || 0);
  const adCount = children.length || 1;
  return h('div', {}, [
    h('div', { style: 'font-size:13px;font-weight:600;color:#111827;' }, `${adCount} 檔 · 共 ${totalDays} 天`),
    h('div', { style: 'font-size:11px;color:#6b7280;margin-top:2px;', title: row.productName || '' },
      (row.productName || '').length > 30
        ? (row.productName || '').substring(0, 30) + '…'
        : (row.productName || '—')
    ),
  ]);
}

function renderInsightCell(row) {
  if (row.isTotal || row.isGroupHeader) return h('span', { style: 'color:#9ca3af;font-size:12px;' }, '—');
  const roas  = row.roas ?? 0;
  const spend = row.actualSpend ?? 0;
  const rate  = row.targetQty > 0 ? (row.actualQty / row.targetQty) * 100 : null;
  if (rate !== null && rate >= 100) {
    return h('span', { style: 'font-size:11px;font-weight:600;color:#059669;background:#d1fae5;padding:2px 10px;border-radius:99px;white-space:nowrap;', title: '銷量已達到或超過目標數量' }, '✅ 達標');
  }
  if (roas > 15 && (rate === null || rate < 80)) {
    return h('span', { style: 'font-size:11px;font-weight:600;color:#1d4ed8;background:#dbeafe;padding:2px 10px;border-radius:99px;white-space:nowrap;', title: 'ROAS > 15，廣告效率極高，但銷量未達 80%，建議增加預算加速衝量' }, '📈 可加碼');
  }
  if (roas < 5 && spend > 50000) {
    return h('span', { style: 'font-size:11px;font-weight:600;color:#b91c1c;background:#fee2e2;padding:2px 10px;border-radius:99px;white-space:nowrap;', title: 'ROAS < 5 且花費超過 $50,000，廣告效率低且費用高，建議暫停或調整素材' }, '⚠️ 低效');
  }
  if (roas < 5) {
    return h('span', { style: 'font-size:11px;color:#9ca3af;background:#f3f4f6;padding:2px 10px;border-radius:99px;white-space:nowrap;', title: 'ROAS < 5，廣告投報偏低' }, '低效率');
  }
  return h('span', { style: 'font-size:11px;color:#d1d5db;' }, '—');
}

// 3rd level: channel detail card rendered as expand row
function renderChannelDetail(row) {
  const productCode   = row.productCode;
  const targetChannel = row.targetChannel;

  const monthlySales = props.salesData.filter(s =>
    s.productCode === productCode && s.date && s.date.startsWith(props.selectedMonth)
  );

  const channelMap = {};
  monthlySales.forEach(s => {
    if (!channelMap[s.channel]) channelMap[s.channel] = { channel: s.channel, amount: 0, quantity: 0 };
    channelMap[s.channel].amount   += s.amount;
    channelMap[s.channel].quantity += s.quantity;
  });

  const channels = Object.values(channelMap).sort((a, b) => b.amount - a.amount);

  const isTraffic = (channelName) => {
    if (targetChannel === 'ALL') return true;
    return normalizeChannelName(channelName) === targetChannel;
  };

  const thStyle = 'padding: 6px 12px; text-align: left; font-size: 12px; font-weight: 600; color: #6b7280; border-bottom: 1px solid #e5e7eb;';
  const tdStyle = 'padding: 6px 12px; font-size: 12px; color: #374151; border-bottom: 1px solid #f3f4f6;';

  const metaSection = (row.adSpendShare != null || row.recommendation)
    ? h('div', { style: 'display: flex; gap: 12px; margin-bottom: 12px; flex-wrap: wrap;' }, [
        row.adSpendShare != null
          ? h('div', { style: 'background: #eff6ff; border-radius: 6px; padding: 6px 12px; font-size: 12px;' }, [
              h('span', { style: 'color: #6b7280;' }, '廣告費佔比 '),
              h('span', { style: 'color: #3b82f6; font-weight: 700;' }, `${row.adSpendShare}%`)
            ])
          : null,
        row.salesRevenueShare != null
          ? h('div', { style: 'background: #f0fdf4; border-radius: 6px; padding: 6px 12px; font-size: 12px;' }, [
              h('span', { style: 'color: #6b7280;' }, '銷售貢獻佔比 '),
              h('span', { style: 'color: #10b981; font-weight: 700;' }, `${row.salesRevenueShare}%`)
            ])
          : null,
        row.recommendation
          ? h('div', { style: 'background: #fefce8; border-radius: 6px; padding: 6px 12px; font-size: 12px; flex: 1; min-width: 200px;' }, [
              h('span', { style: 'color: #6b7280;' }, '系統建議 '),
              h('span', { style: 'color: #92400e; font-weight: 600;' }, row.recommendation)
            ])
          : null,
      ].filter(Boolean))
    : null;

  return h('div', { style: 'padding: 12px 20px 16px; background: #f8fafc; border-top: 1px solid #e5e7eb;' }, [
    metaSection,
    h('div', { style: 'font-size: 12px; font-weight: 600; color: #374151; margin-bottom: 8px;' },
      `通路明細 — ${productCode}（導流通路：${targetChannel}）`
    ),
    channels.length === 0
      ? h('p', { style: 'font-size: 12px; color: #9ca3af;' }, `（此產品 ${props.selectedMonth} 無銷售記錄）`)
      : h('table', { style: 'width: 100%; border-collapse: collapse; background: white; border-radius: 6px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.06);' }, [
          h('thead', {}, [
            h('tr', { style: 'background: #f9fafb;' }, [
              h('th', { style: thStyle }, '通路'),
              h('th', { style: thStyle }, '廣告有導流?'),
              h('th', { style: thStyle }, '實際銷售額'),
              h('th', { style: thStyle }, '銷售件數'),
            ])
          ]),
          h('tbody', {}, channels.map(ch =>
            h('tr', {}, [
              h('td', { style: tdStyle }, ch.channel),
              h('td', { style: tdStyle },
                isTraffic(ch.channel)
                  ? h('span', { style: 'color: #10b981; font-weight: 600;' }, '✅ 有')
                  : h('span', { style: 'color: #9ca3af;' }, '❌ 無')
              ),
              h('td', { style: tdStyle }, formatCurrency(ch.amount)),
              h('td', { style: tdStyle }, `${ch.quantity} 件`),
            ])
          ))
        ])
  ]);
}

// Grouped expand renderer — objective-grouped sub-ads
function renderGroupedExpand(row) {
  const ads = row.childAds || [];
  if (ads.length === 0) {
    return h('div', { style: 'padding:16px 24px;color:#9ca3af;font-size:12px;' }, '無廣告明細資料');
  }

  const summaryMap = row.objectiveSummary || {};
  const multipleObjectives = Object.keys(summaryMap).length > 1;

  const groups = {};
  ads.forEach(ad => {
    const obj = ad.adObjective || ad.objective || 'CONVERSION';
    if (!groups[obj]) groups[obj] = [];
    groups[obj].push(ad);
  });

  const wrapStyle      = 'padding:12px 20px 20px;background:#f8fafc;border-top:1px solid #e5e7eb;';
  const groupWrapStyle = 'margin-bottom:12px;border-radius:8px;overflow:hidden;border:1px solid #e5e7eb;';
  const headerStyle    = (bg) => `display:flex;justify-content:space-between;align-items:center;padding:8px 14px;background:${bg};border-bottom:1px solid #e5e7eb;`;
  const tableStyle     = 'width:100%;border-collapse:collapse;background:white;';
  const thStyle        = 'padding:6px 10px;text-align:left;font-size:11px;font-weight:600;color:#6b7280;background:#fafafa;border-bottom:1px solid #e5e7eb;';
  const tdStyle        = 'padding:7px 10px;font-size:11px;color:#374151;border-bottom:1px solid #f3f4f6;vertical-align:top;';

  function renderAdRow(ad, idx) {
    const name        = ad.productName || '—';
    const displayName = name.length > 40 ? name.substring(0, 40) + '…' : name;
    const start = ad.startDate || '—';
    const end   = ad.endDate   || '—';
    const days  = ad.days || 0;
    const spend = ad.actualSpend || 0;
    const roas  = ad.roas ?? 0;
    const roasColor = roas > 15 ? '#059669' : roas >= 5 ? '#d97706' : roas > 0 ? '#dc2626' : '#9ca3af';
    return h('tr', { style: idx % 2 === 0 ? '' : 'background:#fafafa;' }, [
      h('td', { style: tdStyle + 'padding-left:16px;' }, [
        h('div', { style: 'font-size:11px;font-weight:600;color:#1f2937;', title: name }, displayName),
        h('div', { style: 'font-size:10px;color:#9ca3af;margin-top:2px;' }, ad.productCode || ''),
      ]),
      h('td', { style: tdStyle }, [
        h('div', { style: 'font-size:11px;color:#374151;' }, `${start} ～ ${end}`),
        h('div', { style: 'font-size:10px;color:#9ca3af;' }, days ? `（${days} 天）` : ''),
      ]),
      h('td', { style: tdStyle }, formatCurrency(spend)),
      h('td', { style: tdStyle }, [
        h('span', { style: `font-size:11px;font-weight:700;color:${roasColor};` }, roas > 0 ? roas.toFixed(2) : 'N/A'),
      ]),
    ]);
  }

  const metaSection = (row.adSpendShare != null || row.recommendation)
    ? h('div', { style: 'display:flex;gap:12px;margin-bottom:12px;flex-wrap:wrap;' }, [
        row.adSpendShare != null
          ? h('div', { style: 'background:#eff6ff;border-radius:6px;padding:6px 12px;font-size:12px;' }, [
              h('span', { style: 'color:#6b7280;' }, '廣告費佔比 '),
              h('span', { style: 'color:#3b82f6;font-weight:700;' }, `${row.adSpendShare}%`)
            ])
          : null,
        row.salesRevenueShare != null
          ? h('div', { style: 'background:#f0fdf4;border-radius:6px;padding:6px 12px;font-size:12px;' }, [
              h('span', { style: 'color:#6b7280;' }, '銷售貢獻佔比 '),
              h('span', { style: 'color:#10b981;font-weight:700;' }, `${row.salesRevenueShare}%`)
            ])
          : null,
        row.recommendation
          ? h('div', { style: 'background:#fefce8;border-radius:6px;padding:6px 12px;font-size:12px;flex:1;min-width:200px;' }, [
              h('span', { style: 'color:#6b7280;' }, '系統建議 '),
              h('span', { style: 'color:#92400e;font-weight:600;' }, row.recommendation)
            ])
          : null,
      ].filter(Boolean))
    : null;

  const groupBlocks = Object.entries(groups).map(([objKey, groupAds]) => {
    const objMeta    = objectiveMap[objKey] || { icon: '📌', label: objKey, color: '#6b7280', bg: '#f3f4f6' };
    const groupSpend = groupAds.reduce((s, a) => s + (a.actualSpend || 0), 0);
    const groupRevenue = groupAds.reduce((s, a) => s + (a.salesRevenue || 0), 0);
    const groupROAS  = groupSpend > 0 ? groupRevenue / groupSpend : 0;
    const groupROASColor = groupROAS > 15 ? '#059669' : groupROAS >= 5 ? '#d97706' : groupROAS > 0 ? '#dc2626' : '#9ca3af';

    if (!multipleObjectives) {
      return h('div', { style: 'border-radius:8px;overflow:hidden;border:1px solid #e5e7eb;' }, [
        h('table', { style: tableStyle }, [
          h('thead', {}, [h('tr', {}, [
            h('th', { style: thStyle }, '投放商品'),
            h('th', { style: thStyle }, '走期'),
            h('th', { style: thStyle }, '實際花費'),
            h('th', { style: thStyle }, 'ROAS'),
          ])]),
          h('tbody', {}, groupAds.map((ad, idx) => renderAdRow(ad, idx))),
        ])
      ]);
    }

    return h('div', { style: groupWrapStyle }, [
      h('div', { style: headerStyle(objMeta.bg || '#f3f4f6') }, [
        h('div', { style: `font-size:12px;font-weight:700;color:${objMeta.color || '#374151'};` },
          `${objMeta.icon} 【${objMeta.label}專區】 — ${groupAds.length} 檔廣告`
        ),
        h('div', { style: 'display:flex;gap:16px;align-items:center;' }, [
          h('div', { style: 'font-size:11px;color:#6b7280;' }, [
            '小計花費：',
            h('span', { style: 'font-size:12px;font-weight:700;color:#1f2937;' }, formatCurrency(groupSpend)),
          ]),
          h('div', { style: 'font-size:11px;color:#6b7280;' }, [
            'ROAS：',
            h('span', { style: `font-size:12px;font-weight:700;color:${groupROASColor};` },
              groupROAS > 0 ? groupROAS.toFixed(2) : 'N/A'
            ),
          ]),
        ]),
      ]),
      h('table', { style: tableStyle }, [
        h('thead', {}, [h('tr', {}, [
          h('th', { style: thStyle }, '投放商品'),
          h('th', { style: thStyle }, '走期'),
          h('th', { style: thStyle }, '實際花費'),
          h('th', { style: thStyle }, 'ROAS'),
        ])]),
        h('tbody', {}, groupAds.map((ad, idx) => renderAdRow(ad, idx))),
      ]),
    ]);
  });

  return h('div', { style: wrapStyle }, [
    metaSection,
    h('div', { style: 'display:flex;flex-direction:column;gap:10px;' }, groupBlocks),
  ]);
}

// ── Table columns definition ───────────────────────────────────────────────
const strategyColumns = [
  {
    type: 'expand',
    width: 40,
    expandable: (row) => !row.isTotal && !row.isGroupHeader,
    renderExpand: (row) => row.isCampaignRow ? renderGroupedExpand(row) : renderChannelDetail(row),
  },
  { title: '活動資訊',      key: 'campaign',    width: 150, sorter: 'default', render: renderCampaignCell },
  { title: '廣告策略',      key: 'platform',    width: 170, render: renderStrategyCell },
  { title: '預算',          key: 'totalBudget', width: 110, sorter: (a, b) => (a.totalBudget ?? 0) - (b.totalBudget ?? 0), render: renderBudgetCell },
  { title: '廣告成效',      key: 'roas',        width: 150, sorter: (a, b) => (a.actualSpend ?? 0) - (b.actualSpend ?? 0), render: renderInvestCell },
  { title: '走期 / 投放商品', key: 'days',       width: 200, render: renderGoalCell },
  { title: 'AI 洞察',       key: 'insight',     width: 100, render: renderInsightCell },
];

// ── Butterfly chart ────────────────────────────────────────────────────────
const butterflyChartRef = ref(null);
let butterflyChart = null;
const _resizeObserver = ref(null);

function updateButterflyChart() {
  if (!butterflyChart) return;
  const campaigns = strategyTableData.value.filter(c => !c.isTotal && c.isCampaignRow);
  if (campaigns.length === 0) return;

  const yLabels    = campaigns.map(c => c.campaign);
  const spendData  = campaigns.map(c => parseFloat((-c.adSpendShare).toFixed(1)));
  const revenueData = campaigns.map(c => parseFloat(c.salesRevenueShare.toFixed(1)));
  const maxVal = Math.max(...campaigns.map(c => c.adSpendShare), ...campaigns.map(c => c.salesRevenueShare));
  const axisMax = Math.ceil(maxVal / 5) * 5 + 5;

  const deltaData = campaigns.map((c, idx) => {
    const delta = parseFloat((c.salesRevenueShare - c.adSpendShare).toFixed(1));
    return { value: [axisMax, idx], delta };
  });

  butterflyChart.setOption({
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const idx = params[0].dataIndex;
        const c   = campaigns[idx];
        const delta = parseFloat((c.salesRevenueShare - c.adSpendShare).toFixed(1));
        const sign  = delta >= 0 ? '+' : '';
        return `${c.campaign}<br/>廣告費佔比：${c.adSpendShare}%<br/>銷售貢獻：${c.salesRevenueShare}%<br/>Δ 差值：${sign}${delta}%`;
      }
    },
    legend: { data: ['廣告費佔比%', '銷售貢獻佔比%'], top: 0, right: 80, itemWidth: 12, itemHeight: 12, textStyle: { fontSize: 11 } },
    grid: { left: '2%', right: '72px', top: '30px', bottom: '4px', containLabel: true },
    xAxis: {
      type: 'value', min: -axisMax, max: axisMax,
      axisLabel: { fontSize: 11, formatter: (v) => Math.abs(v).toFixed(0) + '%' },
      splitLine: { lineStyle: { type: 'dashed', color: '#e5e7eb' } }
    },
    yAxis: { type: 'category', data: yLabels, axisLabel: { fontSize: 11 } },
    series: [
      {
        name: '廣告費佔比%', type: 'bar', data: spendData,
        itemStyle: { color: '#3b82f6', borderRadius: [4, 0, 0, 4] }, barMaxWidth: 28,
        label: { show: true, position: 'insideLeft', formatter: (p) => Math.abs(p.value).toFixed(1) + '%', fontSize: 11, color: '#fff' },
      },
      {
        name: '銷售貢獻佔比%', type: 'bar', data: revenueData,
        itemStyle: { color: '#10b981', borderRadius: [0, 4, 4, 0] }, barMaxWidth: 28,
        label: { show: true, position: 'insideRight', formatter: (p) => p.value.toFixed(1) + '%', fontSize: 11, color: '#fff' },
      },
      {
        name: 'Δ', type: 'scatter', symbol: 'none',
        data: deltaData.map(d => d.value),
        label: {
          show: true, position: 'right',
          formatter: (p) => { const d = deltaData[p.dataIndex].delta; return `Δ ${d >= 0 ? '+' : ''}${d}%`; },
          fontSize: 11, fontWeight: 600,
          color: (p) => { const d = deltaData[p.dataIndex].delta; return d > 0 ? '#10b981' : d < 0 ? '#ef4444' : '#6b7280'; }
        },
        tooltip: { show: false }
      }
    ]
  });
}

onMounted(() => {
  if (butterflyChartRef.value) {
    butterflyChart = echarts.init(butterflyChartRef.value);
    const ro = new ResizeObserver(() => butterflyChart?.resize());
    ro.observe(butterflyChartRef.value);
    _resizeObserver.value = ro;
    updateButterflyChart();
  }
});

onBeforeUnmount(() => {
  _resizeObserver.value?.disconnect();
  butterflyChart?.dispose();
  butterflyChart = null;
});

// Re-render chart when data or search changes
watch([() => props.filteredData, searchKeyword], () => {
  if (butterflyChart) {
    // nextTick is not needed here as computed already propagated
    updateButterflyChart();
  }
});

// Resize when parent switches back to overview tab (v-show layout flush)
watch(() => props.activeTab, (tab) => {
  if (tab === 'overview') {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => butterflyChart?.resize());
    });
  }
});
</script>
