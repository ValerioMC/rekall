import type { RouteLocationNormalized } from 'vue-router'
import { asTaskId, type TaskId } from '@/model/branded'

/** A knowledge page or proposal opened from a link of a task's wrapup, and where the reader was in that wrapup. */
export interface PageVisit {
  readonly taskId: TaskId
  /** The place of the link among the wrapup's page references. */
  readonly linkIndex: number
  readonly page: string
  readonly scrollTop: number
}

export type VisitMove = 'forward' | 'back'

export type VisitedRoute = Pick<RouteLocationNormalized, 'name' | 'params'>

const VISIT_KEY = 'pageVisit'

/** The history state of an entry opened by a visit, so the visit lasts as long as the entry does. */
export function visitState(visit: PageVisit): { [VISIT_KEY]: { [key in keyof PageVisit]: PageVisit[key] } } {
  return { [VISIT_KEY]: { ...visit } }
}

/** The visit a history entry was opened by, or `null` when it was opened any other way. */
export function visitOf(state: unknown): PageVisit | null {
  if (!isRecord(state)) return null
  const visit = state[VISIT_KEY]
  if (!isRecord(visit)) return null
  const { taskId, linkIndex, page, scrollTop } = visit
  if (typeof taskId !== 'string' || typeof page !== 'string') return null
  if (typeof linkIndex !== 'number' || typeof scrollTop !== 'number') return null
  return { taskId: asTaskId(taskId), linkIndex, page, scrollTop }
}

export function isWrapupOf(route: VisitedRoute, taskId: TaskId): boolean {
  return route.name === 'task' && route.params['id'] === taskId && route.params['tab'] === 'wrapup'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
