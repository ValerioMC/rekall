<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import HistoryPlaceGlyph from '@/components/shell/HistoryPlaceGlyph.vue'
import CloseGlyph from '@/components/ui/CloseGlyph.vue'
import TalkGlyph from '@/features/talk/components/TalkGlyph.vue'
import TalkPick from '@/features/talk/components/TalkPick.vue'
import { isSilent } from '@/features/talk/lib/passages'
import { placeKind } from '@/features/talk/lib/place-kind'
import { placeTitle } from '@/features/talk/lib/place-title'
import type { Passage } from '@/features/talk/model/talk'

/** One passage of the draft. Its words are edited where they stand; the ones still being recognised follow them, dotted. */
const props = defineProps<{ passage: Passage; provisional: string; repeatsScreen: boolean; confirmed: boolean }>()

const emit = defineEmits<{ edit: [words: string]; remove: [] }>()

const words = ref<HTMLElement | null>(null)
const editing = ref(false)
const title = computed(() => placeTitle(props.passage.place))
const showsWords = computed(() => editing.value || !isSilent(props.passage) || props.provisional !== '')

/** New words are appended as text, so the caret of a person editing the passage stays where it is. */
function showWords(element: HTMLElement, text: string): void {
  const shown = element.textContent ?? ''
  if (text === shown) return
  if (shown !== '' && text.startsWith(shown)) element.append(text.slice(shown.length))
  else element.textContent = text
}

function finishEditing(): void {
  editing.value = false
  if (isSilent(props.passage) && !props.passage.pointed) emit('remove')
}

function commitOnEnter(event: KeyboardEvent): void {
  if (event.isComposing || event.shiftKey) return
  event.preventDefault()
  words.value?.blur()
}

watch(
  [() => props.passage.words, words],
  ([text, element]) => {
    if (element) showWords(element, text)
  },
  { flush: 'post', immediate: true }
)
</script>

<template>
  <li class="talk-passage group relative grid grid-cols-[1.125rem_minmax(0,1fr)] gap-x-2 pb-3" data-testid="talk-passage">
    <span class="mt-0.5 grid h-4 place-items-center text-text-muted">
      <TalkGlyph v-if="repeatsScreen" name="pick" />
      <HistoryPlaceGlyph v-else :kind="placeKind(passage.place)" class="!size-3.75" />
    </span>
    <div class="grid min-w-0 justify-items-start gap-0.5 pr-5">
      <span v-if="!repeatsScreen" class="max-w-full truncate text-caption leading-[1.125rem] font-medium text-text-muted" data-testid="talk-passage-place">{{ title }}</span>
      <TalkPick v-if="passage.pointed" :pointed="passage.pointed" :bare="repeatsScreen" />
      <p v-if="showsWords" class="talk-words -ml-1 max-w-full rounded-key px-1 py-px leading-normal wrap-anywhere text-text">
        <span
          v-if="confirmed"
          ref="words"
          class="whitespace-pre-wrap outline-none"
          contenteditable="plaintext-only"
          role="textbox"
          aria-multiline="true"
          spellcheck="false"
          :aria-label="`Words said on ${title}`"
          data-testid="talk-words"
          @focus="editing = true"
          @blur="finishEditing"
          @input="emit('edit', ($event.target as HTMLElement).textContent ?? '')"
          @keydown.enter="commitOnEnter"
        />{{ ' ' }}<span v-if="provisional" class="talk-provisional text-text-subtle" data-testid="talk-provisional">{{ provisional }}</span>
      </p>
    </div>
    <button
      v-if="confirmed"
      type="button"
      class="focus-ring absolute -top-0.75 -right-1.5 grid size-6 place-items-center rounded-control text-text-subtle opacity-0 transition-[background-color,color,opacity] duration-(--motion-quick) group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-surface-raised hover:text-text"
      title="Remove"
      :aria-label="`Remove what you said on ${title}`"
      data-testid="talk-passage-remove"
      @click="emit('remove')"
    >
      <CloseGlyph small />
    </button>
  </li>
</template>

<style scoped>
.talk-passage:not(:last-child)::before {
  content: '';
  position: absolute;
  top: 1.375rem;
  bottom: 0.125rem;
  left: 0.5313rem;
  width: 1px;
  background: var(--color-border-strong);
}

.talk-words {
  cursor: text;
  transition: background-color var(--motion-quick) ease;
}

.talk-words:hover,
.talk-words:focus-within {
  background: var(--color-surface);
}

.talk-words:focus-within {
  box-shadow: 0 0 0 1px var(--color-accent);
}

.talk-provisional {
  text-decoration: underline dotted var(--color-border-field);
  text-underline-offset: 0.25em;
}
</style>
