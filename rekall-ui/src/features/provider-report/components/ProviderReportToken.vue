<script setup lang="ts">
import { exactTokenCount, formatTokenCount } from '@/features/provider-report/lib/provider-report'

defineProps<{ count: number }>()
</script>

<template>
  <span class="whitespace-nowrap" :class="{ 'text-text-subtle': count === 0 }" :title="exactTokenCount(count)" :data-token-count="count">{{ formatTokenCount(count) }}</span>
</template>
