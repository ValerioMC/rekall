import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { addPointed, addWords, editWords, removePassage } from '@/features/talk/lib/passages'
import { talkMessage } from '@/features/talk/lib/talk-message'
import type { Passage, PointedElement, TalkPlace } from '@/features/talk/model/talk'
import type { TaskId } from '@/model/branded'

/** The one open talk and the draft of every task talked about, kept in memory until the window reloads. */
export const useTalkStore = defineStore('talk', () => {
  const taskId = ref<TaskId | null>(null)
  const folded = ref(false)
  const drafts = ref<Readonly<Record<string, readonly Passage[]>>>({})

  const draft = computed<readonly Passage[]>(() => (taskId.value ? drafts.value[taskId.value] : undefined) ?? [])
  const canSend = computed(() => talkMessage(draft.value) !== '')

  function open(id: TaskId): void {
    taskId.value = id
    folded.value = false
  }

  function close(): void {
    taskId.value = null
    folded.value = false
  }

  function fold(): void {
    folded.value = true
  }

  function unfold(): void {
    folded.value = false
  }

  function hear(place: TalkPlace, words: string): void {
    keep(addWords(draft.value, place, words))
  }

  function point(place: TalkPlace, element: PointedElement): void {
    keep(addPointed(draft.value, place, element))
  }

  function edit(id: string, words: string): void {
    keep(editWords(draft.value, id, words))
  }

  function remove(id: string): void {
    keep(removePassage(draft.value, id))
  }

  function clearDraft(id: TaskId): void {
    drafts.value = { ...drafts.value, [id]: [] }
  }

  function keep(passages: readonly Passage[]): void {
    if (taskId.value) drafts.value = { ...drafts.value, [taskId.value]: passages }
  }

  return { taskId, folded, drafts, draft, canSend, open, close, fold, unfold, hear, point, edit, remove, clearDraft }
})
