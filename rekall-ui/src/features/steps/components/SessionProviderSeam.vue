<script setup lang="ts">
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { SESSION_PROVIDER_LABEL, type SessionProvider } from '@/features/claude/model/session-provider'

/** Between two sessions where the provider changes: a fresh session opens on another one. */
const props = defineProps<{ from: SessionProvider; to: SessionProvider }>()
</script>

<template>
  <div
    class="mr-2 mb-1 ml-10 flex h-6.5 items-center gap-2.5 text-caption font-medium text-session-strong"
    role="separator"
    :aria-label="`A new session opens on ${SESSION_PROVIDER_LABEL[props.to]} here`"
    data-testid="session-provider-seam"
  >
    <span class="w-3 shrink-0 border-t border-dashed border-session" aria-hidden="true" />
    <span class="inline-flex items-center gap-1.5 whitespace-nowrap">
      <SessionProviderMark :provider="from" :size="12" />
      <svg class="size-3 text-text-subtle" viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <path d="M2 6h8M7 3l3 3-3 3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <SessionProviderMark :provider="to" :size="12" />
      <span class="@max-[400px]/plan:hidden">Fresh session opens on {{ SESSION_PROVIDER_LABEL[to] }}</span>
      <span class="hidden @max-[400px]/plan:inline">{{ SESSION_PROVIDER_LABEL[to] }}</span>
    </span>
    <span class="flex-1 border-t border-dashed border-session/40" aria-hidden="true" />
  </div>
</template>
