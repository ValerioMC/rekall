import { onBeforeUnmount, shallowReadonly, shallowRef, watch, type ShallowRef } from 'vue'
import { rangeOfLast } from '@/features/talk/lib/sentence-range'
import type { SpokenPlace } from '@/features/talk/lib/spoken-lines'

const HIGHLIGHT = 'talk-spoken'
const ANY_REDRAW: MutationObserverInit = { childList: true, characterData: true, subtree: true }

export function useSpokenHighlight(
  conversation: Readonly<ShallowRef<HTMLElement | null>>,
  spoken: () => SpokenPlace | null
): Readonly<ShallowRef<Range | null>> {
  const lit = shallowRef<Range | null>(null)
  const redraws = new MutationObserver(find)

  function find(): void {
    const place = spoken()
    const answer = place?.kind === 'sentence' ? answerNamed(place.answer) : undefined
    light(answer && place?.kind === 'sentence' ? rangeOfLast(place.shown, answer) : null)
  }

  function answerNamed(key: string): HTMLElement | undefined {
    const answers = conversation.value?.querySelectorAll<HTMLElement>('[data-answer]') ?? []
    return [...answers].find((answer) => answer.dataset['answer'] === key)
  }

  function light(range: Range | null): void {
    lit.value = range
    if (typeof CSS === 'undefined' || !CSS.highlights || typeof Highlight === 'undefined') return
    if (range) CSS.highlights.set(HIGHLIGHT, new Highlight(range))
    else CSS.highlights.delete(HIGHLIGHT)
  }

  watch(
    [conversation, spoken],
    ([element, place]) => {
      redraws.disconnect()
      if (element && place) redraws.observe(element, ANY_REDRAW)
      find()
    },
    { flush: 'post' }
  )
  onBeforeUnmount(() => {
    redraws.disconnect()
    light(null)
  })

  return shallowReadonly(lit)
}
