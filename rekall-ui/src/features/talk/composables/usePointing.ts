import { onBeforeUnmount, readonly, ref, shallowRef, watch, type Ref } from 'vue'
import { useCurrentPlace } from '@/composables/useCurrentPlace'
import { describeElement, meaningfulElement } from '@/features/talk/lib/pointed-element'
import { useTalkStore } from '@/features/talk/store/talk.store'

const PRESSES = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'] as const

export interface Pointing {
  readonly isPointing: Readonly<Ref<boolean>>
  /** What a click would pick now, or null while the pointer is on the panel or has not moved. */
  readonly target: Readonly<Ref<Element | null>>
  start: () => void
  stop: () => void
}

/**
 * Picks one element of the page for the draft, and keeps that click from the page. It listens on
 * `window`, where the console's popovers and dialogs listen too: on `document` they would hear a press first.
 */
export function usePointing(panel: () => HTMLElement | null): Pointing {
  const talk = useTalkStore()
  const place = useCurrentPlace()
  const isPointing = ref(false)
  const target = shallowRef<Element | null>(null)

  function pageElement({ target: hit }: Event): Element | null {
    return hit instanceof Element && !panel()?.contains(hit) ? hit : null
  }

  function follow(event: PointerEvent): void {
    const hit = pageElement(event)
    target.value = hit && meaningfulElement(hit)
  }

  function takePress(event: Event): void {
    const hit = pageElement(event)
    if (!hit) return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (endsPress(event, hit)) pick(hit)
  }

  /** A disabled control never gets a click, so its press ends when the pointer lifts. */
  function endsPress(event: Event, hit: Element): boolean {
    return event.type === 'click' || (event.type === 'pointerup' && hit.closest(':disabled') !== null)
  }

  function pick(hit: Element): void {
    talk.point(place.value, describeElement(meaningfulElement(hit)))
    stop()
  }

  function cancelOnEscape(event: KeyboardEvent): void {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopImmediatePropagation()
    stop()
  }

  function start(): void {
    if (isPointing.value) return
    isPointing.value = true
    PRESSES.forEach((press) => window.addEventListener(press, takePress, { capture: true }))
    window.addEventListener('pointermove', follow, { capture: true })
    window.addEventListener('keydown', cancelOnEscape, { capture: true })
  }

  function stop(): void {
    isPointing.value = false
    target.value = null
    PRESSES.forEach((press) => window.removeEventListener(press, takePress, { capture: true }))
    window.removeEventListener('pointermove', follow, { capture: true })
    window.removeEventListener('keydown', cancelOnEscape, { capture: true })
  }

  watch([() => place.value.address, () => talk.folded], stop)
  onBeforeUnmount(stop)

  return { isPointing: readonly(isPointing), target, start, stop }
}
