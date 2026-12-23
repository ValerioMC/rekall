<script setup lang="ts">
import { computed } from 'vue'
import TalkGlyph from '@/features/talk/components/TalkGlyph.vue'
import { useStartTalk } from '@/features/talk/composables/useStartTalk'
import { useTalkKeyReason } from '@/features/talk/composables/useTalkKeyReason'
import type { TalkSubject } from '@/features/talk/model/talk'
import { useTalkStore } from '@/features/talk/store/talk.store'

/** Opens the talk of a subject, or brings its folded panel back. `wide` fills the row it stands in. Its host shows the reason it is off. */
const props = defineProps<{ subject: TalkSubject; label: string; hint: string; name?: string; wide?: boolean }>()

const talk = useTalkStore()
const { isOpening, start } = useStartTalk(() => props.subject)
const reason = useTalkKeyReason(() => props.subject)

const isOpen = computed(() => talk.isAbout(props.subject))
const tooltip = computed(() => reason.value ?? (isOpen.value ? 'Show the talk' : props.hint))

function press(event: MouseEvent): void {
  const fromKeyboard = event.detail === 0
  if (isOpen.value) talk.unfold(fromKeyboard)
  else void start(fromKeyboard)
}
</script>

<template>
  <span class="shrink-0" :class="wide ? 'grid' : 'inline-flex'" :title="tooltip">
    <button
      type="button"
      class="talk-key focus-ring h-7 items-center gap-1.5 text-small font-medium whitespace-nowrap"
      :class="wide ? 'key-slate flex min-w-0 justify-center rounded-control px-2' : 'key-quiet inline-flex rounded-key px-2.5'"
      :disabled="reason !== null || isOpening"
      :aria-busy="isOpening || undefined"
      :aria-pressed="isOpen"
      :aria-label="name"
      data-testid="talk-key"
      @click="press"
    >
      <span v-if="isOpening" class="size-3 animate-spin rounded-full border-[1.6px] border-current/25 border-t-current" aria-hidden="true" />
      <TalkGlyph v-else name="talk" class="!size-3.5" />
      <span data-label>{{ label }}</span>
    </button>
  </span>
</template>

<style scoped>
.talk-key[aria-pressed='true'] {
  color: var(--color-session-strong);
  background: color-mix(in srgb, var(--color-session) 14%, var(--color-surface));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-session) 45%, transparent);
}
</style>
