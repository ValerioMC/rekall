<script setup lang="ts">
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import type { SessionProvider } from '@/features/claude/model/session-provider'

/**
 * The provider mark behind a dock entry: half again as tall as the entry, cut by its right edge,
 * under the text, brighter while the entry is hovered. It must sit inside a `group` that clips and
 * isolates.
 */
defineProps<{ provider: SessionProvider }>()

const STRENGTH: Readonly<Record<SessionProvider, string>> = {
  CLAUDE: 'opacity-9 group-hover:opacity-14',
  CODEX: 'opacity-6 group-hover:opacity-10',
  ANTIGRAVITY: 'opacity-9 group-hover:opacity-14'
}
</script>

<template>
  <SessionProviderMark
    class="pointer-events-none absolute top-1/2 right-[-14%] -z-10 aspect-square h-[150%] w-auto -translate-y-1/2 transition-opacity duration-(--motion-quick)"
    :class="STRENGTH[provider]"
    :provider="provider"
    data-testid="session-watermark"
  />
</template>
