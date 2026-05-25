<template>
  <div class="bg-white rounded-lg shadow-md p-4 mb-6">
    <div class="flex flex-wrap items-center gap-4">
      <div class="flex flex-wrap gap-2">
        <template v-for="btn in datePills" :key="btn.value">
          <!-- 自訂日期：帶 popover 的日期區間選擇器 -->
          <n-popover
            v-if="btn.value === 'custom'"
            v-model:show="localPopoverShow"
            trigger="click"
            placement="bottom-start"
            :show-arrow="false"
          >
            <template #trigger>
              <button
                @click="emitDateRange('custom')"
                :class="[
                  'px-3 py-1.5 rounded-full text-sm font-medium border transition-all',
                  dateRange === 'custom'
                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                    : 'bg-white text-gray-600 border-gray-300 hover:border-blue-400 hover:text-blue-600'
                ]"
              >
                {{ customLabel }}
              </button>
            </template>

            <div class="p-3 space-y-3" style="min-width: 560px;">
              <!-- 快捷按鈕列 -->
              <div class="flex flex-wrap gap-1.5">
                <button
                  v-for="s in dateShortcuts"
                  :key="s.label"
                  @click="applyShortcut(s)"
                  class="px-2.5 py-1 rounded text-xs font-medium border border-gray-200 bg-gray-50 text-gray-600 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 transition-all"
                >{{ s.label }}</button>
              </div>

              <!-- 日曆 -->
              <n-date-picker
                v-model:value="localCustomDateRange"
                type="daterange"
                clearable
                panel
              />
              <div class="flex justify-end pt-1">
                <button
                  @click="onCustomDateConfirm"
                  :disabled="!localCustomDateRange"
                  class="px-4 py-1.5 rounded text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                >確認</button>
              </div>
            </div>
          </n-popover>

          <!-- 其他日期按鈕 -->
          <button
            v-else
            @click="emitDateRange(btn.value)"
            :class="[
              'px-3 py-1.5 rounded-full text-sm font-medium border transition-all',
              dateRange === btn.value
                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                : 'bg-white text-gray-600 border-gray-300 hover:border-blue-400 hover:text-blue-600'
            ]"
          >
            {{ btn.label }}
          </button>
        </template>
      </div>

      <span class="text-xs text-gray-400 bg-gray-50 border border-gray-200 rounded-full px-3 py-1 hidden sm:inline-flex items-center gap-1">
        <svg class="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
        {{ activeDateBoundsLabel }}
      </span>

      <div class="h-6 w-px bg-gray-300 hidden sm:block"></div>

      <div class="flex items-center gap-3">
        <span class="text-sm text-gray-500">通路：</span>
        <n-checkbox-group v-model:value="localSelectedChannels">
          <div class="flex items-center gap-3">
            <!-- 電商群組 -->
            <div class="flex flex-col gap-1">
              <span class="text-xs font-medium text-blue-500 leading-none">電商</span>
              <div class="flex gap-2">
                <n-checkbox
                  v-for="ch in ecomChannelOptions"
                  :key="ch.value"
                  :value="ch.value"
                  :label="ch.label"
                />
              </div>
            </div>

            <div class="h-8 w-px bg-gray-300 self-center"></div>

            <!-- 門市群組 -->
            <div class="flex flex-col gap-1">
              <span class="text-xs font-medium text-green-600 leading-none">門市</span>
              <div class="flex gap-2">
                <n-checkbox
                  v-for="ch in storeChannelOptions"
                  :key="ch.value"
                  :value="ch.value"
                  :label="ch.label"
                />
              </div>
            </div>
          </div>
        </n-checkbox-group>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { NCheckboxGroup, NCheckbox, NDatePicker, NPopover } from 'naive-ui';

const props = defineProps({
  dateRange: { type: String, required: true },
  customDateRange: { type: Array, default: null },
  customPopoverShow: { type: Boolean, required: true },
  selectedChannels: { type: Array, required: true },
  activeDateBoundsLabel: { type: String, required: true },
});

const emit = defineEmits([
  'update:dateRange',
  'update:customDateRange',
  'update:customPopoverShow',
  'update:selectedChannels',
]);

// ── 常數（純顯示設定，不需外部傳入） ──
const datePills = [
  { label: '本月',    value: 'thisMonth' },
  { label: '上月',    value: 'lastMonth' },
  { label: '近 7 天',  value: '7days' },
  { label: '近 30 天', value: '30days' },
  { label: '近 90 天', value: '90days' },
  { label: '今年',    value: 'thisYear' },
  { label: '自訂',    value: 'custom' },
];

const ecomChannelOptions = [
  { label: '電商', value: 'ecom' },
];

const storeChannelOptions = [
  { label: '門市', value: 'store' },
  { label: '經銷', value: 'distributor' },
  { label: '商用', value: 'commercial' },
];

const dateShortcuts = (() => {
  const fmt = (d) => d.getTime();
  const today = () => new Date();
  const startOf = (d) => { d.setHours(0, 0, 0, 0); return d; };
  return [
    {
      label: '本週',
      get() {
        const d = today(); const day = d.getDay();
        const mon = new Date(d); mon.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
        return [fmt(startOf(mon)), fmt(startOf(today()))];
      },
    },
    {
      label: '上週',
      get() {
        const d = today(); const day = d.getDay();
        const mon = new Date(d); mon.setDate(d.getDate() - (day === 0 ? 6 : day - 1) - 7);
        const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
        return [fmt(startOf(mon)), fmt(startOf(sun))];
      },
    },
    {
      label: '近 7 天',
      get() {
        const s = today(); s.setDate(s.getDate() - 6);
        return [fmt(startOf(s)), fmt(startOf(today()))];
      },
    },
    {
      label: '近 14 天',
      get() {
        const s = today(); s.setDate(s.getDate() - 13);
        return [fmt(startOf(s)), fmt(startOf(today()))];
      },
    },
    {
      label: '近 30 天',
      get() {
        const s = today(); s.setDate(s.getDate() - 29);
        return [fmt(startOf(s)), fmt(startOf(today()))];
      },
    },
    {
      label: '近 90 天',
      get() {
        const s = today(); s.setDate(s.getDate() - 89);
        return [fmt(startOf(s)), fmt(startOf(today()))];
      },
    },
    {
      label: '本月',
      get() {
        const d = today(); const s = new Date(d.getFullYear(), d.getMonth(), 1);
        return [fmt(startOf(s)), fmt(startOf(today()))];
      },
    },
    {
      label: '上月',
      get() {
        const d = today();
        const s = new Date(d.getFullYear(), d.getMonth() - 1, 1);
        const e = new Date(d.getFullYear(), d.getMonth(), 0);
        return [fmt(startOf(s)), fmt(startOf(e))];
      },
    },
    {
      label: '今年',
      get() {
        const d = today(); const s = new Date(d.getFullYear(), 0, 1);
        return [fmt(startOf(s)), fmt(startOf(today()))];
      },
    },
  ];
})();

// ── v-model 橋接（computed getter/setter 避免直接修改 prop） ──
const localPopoverShow = computed({
  get: () => props.customPopoverShow,
  set: (val) => emit('update:customPopoverShow', val),
});

const localCustomDateRange = computed({
  get: () => props.customDateRange,
  set: (val) => emit('update:customDateRange', val),
});

const localSelectedChannels = computed({
  get: () => props.selectedChannels,
  set: (val) => emit('update:selectedChannels', val),
});

// ── 自訂日期 pill 的顯示文字 ──
const customLabel = computed(() => {
  if (!props.customDateRange) return '自訂';
  const fmt = (ts) => {
    const d = new Date(ts);
    return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
  };
  return `${fmt(props.customDateRange[0])} ~ ${fmt(props.customDateRange[1])}`;
});

// ── 事件處理 ──
function emitDateRange(value) {
  emit('update:dateRange', value);
}

function applyShortcut(shortcut) {
  emit('update:customDateRange', shortcut.get());
  emit('update:dateRange', 'custom');
  emit('update:customPopoverShow', false);
}

function onCustomDateConfirm() {
  if (props.customDateRange) {
    emit('update:dateRange', 'custom');
    emit('update:customPopoverShow', false);
  }
}
</script>
