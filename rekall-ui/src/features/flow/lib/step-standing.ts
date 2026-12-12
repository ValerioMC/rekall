import type { TaskStep } from '@/features/steps/model/task-step'

const CHECKLIST_WORDS: Readonly<Record<TaskStep['state'], string>> = {
  DRAFT: 'Draft',
  OPEN: 'Open',
  RUNNING: 'Running now',
  CLAIMED: 'Claimed · Awaiting review',
  DONE: 'Done'
}

/** Where a step stands, in words: on a checklist from its state alone, on a routed flow where the work is. */
export function standingWords(step: TaskStep, current: boolean, routed: boolean): string {
  if (routed) return current ? 'The work stands here' : CHECKLIST_WORDS[step.state]
  return current && step.state === 'OPEN' ? 'Open · Next' : CHECKLIST_WORDS[step.state]
}
