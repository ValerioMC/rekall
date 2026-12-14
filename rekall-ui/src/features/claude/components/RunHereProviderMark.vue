<script setup lang="ts">
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import type { SessionProvider } from '@/features/claude/model/session-provider'

defineProps<{ provider: SessionProvider }>()
</script>

<template>
  <span class="my-1.5 w-px shrink-0 self-stretch bg-current opacity-25" aria-hidden="true" />
  <SessionProviderMark :provider="provider" class="text-current!" />
</template>
