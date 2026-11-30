import { shallowRef } from 'vue'

interface BackgroundPanOptions {
  isBackground: (target: EventTarget | null) => boolean
  pan: (dx: number, dy: number) => void
  clear: () => void
}

interface PanPointer {
  id: number
  x: number
  y: number
  panning: boolean
}

const PAN_THRESHOLD_PX = 4

export function useBackgroundPan({ isBackground, pan, clear }: BackgroundPanOptions) {
  const activePointer = shallowRef<PanPointer | null>(null)

  function start(event: PointerEvent): void {
    if (activePointer.value || event.button !== 0 || !isBackground(event.target)) return
    activePointer.value = { id: event.pointerId, x: event.clientX, y: event.clientY, panning: false }
    if (event.currentTarget instanceof Element) event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  function move(event: PointerEvent): void {
    const pointer = activePointer.value
    if (!pointer || pointer.id !== event.pointerId) return
    const dx = event.clientX - pointer.x
    const dy = event.clientY - pointer.y
    if (dx === 0 && dy === 0) return
    if (!pointer.panning && Math.hypot(dx, dy) < PAN_THRESHOLD_PX) return
    pointer.panning = true
    pointer.x = event.clientX
    pointer.y = event.clientY
    pan(dx, dy)
  }

  function finish(event: PointerEvent): void {
    const pointer = activePointer.value
    if (!pointer || pointer.id !== event.pointerId) return
    move(event)
    activePointer.value = null
    if (!pointer.panning) clear()
  }

  function cancel(event: PointerEvent): void {
    if (activePointer.value?.id === event.pointerId) activePointer.value = null
  }

  return { activePointer, start, move, finish, cancel }
}
