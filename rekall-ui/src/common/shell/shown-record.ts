import type { RouteLocation } from 'vue-router'
import { asProjectId, asTaskId, type ProjectId, type TaskId } from '@/model/branded'
import { locationFromQuery } from '@/model/console-location'

export type ShownRecord =
  | { readonly kind: 'task'; readonly id: TaskId }
  | { readonly kind: 'project'; readonly id: ProjectId }

export function shownRecordOf({ name, params, query }: Pick<RouteLocation, 'name' | 'params' | 'query'>): ShownRecord | null {
  if (name === 'task') return { kind: 'task', id: asTaskId(String(params.id)) }
  if (name === 'project-summary' || name === 'project-detail') return { kind: 'project', id: asProjectId(String(params.id)) }
  const consoleTask = name === 'console' ? locationFromQuery(query)?.taskId : null
  return consoleTask ? { kind: 'task', id: consoleTask } : null
}
