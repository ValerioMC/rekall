import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { addPointed, addWords, editWords, removePassage, withoutSent } from '@/features/talk/lib/passages'
import { talkMessage } from '@/features/talk/lib/talk-message'
import type { Passage, PointedElement, TalkPlace } from '@/features/talk/model/talk'
import type { TaskId } from '@/model/branded'

/** The one open talk and the draft of every task talked about, kept in memory until the window reloads. */
export const useTalkStore = defineStore('talk', () => {
  const taskId = ref<TaskId | null>(null)
  const folded = ref(false)
  /** The panel moves only for a pointer: what a key opens, folds or closes lands at once. */
  const instant = ref(false)
  const drafts = ref<Readonly<Record<string, readonly Passage[]>>>({})

  const draft = computed<readonly Passage[]>(() => (taskId.value ? draftOf(taskId.value) : []))
  const canSend = computed(() => talkMessage(draft.value) !== '')

  function open(id: TaskId, fromKeyboard = false): void {
    instant.value = fromKeyboard
    taskId.value = id
    folded.value = false
  }

  function close(fromKeyboard = false): void {
    instant.value = fromKeyboard
    taskId.value = null
    folded.value = false
  }

  function fold(fromKeyboard = false): void {
    instant.value = fromKeyboard
    folded.value = true
  }

  function unfold(fromKeyboard = false): void {
    instant.value = fromKeyboard
    folded.value = false
  }

  /** Words confirmed after their talk closed still belong to its task, so a listener names it. */
  function hear(place: TalkPlace, words: string, id: TaskId | null = taskId.value): void {
    if (id) keep(id, addWords(draftOf(id), place, words))
  }

  function point(place: TalkPlace, element: PointedElement): void {
    if (taskId.value) keep(taskId.value, addPointed(draft.value, place, element))
  }

  function edit(id: string, words: string): void {
    if (taskId.value) keep(taskId.value, editWords(draft.value, id, words))
  }

  function remove(id: string): void {
    if (taskId.value) keep(taskId.value, removePassage(draft.value, id))
  }

  function clearSent(id: TaskId, sent: readonly Passage[]): void {
    keep(id, withoutSent(draftOf(id), sent))
  }

  function draftOf(id: TaskId): readonly Passage[] {
    return drafts.value[id] ?? []
  }

  function keep(id: TaskId, passages: readonly Passage[]): void {
    drafts.value = { ...drafts.value, [id]: passages }
  }

  return { taskId, folded, instant, drafts, draft, canSend, open, close, fold, unfold, hear, point, edit, remove, clearSent }
})
