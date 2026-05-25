<template>
  <n-popover
    v-model:show="open"
    trigger="click"
    placement="bottom-end"
    :show-arrow="false"
    style="width: 300px"
  >
    <template #trigger>
      <button
        @click="open = !open"
        :class="[
          'flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-sm font-medium border transition-all',
          hasCustomThresholds
            ? 'bg-blue-50 text-blue-700 border-blue-300 shadow-sm'
            : 'bg-white text-gray-500 border-gray-300 hover:border-blue-300 hover:text-blue-600'
        ]"
        title="電商通路分群設定"
      >
        <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
            d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/>
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
        </svg>
        分群設定
      </button>
    </template>

    <div class="p-4 space-y-5">
      <div class="flex items-center justify-between">
        <span class="text-sm font-semibold text-gray-700">電商通路分群設定</span>
        <button
          v-if="hasCustomThresholds"
          @click="resetDefaults"
          class="text-xs text-gray-400 hover:text-blue-600 transition-colors"
        >重設預設值</button>
      </div>

      <p class="text-xs text-gray-400 leading-relaxed -mt-2">
        核心通路（MOMO、PCHOME、SHOPEE、BH、好好運動）固定獨立顯示。<br>
        其他通路若達到以下任一門檻，也會獨立顯示；否則歸入「其他通路」。
      </p>

      <!-- Share threshold slider -->
      <div class="space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-gray-600">佔比門檻</span>
          <span class="text-xs font-bold text-blue-600 tabular-nums">{{ localShare.toFixed(1) }}%</span>
        </div>
        <n-slider
          :value="localShare"
          :min="0"
          :max="20"
          :step="0.5"
          @update:value="v => { localShare = v; $emit('update:shareThreshold', v); }"
        />
        <div class="flex justify-between text-xs text-gray-300">
          <span>0%</span><span>20%</span>
        </div>
      </div>

      <!-- Growth threshold slider -->
      <div class="space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-gray-600">MoM 成長門檻</span>
          <span class="text-xs font-bold text-blue-600 tabular-nums">{{ localGrowth.toFixed(0) }}%</span>
        </div>
        <n-slider
          :value="localGrowth"
          :min="0"
          :max="200"
          :step="5"
          @update:value="v => { localGrowth = v; $emit('update:growthThreshold', v); }"
        />
        <div class="flex justify-between text-xs text-gray-300">
          <span>0%</span><span>200%</span>
        </div>
      </div>
    </div>
  </n-popover>
</template>

<script setup>
import { ref, computed, watch } from 'vue';

const props = defineProps({
  shareThreshold:  { type: Number, required: true },
  growthThreshold: { type: Number, required: true },
});

const emit = defineEmits(['update:shareThreshold', 'update:growthThreshold']);

const open = ref(false);
const localShare  = ref(props.shareThreshold);
const localGrowth = ref(props.growthThreshold);

watch(() => props.shareThreshold,  v => { localShare.value  = v; });
watch(() => props.growthThreshold, v => { localGrowth.value = v; });

const hasCustomThresholds = computed(() =>
  props.shareThreshold !== 3.0 || props.growthThreshold !== 50.0
);

function resetDefaults() {
  localShare.value  = 3.0;
  localGrowth.value = 50.0;
  emit('update:shareThreshold',  3.0);
  emit('update:growthThreshold', 50.0);
}
</script>
