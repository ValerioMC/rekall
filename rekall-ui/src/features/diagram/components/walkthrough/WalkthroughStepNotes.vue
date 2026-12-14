<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import WalkthroughNoteCard from './WalkthroughNoteCard.vue'
import { injectStepNotes } from '@/features/diagram/composables/useStepNotes'
import { notesAtBeat, stepOf } from '@/features/diagram/lib/walkthrough/step-notes'
import { NOTE_MAX_CHARACTERS, QUESTION_MAX_CHARACTERS, type WalkthroughNote } from '@/features/diagram/model/walkthrough-note'
import { useWalkthroughNoteStore } from '@/features/diagram/store/walkthrough-note.store'
import { useToastStore } from '@/stores/toast.store'
import type { WalkthroughBeat } from '@/features/diagram/lib/walkthrough/walkthrough-beats'

/**
 * What is kept on the step being read: the notes pinned on it, the answers sessions gave about it,
 * the questions still waiting, and the two things a reader can do there, ask or pin a note.
 */
const props = defineProps<{ beat: WalkthroughBeat }>()

type Composing = { kind: 'ask' } | { kind: 'note'; editing: WalkthroughNote | null }

const place = injectStepNotes()
const store = useWalkthroughNoteStore()
const toasts = useToastStore()

const composing = ref<Composing | null>(null)
const text = ref('')
const busy = ref(false)
const removing = ref<string | null>(null)
const field = ref<HTMLTextAreaElement | null>(null)

const step = computed(() => stepOf(place?.sheetIndex.value ?? 0, props.beat.key))
const notes = computed(() => (place ? notesAtBeat(place.notes.value, place.sheetIndex.value, props.beat) : []))
const waiting = computed(() => (place?.asked.value ?? []).filter((asked) => asked.step === step.value))
const limit = computed(() => (composing.value?.kind === 'ask' ? QUESTION_MAX_CHARACTERS : NOTE_MAX_CHARACTERS))
const length = computed(() => text.value.trim().length)
const sendable = computed(() => length.value > 0 && length.value <= limit.value && !busy.value)

async function open(next: Composing): Promise<void> {
  composing.value = next
  text.value = next.kind === 'note' && next.editing ? next.editing.body : ''
  await nextTick()
  field.value?.focus()
}

function close(): void {
  composing.value = null
  text.value = ''
}

async function send(): Promise<void> {
  if (!place || !composing.value || !sendable.value) return
  busy.value = true
  try {
    await write(composing.value, text.value.trim())
    close()
  } catch (error) {
    toasts.notifyError(error)
  } finally {
    busy.value = false
  }
}

async function write(action: Composing, body: string): Promise<void> {
  if (action.kind === 'ask') return store.ask(place!.diagram.value, step.value, body)
  if (action.editing) return store.edit(action.editing, body)
  return store.pin(place!.diagram.value.id, step.value, body)
}

async function remove(note: WalkthroughNote): Promise<void> {
  removing.value = note.id
  try {
    await store.remove(note)
  } catch (error) {
    toasts.notifyError(error)
  } finally {
    removing.value = null
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') close()
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) void send()
}
</script>

<template>
  <div v-if="place" class="grid gap-2" data-testid="step-notes" @click.stop>
    <WalkthroughNoteCard
      v-for="note in notes"
      :key="note.id"
      :note="note"
      :busy="removing === note.id"
      @edit="open({ kind: 'note', editing: note })"
      @remove="remove(note)"
    />
    <p v-for="asked in waiting" :key="asked.question" class="asking" data-testid="step-asking">
      <span class="asking-dot" aria-hidden="true" />
      <span class="min-w-0">A session is answering <q class="text-text">{{ asked.question }}</q></span>
    </p>

    <form v-if="composing" class="compose" data-testid="step-compose" @submit.prevent="send">
      <label class="sr-only" :for="`compose-${beat.key}`">{{ composing.kind === 'ask' ? 'Your question about this step' : 'Your note on this step' }}</label>
      <textarea
        :id="`compose-${beat.key}`"
        ref="field"
        v-model="text"
        rows="3"
        class="field w-full resize-y rounded-control px-2.5 py-2 text-small leading-relaxed text-text"
        :placeholder="composing.kind === 'ask' ? 'Why is the lock taken before the read?' : 'A line of your own, kept on this step'"
        @keydown="onKeydown"
      />
      <p class="flex items-baseline justify-between gap-3 text-caption text-text-subtle">
        <span>{{ composing.kind === 'ask' ? `Opens a session on this walkthrough at ${step}. Its answer is kept on this step.` : 'Kept on this step when the walkthrough is reconciled.' }}</span>
        <span class="shrink-0 tabular-nums" :class="{ 'font-semibold text-text': length > limit }">{{ length }} / {{ limit }}</span>
      </p>
      <div class="flex justify-end gap-1.5">
        <AppButton size="sm" variant="ghost" @click="close">Cancel</AppButton>
        <AppButton size="sm" variant="primary" type="submit" :disabled="!sendable" :loading="busy" data-testid="step-compose-send">
          {{ composing.kind === 'ask' ? 'Ask' : composing.editing ? 'Save note' : 'Pin note' }}
        </AppButton>
      </div>
    </form>
    <div v-else class="flex flex-wrap gap-1.5">
      <AppButton size="sm" variant="quiet" data-testid="step-ask" @click="open({ kind: 'ask' })">Ask about this step</AppButton>
      <AppButton size="sm" variant="quiet" data-testid="step-pin" @click="open({ kind: 'note', editing: null })">Add a note</AppButton>
    </div>
  </div>
</template>

<style scoped>
.asking {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: var(--text-caption);
  color: var(--color-text-subtle);
}

.asking-dot {
  flex-shrink: 0;
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--color-session);
}

.compose {
  display: grid;
  gap: 8px;
  padding: 10px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-control);
  background: var(--color-canvas);
  cursor: auto;
}
</style>
