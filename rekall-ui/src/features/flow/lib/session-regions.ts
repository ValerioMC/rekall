import type { SessionProvider } from '@/features/claude/model/session-provider'
import type { Box } from '@/features/diagram/lib/viewport'
import type { FlowLayout } from '@/features/flow/lib/flow-layout'
import { sessionAccent, sessionProviderOf } from '@/features/flow/lib/session-marks'
import type { StepFlow } from '@/features/flow/lib/step-flow'
import { sessionStanding, type SessionStanding } from '@/features/steps/lib/step-sessions'
import type { TaskStepId } from '@/model/branded'

/** One visual frame behind a contiguous group of steps that share a session on the flow canvas. */
export interface SessionRegion {
  readonly key: string
  readonly sessionNumber: number
  readonly part: number
  readonly parts: number
  readonly box: Box
  readonly steps: readonly TaskStepId[]
  readonly standing: SessionStanding
  readonly provider: SessionProvider | null
  readonly accent: string
  readonly doneCount: number
  readonly totalCount: number
}

const PADDING_X = 16
const PADDING_BOTTOM = 12
const HEADER_HEIGHT = 28
const PADDING_TOP = 8
/** Steps further apart horizontally than this (a wrapped column, a dragged step) split into a separate plate. */
const MAX_CLUSTER_GAP_X = 110
/** Steps further apart vertically than this split into a separate plate so a plate never swallows another session. */
const MAX_CLUSTER_GAP_Y = 200

function gapBetween(a: Box, b: Box): { readonly dx: number; readonly dy: number } {
  const dx = Math.max(0, b.x - (a.x + a.width), a.x - (b.x + b.width))
  const dy = Math.max(0, b.y - (a.y + a.height), a.y - (b.y + b.height))
  return { dx, dy }
}

function areNear(a: Box, b: Box): boolean {
  const { dx, dy } = gapBetween(a, b)
  return dx <= MAX_CLUSTER_GAP_X && dy <= MAX_CLUSTER_GAP_Y
}

function clusterEntries(entries: ReadonlyArray<{ readonly id: TaskStepId; readonly box: Box }>): Array<Array<{ readonly id: TaskStepId; readonly box: Box }>> {
  const visited = new Set<number>()
  const clusters: Array<Array<{ readonly id: TaskStepId; readonly box: Box }>> = []
  for (let start = 0; start < entries.length; start++) {
    if (visited.has(start)) continue
    const cluster: Array<{ readonly id: TaskStepId; readonly box: Box }> = []
    const queue = [start]
    visited.add(start)
    while (queue.length > 0) {
      const index = queue.shift()!
      const current = entries[index]!
      cluster.push(current)
      for (let candidate = 0; candidate < entries.length; candidate++) {
        if (visited.has(candidate)) continue
        if (areNear(current.box, entries[candidate]!.box)) {
          visited.add(candidate)
          queue.push(candidate)
        }
      }
    }
    clusters.push(cluster)
  }
  return clusters
}

function hullOf(boxes: readonly Box[]): Box {
  const left = Math.min(...boxes.map((box) => box.x))
  const top = Math.min(...boxes.map((box) => box.y))
  const right = Math.max(...boxes.map((box) => box.x + box.width))
  const bottom = Math.max(...boxes.map((box) => box.y + box.height))
  return { x: left, y: top, width: right - left, height: bottom - top }
}

/**
 * Computes one or more plates for every session of `flow` (including Session 1). Steps of a session
 * that sit near each other share one plate; steps split across a column wrap or dragged far apart
 * get their own continuation plate so a session never swallows steps of another session.
 */
export function sessionRegions(
  flow: StepFlow,
  layout: FlowLayout,
  fallbackProvider: SessionProvider | null = null
): readonly SessionRegion[] {
  const regions: SessionRegion[] = []
  for (const session of flow.sessions) {
    const placed = session.steps.flatMap((step) => {
      const box = layout.nodes.get(step.id)
      return box ? [{ id: step.id, box }] : []
    })
    if (placed.length === 0) continue
    const clusters = clusterEntries(placed)
    const standing = sessionStanding(session.steps)
    const provider = sessionProviderOf(flow, session.number, fallbackProvider)
    const accent = sessionAccent(session.number)
    const doneCount = session.steps.filter((step) => step.state === 'DONE').length
    const totalCount = session.steps.length
    clusters.forEach((cluster, index) => {
      const inner = hullOf(cluster.map((entry) => entry.box))
      regions.push({
        key: `session-${session.number}-${index + 1}`,
        sessionNumber: session.number,
        part: index + 1,
        parts: clusters.length,
        box: {
          x: inner.x - PADDING_X,
          y: inner.y - HEADER_HEIGHT - PADDING_TOP,
          width: inner.width + PADDING_X * 2,
          height: inner.height + HEADER_HEIGHT + PADDING_TOP + PADDING_BOTTOM
        },
        steps: cluster.map((entry) => entry.id),
        standing,
        provider,
        accent,
        doneCount,
        totalCount
      })
    })
  }
  return regions
}

/** Bounding box covering all plates of a given session, for panning the camera to that session. */
export function sessionBounds(regions: readonly SessionRegion[], sessionNumber: number): Box | null {
  const matching = regions.filter((region) => region.sessionNumber === sessionNumber)
  if (matching.length === 0) return null
  return hullOf(matching.map((region) => region.box))
}
