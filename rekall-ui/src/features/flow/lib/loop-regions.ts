import type { Box } from '@/features/diagram/lib/viewport'
import type { FlowLayout } from '@/features/flow/lib/flow-layout'
import type { StepLinkId, TaskStepId } from '@/model/branded'

/** The plate behind a loop: the box around the steps a return runs between, and how often the work went round. */
export interface LoopRegion {
  readonly key: string
  readonly box: Box
  readonly laps: number
  readonly steps: readonly TaskStepId[]
}

const PADDING = 14
/** The outcome pill sits on the route, so the plate has to hold it. */
const PILL_HALF_WIDTH = 28
const PILL_HALF_HEIGHT = 12
/** Room above the first step for the plate's caption. */
const CAPTION = 22
/** A loop whose steps stand further apart than this (a wrapped column, a dragged step) is drawn by its route alone. */
const MOST_WIDTH = 720
const MOST_HEIGHT = 520

function hull(first: Box, second: Box): Box {
  const x = Math.min(first.x, second.x)
  const y = Math.min(first.y, second.y)
  return {
    x,
    y,
    width: Math.max(first.x + first.width, second.x + second.width) - x,
    height: Math.max(first.y + first.height, second.y + second.height) - y
  }
}

/** One plate for each pair of steps joined by a route the work returned along, with the returns of that pair added. */
export function loopRegions(
  layout: FlowLayout,
  laps: ReadonlyMap<StepLinkId, number>
): readonly LoopRegion[] {
  const regions = new Map<string, LoopRegion>()
  for (const route of layout.routes) {
    const count = route.linkId === null ? 0 : (laps.get(route.linkId) ?? 0)
    const from = layout.nodes.get(route.from as TaskStepId)
    const to = layout.nodes.get(route.to as TaskStepId)
    if (count === 0 || !from || !to) continue
    const label = {
      x: route.labelAt.x - PILL_HALF_WIDTH,
      y: route.labelAt.y - PILL_HALF_HEIGHT,
      width: PILL_HALF_WIDTH * 2,
      height: PILL_HALF_HEIGHT * 2
    }
    const inner = hull(hull(from, to), label)
    if (inner.width > MOST_WIDTH || inner.height > MOST_HEIGHT) continue
    const steps = [route.from as TaskStepId, route.to as TaskStepId].sort()
    const key = steps.join('|')
    const earlier = regions.get(key)
    regions.set(key, {
      key,
      steps,
      laps: (earlier?.laps ?? 0) + count,
      box: {
        x: inner.x - PADDING,
        y: inner.y - PADDING - CAPTION,
        width: inner.width + PADDING * 2,
        height: inner.height + PADDING * 2 + CAPTION
      }
    })
  }
  return [...regions.values()]
}
