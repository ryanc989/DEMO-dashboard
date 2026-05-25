<template>
  <div class="flex flex-col items-center justify-center py-20 gap-4">
    <n-spin size="large" />
    <span class="text-gray-500">{{ message }}</span>
  </div>
</template>

<script setup>
import { NSpin } from 'naive-ui';

defineProps({
  message: { type: String, default: '載入中...' }
});
</script>
