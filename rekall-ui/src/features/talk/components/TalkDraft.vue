<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useStickToBottom } from '@/features/chat/composables/useStickToBottom'
import TalkPassage from '@/features/talk/components/TalkPassage.vue'
import { UNCONFIRMED_PASSAGE_ID, type DraftRow } from '@/features/talk/lib/draft-rows'
import { repeatsScreen } from '@/features/talk/lib/passages'

/** What was said and not sent yet: the screens walked through, joined by one line. */
const props = defineProps<{ rows: readonly DraftRow[] }>()

const emit = defineEmits<{ edit: [id: string, words: string]; remove: [id: string] }>()

const scroller = ref<HTMLElement | null>(null)
const lengthAtOpening = props.rows.length
const passages = computed(() => props.rows.map(({ passage }) => passage))
const { onScroll, jumpToLatest } = useStickToBottom(scroller, () => props.rows)

onMounted(jumpToLatest)
</script>

<template>
  <section
    ref="scroller"
    class="max-h-60 shrink-0 overflow-y-auto overscroll-contain border-t border-border bg-canvas px-3.5 pt-3 pb-1"
    aria-label="Not sent yet"
    data-testid="talk-draft"
    @scroll="onScroll"
  >
    <ol>
      <TalkPassage
        v-for="({ passage, provisional }, index) in rows"
        :key="index"
        :class="index >= lengthAtOpening && 'thread-arrive'"
        :passage="passage"
        :provisional="provisional"
        :repeats-screen="repeatsScreen(passages, index)"
        :confirmed="passage.id !== UNCONFIRMED_PASSAGE_ID"
        @edit="emit('edit', passage.id, $event)"
        @remove="emit('remove', passage.id)"
      />
    </ol>
  </section>
</template>
