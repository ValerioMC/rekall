<script setup lang="ts">
import AppButton from '@/components/ui/AppButton.vue'
import CloseGlyph from '@/components/ui/CloseGlyph.vue'

withDefaults(
  defineProps<{
    title: string
    backLabel: string
    closeLabel: string
    closeHint?: string
  }>(),
  { closeHint: undefined }
)

const emit = defineEmits<{ close: [] }>()

defineSlots<{
  lead?(): unknown
  mark?(): unknown
  subject?(): unknown
  default(): unknown
  footer(): unknown
}>()

function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || !event.altKey) return
  event.preventDefault()
  emit('close')
}
</script>

<template>
  <section
    class="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-card border border-border-strong bg-surface shadow-[var(--shadow-raised)]"
    :aria-label="title"
    @keydown="onKeydown"
  >
    <header class="shrink-0 border-b border-border bg-surface-raised px-4 pb-3 pt-3">
      <AppButton
        class="mb-2 -ml-1.5 @min-[72rem]/beside:hidden"
        variant="ghost"
        size="sm"
        data-testid="discussion-back"
        @click="emit('close')"
      >
        <svg
          class="size-3.5"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.3"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m7 4-4 4 4 4M3 8h10" />
        </svg>
        {{ backLabel }}
      </AppButton>
      <div class="flex items-center gap-2.5">
        <slot name="lead" />
        <h2 class="min-w-0 flex-1 truncate text-title font-semibold text-text">{{ title }}</h2>
        <slot name="mark" />
        <button
          type="button"
          class="focus-ring grid size-7 shrink-0 place-items-center rounded-control text-text-subtle transition-colors hover:bg-surface-hover hover:text-text"
          :aria-label="closeLabel"
          :title="closeHint ?? closeLabel"
          data-testid="discussion-hide"
          @click="emit('close')"
        >
          <CloseGlyph />
        </button>
      </div>
      <slot name="subject" />
    </header>

    <slot />

    <footer class="shrink-0 border-t border-border bg-surface-raised px-4 py-2.5">
      <slot name="footer" />
    </footer>
  </section>
</template>
