<script setup lang="ts">
import { computed } from 'vue'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import type { DividerEntry } from '../model/thread-entry'

/** Where a new session took over, with the provider it ran on and the step that opened it. */
const props = defineProps<{ divider: DividerEntry }>()

const KIND_WORD = { CHAT: 'chat', TERMINAL: 'terminal' } as const

const detail = computed(() =>
  [
    props.divider.provider ? SESSION_PROVIDER_LABEL[props.divider.provider] : null,
    props.divider.kind ? KIND_WORD[props.divider.kind] : null,
    props.divider.stepNumber ? `opens step ${props.divider.stepNumber}` : null
  ]
    .filter((part): part is string => part !== null)
    .join(' · ')
)
</script>

<template>
  <li class="relative my-3.5 max-w-[720px] pl-[38px]" data-testid="thread-divider" data-thread-entry tabindex="-1">
    <span class="absolute inset-x-0 top-[13px] h-px bg-border-strong" aria-hidden="true" />
    <span class="relative inline-flex h-[26px] items-center gap-2 rounded-full border border-border-strong bg-surface-raised pr-3 pl-2 text-small font-medium">
      <SessionProviderMark v-if="divider.provider" :provider="divider.provider" :size="16" />
      Session {{ divider.ordinal }}
      <small v-if="detail" class="text-small font-normal text-text-muted" data-testid="thread-divider-detail">{{ detail }}</small>
    </span>
  </li>
</template>
