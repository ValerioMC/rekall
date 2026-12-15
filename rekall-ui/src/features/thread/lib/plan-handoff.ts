import type { Terminal } from '@/features/claude/model/terminal'
import type { TaskStep } from '@/features/steps/model/task-step'

/** A session keeps its planning mode after Rekall hands it work. */
export function offersStartSteps(session: Terminal, steps: readonly Pick<TaskStep, 'taskId' | 'state'>[]): boolean {
  if (session.mode !== 'PLAN' || !session.live || !session.taskId || session.worksSteps) return false
  const own = steps.filter((step) => step.taskId === session.taskId)
  return own.some((step) => step.state === 'OPEN') && !own.some((step) => step.state === 'RUNNING')
}
