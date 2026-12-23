<script setup lang="ts">
import { computed } from 'vue'
import type { Task } from '@/features/catalog/model/catalog'
import TalkGlyph from '@/features/talk/components/TalkGlyph.vue'
import { useStartTalk } from '@/features/talk/composables/useStartTalk'
import type { TalkSubject } from '@/features/talk/model/talk'
import { useTalkStore } from '@/features/talk/store/talk.store'

/** Opens the talk of a task, or brings its folded panel back. The reason it is off is also a line under the task's actions. */
const props = defineProps<{ task: Task }>()

const talk = useTalkStore()
const subject = computed<TalkSubject>(() => ({ kind: 'task', taskId: props.task.id }))
const { refusal, isOpening, start } = useStartTalk(() => subject.value)

const isOpen = computed(() => talk.isAbout(subject.value))
const reason = computed(() => (isOpen.value ? null : refusal.value))

function press(event: MouseEvent): void {
  const fromKeyboard = event.detail === 0
  if (isOpen.value) talk.unfold(fromKeyboard)
  else void start(fromKeyboard)
}
</script>

<template>
  <span class="inline-flex shrink-0" :title="reason ?? 'Talk about this task while you move around'">
    <button
      type="button"
      class="talk-key key-quiet focus-ring inline-flex h-7 items-center gap-1.5 rounded-key px-2.5 text-small font-medium"
      :disabled="reason !== null || isOpening"
      :aria-busy="isOpening || undefined"
      :aria-pressed="isOpen"
      aria-label="Talk about this task"
      data-testid="talk-key"
      @click="press"
    >
      <span v-if="isOpening" class="size-3 animate-spin rounded-full border-[1.6px] border-current/25 border-t-current" aria-hidden="true" />
      <TalkGlyph v-else name="talk" class="!size-3.5" />
      <span data-label>Talk</span>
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
