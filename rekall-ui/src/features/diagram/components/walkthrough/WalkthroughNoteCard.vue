<script setup lang="ts">
import { computed, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import ProseRuns from './ProseRuns.vue'
import { relativeTime } from '@/common/format/relative-time'
import { paragraphsOf } from '@/features/diagram/lib/inline-code'
import type { WalkthroughNote } from '@/features/diagram/model/walkthrough-note'

/**
 * One note on a step: a line a person pinned, or a session's answer under the question it was
 * asked. Only a person's own note can be edited; any note can be removed, after a second click.
 */
const props = defineProps<{
  note: WalkthroughNote
  /** The step it was written on, shown when the note no longer sits under it. */
  stepLabel?: string
  busy?: boolean
}>()

const emit = defineEmits<{ edit: []; remove: [] }>()

const confirming = ref(false)
const answer = computed(() => props.note.author === 'SESSION')
const paragraphs = computed(() => paragraphsOf(props.note.body))
</script>

<template>
  <article class="note" :class="answer ? 'is-answer' : 'is-pin'" data-testid="walkthrough-note" @click.stop>
    <p class="note-head">
      <svg v-if="answer" viewBox="0 0 16 16" class="size-3.5 shrink-0 text-session" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4.5h11v6.5H8l-3 2.5V11H2.5Z" /></svg>
      <svg v-else viewBox="0 0 16 16" class="size-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 2.5 13.5 6.5 11 7.5 8.5 10l.5 3-6-6 3 .5L8.5 5Z" /><path d="M5.5 10.5 2.5 13.5" /></svg>
      <span class="font-medium" :class="answer ? 'text-session-strong' : 'text-text'">{{ answer ? 'Session answer' : 'Your note' }}</span>
      <span v-if="stepLabel" class="font-mono">on {{ stepLabel }}</span>
      <span :title="note.updatedAt">· {{ relativeTime(note.updatedAt) }}</span>
    </p>
    <p v-if="note.question" class="note-question" data-testid="note-question">{{ note.question }}</p>
    <div class="grid gap-1.5 text-small leading-relaxed text-text-muted">
      <p v-for="(paragraph, index) in paragraphs" :key="index" class="whitespace-pre-line break-words"><ProseRuns :text="paragraph" /></p>
    </div>
    <div class="note-actions">
      <template v-if="confirming">
        <span class="text-caption text-text-subtle">{{ answer ? 'Remove this answer? It cannot be asked back.' : 'Remove this note?' }}</span>
        <AppButton size="sm" variant="danger-quiet" :loading="busy" data-testid="note-remove-confirm" @click="emit('remove')">Remove</AppButton>
        <AppButton size="sm" variant="ghost" @click="confirming = false">Keep</AppButton>
      </template>
      <template v-else>
        <AppButton v-if="!answer" size="sm" variant="ghost" data-testid="note-edit" @click="emit('edit')">Edit</AppButton>
        <AppButton size="sm" variant="ghost" data-testid="note-remove" @click="confirming = true">Remove</AppButton>
      </template>
    </div>
  </article>
</template>

<style scoped>
.note {
  display: grid;
  gap: 6px;
  padding: 8px 10px 6px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  background: var(--color-canvas);
  cursor: auto;
}

.note.is-answer {
  border-color: color-mix(in srgb, var(--color-session) 40%, var(--color-border));
  background: color-mix(in srgb, var(--color-session) 7%, var(--color-canvas));
}

.note-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: var(--text-caption);
  color: var(--color-text-subtle);
}

.note-question {
  font-size: var(--text-small);
  line-height: 1.45;
  color: var(--color-text);
}

.note-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
}
</style>
