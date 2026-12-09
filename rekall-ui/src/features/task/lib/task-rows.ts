import type { Task } from '@/features/catalog/model/catalog'
import { newestFirst } from '@/features/catalog/model/task-code'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { TaskId } from '@/model/branded'
import type { SessionWork, TokensOfTask, TaskRowKind, TaskRow } from '@/features/task/model/task-row'

function claimedStepsByTask(steps: readonly TaskStep[]): Map<TaskId, number> {
  const claimed = new Map<TaskId, number>()
  for (const step of steps) {
    if (step.state === 'CLAIMED') claimed.set(step.taskId, (claimed.get(step.taskId) ?? 0) + 1)
  }
  return claimed
}

function checklistNumber(step: TaskStep, steps: readonly TaskStep[]): number {
  return steps.filter((other) => other.taskId === step.taskId && other.state !== 'DRAFT' && other.position < step.position).length + 1
}

function workingByTask(tasks: readonly Task[], steps: readonly TaskStep[]): Map<TaskId, SessionWork> {
  const working = new Map<TaskId, SessionWork>()
  for (const step of steps) {
    if (step.state === 'RUNNING' && !working.has(step.taskId)) {
      working.set(step.taskId, { kind: 'step', number: checklistNumber(step, steps), title: step.title })
    }
  }
  for (const task of tasks) {
    if (task.reviewActive && task.stepCount === 0 && task.reviewState === 'RUNNING') working.set(task.id, { kind: 'task' })
  }
  return working
}

/** A task handed in whole: it has no checklist and its wrapup claimed it. The review queue counts it too. */
export function handedInWhole(task: Task): boolean {
  return task.reviewActive && task.reviewState === 'CLAIMED'
}

function kindOf(task: Task, running: boolean, needs: number): TaskRowKind {
  if (task.status === 'DONE') return 'filed'
  if (running) return 'running'
  if (needs > 0) return 'review'
  if (task.status === 'TODO') return 'todo'
  if (task.status === 'BLOCKED') return 'blocked'
  if (task.status === 'BACKLOG') return 'backlog'
  return 'progress'
}

/** One row per task, newest first. `steps` may hold every task's steps. */
export function taskRows(tasks: readonly Task[], steps: readonly TaskStep[], tokensOf: TokensOfTask): TaskRow[] {
  const claimed = claimedStepsByTask(steps)
  const working = workingByTask(tasks, steps)
  return [...tasks].sort(newestFirst).map((task): TaskRow => {
    const claimedSteps = claimed.get(task.id) ?? 0
    const needs = claimedSteps + (handedInWhole(task) ? 1 : 0)
    const sessionWork = working.get(task.id) ?? null
    const running = sessionWork !== null
    return { task, kind: kindOf(task, running, needs), claimedSteps, needs, running, working: sessionWork, tokens: tokensOf(task.id) }
  })
}
