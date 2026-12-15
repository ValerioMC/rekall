import { describe, expect, it } from 'vitest'
import { offersStartSteps } from '@/features/thread/lib/plan-handoff'
import type { Terminal } from '@/features/claude/model/terminal'
import type { TaskStepState } from '@/features/steps/model/task-step'
import type { TaskId } from '@/model/branded'
import { chatSession } from '../chat/support'

const TASK = 't-1' as TaskId

function plan(over: Partial<Terminal> = {}): Terminal {
  return chatSession({ mode: 'PLAN', ...over })
}

function stepsIn(...states: TaskStepState[]): { taskId: TaskId; state: TaskStepState }[] {
  return states.map((state) => ({ taskId: TASK, state }))
}

describe('when a plan session offers to start its steps', () => {
  it('offers them for a live plan whose task has open steps', () => {
    expect(offersStartSteps(plan(), stepsIn('OPEN', 'OPEN', 'DRAFT'))).toBe(true)
  })

  it('does not offer them for a replan', () => {
    expect(offersStartSteps(plan({ mode: 'REPLAN' }), stepsIn('OPEN'))).toBe(false)
  })

  it('does not offer them for a work session', () => {
    expect(offersStartSteps(plan({ mode: 'WORK' }), stepsIn('OPEN'))).toBe(false)
  })

  it('does not offer them while the plan has written no steps', () => {
    expect(offersStartSteps(plan(), [])).toBe(false)
  })

  it('does not offer them while a step is running', () => {
    expect(offersStartSteps(plan(), stepsIn('OPEN', 'RUNNING'))).toBe(false)
  })

  it('does not offer them once the plan session has been given work, even before a step runs', () => {
    expect(offersStartSteps(plan({ worksSteps: true }), stepsIn('OPEN'))).toBe(false)
  })

  it('does not offer them when the plan left only drafts', () => {
    expect(offersStartSteps(plan(), stepsIn('DRAFT', 'DRAFT'))).toBe(false)
  })

  it('does not offer them once the session has ended', () => {
    expect(offersStartSteps(plan({ live: false }), stepsIn('OPEN'))).toBe(false)
  })

  it('does not count the steps of another task', () => {
    expect(offersStartSteps(plan(), [{ taskId: 't-2' as TaskId, state: 'OPEN' }])).toBe(false)
  })
})
