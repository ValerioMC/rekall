<script setup lang="ts">
import { computed } from 'vue'
import { SESSION_PROVIDER_LABEL, type SessionProvider } from '@/features/claude/model/session-provider'
import type { TerminalStretchEntry } from '../model/thread-entry'
import ThreadGlyph from './ThreadGlyph.vue'

/** The head of a stretch worked in a terminal: Rekall has no conversation for it, only the lines that follow. */
const props = defineProps<{ stretch: TerminalStretchEntry; provider: SessionProvider | null }>()

const name = computed(() => (props.provider ? SESSION_PROVIDER_LABEL[props.provider] : null))
</script>

<template>
  <li class="relative grid max-w-[720px] grid-cols-[28px_minmax(0,1fr)] gap-x-2.5 py-2" data-testid="thread-terminal-stretch" data-thread-entry tabindex="-1">
    <span class="absolute top-0 bottom-0 left-[13px] w-px bg-border" aria-hidden="true" />
    <span class="relative z-1 grid h-[22px] w-7 place-items-center bg-canvas text-text-muted"><ThreadGlyph name="term" /></span>
    <div class="min-w-0">
      <p class="flex min-h-[22px] flex-wrap items-baseline gap-x-2 text-body leading-[22px]">
        <b class="font-medium">Worked in a terminal session</b>
        <span v-if="name" class="text-text-muted">{{ name }}</span>
      </p>
      <p class="max-w-[66ch] text-small text-text-muted">{{ stretch.line }}</p>
    </div>
  </li>
</template>
