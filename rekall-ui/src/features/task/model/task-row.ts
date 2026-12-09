import type { Task } from '@/features/catalog/model/catalog'
import type { TaskId } from '@/model/branded'

/** The task's status with what its sessions do folded in: what the composition bar and the Open and Filed views count. */
export const TASK_ROW_KINDS = ['running', 'review', 'progress', 'todo', 'blocked', 'backlog', 'filed'] as const

export type TaskRowKind = (typeof TASK_ROW_KINDS)[number]

/** What a session works on: a step of the checklist, by its number as the checklist lists it, or the task whole. */
export type SessionWork =
  | { readonly kind: 'step'; readonly number: number; readonly title: string }
  | { readonly kind: 'task' }

/** One task as a list shows it, with everything its columns and its tabs read already worked out. */
export interface TaskRow {
  readonly task: Task
  readonly kind: TaskRowKind
  /** Steps a session claimed and nobody has reviewed. */
  readonly claimedSteps: number
  /** Claimed steps, plus one when the task itself was handed in whole: what the review queue counts. */
  readonly needs: number
  readonly running: boolean
  /** What a session is working on, or null when nobody is. */
  readonly working: SessionWork | null
  readonly tokens: number
}

export type TokensOfTask = (taskId: TaskId) => number
