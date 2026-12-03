import { onScopeDispose, type Ref } from 'vue'
import { interpolate, type Camera } from '@/features/diagram/lib/viewport'

export function useCameraMotion(camera: Ref<Camera>, duration: number) {
  const systemMotion = typeof window === 'undefined'
    ? undefined
    : window.matchMedia?.('(prefers-reduced-motion: reduce)')
  let frame: number | null = null

  function stop(): void {
    if (frame !== null) cancelAnimationFrame(frame)
    frame = null
  }

  function motionIsReduced(): boolean {
    return document.documentElement.dataset.motion === 'reduced' || systemMotion?.matches === true
  }

  function animateTo(next: Camera, settled?: () => void): void {
    stop()
    const from = camera.value

    function finish(): void {
      frame = null
      camera.value = next
      settled?.()
    }

    if (motionIsReduced() || (from.x === next.x && from.y === next.y && from.k === next.k)) {
      finish()
      return
    }

    const started = performance.now()
    function advance(now: number): void {
      const progress = (now - started) / duration
      if (progress >= 1 || motionIsReduced()) {
        finish()
        return
      }
      camera.value = interpolate(from, next, progress)
      frame = requestAnimationFrame(advance)
    }
    frame = requestAnimationFrame(advance)
  }

  onScopeDispose(stop)

  return { animateTo, stop }
}
