import type { ChangeStatus, KnowledgeChange, KnowledgeChanges, PendingChange, SettledChange, Trial } from '@/features/knowledge/model/change'
import type { KnowledgeRunId } from '@/model/branded'

const APPLIED: readonly ChangeStatus[] = ['ON_TRIAL', 'KEPT', 'REVERTED']

export type RunStatus = 'WAITING' | 'ON_TRIAL' | 'KEPT' | 'PARTLY_KEPT' | 'REVERTED' | 'REJECTED'

/** One change of a restructure, waiting or decided, with what a person can do with it. */
export interface RunChange extends KnowledgeChange {
  readonly trial: Trial | null
  readonly stale: boolean
}

/** The changes one restructure proposed, which a person applies, tries, then keeps or reverts. */
export interface RestructureRun {
  readonly id: KnowledgeRunId
  readonly changes: readonly RunChange[]
  readonly status: RunStatus
  readonly proposedAt: string
  /** When the first change was applied; none while all wait. */
  readonly appliedAt: string | null
  readonly isLatest: boolean
}

function ofPending(change: PendingChange): RunChange {
  return { ...change, trial: null, stale: change.stale }
}

function ofSettled(change: SettledChange): RunChange {
  return { ...change, stale: false }
}

export function countByStatus(changes: readonly RunChange[], ...statuses: readonly ChangeStatus[]): number {
  return changes.filter((change) => statuses.includes(change.status)).length
}

export function statusOfRun(changes: readonly RunChange[]): RunStatus {
  if (countByStatus(changes, 'WAITING')) return 'WAITING'
  if (countByStatus(changes, 'ON_TRIAL')) return 'ON_TRIAL'
  if (countByStatus(changes, 'KEPT') === changes.length) return 'KEPT'
  if (countByStatus(changes, 'REVERTED') === changes.length) return 'REVERTED'
  if (countByStatus(changes, 'REJECTED') === changes.length) return 'REJECTED'
  return 'PARTLY_KEPT'
}

function earliest(times: readonly string[]): string {
  return [...times].sort()[0] ?? ''
}

function runOf(id: KnowledgeRunId, changes: readonly RunChange[]): Omit<RestructureRun, 'isLatest'> {
  const decided = changes.filter((change) => change.decidedAt && APPLIED.includes(change.status))
  return {
    id,
    changes,
    status: statusOfRun(changes),
    proposedAt: earliest(changes.map((change) => change.updatedAt)),
    appliedAt: decided.length ? earliest(decided.map((change) => change.decidedAt ?? '')) : null
  }
}

/** The project's restructures, the latest first; only the latest can be reverted. */
export function runsOf(changes: KnowledgeChanges): RestructureRun[] {
  const byRun = new Map<KnowledgeRunId, RunChange[]>()
  const all = [...changes.pending.map(ofPending), ...changes.settled.map(ofSettled)]
  for (const change of all) {
    if (change.runId) byRun.set(change.runId, [...(byRun.get(change.runId) ?? []), change])
  }
  const runs = [...byRun.entries()].map(([id, members]) => runOf(id, members))
  const latestFirst = runs.sort((one, other) => other.proposedAt.localeCompare(one.proposedAt))
  return latestFirst.map((run, index) => ({ ...run, isLatest: index === 0 }))
}

/** The applied change of a restructure that wrote the page, for the notice on it. */
export function runChangeOfPage(runs: readonly RestructureRun[], title: string): RunChange | null {
  const wanted = title.toLowerCase()
  for (const run of runs) {
    const found = run.changes.find((change) => (change.status === 'ON_TRIAL' || change.status === 'KEPT') && pageTitleOf(change)?.toLowerCase() === wanted)
    if (found) return found
  }
  return null
}

function pageTitleOf(change: RunChange): string | null {
  const after = change.after
  if (after?.subject === 'PAGE') return after.title
  return after?.subject === 'COORDINATE' ? after.page : null
}

export function waitingCountOf(runs: readonly RestructureRun[]): number {
  return runs.reduce((sum, run) => sum + countByStatus(run.changes, 'WAITING'), 0)
}

export function trialCountOf(runs: readonly RestructureRun[]): number {
  return runs.reduce((sum, run) => sum + countByStatus(run.changes, 'ON_TRIAL'), 0)
}
