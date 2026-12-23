import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { addPointed, addWords, editWords, removePassage, withoutSent } from '@/features/talk/lib/passages'
import { talkMessage } from '@/features/talk/lib/talk-message'
import { talkKey } from '@/features/talk/lib/talk-subject'
import type { Passage, PointedElement, TalkPlace, TalkSubject } from '@/features/talk/model/talk'

/** The one open talk and the draft of every subject talked about, kept in memory until the window reloads. */
export const useTalkStore = defineStore('talk', () => {
  const subject = shallowRef<TalkSubject | null>(null)
  const folded = ref(false)
  /** The panel moves only for a pointer: what a key opens, folds or closes lands at once. */
  const instant = ref(false)
  const drafts = ref<Readonly<Record<string, readonly Passage[]>>>({})

  const draft = computed<readonly Passage[]>(() => (subject.value ? draftOf(subject.value) : []))
  const canSend = computed(() => talkMessage(draft.value) !== '')

  function isAbout(asked: TalkSubject): boolean {
    return subject.value !== null && talkKey(subject.value) === talkKey(asked)
  }

  function open(asked: TalkSubject, fromKeyboard = false): void {
    instant.value = fromKeyboard
    subject.value = asked
    folded.value = false
  }

  function close(fromKeyboard = false): void {
    instant.value = fromKeyboard
    subject.value = null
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

  /** Words confirmed after their talk closed still belong to its subject, so a listener names it. */
  function hear(place: TalkPlace, words: string, about: TalkSubject | null = subject.value): void {
    if (about) keep(about, addWords(draftOf(about), place, words))
  }

  function point(place: TalkPlace, element: PointedElement): void {
    if (subject.value) keep(subject.value, addPointed(draft.value, place, element))
  }

  function edit(id: string, words: string): void {
    if (subject.value) keep(subject.value, editWords(draft.value, id, words))
  }

  function remove(id: string): void {
    if (subject.value) keep(subject.value, removePassage(draft.value, id))
  }

  function clearSent(about: TalkSubject, sent: readonly Passage[]): void {
    keep(about, withoutSent(draftOf(about), sent))
  }

  function draftOf(about: TalkSubject): readonly Passage[] {
    return drafts.value[talkKey(about)] ?? []
  }

  function keep(about: TalkSubject, passages: readonly Passage[]): void {
    drafts.value = { ...drafts.value, [talkKey(about)]: passages }
  }

  return { subject, folded, instant, drafts, draft, canSend, isAbout, open, close, fold, unfold, hear, point, edit, remove, clearSent }
})
