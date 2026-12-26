import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { revealScrollBehavior } from '@/common/config/motion'
import { useStickToBottom } from '@/features/chat/composables/useStickToBottom'
import type { SpokenPlace } from '@/features/talk/lib/spoken-lines'

const SENTENCE_STANDS_AT = 0.2
const SCROLLING_KEYS: ReadonlySet<string> = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '])

export interface SpokenViewSources {
  readonly entries: () => readonly unknown[]
  readonly spoken: () => SpokenPlace | null
  readonly lit: () => Range | null
  readonly asksApproval: () => boolean
}

export interface SpokenView {
  onScroll: () => void
  jumpToLatest: () => void
}

export function useSpokenView(conversation: Ref<HTMLElement | null>, talk: SpokenViewSources): SpokenView {
  const followsVoice = ref(false)
  const { stuck, onScroll, jumpToLatest } = useStickToBottom(conversation, talk.entries, () => !followsVoice.value)
  let personLeads = false
  let glides = talk.spoken() === null

  function followVoice(sentence: Range | null): void {
    if (!sentence || personLeads) return
    followsVoice.value = true
    show(sentence)
  }

  function show(sentence: Range): void {
    const element = conversation.value
    const place = sentence.getBoundingClientRect()
    if (!element || place.height === 0) return
    const view = element.getBoundingClientRect()
    if (place.top < view.top || place.bottom > view.bottom) {
      const top = element.scrollTop + place.top - view.top - view.height * SENTENCE_STANDS_AT
      element.scrollTo({ top, behavior: glides ? revealScrollBehavior() : 'instant' })
    }
    glides = true
  }

  function followEnd(): void {
    if (!followsVoice.value) return
    followsVoice.value = false
    jumpToLatest()
  }

  function letGo(): void {
    personLeads = true
    followsVoice.value = false
  }

  function onPress(event: PointerEvent): void {
    const element = conversation.value
    if (element && event.target === element && event.offsetX >= element.clientWidth) letGo()
  }

  function onKey({ key, target }: KeyboardEvent): void {
    const element = conversation.value
    if (!element || !SCROLLING_KEYS.has(key) || !(target instanceof Node) || target === document.body) return
    if (target.contains(element) || element.contains(target)) letGo()
  }

  watch(
    () => talk.spoken() !== null,
    (isReading) => {
      if (isReading) personLeads = !stuck.value
    },
    { flush: 'sync' }
  )
  watch(
    () => talk.entries().length,
    () => {
      if (talk.spoken() === null) followsVoice.value = false
    },
    { flush: 'sync' }
  )
  watch(() => (talk.asksApproval() ? null : talk.lit()), followVoice, { flush: 'post' })
  watch(
    () => talk.spoken()?.kind,
    (kind) => {
      if (kind === 'request') followEnd()
    },
    { flush: 'post' }
  )

  onMounted(() => {
    conversation.value?.addEventListener('wheel', letGo, { passive: true })
    conversation.value?.addEventListener('touchmove', letGo, { passive: true })
    conversation.value?.addEventListener('pointerdown', onPress)
    document.addEventListener('keydown', onKey, { capture: true })
  })
  onBeforeUnmount(() => document.removeEventListener('keydown', onKey, { capture: true }))

  return { onScroll, jumpToLatest }
}
