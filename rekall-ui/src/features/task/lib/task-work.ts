import { handedInWhole } from '@/features/task/lib/task-rows'
import type { SessionWork, TaskRow } from '@/features/task/model/task-row'

/** Where a session works, as the ledger's Work column says it: `step 3`, `whole task`. */
export function workingPlace(working: SessionWork): string {
  return working.kind === 'step' ? `step ${working.number}` : 'whole task'
}

/** Where a session works, with the step's title, as the preview and the rail say it. */
export function workingDetail(working: SessionWork): string {
  return working.kind === 'step' ? `step ${working.number} · ${working.title}` : 'the whole task'
}

export function workingName(working: SessionWork): string {
  return `A session is working on ${working.kind === 'step' ? `step ${working.number}` : 'the whole task'}`
}

export function reviewText(row: TaskRow): string {
  return handedInWhole(row.task) ? 'Task handed in' : `${row.claimedSteps} to review`
}

export function reviewName(row: TaskRow): string {
  return `${reviewText(row)}, waiting for you`
}

export function hasWork(row: TaskRow): boolean {
  return row.working !== null || row.needs > 0
}
