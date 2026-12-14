import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type ComputedRef, type Ref } from 'vue'
import type { TaskStatus } from '../lib/status-of-task'
import { segmentsThatFit } from '../lib/dock-fit'

export const DOCK_FIXED_SEGMENT = 'data-dock-fixed'
export const DOCK_TRACK_SEGMENT = 'data-dock-track-segment'
export const DOCK_TRACK_MORE = 'data-dock-track-more'

export interface DockFit {
  readonly row: Ref<HTMLElement | null>
  readonly bar: Ref<HTMLElement | null>
  readonly track: Ref<HTMLElement | null>
  readonly shown: ComputedRef<TaskStatus[]>
  readonly others: ComputedRef<number>
}

function widthOf(element: Element | null): number {
  return element ? element.getBoundingClientRect().width : 0
}

function widthsOf(elements: Iterable<Element>): number[] {
  return Array.from(elements, widthOf)
}

function sum(widths: readonly number[]): number {
  return widths.reduce((total, width) => total + width, 0)
}

function contentWidthOf(element: HTMLElement): number {
  const style = window.getComputedStyle(element)
  return element.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0)
}

function fixedWidthOf(bar: HTMLElement | null): number {
  if (!bar) return 0
  const border = bar.offsetWidth - bar.clientWidth
  return border + sum(widthsOf(bar.querySelectorAll(`[${DOCK_FIXED_SEGMENT}]`)))
}

/**
 * How many session segments the dock bar shows. Widths are measured from the real bar and from an
 * invisible track holding every segment, so the count follows the window and the text scale.
 * `fixedSegments` is how many segments before the sessions the bar holds; a change re-measures.
 */
export function useDockFit(statuses: Ref<readonly TaskStatus[]>, fixedSegments: Ref<number>): DockFit {
  const row = ref<HTMLElement | null>(null)
  const bar = ref<HTMLElement | null>(null)
  const track = ref<HTMLElement | null>(null)
  const fitting = ref<number | null>(null)
  let observer: ResizeObserver | null = null

  function measure(): void {
    if (!row.value || !track.value) return
    fitting.value = segmentsThatFit({
      room: contentWidthOf(row.value),
      fixedWidth: fixedWidthOf(bar.value),
      segmentWidths: widthsOf(track.value.querySelectorAll(`[${DOCK_TRACK_SEGMENT}]`)),
      moreWidth: widthOf(track.value.querySelector(`[${DOCK_TRACK_MORE}]`))
    })
  }

  function observeMeasured(): void {
    if (!observer || !row.value || !track.value) return
    observer.disconnect()
    observer.observe(row.value)
    track.value.querySelectorAll(`[${DOCK_TRACK_SEGMENT}], [${DOCK_TRACK_MORE}]`).forEach((element) => observer?.observe(element))
    bar.value?.querySelectorAll(`[${DOCK_FIXED_SEGMENT}]`).forEach((element) => observer?.observe(element))
  }

  async function remeasure(): Promise<void> {
    await nextTick()
    measure()
    observeMeasured()
  }

  onMounted(() => {
    if (typeof ResizeObserver !== 'undefined') observer = new ResizeObserver(measure)
    void remeasure()
  })
  onBeforeUnmount(() => observer?.disconnect())
  watch([statuses, fixedSegments, row, track], () => void remeasure(), { flush: 'post' })

  const shown = computed(() => statuses.value.slice(0, fitting.value ?? statuses.value.length))
  const others = computed(() => statuses.value.length - shown.value.length)

  return { row, bar, track, shown, others }
}
