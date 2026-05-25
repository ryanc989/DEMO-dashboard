<template>
  <div class="flex flex-col items-center justify-center py-20 gap-4">
    <div class="text-red-500 text-5xl">!</div>
    <h3 class="text-lg font-bold text-gray-700">{{ title }}</h3>
    <p class="text-gray-500">{{ message }}</p>
    <n-button v-if="showRetry" type="primary" @click="$emit('retry')">
      重新載入
    </n-button>
  </div>
</template>

<script setup>
import { NButton } from 'naive-ui';

defineProps({
  title: { type: String, default: '發生錯誤' },
  message: { type: String, default: '' },
  showRetry: { type: Boolean, default: true }
});

defineEmits(['retry']);
</script>
