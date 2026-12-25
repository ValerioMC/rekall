<script setup lang="ts">
import ConnectionKindIcon from '@/features/connection/components/ConnectionKindIcon.vue'
import ConnectionStateGlyph from '@/features/connection/components/ConnectionStateGlyph.vue'
import { CONNECTION_KIND_LABEL, type ConnectionKind } from '@/features/connection/model/connection'
import type { SystemTab } from '@/features/connection/lib/connection-systems'

defineProps<{ systems: readonly SystemTab[]; panelId: string }>()

const open = defineModel<ConnectionKind>({ required: true })

const STEP: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowLeft: -1 }

function moveFocus(event: KeyboardEvent): void {
  const tabs = Array.from((event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="tab"]'))
  const at = tabs.indexOf(document.activeElement as HTMLElement)
  const step = STEP[event.key]
  if (at === -1 || step === undefined) return
  event.preventDefault()
  tabs[(at + step + tabs.length) % tabs.length]?.focus()
}
</script>

<template>
  <div class="@container/systems">
    <div class="grid grid-cols-6 bg-canvas" role="tablist" aria-label="System" data-testid="connection-systems" @keydown="moveFocus">
      <button
        v-for="system in systems"
        :key="system.kind"
        type="button"
        role="tab"
        class="focus-ring-inset flex h-15 min-w-0 cursor-pointer items-center gap-3 border-b border-r border-border px-4 text-left transition-colors duration-(--motion-quick) last:border-r-0 @max-[1040px]/systems:gap-2 @max-[1040px]/systems:px-2.5 @max-[780px]/systems:h-[74px] @max-[780px]/systems:flex-col @max-[780px]/systems:justify-center @max-[780px]/systems:gap-1 @max-[780px]/systems:px-1"
        :class="open === system.kind ? 'border-b-surface bg-surface text-text' : 'text-text-muted hover:bg-surface hover:text-text'"
        :aria-selected="open === system.kind"
        :aria-controls="panelId"
        :tabindex="open === system.kind ? 0 : -1"
        :data-testid="`system-${system.kind}`"
        @click="open = system.kind"
      >
        <ConnectionKindIcon :kind="system.kind" :size="20" :muted="open !== system.kind" decorative class="transition-colors duration-(--motion-quick)" />
        <span class="flex min-w-0 flex-col gap-px @max-[780px]/systems:items-center">
          <span class="truncate text-body font-semibold @max-[780px]/systems:text-small">{{ CONNECTION_KIND_LABEL[system.kind] }}</span>
          <span class="flex gap-2.5 whitespace-nowrap text-caption tabular-nums text-text-subtle" data-testid="system-line">
            <span :class="{ '@max-[1040px]/systems:sr-only': system.marks.length > 0 }">{{ system.line }}</span>
            <span
              v-for="mark in system.marks"
              :key="mark.text"
              class="inline-flex items-center gap-1.5 font-medium"
              :class="mark.tone === 'danger' ? 'text-danger' : 'text-warn'"
              :title="mark.title"
              :data-testid="`system-mark-${mark.tone}`"
            >
              <ConnectionStateGlyph v-if="mark.tone === 'danger'" state="failed" />
              <span v-else class="size-1.5 shrink-0 rounded-full bg-warn" aria-hidden="true" />
              {{ mark.text }}
            </span>
          </span>
        </span>
      </button>
    </div>
  </div>
</template>
