import type { Terminal } from '@/features/claude/model/terminal'
import type { TaskStep } from '@/features/steps/model/task-step'

/** A live plan session whose task has steps ready to run: some open, none running. Drafts do not count. */
export function offersStartSteps(session: Terminal, steps: readonly Pick<TaskStep, 'taskId' | 'state'>[]): boolean {
  if (session.mode !== 'PLAN' || !session.live || !session.taskId) return false
  const own = steps.filter((step) => step.taskId === session.taskId)
  return own.some((step) => step.state === 'OPEN') && !own.some((step) => step.state === 'RUNNING')
}
