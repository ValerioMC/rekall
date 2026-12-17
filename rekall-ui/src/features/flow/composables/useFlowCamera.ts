import { computed, shallowRef, type Ref } from 'vue'
import { useElementSize } from '@/composables/useElementSize'
import { useCameraMotion } from '@/features/diagram/composables/useCameraMotion'
import {
  centreOn,
  fitCamera,
  isInView,
  panBy,
  zoomAt,
  type Box,
  type Camera,
  type Point,
  type Size
} from '@/features/diagram/lib/viewport'

const KEYS_ROOM = 56
const FIT_PADDING = 16
const FIT_DURATION_MS = 220
const KEYBOARD_PAN = 40
const ARROW_DELTAS: Readonly<Record<string, Point>> = {
  ArrowLeft: { x: KEYBOARD_PAN, y: 0 },
  ArrowRight: { x: -KEYBOARD_PAN, y: 0 },
  ArrowUp: { x: 0, y: KEYBOARD_PAN },
  ArrowDown: { x: 0, y: -KEYBOARD_PAN }
}

export function useFlowCamera(host: Ref<HTMLElement | null>, layout: Readonly<Ref<Size>>) {
  const size = useElementSize(host)
  const content = computed(() => ({
    width: size.value.width,
    height: Math.max(0, size.value.height - KEYS_ROOM)
  }))
  const cameraOverride = shallowRef<Camera | null>(null)
  const camera = computed({
    get: () => cameraOverride.value ?? fittedCamera(),
    set: (next: Camera) => (cameraOverride.value = next)
  })
  const { animateTo, stop } = useCameraMotion(camera, FIT_DURATION_MS)

  function fittedCamera(): Camera {
    if (!size.value.width || !size.value.height) return { x: 0, y: 0, k: 1 }
    const { width, height } = layout.value
    const bounds = { x: 0, y: 0, width, height }
    const { k } = fitCamera(bounds, content.value, FIT_PADDING)
    return centreAt({ x: bounds.width / 2, y: bounds.height / 2 }, Math.min(1, k))
  }

  function centreAt(point: Point, k: number): Camera {
    const centred = centreOn({ x: 0, y: 0, k }, point, content.value)
    return panBy(centred, 0, KEYS_ROOM)
  }

  function pan(dx: number, dy: number): void {
    stop()
    if (dx || dy) camera.value = panBy(camera.value, dx, dy)
  }

  function zoomBy(factor: number): void {
    stop()
    const anchor = { x: size.value.width / 2, y: (size.value.height + KEYS_ROOM) / 2 }
    camera.value = zoomAt(camera.value, factor, anchor)
  }

  function fit(): void {
    animateTo(fittedCamera(), () => (cameraOverride.value = null))
  }

  function hold(): void {
    stop()
    cameraOverride.value = camera.value
  }

  function reveal(box: Box): void {
    if (!content.value.width || !content.value.height) return
    const view = panBy(camera.value, 0, -KEYS_ROOM)
    if (isInView(view, box, content.value, 0)) return
    stop()
    camera.value = centreAt({ x: box.x + box.width / 2, y: box.y + box.height / 2 }, view.k)
  }

  function focusBox(box: Box): void {
    if (!content.value.width || !content.value.height) return
    const { k } = fitCamera(box, content.value, FIT_PADDING * 2)
    animateTo(centreAt({ x: box.x + box.width / 2, y: box.y + box.height / 2 }, Math.min(1, k)))
  }

  function panOnWheel(event: WheelEvent): void {
    if (event.ctrlKey || event.metaKey) return
    event.preventDefault()
    const deltaMode = event.deltaMode
    const multiplier = deltaMode === 1 ? 16 : deltaMode === 2 ? content.value.height : 1
    pan(-event.deltaX * multiplier, -event.deltaY * multiplier)
  }

  function panOnArrow(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const delta = ARROW_DELTAS[event.key]
    if (!delta) return
    event.preventDefault()
    pan(delta.x, delta.y)
  }

  return { camera, pan, zoomBy, fit, focusBox, hold, stop, reveal, panOnWheel, panOnArrow }
}
