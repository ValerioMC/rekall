import { nextTick, onBeforeUnmount, onMounted, watch, type Ref } from 'vue'
import { motionIsReduced } from '@/common/config/motion'
import { contextChanges, type ContextChanges } from '@/features/context/lib/context-changes'
import { contextShares } from '@/features/context/lib/context-shares'
import type { ContextSize } from '@/features/context/model/context'
import type { TaskId } from '@/model/branded'

interface MeasureStart {
  readonly widths: ReadonlyMap<string, string>
  readonly fills: ReadonlyMap<string, string>
}

interface CueTiming {
  readonly quick: number
  readonly move: number
  readonly slow: number
  readonly enter: string
  readonly travel: string
}

type PlayCue = (element: HTMLElement | null, frames: Keyframe[], duration: number, easing: string) => void

/** The built stylesheet is minified and writes `140ms` as `.14s`. */
function milliseconds(tempo: string): number {
  const value = tempo.trim()
  return value.endsWith('ms') ? parseFloat(value) : parseFloat(value) * 1000
}

function timingFrom(element: HTMLElement): CueTiming {
  const style = getComputedStyle(element)
  return {
    quick: milliseconds(style.getPropertyValue('--motion-quick')),
    move: milliseconds(style.getPropertyValue('--motion-move')),
    slow: milliseconds(style.getPropertyValue('--motion-slow')),
    enter: style.getPropertyValue('--ease-enter').trim(),
    travel: style.getPropertyValue('--ease-move').trim()
  }
}

function keyedStyles(group: HTMLElement, selector: string, property: 'width' | 'transform'): ReadonlyMap<string, string> {
  return new Map(Array.from(group.querySelectorAll<HTMLElement>(selector), (element) => [
    element.dataset.contextKey ?? '',
    getComputedStyle(element)[property]
  ]))
}

function playMeasures(group: HTMLElement, start: MeasureStart, timing: CueTiming, play: PlayCue): void {
  for (const segment of group.querySelectorAll<HTMLElement>('[data-context-segment]')) {
    const width = start.widths.get(segment.dataset.contextKey ?? '') ?? '0px'
    const target = getComputedStyle(segment).width
    if (width !== target) play(segment, [{ width }, { width: target }], timing.move, timing.travel)
  }
  for (const fill of group.querySelectorAll<HTMLElement>('[data-context-fill]')) {
    const transform = start.fills.get(fill.dataset.contextKey ?? '') ?? 'scaleX(0)'
    const target = getComputedStyle(fill).transform
    if (transform !== target) play(fill, [{ transform }, { transform: target }], timing.move, timing.travel)
  }
}

function playChanges(
  group: HTMLElement,
  changes: ContextChanges,
  start: MeasureStart | null,
  play: PlayCue
): void {
  const timing = timingFrom(group)
  if (changes.total) {
    play(group.querySelector('[data-context-figure]'), [{ transform: 'translateY(3px)' }, { transform: 'none' }], timing.quick, timing.enter)
  }
  if (start) playMeasures(group, start, timing, play)
  for (const row of group.querySelectorAll<HTMLElement>('[data-context-row]')) {
    const change = changes.rows.get(row.dataset.contextKey ?? '')
    if (!change) continue
    const entering = change === 'enter'
    const target = entering ? row : row.querySelector<HTMLElement>('[data-context-value]')
    play(target, [{ transform: entering ? 'translateY(4px)' : 'translateY(2px)' }, { transform: 'none' }], entering ? timing.move : timing.quick, timing.enter)
    play(row.querySelector('[data-context-wash]'), [{ opacity: 1 }, { opacity: 0 }], timing.slow, timing.travel)
  }
}

export function useContextMotion(
  group: Readonly<Ref<HTMLElement | null>>,
  taskId: () => TaskId,
  size: Readonly<Ref<ContextSize | null>>,
  failed: Readonly<Ref<boolean>>,
  limit: number
): void {
  const active = new Set<Animation>()
  const motion = new MutationObserver(() => {
    if (motionIsReduced()) cancel()
  })

  function cancel(): void {
    for (const animation of active) animation.cancel()
    active.clear()
  }

  function play(element: HTMLElement | null, frames: Keyframe[], duration: number, easing: string): void {
    if (!element?.animate) return
    const animation = element.animate(frames, { duration, easing })
    active.add(animation)
    animation.onfinish = () => { active.delete(animation) }
  }

  watch([taskId, size, failed], ([id, current, error], [oldId, previous, oldError], onCleanup) => {
    const element = group.value
    if (id !== oldId || !element || !current || !previous || error || oldError || motionIsReduced()) {
      cancel()
      return
    }

    const changes = contextChanges(
      previous.estimatedTokens,
      current.estimatedTokens,
      contextShares(previous, limit),
      contextShares(current, limit)
    )
    if (!changes.total && !changes.measures && changes.rows.size === 0) return

    const start = changes.measures ? {
      widths: keyedStyles(element, '[data-context-segment]', 'width'),
      fills: keyedStyles(element, '[data-context-fill]', 'transform')
    } : null
    cancel()
    let currentUpdate = true
    onCleanup(() => { currentUpdate = false })
    void nextTick(() => {
      if (currentUpdate && element === group.value && !motionIsReduced()) playChanges(element, changes, start, play)
    })
  })

  onMounted(() => motion.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] }))
  onBeforeUnmount(() => {
    motion.disconnect()
    cancel()
  })
}
