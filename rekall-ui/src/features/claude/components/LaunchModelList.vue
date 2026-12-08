<script setup lang="ts">
import type { SelectOption } from '@/components/ui/AppSelect.vue'

/** The models a provider offers, as menu rows. The row's second column is the value the CLI is started with. */
defineProps<{
  options: readonly SelectOption[]
  selected: string
  problem: string | null
  reading: boolean
}>()

const emit = defineEmits<{ choose: [value: string]; retry: [] }>()

/** The menu moves focus without scrolling, so a row reached by keyboard in the capped list is scrolled into view here. */
function revealRow(event: FocusEvent): void {
  if (event.target instanceof HTMLElement) event.target.scrollIntoView({ block: 'nearest' })
}
</script>

<template>
  <div role="group" aria-label="Model" data-testid="launch-models">
    <p class="flex items-baseline justify-between gap-2 px-2 pt-2 pb-1.5 text-caption text-text-muted">
      Model
      <span v-if="reading" role="status" class="text-text-subtle">Reading…</span>
    </p>
    <div
      v-if="problem"
      class="mx-0.5 mb-1.5 grid grid-cols-[14px_minmax(0,1fr)] gap-2 rounded-control border border-warn/40 bg-warn/7 px-2.5 py-2 text-caption leading-snug text-text-muted"
      data-testid="launch-models-problem"
    >
      <svg class="mt-px size-3.5 text-warn" viewBox="0 0 14 14" fill="none" aria-hidden="true">
        <path d="M7 1.8 13 12.2H1L7 1.8Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" />
        <path d="M7 5.6v3M7 10.4v.1" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
      </svg>
      <span role="status">
        {{ problem }}
        <button
          type="button"
          role="menuitem"
          tabindex="-1"
          data-testid="launch-models-retry"
          class="focus-ring cursor-pointer rounded-key text-text underline decoration-border-field underline-offset-2 hover:decoration-text"
          @click="emit('retry')"
        >
          Try again
        </button>
      </span>
    </div>
    <div class="grid max-h-56 gap-px overflow-y-auto overscroll-contain" data-testid="launch-model-rows" @focusin="revealRow">
      <button
        v-for="option in options"
        :key="option.value"
        type="button"
        role="menuitemradio"
        tabindex="-1"
        class="focus-ring-inset grid min-h-8.5 w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto_14px] items-center gap-x-2.5 rounded-control px-2 py-1 text-left transition-colors duration-(--motion-quick) hover:bg-surface"
        :class="option.value === selected && 'bg-surface'"
        :aria-checked="option.value === selected"
        :data-model-option="option.value"
        @click="emit('choose', option.value)"
      >
        <span class="truncate text-small font-medium text-text">{{ option.label }}</span>
        <span class="max-w-36 truncate font-mono text-micro text-text-subtle">{{ option.value === 'default' ? '' : option.value }}</span>
        <svg v-if="option.value === selected" class="size-3.5 text-text" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="m3 7.2 2.6 2.6L11 4.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
    </div>
  </div>
</template>
